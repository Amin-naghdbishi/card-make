import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  FileJson,
  Upload,
  Sparkles,
  Play,
  Eye,
  Plus,
  CheckCircle2,
  AlertCircle,
  CopyCheck,
  Loader2,
  Volume2,
  Image as ImageIcon,
  HelpCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ExternalLink,
  Save,
  Bold,
  Italic,
  Underline,
  X,
} from 'lucide-react';
import { AppSettings, AppTheme } from '../types';
import {
  CardMarkManagedCard,
  CardMarkResolvedAudioAsset,
  CardMarkResolvedImageAsset,
  SAMPLE_CARDMARK_JSON,
  extractCardTitleFromCardMark,
  serializeCardMarkBatchJson,
  validateAndParseCardMarkJson,
} from '../cardmark';
import {
  getAnkiDecks,
  importCardMarkBatch,
  openInAnki,
  previewCardMark,
  updateCardMarkNote,
  uploadCardMarkMedia,
} from '../services/api';
import { useAppTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';

interface CardMarkCreateViewProps {
  settings: AppSettings;
  appTheme?: AppTheme;
}

function encodeFileBase64(file: File): Promise<{ name: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const idx = dataUrl.indexOf(',');
      resolve({
        name: file.name,
        base64: idx !== -1 ? dataUrl.slice(idx + 1) : dataUrl,
        mimeType: file.type || 'application/octet-stream',
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const CardMarkCreateView: React.FC<CardMarkCreateViewProps> = ({ settings }) => {
  const { isDark } = useAppTheme();
  const { t } = useTranslation();

  const initialDeck = settings.anki?.defaultDeck || 'English::Vocabulary';
  const [rawJson, setRawJson] = useState<string>(SAMPLE_CARDMARK_JSON);
  const [targetDeck, setTargetDeck] = useState<string>(initialDeck);
  const [availableDecks, setAvailableDecks] = useState<string[]>([]);
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const [managedMeta, setManagedMeta] = useState<
    Record<
      number,
      {
        status: CardMarkManagedCard['status'];
        noteId?: number;
        error?: string;
        audioAssets?: Record<string, CardMarkResolvedAudioAsset>;
        imageAssets?: Record<string, CardMarkResolvedImageAsset>;
      }
    >
  >({});

  const [uploadedImages, setUploadedImages] = useState<Record<string, CardMarkResolvedImageAsset>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSavingSingle, setIsSavingSingle] = useState(false);
  const [isGeneratingCardAudio, setIsGeneratingCardAudio] = useState(false);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const qTextareaRef = useRef<HTMLTextAreaElement>(null);
  const aTextareaRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [activeField, setActiveField] = useState<'q' | 'a'>('a');
  const [showTagInput, setShowTagInput] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [playingAudioKey, setPlayingAudioKey] = useState<string | null>(null);

  useEffect(() => {
    if (settings.anki?.defaultDeck) {
      setTargetDeck((prev) => prev || settings.anki.defaultDeck!);
    }
  }, [settings.anki?.defaultDeck]);

  useEffect(() => {
    let mounted = true;
    getAnkiDecks(settings.anki?.url)
      .then((res) => {
        if (mounted && res.success && Array.isArray(res.decks)) {
          setAvailableDecks(res.decks);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [settings.anki?.url]);

  const parsedBatch = useMemo(
    () => validateAndParseCardMarkJson(rawJson, targetDeck),
    [rawJson, targetDeck]
  );

  useEffect(() => {
    if (parsedBatch.cards.length > 0 && selectedIndex >= parsedBatch.cards.length) {
      setSelectedIndex(parsedBatch.cards.length - 1);
    }
  }, [parsedBatch.cards.length, selectedIndex]);

  const selectedCard = parsedBatch.cards[selectedIndex] || null;
  const selectedMeta = selectedCard ? managedMeta[selectedCard.index] : undefined;

  const handleLoadJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setRawJson(content);
      const parsed = validateAndParseCardMarkJson(content, targetDeck);
      if (parsed.deck) setTargetDeck(parsed.deck);
      setManagedMeta({});
      setSelectedIndex(0);
      setBannerMessage(`Loaded "${file.name}" (${parsed.cards.length} cards).`);
      setBannerError(null);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to read JSON file');
    } finally {
      e.target.value = '';
    }
  };

  const handleAttachMediaFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const encoded = await Promise.all(files.map(encodeFileBase64));
      const res = await uploadCardMarkMedia(encoded);
      if (res.success && res.uploaded) {
        const nextImgs: Record<string, CardMarkResolvedImageAsset> = { ...uploadedImages };
        for (const item of res.uploaded) {
          if (item.mimeType.startsWith('image/')) {
            nextImgs[item.name] = {
              src: item.name,
              fileName: item.name,
              dataUri: item.dataUri,
              mimeType: item.mimeType,
            };
          }
        }
        setUploadedImages(nextImgs);
        setBannerMessage(`Uploaded ${res.uploaded.length} media file(s) ready for preview & Anki.`);
        setBannerError(null);
      } else {
        setBannerError(res.error || 'Media upload failed');
      }
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to upload media');
    } finally {
      e.target.value = '';
    }
  };

  const handleRawJsonChange = (nextText: string) => {
    setRawJson(nextText);
    try {
      const obj = JSON.parse(nextText.trim());
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && typeof obj.deck === 'string' && obj.deck.trim()) {
        setTargetDeck(obj.deck.trim());
      }
    } catch {
      // Ignore partial JSON while typing
    }
  };

  const handleDeckChange = (nextDeck: string) => {
    setTargetDeck(nextDeck);
    if (parsedBatch.cards.length > 0) {
      const updated = serializeCardMarkBatchJson(
        nextDeck,
        parsedBatch.cards.map((c) => ({
          q: c.q,
          a: c.a,
          tags: c.tags,
          deck: c.deck === parsedBatch.deck ? undefined : c.deck,
        }))
      );
      setRawJson(updated);
    }
  };

  const handleEditorChange = useCallback(
    (next: { q: string; a: string; deck: string; tags: string[] }) => {
      if (!selectedCard) return;
      const effectiveDeck = targetDeck || parsedBatch.deck || 'English::Vocabulary';
      const updatedCards = parsedBatch.cards.map((c) =>
        c.index === selectedCard.index
          ? {
              q: next.q,
              a: next.a,
              tags: next.tags,
              deck: next.deck !== effectiveDeck ? next.deck : undefined,
            }
          : {
              q: c.q,
              a: c.a,
              tags: c.tags,
              deck: c.deck !== effectiveDeck ? c.deck : undefined,
            }
      );
      setRawJson(serializeCardMarkBatchJson(effectiveDeck, updatedCards));
      setManagedMeta((prev) => {
        const cur = prev[selectedCard.index];
        if (!cur) return prev;
        return {
          ...prev,
          [selectedCard.index]: {
            ...cur,
            status: cur.noteId ? 'edited' : cur.status,
          },
        };
      });
    },
    [selectedCard, parsedBatch.cards, parsedBatch.deck, targetDeck]
  );

  const handleAddCard = () => {
    const effectiveDeck = targetDeck || parsedBatch.deck || 'English::Vocabulary';
    const nextCards = [
      ...parsedBatch.cards.map((c) => ({
        q: c.q,
        a: c.a,
        tags: c.tags,
        deck: c.deck !== effectiveDeck ? c.deck : undefined,
      })),
      {
        q: `# **New Term**\n\n[[say voice=en_US-lessac-medium lang=en-US speed=0.9]]New Term[[/say]]\n\n> Write an example or {{blank}} here.`,
        a: `# Translation / Answer\n\n- Key point 1\n- Key point 2`,
        tags: ['cardmark'],
      },
    ];
    setRawJson(serializeCardMarkBatchJson(effectiveDeck, nextCards));
    setSelectedIndex(nextCards.length - 1);
  };

  const handlePreviewAll = async () => {
    setIsPreviewing(true);
    setBannerError(null);
    setBannerMessage(null);
    try {
      const res = await previewCardMark({
        json: rawJson,
        deck: targetDeck,
        synthesizeAudio: false,
      });
      if (!res.success && res.error) {
        setBannerError(res.error);
        return;
      }
      if (Array.isArray(res.cards)) {
        setManagedMeta((prev) => {
          const next = { ...prev };
          for (const item of res.cards!) {
            next[item.index] = {
              ...(next[item.index] || { status: 'idle' }),
              audioAssets: { ...(next[item.index]?.audioAssets || {}), ...item.audioAssets },
              imageAssets: { ...(next[item.index]?.imageAssets || {}), ...item.imageAssets },
            };
          }
          return next;
        });
        setBannerMessage(`Previewed ${res.cards.length} card(s) and resolved local/URL media.`);
      }
    } catch (err: any) {
      setBannerError(err?.message || 'Preview failed');
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleImportAll = async () => {
    if (!parsedBatch.valid || parsedBatch.cards.length === 0) {
      setBannerError(parsedBatch.errors[0]?.message || 'Fix JSON / CardMark errors before creating in Anki.');
      return;
    }
    setIsImporting(true);
    setBannerError(null);
    setBannerMessage(null);
    try {
      const res = await importCardMarkBatch({
        json: rawJson,
        deck: targetDeck,
        skipDuplicates,
        url: settings.anki?.url,
      });

      if (Array.isArray(res.results)) {
        setManagedMeta((prev) => {
          const next = { ...prev };
          for (const r of res.results) {
            next[r.index] = {
              status: r.status,
              noteId: r.noteId,
              error: r.error,
              audioAssets: r.audioAssets,
              imageAssets: r.imageAssets,
            };
          }
          return next;
        });
        const created = res.results.filter((r) => r.status === 'created').length;
        const dups = res.results.filter((r) => r.status === 'duplicate').length;
        const errs = res.results.filter((r) => r.status === 'error').length;
        const firstCardErr = res.results.find((r) => r.error)?.error;
        setBannerMessage(
          `Batch finished: ${created} created, ${dups} skipped duplicates, ${errs} errors.`
        );
        if ((!res.success || errs > 0) && (res.error || firstCardErr)) {
          setBannerError(res.error || firstCardErr || null);
        }
      } else {
        setBannerError(res.error || 'Import failed');
      }
    } catch (err: any) {
      setBannerError(err?.message || 'Import failed');
    } finally {
      setIsImporting(false);
    }
  };

  const handleGenerateSelectedAudio = async () => {
    if (!selectedCard) return;
    setIsGeneratingCardAudio(true);
    setBannerError(null);
    try {
      const res = await previewCardMark({
        q: selectedCard.q,
        a: selectedCard.a,
        deck: selectedCard.deck || targetDeck,
        tags: selectedCard.tags,
        synthesizeAudio: true,
      });
      if (res.cards && res.cards[0]) {
        const item = res.cards[0];
        setManagedMeta((prev) => ({
          ...prev,
          [selectedCard.index]: {
            ...(prev[selectedCard.index] || { status: 'idle' }),
            audioAssets: item.audioAssets,
            imageAssets: item.imageAssets,
          },
        }));
        const errors = Object.values(item.audioAssets || {})
          .map((a) => a.error)
          .filter(Boolean);
        if (errors.length > 0) {
          setBannerError(errors.join(' | '));
        } else {
          setBannerMessage(
            `Generated ${Object.keys(item.audioAssets || {}).length} Piper audio clip(s) for Card #${selectedCard.index + 1}.`
          );
        }
      } else {
        setBannerError(res.error || 'Audio synthesis failed');
      }
    } catch (err: any) {
      setBannerError(err?.message || 'Audio synthesis failed');
    } finally {
      setIsGeneratingCardAudio(false);
    }
  };

  const handleSaveSelectedCardToAnki = async () => {
    if (!selectedCard) return;
    setIsSavingSingle(true);
    setBannerError(null);
    setBannerMessage(null);
    try {
      const existingNoteId = selectedMeta?.noteId;
      if (existingNoteId) {
        const upd = await updateCardMarkNote({
          noteId: existingNoteId,
          q: selectedCard.q,
          a: selectedCard.a,
          deck: selectedCard.deck || targetDeck,
          tags: selectedCard.tags,
          url: settings.anki?.url,
        });
        if (upd.success) {
          setManagedMeta((prev) => ({
            ...prev,
            [selectedCard.index]: {
              status: 'created',
              noteId: existingNoteId,
              audioAssets: upd.audioAssets,
              imageAssets: upd.imageAssets,
            },
          }));
          setBannerMessage(`Updated Anki note #${existingNoteId}.`);
        } else {
          setBannerError(upd.error || 'Failed to update note in Anki');
        }
      } else {
        const imp = await importCardMarkBatch({
          cards: [
            {
              q: selectedCard.q,
              a: selectedCard.a,
              tags: selectedCard.tags,
              deck: selectedCard.deck || targetDeck,
            },
          ],
          deck: selectedCard.deck || targetDeck,
          skipDuplicates: false,
          url: settings.anki?.url,
        });
        const first = imp.results?.[0];
        if (first && first.status === 'created') {
          setManagedMeta((prev) => ({
            ...prev,
            [selectedCard.index]: {
              status: 'created',
              noteId: first.noteId,
              audioAssets: first.audioAssets,
              imageAssets: first.imageAssets,
            },
          }));
          setBannerMessage(`Created Card #${selectedCard.index + 1} in Anki (Note #${first.noteId}).`);
        } else {
          const errMsg = first?.error || imp.error || 'Failed to create card in Anki';
          setManagedMeta((prev) => ({
            ...prev,
            [selectedCard.index]: {
              ...(prev[selectedCard.index] || { status: 'error' }),
              status: 'error',
              error: errMsg,
            },
          }));
          setBannerError(errMsg);
        }
      }
    } catch (err: any) {
      setBannerError(err?.message || 'Anki save failed');
    } finally {
      setIsSavingSingle(false);
    }
  };

  const applyFormatting = (prefix: string, suffix: string) => {
    if (!selectedCard) return;
    const ref = activeField === 'q' ? qTextareaRef.current : aTextareaRef.current;
    const currentText = activeField === 'q' ? selectedCard.q : selectedCard.a;
    if (ref) {
      const start = ref.selectionStart ?? currentText.length;
      const end = ref.selectionEnd ?? currentText.length;
      const selected = currentText.slice(start, end) || 'text';
      const nextText = currentText.slice(0, start) + prefix + selected + suffix + currentText.slice(end);
      handleEditorChange({ [activeField]: nextText });
    } else {
      handleEditorChange({ [activeField]: `${currentText}${prefix}text${suffix}` });
    }
  };

  const insertSnippet = (snippet: string, field: 'q' | 'a' = activeField) => {
    if (!selectedCard) return;
    const currentText = field === 'q' ? selectedCard.q : selectedCard.a;
    const sep = currentText.trim().length > 0 && !currentText.endsWith('\n') ? '\n' : '';
    handleEditorChange({ [field]: `${currentText}${sep}${snippet}` });
  };

  const handlePlayAudioAsset = (key: string, dataUri?: string) => {
    if (!dataUri) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    const audio = new Audio(dataUri);
    audioRef.current = audio;
    setPlayingAudioKey(key);
    audio.play().catch(() => setPlayingAudioKey(null));
    audio.onended = () => setPlayingAudioKey(null);
    audio.onerror = () => setPlayingAudioKey(null);
  };

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-3.5rem)] w-full">
      {/* Left Sidebar: Minimalist JSON & Card List */}
      <div
        className={`w-full md:w-1/4 md:min-w-[270px] md:max-w-[330px] border-b md:border-b-0 md:border-r p-4 flex flex-col gap-3 shrink-0 ${
          isDark ? 'border-zinc-800 bg-zinc-950/30' : 'border-slate-200 bg-slate-50/50'
        }`}
      >
          {/* Header + Actions */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <FileJson className="w-4 h-4 text-blue-500" />
              <h2 className="text-sm font-bold">{t('create.title', 'Create Cards (CardMark JSON)')}</h2>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setShowSyntaxHelp((v) => !v)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 cursor-pointer ${
                  showSyntaxHelp
                    ? 'border-blue-500/40 bg-blue-500/15 text-blue-400'
                    : isDark
                    ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Syntax</span>
              </button>

              <button
                type="button"
                onClick={() => jsonFileInputRef.current?.click()}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Load .json</span>
              </button>
              <input
                ref={jsonFileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleLoadJsonFile}
              />

              <button
                type="button"
                onClick={() => mediaFileInputRef.current?.click()}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Attach Media</span>
              </button>
              <input
                ref={mediaFileInputRef}
                type="file"
                multiple
                accept="image/*,audio/*"
                className="hidden"
                onChange={handleAttachMediaFiles}
              />

              <button
                type="button"
                onClick={() => {
                  setRawJson(SAMPLE_CARDMARK_JSON);
                  setTargetDeck('English::Vocabulary');
                  setManagedMeta({});
                  setSelectedIndex(0);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Sample</span>
              </button>
            </div>
          </div>

          {showSyntaxHelp && (
            <div
              className={`rounded-lg border p-2.5 text-[11px] space-y-1 leading-relaxed ${
                isDark
                  ? 'bg-zinc-950 border-zinc-800 text-zinc-300'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5 text-blue-400">
                <BookOpen className="w-3.5 h-3.5" />
                <span>CardMark Quick Reference</span>
              </div>
              <div className="font-mono text-[10.5px] space-y-0.5">
                <div># H1 / ## H2 / ### H3 • **word** • *italic* • `code`</div>
                <div>&gt; Example sentence • &gt;&gt;&gt; Highlight note • - List • 1. Numbered</div>
                <div>![Caption](image.png or /local/path.png) • @[existing.mp3]</div>
                <div>[[say voice=en_US-lessac-medium lang=en-US speed=0.8]]text[[/say]]</div>
                <div>{'{{answer}}'} • {'{{opt1|opt2}}'} • {'{{1:ordered}}'} • | col | + |---|</div>
              </div>
            </div>
          )}

          {/* Target Deck */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold shrink-0 opacity-80">Deck:</label>
            <input
              type="text"
              list="cm-create-decks"
              value={targetDeck}
              onChange={(e) => handleDeckChange(e.target.value)}
              placeholder="English::Vocabulary"
              className={`flex-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                isDark
                  ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
            {availableDecks.length > 0 && (
              <datalist id="cm-create-decks">
                {availableDecks.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            )}
          </div>

          {/* JSON Input */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold opacity-75">CardMark JSON Input</span>
              <span className="font-mono opacity-60">
                {parsedBatch.cards.length} card(s) • {parsedBatch.allSayDirectives.length} voice(s)
              </span>
            </div>
            <textarea
              dir="ltr"
              rows={11}
              spellCheck={false}
              value={rawJson}
              onChange={(e) => handleRawJsonChange(e.target.value)}
              className={`w-full rounded-lg border p-2.5 text-[11.5px] font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                !parsedBatch.valid
                  ? 'border-rose-500/60'
                  : isDark
                  ? 'border-zinc-800 bg-zinc-950 text-zinc-100'
                  : 'border-slate-200 bg-slate-50 text-slate-900'
              }`}
            />
          </div>

          {/* JSON Errors */}
          {!parsedBatch.valid && parsedBatch.errors.length > 0 && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-[11px] text-rose-400 space-y-0.5 max-h-24 overflow-y-auto">
              {parsedBatch.errors.map((err, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{err.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Batch Action Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="rounded border-zinc-600"
              />
              <span>Skip duplicates</span>
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isPreviewing || !parsedBatch.valid}
                onClick={handlePreviewAll}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                    : 'border-slate-200 bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                {isPreviewing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                <span>Preview All</span>
              </button>

              <button
                type="button"
                disabled={isImporting || !parsedBatch.valid}
                onClick={handleImportAll}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
              >
                {isImporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>Create in Anki ({parsedBatch.cards.length})</span>
              </button>
            </div>
          </div>

          {/* Card List */}
          <div className="flex-1 min-h-[160px] flex flex-col gap-1.5 overflow-hidden">
            <div className="flex items-center justify-between pt-1 border-t border-zinc-800/40">
              <span className="text-xs font-bold opacity-80">Cards in Batch</span>
              <button
                type="button"
                onClick={handleAddCard}
                className="text-xs font-medium text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Card</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
              {parsedBatch.cards.map((card, idx) => {
                const isSelected = idx === selectedIndex;
                const meta = managedMeta[card.index];
                const title = extractCardTitleFromCardMark(card.q);
                const blanksCount = card.qDoc.blanks.length + card.aDoc.blanks.length;
                const mediaCount = card.images.length + card.existingAudios.length;

                return (
                  <button
                    key={`${card.index}_${card.cardKey}`}
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`w-full text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? isDark
                          ? 'bg-blue-950/35 border-blue-500/60 text-white'
                          : 'bg-blue-50 border-blue-400 text-slate-900'
                        : isDark
                        ? 'bg-zinc-950/60 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono opacity-60 shrink-0">#{idx + 1}</span>
                        <span className="text-xs font-semibold truncate">{title}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] opacity-65 mt-0.5 font-mono">
                        {card.sayDirectives.length > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-blue-400">
                            <Volume2 className="w-2.5 h-2.5" />
                            {card.sayDirectives.length}
                          </span>
                        )}
                        {blanksCount > 0 && <span>{blanksCount} blank</span>}
                        {mediaCount > 0 && <span>{mediaCount} media</span>}
                        {card.tags.length > 0 && <span>#{card.tags[0]}</span>}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {meta?.status === 'created' && (
                        <span className="text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {meta.noteId ? `#${meta.noteId}` : 'OK'}
                        </span>
                      )}
                      {meta?.status === 'duplicate' && (
                        <span className="text-[10px] font-semibold text-amber-400 flex items-center gap-1">
                          <CopyCheck className="w-3.5 h-3.5" />
                          Dup
                        </span>
                      )}
                      {meta?.status === 'error' && (
                        <span
                          title={meta.error}
                          className="text-[10px] font-semibold text-rose-400 flex items-center gap-1"
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          Err
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Main Area: Minimalist Unified Inline-Editable Preview */}
        <div className="w-full md:w-3/4 flex-1 min-w-0 p-4 sm:p-6 flex flex-col gap-4">
          {selectedCard ? (
            <>
              {/* Top Bar: Deck, Tags, Navigation, Anki Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Deck</span>
                    <select
                      value={selectedCard.deck || targetDeck}
                      onChange={(e) => handleEditorChange({ deck: e.target.value })}
                      className={`text-xs px-2.5 py-1.5 rounded-md border outline-none cursor-pointer ${
                        isDark
                          ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                          : 'bg-white border-slate-300 text-slate-800'
                      }`}
                    >
                      {!availableDecks.includes(selectedCard.deck || targetDeck) && (
                        <option value={selectedCard.deck || targetDeck}>{selectedCard.deck || targetDeck}</option>
                      )}
                      {availableDecks.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={`h-4 w-px ${isDark ? 'bg-zinc-800' : 'bg-slate-200'}`} />

                  {/* Tags */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Tags</span>
                    {selectedCard.tags.map((tag) => (
                      <span
                        key={tag}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${
                          isDark
                            ? 'bg-zinc-900 border-zinc-700 text-zinc-300'
                            : 'bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() =>
                            handleEditorChange({
                              tags: selectedCard.tags.filter((tItem) => tItem !== tag),
                            })
                          }
                          className="opacity-60 hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                    {showTagInput ? (
                      <input
                        type="text"
                        autoFocus
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newTagInput.trim()) {
                            e.preventDefault();
                            const nextTag = newTagInput.trim();
                            if (!selectedCard.tags.includes(nextTag)) {
                              handleEditorChange({ tags: [...selectedCard.tags, nextTag] });
                            }
                            setNewTagInput('');
                            setShowTagInput(false);
                          } else if (e.key === 'Escape') {
                            setShowTagInput(false);
                            setNewTagInput('');
                          }
                        }}
                        onBlur={() => {
                          setShowTagInput(false);
                          setNewTagInput('');
                        }}
                        placeholder="tag..."
                        className={`w-20 text-[11px] px-1.5 py-0.5 rounded border outline-none ${
                          isDark
                            ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                            : 'bg-white border-slate-300 text-slate-800'
                        }`}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowTagInput(true)}
                        className={`w-5 h-5 rounded border flex items-center justify-center cursor-pointer ${
                          isDark
                            ? 'border-zinc-700 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                            : 'border-slate-300 text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                        }`}
                        title="Add tag"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Right: Prev/Next + Show in Anki + Save to Anki */}
                <div className="flex flex-wrap items-center gap-2">
                  {parsedBatch.cards.length > 1 && (
                    <div
                      className={`inline-flex items-center rounded-md border text-xs ${
                        isDark ? 'border-zinc-700 bg-zinc-900 text-zinc-300' : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={selectedIndex <= 0}
                        onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                        className="px-2 py-1.5 disabled:opacity-40 hover:bg-zinc-800/40 cursor-pointer"
                        title="Previous Card"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2 py-1 text-[11px] font-mono border-x border-inherit">
                        {selectedIndex + 1} / {parsedBatch.cards.length}
                      </span>
                      <button
                        type="button"
                        disabled={selectedIndex >= parsedBatch.cards.length - 1}
                        onClick={() => setSelectedIndex((i) => Math.min(parsedBatch.cards.length - 1, i + 1))}
                        className="px-2 py-1.5 disabled:opacity-40 hover:bg-zinc-800/40 cursor-pointer"
                        title="Next Card"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {selectedMeta?.noteId && (
                    <button
                      type="button"
                      onClick={() => openInAnki({ noteId: selectedMeta.noteId!, url: settings.anki?.url })}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                        isDark
                          ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Show Card in Anki</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveSelectedCardToAnki}
                    disabled={isSavingSingle}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      isDark
                        ? 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-100'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
                    }`}
                  >
                    {isSavingSingle ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save to Anki</span>
                  </button>
                </div>
              </div>

              {/* Second Toolbar: Formatting & Refresh Audio */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 pb-3 border-b ${
                  isDark ? 'border-zinc-800' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                      isDark ? 'bg-blue-600 text-white' : 'bg-blue-600 text-white'
                    }`}
                  >
                    {activeField === 'q' ? 'Question' : 'Answer'}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-md text-xs border ${
                      isDark ? 'border-zinc-700 text-zinc-400' : 'border-slate-300 text-slate-600'
                    }`}
                  >
                    CardMark
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className={`inline-flex items-center rounded-md border px-1 py-0.5 gap-0.5 ${
                      isDark ? 'border-zinc-700 bg-zinc-900/60' : 'border-slate-300 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => applyFormatting('**', '**')}
                      className={`p-1 rounded hover:bg-zinc-800/50 cursor-pointer ${
                        isDark ? 'text-zinc-300' : 'text-slate-700'
                      }`}
                      title="Bold"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormatting('*', '*')}
                      className={`p-1 rounded hover:bg-zinc-800/50 cursor-pointer ${
                        isDark ? 'text-zinc-300' : 'text-slate-700'
                      }`}
                      title="Italic"
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyFormatting('<u>', '</u>')}
                      className={`p-1 rounded hover:bg-zinc-800/50 cursor-pointer ${
                        isDark ? 'text-zinc-300' : 'text-slate-700'
                      }`}
                      title="Underline"
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleGenerateSelectedAudio}
                    disabled={isGeneratingCardAudio}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isGeneratingCardAudio ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Refresh Audio</span>
                  </button>
                </div>
              </div>

              {(bannerMessage || bannerError || selectedMeta?.error) && (
                <div
                  className={`max-w-2xl mx-auto w-full px-3 py-2 rounded-md text-xs border ${
                    bannerError || selectedMeta?.error
                      ? isDark
                        ? 'bg-rose-950/30 border-rose-800/60 text-rose-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                      : isDark
                      ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  {bannerError || selectedMeta?.error || bannerMessage}
                </div>
              )}

              {/* Centered Minimalist Inline-Editable Card */}
              <div
                className={`max-w-2xl mx-auto w-full rounded-lg border overflow-hidden ${
                  isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-white border-slate-200'
                }`}
              >
                {/* Question (Front) */}
                <div className="p-5 sm:p-6">
                  <textarea
                    ref={qTextareaRef}
                    value={selectedCard.q}
                    onFocus={() => setActiveField('q')}
                    onChange={(e) => handleEditorChange({ q: e.target.value })}
                    rows={Math.max(2, selectedCard.q.split('\n').length)}
                    placeholder="Question / Front..."
                    className={`w-full bg-transparent outline-none resize-none text-lg sm:text-xl font-semibold leading-snug ${
                      isDark ? 'text-zinc-100 placeholder:text-zinc-600' : 'text-slate-900 placeholder:text-slate-400'
                    }`}
                  />
                </div>

                {/* Answer (Back) */}
                <div className={`p-5 sm:p-6 border-t ${isDark ? 'border-zinc-800' : 'border-slate-200'}`}>
                  <textarea
                    ref={aTextareaRef}
                    value={selectedCard.a}
                    onFocus={() => setActiveField('a')}
                    onChange={(e) => handleEditorChange({ a: e.target.value })}
                    rows={Math.max(4, selectedCard.a.split('\n').length)}
                    placeholder="Answer / Back..."
                    className={`w-full bg-transparent outline-none resize-none text-sm leading-relaxed ${
                      isDark ? 'text-zinc-300 placeholder:text-zinc-600' : 'text-slate-700 placeholder:text-slate-400'
                    }`}
                  />

                  {/* Inline Audio Pills (smaller icon on mobile) */}
                  {selectedCard.sayDirectives.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-inherit flex flex-wrap gap-1.5">
                      {selectedCard.sayDirectives.map((dir, i) => {
                        const assetKey = `${dir.text}__${dir.lang || ''}`;
                        const asset = selectedMeta?.audioAssets?.[assetKey];
                        const isPlaying = playingAudioKey === assetKey;
                        return (
                          <button
                            key={`${assetKey}-${i}`}
                            type="button"
                            disabled={!asset?.dataUri}
                            onClick={() => handlePlayAudioAsset(assetKey, asset?.dataUri)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded text-[10px] sm:text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              asset?.dataUri
                                ? isDark
                                  ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                                  : 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                                : isDark
                                ? 'bg-zinc-800/70 border-zinc-700 text-zinc-400'
                                : 'bg-slate-100 border-slate-200 text-slate-500'
                            }`}
                          >
                            {isPlaying ? (
                              <Loader2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 animate-spin" />
                            ) : (
                              <Volume2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                            )}
                            <span className="truncate max-w-[140px]">{dir.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline Image Previews */}
                  {Object.keys({ ...uploadedImages, ...(selectedMeta?.imageAssets || {}) }).length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {Object.values({ ...uploadedImages, ...(selectedMeta?.imageAssets || {}) }).map((img) => (
                        <img
                          key={img.fileName}
                          src={img.dataUri}
                          alt={img.fileName}
                          className="h-16 w-auto rounded border border-zinc-700/50 object-cover"
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Quick Add Bar (matching "+ Add Custom Box to Back") */}
              <div className="max-w-2xl mx-auto w-full flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => insertSnippet('{{say:text}}', 'a')}
                  className={`flex-1 py-2 px-3 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Say Audio</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('{{blank:answer}}', 'q')}
                  className={`flex-1 py-2 px-3 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Blank</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n---\nNote: ', 'a')}
                  className={`flex-1 py-2 px-3 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Box to Back</span>
                </button>
              </div>
            </>
          ) : (
            <div
              className={`flex-1 rounded-lg border flex flex-col items-center justify-center p-8 text-center gap-3 ${
                isDark ? 'bg-zinc-900/40 border-zinc-800 text-zinc-400' : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <FileJson className="w-10 h-10 opacity-40" />
              <div className="text-sm font-semibold">No valid CardMark card selected</div>
              <p className="text-xs max-w-md opacity-80">
                Paste valid CardMark JSON on the left or click Sample to start editing visually.
              </p>
            </div>
          )}
        </div>
    </div>
  );
};
