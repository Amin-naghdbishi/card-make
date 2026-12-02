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
  Strikethrough,
  Code2,
  X,
  Trash2,
  Check,
  Heading as HeadingIcon,
  Type,
  MessageSquareQuote,
  Quote,
  List as ListIcon,
  Table as TableIcon,
  Minus,
} from 'lucide-react';
import { AppSettings, AppTheme } from '../types';
import {
  CardMarkBlock,
  CardMarkInline,
  CardMarkManagedCard,
  CardMarkResolvedAudioAsset,
  CardMarkResolvedImageAsset,
  SAMPLE_CARDMARK_JSON,
  blocksToCardMark,
  extractCardTitleFromCardMark,
  inlineToCardMark,
  parseCardMarkDocument,
  sanitizeAudioFileName,
  serializeCardMarkBatchJson,
  validateAndParseCardMarkJson,
} from '../cardmark';
import {
  getAnkiDecks,
  importCardMarkBatch,
  openInAnki,
  previewCardMark,
  synthesizeCardMarkTts,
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
  const [uploadedAudios, setUploadedAudios] = useState<Record<string, CardMarkResolvedAudioAsset>>({});
  const [isImporting, setIsImporting] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSavingSingle, setIsSavingSingle] = useState(false);
  const [isGeneratingCardAudio, setIsGeneratingCardAudio] = useState(false);
  const [showSyntaxHelp, setShowSyntaxHelp] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const insertImageInputRef = useRef<HTMLInputElement>(null);
  const inlineTextareaRef = useRef<HTMLTextAreaElement>(null);
  const qRawTextareaRef = useRef<HTMLTextAreaElement>(null);
  const aRawTextareaRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [activeField, setActiveField] = useState<'q' | 'a'>('a');
  const [sideView, setSideView] = useState<'both' | 'q' | 'a'>('both');
  const [rawEditMode, setRawEditMode] = useState<boolean>(false);
  const [editingBlock, setEditingBlock] = useState<{
    side: 'q' | 'a';
    blockIndex: number;
    blockType: CardMarkBlock['type'];
    headingLevel?: 1 | 2 | 3;
    ordered?: boolean;
  } | null>(null);
  const [editingBlockText, setEditingBlockText] = useState<string>('');
  const [editingImageMeta, setEditingImageMeta] = useState<{ alt: string; src: string }>({ alt: '', src: '' });
  const [showTagInput, setShowTagInput] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [playingAudioKey, setPlayingAudioKey] = useState<string | null>(null);
  const [synthesizingPlayKey, setSynthesizingPlayKey] = useState<string | null>(null);
  const [regeneratingAudioKeys, setRegeneratingAudioKeys] = useState<Record<string, boolean>>({});
  const [audioErrors, setAudioErrors] = useState<Record<string, string>>({});
  const [blankInputs, setBlankInputs] = useState<Record<string, string>>({});
  const [blankResults, setBlankResults] = useState<Record<string, 'correct' | 'incorrect' | null>>({});
  const [blankMessage, setBlankMessage] = useState<{ q?: string; a?: string }>({});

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

  useEffect(() => {
    setEditingBlock(null);
    setEditingBlockText('');
    setBlankInputs({});
    setBlankResults({});
    setBlankMessage({});
    setAudioErrors({});
  }, [selectedIndex]);

  const qDoc = useMemo(
    () => (selectedCard ? parseCardMarkDocument(selectedCard.q, { cardIndex: selectedCard.index, field: 'q' }) : null),
    [selectedCard]
  );
  const aDoc = useMemo(
    () => (selectedCard ? parseCardMarkDocument(selectedCard.a, { cardIndex: selectedCard.index, field: 'a' }) : null),
    [selectedCard]
  );

  const mergedImageAssets = useMemo(
    () => ({
      ...uploadedImages,
      ...(selectedMeta?.imageAssets || {}),
    }),
    [uploadedImages, selectedMeta?.imageAssets]
  );

  const mergedAudioAssets = useMemo(
    () => ({
      ...uploadedAudios,
      ...(selectedMeta?.audioAssets || {}),
    }),
    [uploadedAudios, selectedMeta?.audioAssets]
  );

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
        const nextAuds: Record<string, CardMarkResolvedAudioAsset> = { ...uploadedAudios };
        for (let idx = 0; idx < res.uploaded.length; idx++) {
          const item = res.uploaded[idx];
          const srcEncoded = encoded[idx];
          if (item.mimeType.startsWith('image/')) {
            nextImgs[item.name] = {
              src: item.name,
              fileName: item.name,
              dataUri: item.dataUri,
              mimeType: item.mimeType,
            };
          } else if (item.mimeType.startsWith('audio/') && srcEncoded) {
            nextAuds[item.name] = {
              fileName: item.name,
              base64: srcEncoded.base64,
              mimeType: item.mimeType,
            };
          }
        }
        setUploadedImages(nextImgs);
        setUploadedAudios(nextAuds);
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

  const targetSideForInsert: 'q' | 'a' = sideView === 'q' ? 'q' : sideView === 'a' ? 'a' : activeField;

  const updateCardField = (side: 'q' | 'a', nextVal: string) => {
    if (!selectedCard) return;
    handleEditorChange({
      q: side === 'q' ? nextVal : selectedCard.q,
      a: side === 'a' ? nextVal : selectedCard.a,
      deck: selectedCard.deck || targetDeck,
      tags: selectedCard.tags,
    });
  };

  const getEditableTextForBlock = (block: CardMarkBlock): string => {
    switch (block.type) {
      case 'heading':
      case 'paragraph':
      case 'example':
      case 'quote':
        return inlineToCardMark(block.inlines);
      case 'list':
        return block.items
          .map((item, idx) => `${block.ordered ? `${idx + 1}.` : '-'} ${inlineToCardMark(item)}`)
          .join('\n');
      case 'table': {
        const headerRow = `| ${block.headers.map((h) => inlineToCardMark(h)).join(' | ')} |`;
        const sepRow = `| ${block.headers.map(() => '---').join(' | ')} |`;
        const dataRows = block.rows.map(
          (r) => `| ${r.map((c) => inlineToCardMark(c)).join(' | ')} |`
        );
        return [headerRow, sepRow, ...dataRows].join('\n');
      }
      default:
        return '';
    }
  };

  const startEditingBlock = (side: 'q' | 'a', blockIndex: number, block: CardMarkBlock) => {
    setActiveField(side);
    if (block.type === 'divider') return;
    if (block.type === 'image') {
      setEditingBlock({ side, blockIndex, blockType: 'image' });
      setEditingImageMeta({ alt: block.alt, src: block.src });
      return;
    }
    setEditingBlock({
      side,
      blockIndex,
      blockType: block.type,
      headingLevel: block.type === 'heading' ? block.level : undefined,
      ordered: block.type === 'list' ? block.ordered : undefined,
    });
    setEditingBlockText(getEditableTextForBlock(block));
  };

  const handleInlineBlockTextChange = (nextRaw: string) => {
    setEditingBlockText(nextRaw);
    if (!selectedCard || !editingBlock) return;
    const doc = editingBlock.side === 'q' ? qDoc : aDoc;
    if (!doc) return;
    const blocks = [...doc.blocks];
    const target = blocks[editingBlock.blockIndex];
    if (!target) return;

    let updated: CardMarkBlock = target;
    if (target.type === 'heading') {
      const parsed = parseCardMarkDocument(nextRaw).blocks[0];
      updated = {
        ...target,
        level: editingBlock.headingLevel || target.level,
        inlines: parsed && 'inlines' in parsed ? parsed.inlines : [{ type: 'text', text: nextRaw }],
      };
    } else if (target.type === 'paragraph' || target.type === 'example' || target.type === 'quote') {
      const parsedDoc = parseCardMarkDocument(nextRaw.replace(/\n+/g, '\n'));
      const combinedInlines: CardMarkInline[] = [];
      parsedDoc.blocks.forEach((b, idx) => {
        if (idx > 0) combinedInlines.push({ type: 'text', text: '\n' });
        if ('inlines' in b) combinedInlines.push(...b.inlines);
      });
      updated = {
        ...target,
        inlines: combinedInlines.length > 0 ? combinedInlines : [{ type: 'text', text: nextRaw }],
      };
    } else if (target.type === 'list') {
      const lines = nextRaw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const isOrdered = lines.length > 0 && /^\d+\.\s*/.test(lines[0]);
      const items = lines.map((line) => {
        const cleaned = line.replace(/^(?:\d+\.|[-*])\s*/, '');
        const parsed = parseCardMarkDocument(cleaned).blocks[0];
        return parsed && 'inlines' in parsed ? parsed.inlines : [{ type: 'text' as const, text: cleaned }];
      });
      updated = {
        ...target,
        ordered: isOrdered,
        items: items.length > 0 ? items : [[{ type: 'text', text: '' }]],
      };
    } else if (target.type === 'table') {
      const parsed = parseCardMarkDocument(nextRaw).blocks.find((b) => b.type === 'table');
      if (parsed && parsed.type === 'table') {
        updated = { ...parsed, id: target.id };
      } else {
        return;
      }
    }

    blocks[editingBlock.blockIndex] = updated;
    updateCardField(editingBlock.side, blocksToCardMark(blocks));
  };

  const handleDeleteBlock = (side: 'q' | 'a', blockIndex: number) => {
    if (!selectedCard) return;
    const doc = side === 'q' ? qDoc : aDoc;
    if (!doc) return;
    const nextBlocks = doc.blocks.filter((_, i) => i !== blockIndex);
    setEditingBlock(null);
    updateCardField(side, blocksToCardMark(nextBlocks));
  };

  const getActiveTextEditor = (): {
    el: HTMLTextAreaElement;
    currentText: string;
    apply: (next: string) => void;
  } | null => {
    if (!selectedCard) return null;
    if (!rawEditMode && editingBlock && inlineTextareaRef.current) {
      return {
        el: inlineTextareaRef.current,
        currentText: editingBlockText,
        apply: handleInlineBlockTextChange,
      };
    }
    if (rawEditMode) {
      const side = activeField;
      const el = side === 'q' ? qRawTextareaRef.current : aRawTextareaRef.current;
      if (el) {
        return {
          el,
          currentText: side === 'q' ? selectedCard.q : selectedCard.a,
          apply: (next: string) => updateCardField(side, next),
        };
      }
    }
    return null;
  };

  const canFormatSelection = Boolean(
    selectedCard && (rawEditMode || (editingBlock && editingBlock.blockType !== 'image' && editingBlock.blockType !== 'divider'))
  );

  const applyFormatting = (prefix: string, suffix: string, fallbackText = 'text') => {
    const editor = getActiveTextEditor();
    if (!editor) return;
    const { el, currentText, apply } = editor;
    const start = el.selectionStart ?? currentText.length;
    const end = el.selectionEnd ?? currentText.length;
    const selected = currentText.slice(start, end) || fallbackText;
    const nextText = currentText.slice(0, start) + prefix + selected + suffix + currentText.slice(end);
    apply(nextText);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const handleInsertBlock = (
    kind: 'heading' | 'paragraph' | 'example' | 'quote' | 'list' | 'table' | 'divider' | 'say' | 'blank'
  ) => {
    if (!selectedCard) return;
    const editor = getActiveTextEditor();
    if (editor && (kind === 'say' || kind === 'blank')) {
      if (kind === 'say') {
        applyFormatting('[[say voice=en_US-lessac-medium lang=en-US speed=0.9]]', '[[/say]]', 'Speak this');
      } else {
        applyFormatting('{{', '}}', 'answer');
      }
      return;
    }

    const side = targetSideForInsert;
    const doc = side === 'q' ? qDoc : aDoc;
    const currentBlocks = doc ? [...doc.blocks] : [];
    const id = `blk_${side}_${Date.now()}`;
    let newBlock: CardMarkBlock;
    switch (kind) {
      case 'heading':
        newBlock = { id, type: 'heading', level: 2, inlines: [{ type: 'text', text: 'New Heading' }] };
        break;
      case 'example':
        newBlock = { id, type: 'example', inlines: [{ type: 'text', text: 'Example sentence here.' }] };
        break;
      case 'quote':
        newBlock = { id, type: 'quote', inlines: [{ type: 'text', text: 'Note or hint.' }] };
        break;
      case 'list':
        newBlock = {
          id,
          type: 'list',
          ordered: false,
          items: [[{ type: 'text', text: 'First item' }], [{ type: 'text', text: 'Second item' }]],
        };
        break;
      case 'table':
        newBlock = {
          id,
          type: 'table',
          headers: [[{ type: 'text', text: 'Column 1' }], [{ type: 'text', text: 'Column 2' }]],
          rows: [[[{ type: 'text', text: 'Value 1' }], [{ type: 'text', text: 'Value 2' }]]],
        };
        break;
      case 'divider':
        newBlock = { id, type: 'divider' };
        break;
      case 'say':
        newBlock = {
          id,
          type: 'paragraph',
          inlines: [
            {
              type: 'say',
              key: '',
              text: 'Speak this',
              voice: 'en_US-lessac-medium',
              lang: 'en-US',
              speed: 0.9,
            },
          ],
        };
        break;
      case 'blank':
        newBlock = {
          id,
          type: 'paragraph',
          inlines: [{ type: 'blank', index: 0, acceptedAnswers: ['answer'], raw: 'answer' }],
        };
        break;
      default:
        newBlock = { id, type: 'paragraph', inlines: [{ type: 'text', text: 'New text' }] };
        break;
    }

    const nextBlocks = [...currentBlocks, newBlock];
    updateCardField(side, blocksToCardMark(nextBlocks));
    if (!rawEditMode && kind !== 'divider') {
      const newIndex = nextBlocks.length - 1;
      setEditingBlock({
        side,
        blockIndex: newIndex,
        blockType: newBlock.type,
        headingLevel: newBlock.type === 'heading' ? newBlock.level : undefined,
        ordered: newBlock.type === 'list' ? newBlock.ordered : undefined,
      });
      setEditingBlockText(getEditableTextForBlock(newBlock));
    }
  };

  const handleInsertImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedCard) return;
    try {
      const encoded = await encodeFileBase64(file);
      const res = await uploadCardMarkMedia([encoded]);
      if (!res.success || !res.uploaded?.[0]) {
        setBannerError(res.error || 'Image upload failed');
        return;
      }
      const up = res.uploaded[0];
      setUploadedImages((prev) => ({
        ...prev,
        [up.name]: {
          src: up.name,
          fileName: up.name,
          dataUri: up.dataUri,
          mimeType: up.mimeType,
        },
      }));
      const alt = up.name.replace(/\.[^.]+$/, '');
      const editor = getActiveTextEditor();
      if (editor) {
        applyFormatting(`![${alt}](${up.name})`, '', '');
      } else {
        const side = targetSideForInsert;
        const doc = side === 'q' ? qDoc : aDoc;
        const nextBlocks: CardMarkBlock[] = [
          ...(doc?.blocks || []),
          { id: `blk_img_${Date.now()}`, type: 'image', alt, src: up.name },
        ];
        updateCardField(side, blocksToCardMark(nextBlocks));
      }
      setBannerMessage(`Inserted image "${up.name}".`);
      setBannerError(null);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to upload image');
    } finally {
      e.target.value = '';
    }
  };

  const playBase64Audio = useCallback((key: string, base64: string, mimeType = 'audio/wav') => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    const src = base64.startsWith('data:') ? base64 : `data:${mimeType};base64,${base64}`;
    const audio = new Audio(src);
    audioRef.current = audio;
    setPlayingAudioKey(key);
    audio.play().catch((err) => {
      setPlayingAudioKey(null);
      setAudioErrors((prev) => ({ ...prev, [key]: err?.message || 'Audio playback failed' }));
    });
    audio.onended = () => setPlayingAudioKey(null);
    audio.onerror = () => {
      setPlayingAudioKey(null);
      setAudioErrors((prev) => ({ ...prev, [key]: 'Audio playback error' }));
    };
  }, []);

  const cacheAudioForSelectedCard = (key: string, asset: CardMarkResolvedAudioAsset) => {
    if (!selectedCard) return;
    setManagedMeta((prev) => ({
      ...prev,
      [selectedCard.index]: {
        ...(prev[selectedCard.index] || { status: 'idle' }),
        audioAssets: {
          ...(prev[selectedCard.index]?.audioAssets || {}),
          [key]: asset,
        },
      },
    }));
  };

  const handlePlayOrSynthAudio = async (text: string, voice: string, speed: number, key: string) => {
    const existing = mergedAudioAssets[key];
    if (existing?.base64) {
      setAudioErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      playBase64Audio(key, existing.base64, existing.mimeType || 'audio/wav');
      return;
    }
    if (!text.trim()) {
      setAudioErrors((prev) => ({ ...prev, [key]: 'Empty speech text' }));
      return;
    }
    setSynthesizingPlayKey(key);
    setAudioErrors((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    try {
      const res = await synthesizeCardMarkTts({ text, voice, speed, key });
      if (res.success && res.audioBase64) {
        const asset: CardMarkResolvedAudioAsset = {
          fileName: res.fileName || `${key}.wav`,
          base64: res.audioBase64,
          mimeType: res.mimeType || 'audio/wav',
        };
        cacheAudioForSelectedCard(key, asset);
        playBase64Audio(key, res.audioBase64, asset.mimeType);
      } else {
        setAudioErrors((prev) => ({ ...prev, [key]: res.error || 'Synthesis failed' }));
      }
    } catch (err: any) {
      setAudioErrors((prev) => ({ ...prev, [key]: err?.message || 'Synthesis request failed' }));
    } finally {
      setSynthesizingPlayKey(null);
    }
  };

  const handleRegenerateSingleAudio = async (text: string, voice: string, speed: number, key: string) => {
    if (!text.trim()) {
      setAudioErrors((prev) => ({ ...prev, [key]: 'Empty speech text' }));
      return;
    }
    setRegeneratingAudioKeys((prev) => ({ ...prev, [key]: true }));
    setAudioErrors((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    try {
      const res = await synthesizeCardMarkTts({ text, voice, speed, key });
      if (res.success && res.audioBase64) {
        const asset: CardMarkResolvedAudioAsset = {
          fileName: res.fileName || `${key}.wav`,
          base64: res.audioBase64,
          mimeType: res.mimeType || 'audio/wav',
        };
        cacheAudioForSelectedCard(key, asset);
        setBannerMessage(`Regenerated audio for "${text.slice(0, 32)}${text.length > 32 ? '…' : ''}".`);
        setBannerError(null);
      } else {
        const msg = res.error || 'Regeneration failed';
        setAudioErrors((prev) => ({ ...prev, [key]: msg }));
        setBannerError(msg);
      }
    } catch (err: any) {
      const msg = err?.message || 'Regeneration request failed';
      setAudioErrors((prev) => ({ ...prev, [key]: msg }));
      setBannerError(msg);
    } finally {
      setRegeneratingAudioKeys((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  const handlePlayExistingAudioRef = (ref: string) => {
    const cleanName = sanitizeAudioFileName(ref);
    const asset = mergedAudioAssets[ref] || mergedAudioAssets[cleanName];
    const errKey = `ref:${ref}`;
    if (asset?.base64) {
      setAudioErrors((prev) => {
        const copy = { ...prev };
        delete copy[errKey];
        return copy;
      });
      playBase64Audio(errKey, asset.base64, asset.mimeType || 'audio/mpeg');
    } else {
      setAudioErrors((prev) => ({
        ...prev,
        [errKey]: `Audio file "${cleanName}" not attached yet`,
      }));
    }
  };

  const evaluateSideBlanks = (side: 'q' | 'a', revealOnly: boolean) => {
    const doc = side === 'q' ? qDoc : aDoc;
    if (!doc || doc.blanks.length === 0) return;
    let correctCount = 0;
    const nextInputs = { ...blankInputs };
    const nextResults = { ...blankResults };
    const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

    for (const blank of doc.blanks) {
      const bKey = `${side}_${blank.index}`;
      if (revealOnly) {
        nextInputs[bKey] = blank.acceptedAnswers[0] || '';
        nextResults[bKey] = 'correct';
        correctCount++;
      } else {
        const userVal = normalize(blankInputs[bKey] || '');
        const isOk = blank.acceptedAnswers.some((ans) => normalize(ans) === userVal);
        nextResults[bKey] = isOk ? 'correct' : 'incorrect';
        if (isOk) correctCount++;
      }
    }

    setBlankInputs(nextInputs);
    setBlankResults(nextResults);
    setBlankMessage((prev) => ({
      ...prev,
      [side]: revealOnly
        ? 'Answers revealed.'
        : `${correctCount}/${doc.blanks.length} correct`,
    }));
  };

  const renderInlineNodes = (inlines: CardMarkInline[], side: 'q' | 'a', keyPrefix: string): React.ReactNode => {
    return inlines.map((node, idx) => {
      const k = `${keyPrefix}_${idx}`;
      switch (node.type) {
        case 'text': {
          const parts = node.text.split('\n');
          return (
            <React.Fragment key={k}>
              {parts.map((part, pIdx) => (
                <React.Fragment key={`${k}_p${pIdx}`}>
                  {pIdx > 0 && <br />}
                  {part}
                </React.Fragment>
              ))}
            </React.Fragment>
          );
        }
        case 'bold':
          return (
            <strong key={k} className={isDark ? 'font-bold text-white' : 'font-bold text-slate-950'}>
              {renderInlineNodes(node.children, side, k)}
            </strong>
          );
        case 'italic':
          return (
            <em key={k} className={isDark ? 'italic text-zinc-200' : 'italic text-slate-700'}>
              {renderInlineNodes(node.children, side, k)}
            </em>
          );
        case 'strike':
          return (
            <del key={k} className="line-through opacity-65">
              {renderInlineNodes(node.children, side, k)}
            </del>
          );
        case 'code':
          return (
            <code
              key={k}
              dir="ltr"
              className={`font-mono text-[0.88em] px-1.5 py-0.5 rounded border mx-0.5 ${
                isDark
                  ? 'bg-zinc-950 border-zinc-700 text-zinc-200'
                  : 'bg-slate-100 border-slate-200 text-slate-800'
              }`}
            >
              {node.text}
            </code>
          );
        case 'say': {
          const asset = mergedAudioAssets[node.key];
          const hasAudio = Boolean(asset?.base64);
          const isPlaying = playingAudioKey === node.key;
          const isSynthPlay = synthesizingPlayKey === node.key;
          const isRegen = Boolean(regeneratingAudioKeys[node.key]);
          const errMsg = audioErrors[node.key] || asset?.error;

          return (
            <span
              key={k}
              onClick={(e) => e.stopPropagation()}
              className={`inline-flex flex-wrap items-center gap-1.5 px-1.5 py-0.5 rounded-md border align-baseline mx-0.5 ${
                isDark
                  ? 'bg-blue-500/10 border-blue-500/25 text-zinc-100'
                  : 'bg-blue-50/80 border-blue-200 text-slate-900'
              }`}
            >
              <span>{node.text}</span>
              <span className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => handlePlayOrSynthAudio(node.text, node.voice, node.speed, node.key)}
                  disabled={isSynthPlay || isRegen}
                  title={
                    hasAudio
                      ? `Play audio (${node.voice} • ${node.speed}x)`
                      : `Generate & play audio (${node.voice} • ${node.speed}x)`
                  }
                  className={`inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer disabled:opacity-50 ${
                    isPlaying
                      ? 'bg-blue-600 text-white'
                      : hasAudio
                      ? isDark
                        ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35'
                        : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                      : isDark
                      ? 'bg-blue-500/20 text-blue-300 hover:bg-blue-500/35'
                      : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                  }`}
                >
                  {isSynthPlay ? (
                    <Loader2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 animate-spin" />
                  ) : (
                    <Volume2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleRegenerateSingleAudio(node.text, node.voice, node.speed, node.key)}
                  disabled={isRegen || isSynthPlay}
                  title="Regenerate this audio segment"
                  className={`inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer disabled:opacity-50 ${
                    isDark
                      ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
                  }`}
                >
                  <RefreshCw className={`w-2.5 h-2.5 sm:w-3 sm:h-3 ${isRegen ? 'animate-spin text-blue-400' : ''}`} />
                </button>
              </span>
              {errMsg && (
                <span
                  title={errMsg}
                  className="inline-flex items-center gap-0.5 text-[10px] text-rose-400 font-medium"
                >
                  <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                  <span className="max-w-[140px] truncate">{errMsg}</span>
                </span>
              )}
            </span>
          );
        }
        case 'audio': {
          const cleanName = sanitizeAudioFileName(node.ref);
          const asset = mergedAudioAssets[node.ref] || mergedAudioAssets[cleanName];
          const errKey = `ref:${node.ref}`;
          const errMsg = audioErrors[errKey];
          const isPlaying = playingAudioKey === errKey;
          return (
            <span
              key={k}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 align-middle mx-0.5"
            >
              <button
                type="button"
                onClick={() => handlePlayExistingAudioRef(node.ref)}
                title={asset?.base64 ? `Play ${cleanName}` : `Audio "${cleanName}" not attached`}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-medium border cursor-pointer ${
                  isPlaying
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : asset?.base64
                    ? isDark
                      ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
                      : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                    : isDark
                    ? 'bg-zinc-900 border-zinc-800 text-zinc-500'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <Volume2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                <span>{cleanName}</span>
              </button>
              {errMsg && (
                <span className="text-[10px] text-rose-400" title={errMsg}>
                  <AlertCircle className="w-2.5 h-2.5 inline" />
                </span>
              )}
            </span>
          );
        }
        case 'blank': {
          const bKey = `${side}_${node.index}`;
          const status = blankResults[bKey];
          return (
            <span
              key={k}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 align-middle mx-1"
            >
              {typeof node.order === 'number' && (
                <span
                  className={`text-[10px] font-bold px-1 py-0.5 rounded border ${
                    isDark
                      ? 'bg-blue-500/15 border-blue-500/30 text-blue-300'
                      : 'bg-blue-50 border-blue-200 text-blue-700'
                  }`}
                >
                  {node.order}
                </span>
              )}
              <input
                type="text"
                dir="auto"
                value={blankInputs[bKey] ?? ''}
                onChange={(e) => {
                  const v = e.target.value;
                  setBlankInputs((prev) => ({ ...prev, [bKey]: v }));
                  if (blankResults[bKey]) {
                    setBlankResults((prev) => ({ ...prev, [bKey]: null }));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    evaluateSideBlanks(side, false);
                  }
                }}
                placeholder={node.order ? `#${node.order}` : '...'}
                className={`w-28 sm:w-32 px-2 py-0.5 text-xs sm:text-sm font-medium rounded border outline-none text-center transition-colors ${
                  status === 'correct'
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : status === 'incorrect'
                    ? 'border-rose-500 bg-rose-500/15 text-rose-300'
                    : isDark
                    ? 'border-zinc-600 bg-zinc-950 text-zinc-100 focus:border-blue-500'
                    : 'border-slate-300 bg-slate-50 text-slate-900 focus:border-blue-500'
                }`}
              />
              {status === 'incorrect' && (
                <span className="text-[11px] font-semibold text-emerald-400">
                  {node.acceptedAnswers.join(' / ')}
                </span>
              )}
            </span>
          );
        }
        case 'image': {
          const resolved = mergedImageAssets[node.src];
          const isHttp = /^https?:\/\//i.test(node.src);
          const imgSrc = resolved?.dataUri || (isHttp ? node.src : '');
          if (imgSrc) {
            return (
              <img
                key={k}
                src={imgSrc}
                alt={node.alt}
                className="inline-block max-h-24 rounded border border-zinc-700/40 object-contain mx-1 align-middle"
              />
            );
          }
          return (
            <span
              key={k}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-dashed text-[11px] mx-1 ${
                isDark ? 'border-zinc-700 text-zinc-400' : 'border-slate-300 text-slate-500'
              }`}
            >
              <ImageIcon className="w-3 h-3" />
              <span>{node.alt || node.src}</span>
            </span>
          );
        }
        default:
          return null;
      }
    });
  };

  const renderCardSide = (side: 'q' | 'a', doc: ReturnType<typeof parseCardMarkDocument> | null) => {
    const blocks = doc?.blocks || [];
    const blanks = doc?.blanks || [];
    const sideLabel = side === 'q' ? 'Question' : 'Answer';

    return (
      <div className="space-y-3">
        {blocks.length === 0 ? (
          <button
            type="button"
            onClick={() => {
              setActiveField(side);
              updateCardField(side, 'New text');
              setEditingBlock({ side, blockIndex: 0, blockType: 'paragraph' });
              setEditingBlockText('New text');
            }}
            className={`w-full text-left py-3 px-2 rounded border border-dashed text-xs cursor-pointer ${
              isDark
                ? 'border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'
                : 'border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
            }`}
          >
            Click to add {sideLabel.toLowerCase()} content...
          </button>
        ) : (
          blocks.map((block, bIdx) => {
            const isEditing = editingBlock?.side === side && editingBlock?.blockIndex === bIdx;

            if (isEditing && block.type === 'image') {
              return (
                <div
                  key={`${block.id}_${bIdx}`}
                  className={`p-3 rounded-md border space-y-2 ${
                    isDark ? 'bg-zinc-950/70 border-blue-500/40' : 'bg-slate-50 border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-blue-400">Edit Image</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(side, bIdx)}
                        className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                        title="Delete image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBlock(null)}
                        className="px-2 py-0.5 rounded text-[11px] bg-blue-600 text-white cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editingImageMeta.src}
                      onChange={(e) => {
                        const nextSrc = e.target.value;
                        setEditingImageMeta((prev) => ({ ...prev, src: nextSrc }));
                        const nextBlocks = blocks.map((b, i) =>
                          i === bIdx && b.type === 'image' ? { ...b, src: nextSrc } : b
                        );
                        updateCardField(side, blocksToCardMark(nextBlocks));
                      }}
                      placeholder="Image filename or URL"
                      className={`px-2 py-1 rounded text-xs border outline-none ${
                        isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                    <input
                      type="text"
                      value={editingImageMeta.alt}
                      onChange={(e) => {
                        const nextAlt = e.target.value;
                        setEditingImageMeta((prev) => ({ ...prev, alt: nextAlt }));
                        const nextBlocks = blocks.map((b, i) =>
                          i === bIdx && b.type === 'image' ? { ...b, alt: nextAlt } : b
                        );
                        updateCardField(side, blocksToCardMark(nextBlocks));
                      }}
                      placeholder="Caption / alt text"
                      className={`px-2 py-1 rounded text-xs border outline-none ${
                        isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                </div>
              );
            }

            if (isEditing) {
              return (
                <div
                  key={`${block.id}_${bIdx}`}
                  className={`rounded-md border p-2.5 space-y-1.5 ${
                    isDark ? 'bg-zinc-950/60 border-blue-500/45' : 'bg-blue-50/30 border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="uppercase font-semibold text-blue-400">{block.type}</span>
                      {block.type === 'heading' && (
                        <select
                          value={editingBlock.headingLevel || block.level}
                          onChange={(e) => {
                            const lvl = Number(e.target.value) as 1 | 2 | 3;
                            setEditingBlock((prev) => (prev ? { ...prev, headingLevel: lvl } : prev));
                            const nextBlocks = blocks.map((b, i) =>
                              i === bIdx && b.type === 'heading' ? { ...b, level: lvl } : b
                            );
                            updateCardField(side, blocksToCardMark(nextBlocks));
                          }}
                          className={`px-1.5 py-0.5 rounded border text-[10px] ${
                            isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-200' : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        >
                          <option value={1}>H1</option>
                          <option value={2}>H2</option>
                          <option value={3}>H3</option>
                        </select>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(side, bIdx)}
                        className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                        title="Delete block"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBlock(null)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 text-white text-[11px] cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Done</span>
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={inlineTextareaRef}
                    autoFocus
                    dir="auto"
                    value={editingBlockText}
                    onChange={(e) => handleInlineBlockTextChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setEditingBlock(null);
                      }
                    }}
                    rows={Math.max(2, Math.min(8, editingBlockText.split('\n').length))}
                    className={`w-full bg-transparent outline-none resize-y text-sm leading-relaxed font-mono ${
                      isDark ? 'text-zinc-100' : 'text-slate-900'
                    }`}
                  />
                </div>
              );
            }

            // Visual rendered CardMark block (click to edit inline)
            const wrapHoverClass = `group relative rounded-md px-1.5 py-1 -mx-1.5 transition-colors cursor-text ${
              isDark ? 'hover:bg-zinc-800/45' : 'hover:bg-slate-100/80'
            }`;

            switch (block.type) {
              case 'heading': {
                const headingCls =
                  block.level === 1
                    ? 'text-2xl sm:text-3xl font-bold tracking-tight'
                    : block.level === 2
                    ? 'text-lg sm:text-xl font-bold'
                    : 'text-base font-semibold';
                const Tag = block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => startEditingBlock(side, bIdx, block)}
                    className={wrapHoverClass}
                    title="Click to edit"
                  >
                    <Tag dir="auto" className={`${headingCls} ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {renderInlineNodes(block.inlines, side, `${side}_${bIdx}`)}
                    </Tag>
                  </div>
                );
              }
              case 'paragraph':
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => startEditingBlock(side, bIdx, block)}
                    className={wrapHoverClass}
                    title="Click to edit"
                  >
                    <p
                      dir="auto"
                      className={`text-[15px] leading-relaxed ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}
                    >
                      {renderInlineNodes(block.inlines, side, `${side}_${bIdx}`)}
                    </p>
                  </div>
                );
              case 'example':
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => startEditingBlock(side, bIdx, block)}
                    className={`${wrapHoverClass}`}
                    title="Click to edit example"
                  >
                    <div
                      dir="auto"
                      className={`px-3 py-2 rounded-md border border-l-[3px] border-l-blue-500 text-sm leading-relaxed ${
                        isDark
                          ? 'bg-zinc-950/70 border-zinc-800 text-zinc-200'
                          : 'bg-blue-50/40 border-slate-200 text-slate-800'
                      }`}
                    >
                      {renderInlineNodes(block.inlines, side, `${side}_${bIdx}`)}
                    </div>
                  </div>
                );
              case 'quote':
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => startEditingBlock(side, bIdx, block)}
                    className={wrapHoverClass}
                    title="Click to edit note"
                  >
                    <blockquote
                      dir="auto"
                      className={`px-3 py-2 rounded-md border border-l-[3px] border-l-amber-400 text-sm leading-relaxed ${
                        isDark
                          ? 'bg-amber-500/10 border-amber-400/25 text-amber-100'
                          : 'bg-amber-50 border-amber-200 text-amber-950'
                      }`}
                    >
                      {renderInlineNodes(block.inlines, side, `${side}_${bIdx}`)}
                    </blockquote>
                  </div>
                );
              case 'list': {
                const ListTag = block.ordered ? 'ol' : 'ul';
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => startEditingBlock(side, bIdx, block)}
                    className={wrapHoverClass}
                    title="Click to edit list"
                  >
                    <ListTag
                      dir="auto"
                      className={`pl-5 space-y-1 text-sm leading-relaxed ${
                        block.ordered ? 'list-decimal' : 'list-disc'
                      } ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}
                    >
                      {block.items.map((item, itemIdx) => (
                        <li key={itemIdx}>
                          {renderInlineNodes(item, side, `${side}_${bIdx}_li${itemIdx}`)}
                        </li>
                      ))}
                    </ListTag>
                  </div>
                );
              }
              case 'table':
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => startEditingBlock(side, bIdx, block)}
                    className={wrapHoverClass}
                    title="Click to edit table"
                  >
                    <div
                      className={`overflow-x-auto rounded-md border ${
                        isDark ? 'border-zinc-800 bg-zinc-950/60' : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <table className="w-full text-xs sm:text-sm border-collapse text-start">
                        <thead>
                          <tr className={isDark ? 'bg-zinc-900 border-b border-zinc-800' : 'bg-slate-100 border-b border-slate-200'}>
                            {block.headers.map((h, hIdx) => (
                              <th key={hIdx} dir="auto" className="px-3 py-2 font-semibold text-start">
                                {renderInlineNodes(h, side, `${side}_${bIdx}_th${hIdx}`)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr key={rIdx} className={isDark ? 'border-t border-zinc-800/80' : 'border-t border-slate-200'}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} dir="auto" className="px-3 py-1.5">
                                  {renderInlineNodes(cell, side, `${side}_${bIdx}_td${rIdx}_${cIdx}`)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              case 'image': {
                const resolved = mergedImageAssets[block.src];
                const isHttp = /^https?:\/\//i.test(block.src);
                const imgSrc = resolved?.dataUri || (isHttp ? block.src : '');
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => startEditingBlock(side, bIdx, block)}
                    className={wrapHoverClass}
                    title="Click to edit image"
                  >
                    {imgSrc ? (
                      <figure
                        className={`p-2 rounded-md border flex flex-col items-center gap-1.5 ${
                          isDark ? 'border-zinc-800 bg-zinc-950/60' : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <img
                          src={imgSrc}
                          alt={block.alt}
                          className="max-h-64 w-auto rounded object-contain"
                        />
                        {block.alt && (
                          <figcaption className={`text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
                            {block.alt}
                          </figcaption>
                        )}
                      </figure>
                    ) : (
                      <div
                        className={`p-3 rounded-md border border-dashed text-xs flex items-center justify-between gap-2 ${
                          isDark ? 'border-zinc-700 text-zinc-400' : 'border-slate-300 text-slate-500'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4" />
                          <span>Image not loaded: {block.src}</span>
                        </span>
                        <span className="text-[11px] text-blue-400">Click to edit</span>
                      </div>
                    )}
                  </div>
                );
              }
              case 'divider':
                return (
                  <div key={`${block.id}_${bIdx}`} className="group relative py-1 flex items-center gap-2">
                    <hr className={`flex-1 ${isDark ? 'border-zinc-800' : 'border-slate-200'}`} />
                    <button
                      type="button"
                      onClick={() => handleDeleteBlock(side, bIdx)}
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                      title="Delete divider"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              default:
                return null;
            }
          })
        )}

        {blanks.length > 0 && (
          <div className="pt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => evaluateSideBlanks(side, false)}
              className="px-2.5 py-1 rounded text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              Check
            </button>
            <button
              type="button"
              onClick={() => evaluateSideBlanks(side, true)}
              className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                isDark ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Reveal
            </button>
            {blankMessage[side] && (
              <span className={`text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                {blankMessage[side]}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full min-h-[calc(100vh-3.5rem)] flex flex-col md:flex-row min-w-0">
      {/* Left Sidebar: Exact 25% width matching other views */}
      <div className="w-full md:w-1/4 shrink-0 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 min-w-0 flex flex-col gap-3 select-none">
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

        {/* Right Main Area: 75% width matching other views, Minimalist Rendered CardMark + Inline Edit */}
        <div className="w-full md:w-3/4 flex-1 min-w-0 p-4 sm:p-6 flex flex-col gap-4">
          {selectedCard ? (
            <>
              {/* Top Bar: Deck, Tags, Prev/Next, Show in Anki, Save to Anki */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Deck</span>
                    <select
                      value={selectedCard.deck || targetDeck}
                      onChange={(e) =>
                        handleEditorChange({
                          q: selectedCard.q,
                          a: selectedCard.a,
                          deck: e.target.value,
                          tags: selectedCard.tags,
                        })
                      }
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
                              q: selectedCard.q,
                              a: selectedCard.a,
                              deck: selectedCard.deck || targetDeck,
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
                              handleEditorChange({
                                q: selectedCard.q,
                                a: selectedCard.a,
                                deck: selectedCard.deck || targetDeck,
                                tags: [...selectedCard.tags, nextTag],
                              });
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

              {/* Second Toolbar: Side Filter, Mode, Real CardMark Formatting & Insert Tools, Refresh Audio */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 pb-3 border-b ${
                  isDark ? 'border-zinc-800' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {(['both', 'q', 'a'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setSideView(mode);
                        if (mode === 'q' || mode === 'a') setActiveField(mode);
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        sideView === mode
                          ? 'bg-blue-600 text-white'
                          : isDark
                          ? 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {mode === 'both' ? 'Front + Back' : mode === 'q' ? 'Question' : 'Answer'}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setEditingBlock(null);
                      setRawEditMode((v) => !v);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer transition-colors ${
                      rawEditMode
                        ? 'border-blue-500/60 bg-blue-500/15 text-blue-400'
                        : isDark
                        ? 'border-zinc-700 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                        : 'border-slate-300 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                    title="Toggle raw CardMark editor"
                  >
                    Raw
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Real CardMark Formatting Group (enabled when editing a text block or Raw mode) */}
                  <div
                    className={`inline-flex items-center rounded-md border px-1 py-0.5 gap-0.5 ${
                      isDark ? 'border-zinc-700 bg-zinc-900/60' : 'border-slate-300 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!canFormatSelection}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFormatting('**', '**', 'bold')}
                      className={`p-1 rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        isDark ? 'text-zinc-300 hover:bg-zinc-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                      title={canFormatSelection ? 'Bold (**text**)' : 'Click any text block to format'}
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canFormatSelection}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFormatting('*', '*', 'italic')}
                      className={`p-1 rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        isDark ? 'text-zinc-300 hover:bg-zinc-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                      title={canFormatSelection ? 'Italic (*text*)' : 'Click any text block to format'}
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canFormatSelection}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFormatting('~~', '~~', 'strike')}
                      className={`p-1 rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        isDark ? 'text-zinc-300 hover:bg-zinc-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                      title={canFormatSelection ? 'Strikethrough (~~text~~)' : 'Click any text block to format'}
                    >
                      <Strikethrough className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canFormatSelection}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFormatting('`', '`', 'code')}
                      className={`p-1 rounded transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                        isDark ? 'text-zinc-300 hover:bg-zinc-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                      title={canFormatSelection ? 'Inline Code (`code`)' : 'Click any text block to format'}
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </button>

                    <div className={`h-3.5 w-px mx-0.5 ${isDark ? 'bg-zinc-700' : 'bg-slate-200'}`} />

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertBlock('say')}
                      className={`px-1.5 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 cursor-pointer ${
                        isDark ? 'text-blue-300 hover:bg-zinc-800' : 'text-blue-700 hover:bg-blue-50'
                      }`}
                      title="Insert [[say]] voice clip"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Say</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertBlock('blank')}
                      className={`px-1.5 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                        isDark ? 'text-emerald-300 hover:bg-zinc-800' : 'text-emerald-700 hover:bg-emerald-50'
                      }`}
                      title="Insert {{blank}} input"
                    >
                      {'{{}}'}
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertImageInputRef.current?.click()}
                      className={`p-1 rounded cursor-pointer ${
                        isDark ? 'text-zinc-300 hover:bg-zinc-800' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                      title="Upload & insert image"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                    </button>
                    <input
                      ref={insertImageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleInsertImageFile}
                    />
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

              {(bannerMessage || bannerError || selectedMeta?.error || (qDoc?.errors.length || 0) + (aDoc?.errors.length || 0) > 0) && (
                <div
                  className={`max-w-2xl mx-auto w-full px-3 py-2 rounded-md text-xs border ${
                    bannerError || selectedMeta?.error || (qDoc?.errors.length || 0) + (aDoc?.errors.length || 0) > 0
                      ? isDark
                        ? 'bg-rose-950/30 border-rose-800/60 text-rose-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                      : isDark
                      ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  }`}
                >
                  {bannerError ||
                    selectedMeta?.error ||
                    qDoc?.errors[0]?.message ||
                    aDoc?.errors[0]?.message ||
                    bannerMessage}
                </div>
              )}

              {/* Centered Minimalist CardMark Preview & Inline Editor */}
              <div
                className={`max-w-2xl mx-auto w-full rounded-lg border overflow-hidden ${
                  isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-white border-slate-200'
                }`}
              >
                {rawEditMode ? (
                  <>
                    {(sideView === 'both' || sideView === 'q') && (
                      <div className="p-5 sm:p-6 space-y-1.5">
                        <div className={`text-[11px] font-medium uppercase ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                          Question (CardMark)
                        </div>
                        <textarea
                          ref={qRawTextareaRef}
                          dir="auto"
                          value={selectedCard.q}
                          onFocus={() => setActiveField('q')}
                          onChange={(e) => updateCardField('q', e.target.value)}
                          rows={Math.max(3, selectedCard.q.split('\n').length)}
                          placeholder="Question / Front CardMark..."
                          className={`w-full bg-transparent outline-none resize-y text-sm font-mono leading-relaxed ${
                            isDark ? 'text-zinc-100 placeholder:text-zinc-600' : 'text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                      </div>
                    )}
                    {(sideView === 'both' || sideView === 'a') && (
                      <div
                        className={`p-5 sm:p-6 space-y-1.5 ${
                          sideView === 'both' ? `border-t ${isDark ? 'border-zinc-800' : 'border-slate-200'}` : ''
                        }`}
                      >
                        <div className={`text-[11px] font-medium uppercase ${isDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                          Answer (CardMark)
                        </div>
                        <textarea
                          ref={aRawTextareaRef}
                          dir="auto"
                          value={selectedCard.a}
                          onFocus={() => setActiveField('a')}
                          onChange={(e) => updateCardField('a', e.target.value)}
                          rows={Math.max(5, selectedCard.a.split('\n').length)}
                          placeholder="Answer / Back CardMark..."
                          className={`w-full bg-transparent outline-none resize-y text-sm font-mono leading-relaxed ${
                            isDark ? 'text-zinc-200 placeholder:text-zinc-600' : 'text-slate-800 placeholder:text-slate-400'
                          }`}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {(sideView === 'both' || sideView === 'q') && (
                      <div className="p-5 sm:p-6" onClick={() => setActiveField('q')}>
                        {renderCardSide('q', qDoc)}
                      </div>
                    )}
                    {(sideView === 'both' || sideView === 'a') && (
                      <div
                        onClick={() => setActiveField('a')}
                        className={`p-5 sm:p-6 ${
                          sideView === 'both' ? `border-t ${isDark ? 'border-zinc-800' : 'border-slate-200'}` : ''
                        }`}
                      >
                        {renderCardSide('a', aDoc)}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Bottom Quick-Add CardMark Blocks Bar */}
              <div className="max-w-2xl mx-auto w-full flex flex-wrap items-center gap-1.5">
                {[
                  { kind: 'heading' as const, label: 'Heading', icon: HeadingIcon },
                  { kind: 'paragraph' as const, label: 'Text', icon: Type },
                  { kind: 'example' as const, label: 'Example', icon: MessageSquareQuote },
                  { kind: 'quote' as const, label: 'Note', icon: Quote },
                  { kind: 'list' as const, label: 'List', icon: ListIcon },
                  { kind: 'table' as const, label: 'Table', icon: TableIcon },
                  { kind: 'divider' as const, label: 'Divider', icon: Minus },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => handleInsertBlock(item.kind)}
                      className={`flex-1 min-w-[88px] py-2 px-2.5 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isDark
                          ? 'border-zinc-800 text-zinc-300 hover:bg-zinc-900'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Plus className="w-3 h-3 opacity-70" />
                      <Icon className="w-3.5 h-3.5 opacity-80" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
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
