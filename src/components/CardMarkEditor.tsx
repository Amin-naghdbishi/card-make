import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Volume2,
  Image as ImageIcon,
  Eye,
  Edit3,
  Columns,
  Smartphone,
  Monitor,
  Save,
  ExternalLink,
  Code2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Upload,
  CheckCircle2,
  AlertCircle,
  Tag,
  X,
  Play,
  Table as TableIcon,
  Heading as HeadingIcon,
  List as ListIcon,
  Quote,
  Minus,
  Type,
  MessageSquareQuote,
} from 'lucide-react';
import {
  CardMarkBlock,
  CardMarkContentKind,
  CardMarkContentObject,
  CardMarkInline,
  CardMarkMixedBlock,
  CardMarkResolvedAudioAsset,
  CardMarkResolvedImageAsset,
  CardMarkValue,
  blocksToCardMark,
  computeSayKey,
  inlineToCardMark,
  isCardMarkContentObject,
  parseCardMarkDocument,
  renderCardMarkHtml,
  CARDMARK_MINIMAL_DARK_CSS,
} from '../cardmark';
import { getTTSVoices, synthesizeCardMarkTts, uploadCardMarkMedia } from '../services/api';
import { useAppTheme } from '../context/ThemeContext';
import type { PiperVoice } from '../../server/piper';

export interface CardMarkEditorProps {
  q: CardMarkValue;
  a: CardMarkValue;
  deck: string;
  tags: string[];
  noteId?: number;
  cardIndex?: number;
  totalCards?: number;
  availableDecks?: string[];
  audioAssets?: Record<string, CardMarkResolvedAudioAsset>;
  imageAssets?: Record<string, CardMarkResolvedImageAsset>;
  isSaving?: boolean;
  isGeneratingAudio?: boolean;
  statusMessage?: string | null;
  statusError?: string | null;
  onChange: (next: { q: CardMarkValue; a: CardMarkValue; deck: string; tags: string[] }) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onGenerateAudio?: () => void;
  onSaveToAnki?: () => void;
  onOpenInAnki?: (noteId: number) => void;
  onMediaUploaded?: (
    uploaded: Array<{ name: string; size: number; mimeType: string; dataUri: string }>
  ) => void;
}

interface ParsedSayMatch {
  fullMatch: string;
  startIndex: number;
  endIndex: number;
  voice: string;
  lang: string;
  speed: number;
  text: string;
  key: string;
}

function extractSayMatchesFromText(text: string): ParsedSayMatch[] {
  const results: ParsedSayMatch[] = [];
  const regex = /\[\[say([^\]]*)\]\]([\s\S]*?)\[\[\/say\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const attrStr = m[1] || '';
    const innerText = (m[2] || '').trim();
    let voice = 'en_US-lessac-medium';
    let lang = 'en-US';
    let speed = 1.0;

    const attrRegex = /([a-zA-Z_][a-zA-Z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/g;
    let am: RegExpExecArray | null;
    while ((am = attrRegex.exec(attrStr)) !== null) {
      const k = am[1].toLowerCase();
      const v = (am[2] ?? am[3] ?? am[4] ?? '').trim();
      if (k === 'voice' && v) voice = v;
      if ((k === 'lang' || k === 'language') && v) lang = v;
      if (k === 'speed' && v) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) speed = Number(Math.max(0.25, Math.min(3.0, n)).toFixed(2));
      }
    }

    results.push({
      fullMatch: m[0],
      startIndex: m.index,
      endIndex: m.index + m[0].length,
      voice,
      lang,
      speed,
      text: innerText,
      key: computeSayKey(innerText, voice, speed),
    });
  }
  return results;
}

function normalizeBlankAns(val: string): string {
  return String(val || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function decodeBlankAnswers(attr: string | null): string[] {
  if (!attr) return [];
  return attr
    .split('|||')
    .map((s) => s.trim())
    .filter(Boolean);
}

function readFileAsBase64(file: File): Promise<{ name: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx !== -1 ? result.slice(commaIdx + 1) : result;
      resolve({
        name: file.name,
        base64,
        mimeType: file.type || 'application/octet-stream',
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read file ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function sanitizeLocalImageFileName(src: string): string {
  const clean = src.split('?')[0].split('#')[0].trim();
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || src;
}

export const CardMarkEditor: React.FC<CardMarkEditorProps> = ({
  q,
  a,
  deck,
  tags,
  noteId,
  cardIndex,
  totalCards,
  availableDecks = [],
  audioAssets = {},
  imageAssets = {},
  isSaving = false,
  isGeneratingAudio = false,
  statusMessage,
  statusError,
  onChange,
  onPrevious,
  onNext,
  onGenerateAudio,
  onSaveToAnki,
  onOpenInAnki,
  onMediaUploaded,
}) => {
  const { isDark } = useAppTheme();

  const [layoutMode, setLayoutMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [activeSide, setActiveSide] = useState<'both' | 'front' | 'back'>('both');
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [showRawSource, setShowRawSource] = useState(false);

  const [newTag, setNewTag] = useState('');
  const [availableVoices, setAvailableVoices] = useState<PiperVoice[]>([]);
  const [localAudioCache, setLocalAudioCache] = useState<Record<string, string>>({});
  const [localImageCache, setLocalImageCache] = useState<Record<string, CardMarkResolvedImageAsset>>({});
  const [testingVoiceKey, setTestingVoiceKey] = useState<string | null>(null);
  const [editingSay, setEditingSay] = useState<{
    side: 'q' | 'a';
    blockIndex: number;
    sayIndex: number;
  } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const activeTextareaRef = useRef<{
    el: HTMLTextAreaElement | HTMLInputElement | null;
    side: 'q' | 'a';
    blockIndex: number;
  } | null>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let mounted = true;
    getTTSVoices()
      .then((res) => {
        if (mounted && res.success && Array.isArray(res.voices)) {
          setAvailableVoices(res.voices);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const qDoc = useMemo(() => parseCardMarkDocument(q, { cardIndex, field: 'q' }), [q, cardIndex]);
  const aDoc = useMemo(() => parseCardMarkDocument(a, { cardIndex, field: 'a' }), [a, cardIndex]);

  const mergedImageAssets = useMemo(
    () => ({
      ...localImageCache,
      ...imageAssets,
    }),
    [localImageCache, imageAssets]
  );

  const mergedAudioAssets = useMemo(() => {
    const out: Record<string, CardMarkResolvedAudioAsset> = { ...audioAssets };
    for (const k of Object.keys(localAudioCache)) {
      const b64 = localAudioCache[k];
      if (typeof b64 === 'string' && !out[k]?.base64) {
        out[k] = {
          ...(out[k] || { fileName: `${k}.wav` }),
          base64: b64,
          mimeType: 'audio/wav',
        };
      }
    }
    return out;
  }, [audioAssets, localAudioCache]);

  const frontPreviewHtml = useMemo(
    () =>
      renderCardMarkHtml(qDoc, {
        mode: 'preview',
        audioAssets: mergedAudioAssets,
        imageAssets: mergedImageAssets,
        interactiveBlanks: true,
      }),
    [qDoc, mergedAudioAssets, mergedImageAssets]
  );

  const backPreviewHtml = useMemo(
    () =>
      renderCardMarkHtml(aDoc, {
        mode: 'preview',
        audioAssets: mergedAudioAssets,
        imageAssets: mergedImageAssets,
        interactiveBlanks: true,
      }),
    [aDoc, mergedAudioAssets, mergedImageAssets]
  );

  const allSayDirectivesCount = qDoc.sayDirectives.length + aDoc.sayDirectives.length;
  const allParseErrors = [...qDoc.errors, ...aDoc.errors];

  const scopedPreviewCss = useMemo(() => {
    return (
      CARDMARK_MINIMAL_DARK_CSS.replace(/\.card,/g, '.cm-preview-root .card,')
        .replace(/\.nightMode \.card,/g, '.cm-preview-root .nightMode .card,')
        .replace(/\.nightMode\.card/g, '.cm-preview-root .nightMode.card') +
      `\n.cm-preview-root .cm-card-wrapper { min-height: auto !important; border-radius: 12px !important; }`
    );
  }, []);

  const updateSideValue = useCallback(
    (side: 'q' | 'a', nextValue: CardMarkValue) => {
      onChange({
        q: side === 'q' ? nextValue : q,
        a: side === 'a' ? nextValue : a,
        deck,
        tags,
      });
    },
    [q, a, deck, tags, onChange]
  );

  const updateSideBlocks = useCallback(
    (side: 'q' | 'a', nextBlocks: CardMarkBlock[]) => {
      const nextText = blocksToCardMark(nextBlocks);
      const currentVal = side === 'q' ? q : a;
      const nextVal: CardMarkValue =
        typeof currentVal !== 'string' && currentVal?.type === 'markdown'
          ? { type: 'markdown', content: nextText }
          : nextText;
      updateSideValue(side, nextVal);
    },
    [q, a, updateSideValue]
  );

  const getBlockText = (block: CardMarkBlock): string => {
    if (
      block.type === 'heading' ||
      block.type === 'paragraph' ||
      block.type === 'example' ||
      block.type === 'quote'
    ) {
      return inlineToCardMark(block.inlines);
    }
    return '';
  };

  const replaceBlockText = (
    side: 'q' | 'a',
    blocks: CardMarkBlock[],
    blockIndex: number,
    newRawText: string
  ) => {
    const target = blocks[blockIndex];
    if (!target) return;
    let updated: CardMarkBlock = target;

    if (target.type === 'heading') {
      const parsed = parseCardMarkDocument(newRawText).blocks[0];
      updated = {
        ...target,
        inlines:
          parsed && 'inlines' in parsed
            ? parsed.inlines
            : [{ type: 'text', text: newRawText }],
      };
    } else if (target.type === 'paragraph' || target.type === 'example' || target.type === 'quote') {
      const doc = parseCardMarkDocument(newRawText.replace(/\n+/g, '\n'));
      const firstInlines: CardMarkInline[] = [];
      doc.blocks.forEach((b, idx) => {
        if (idx > 0) firstInlines.push({ type: 'text', text: '\n' });
        if ('inlines' in b) firstInlines.push(...b.inlines);
      });
      updated = {
        ...target,
        inlines: firstInlines.length > 0 ? firstInlines : [{ type: 'text', text: newRawText }],
      };
    }

    const nextBlocks = blocks.map((b, i) => (i === blockIndex ? updated : b));
    updateSideBlocks(side, nextBlocks);
  };

  const handleMoveBlock = (side: 'q' | 'a', blocks: CardMarkBlock[], idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= blocks.length) return;
    const copy = [...blocks];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    setEditingSay(null);
    updateSideBlocks(side, copy);
  };

  const handleDeleteBlock = (side: 'q' | 'a', blocks: CardMarkBlock[], idx: number) => {
    const copy = blocks.filter((_, i) => i !== idx);
    setEditingSay(null);
    updateSideBlocks(side, copy);
  };

  const handleAddBlock = (
    side: 'q' | 'a',
    blocks: CardMarkBlock[],
    type: 'heading' | 'paragraph' | 'example' | 'quote' | 'list' | 'table' | 'image' | 'divider'
  ) => {
    const id = `blk_${side}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    let newBlock: CardMarkBlock;
    switch (type) {
      case 'heading':
        newBlock = { id, type: 'heading', level: 2, inlines: [{ type: 'text', text: 'New Heading' }] };
        break;
      case 'example':
        newBlock = {
          id,
          type: 'example',
          inlines: [{ type: 'text', text: 'Example sentence here.' }],
        };
        break;
      case 'quote':
        newBlock = {
          id,
          type: 'quote',
          inlines: [{ type: 'text', text: 'Important note or hint.' }],
        };
        break;
      case 'list':
        newBlock = {
          id,
          type: 'list',
          ordered: false,
          items: [
            [{ type: 'text', text: 'First item' }],
            [{ type: 'text', text: 'Second item' }],
          ],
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
      case 'image':
        newBlock = { id, type: 'image', alt: 'Image caption', src: 'image.png' };
        break;
      case 'divider':
        newBlock = { id, type: 'divider' };
        break;
      default:
        newBlock = { id, type: 'paragraph', inlines: [{ type: 'text', text: 'Plain text here.' }] };
        break;
    }
    updateSideBlocks(side, [...blocks, newBlock]);
  };

  const insertTokenInBlock = (
    side: 'q' | 'a',
    blocks: CardMarkBlock[],
    blockIndex: number,
    tokenKind: 'bold' | 'italic' | 'code' | 'blank' | 'say' | 'audio'
  ) => {
    const block = blocks[blockIndex];
    if (!block) return;
    const currentText = getBlockText(block);
    const active = activeTextareaRef.current;
    const isThisEl =
      active &&
      active.el &&
      active.side === side &&
      active.blockIndex === blockIndex;

    const start = isThisEl && active?.el ? active.el.selectionStart ?? currentText.length : currentText.length;
    const end = isThisEl && active?.el ? active.el.selectionEnd ?? currentText.length : currentText.length;
    const selected = currentText.slice(start, end);
    const defaultVoice = availableVoices[0]?.id || 'en_US-lessac-medium';

    let replacement = '';
    switch (tokenKind) {
      case 'bold':
        replacement = `**${selected || 'word'}**`;
        break;
      case 'italic':
        replacement = `*${selected || 'italic'}*`;
        break;
      case 'code':
        replacement = `\`${selected || 'code'}\``;
        break;
      case 'blank':
        replacement = `{{${selected || 'answer'}}}`;
        break;
      case 'say':
        replacement = `[[say voice=${defaultVoice} lang=en-US speed=0.9]]${selected || 'speak this'}[[/say]]`;
        break;
      case 'audio':
        replacement = `@[${selected || 'audio.mp3'}]`;
        break;
    }

    const updatedText = currentText.slice(0, start) + replacement + currentText.slice(end);
    replaceBlockText(side, blocks, blockIndex, updatedText);
  };

  const handleUpdateSayDirective = (
    side: 'q' | 'a',
    blocks: CardMarkBlock[],
    blockIndex: number,
    sayIndex: number,
    updater: (match: ParsedSayMatch) => string
  ) => {
    const block = blocks[blockIndex];
    if (!block) return;
    const raw = getBlockText(block);
    const matches = extractSayMatchesFromText(raw);
    const target = matches[sayIndex];
    if (!target) return;
    const replacement = updater(target);
    const nextText = raw.slice(0, target.startIndex) + replacement + raw.slice(target.endIndex);
    replaceBlockText(side, blocks, blockIndex, nextText);
  };

  const handlePlayBase64Audio = useCallback((base64: string, mimeType: string = 'audio/wav') => {
    try {
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
      }
      const audio = new Audio(`data:${mimeType};base64,${base64}`);
      currentAudioRef.current = audio;
      audio.play().catch((err) => console.error('Audio playback failed:', err));
    } catch (err) {
      console.error('Audio creation failed:', err);
    }
  }, []);

  const handleTestVoice = async (text: string, voice: string, speed: number, key: string) => {
    if (!text.trim()) return;
    setTestingVoiceKey(key);
    try {
      const cached = mergedAudioAssets[key]?.base64 || localAudioCache[key];
      if (cached) {
        handlePlayBase64Audio(cached, mergedAudioAssets[key]?.mimeType || 'audio/wav');
        return;
      }
      const res = await synthesizeCardMarkTts({ text, voice, speed, key });
      if (res.success && res.audioBase64) {
        setLocalAudioCache((prev) => ({ ...prev, [key]: res.audioBase64! }));
        handlePlayBase64Audio(res.audioBase64, res.mimeType || 'audio/wav');
      }
    } finally {
      setTestingVoiceKey(null);
    }
  };

  const handleUploadImageForBlock = async (
    file: File,
    side: 'q' | 'a',
    blocks: CardMarkBlock[],
    blockIndex: number
  ) => {
    setUploadingMedia(true);
    try {
      const encoded = await readFileAsBase64(file);
      const res = await uploadCardMarkMedia([encoded]);
      if (res.success && res.uploaded && res.uploaded[0]) {
        const up = res.uploaded[0];
        setLocalImageCache((prev) => ({
          ...prev,
          [up.name]: {
            src: up.name,
            fileName: up.name,
            dataUri: up.dataUri,
            mimeType: up.mimeType,
          },
        }));
        onMediaUploaded?.(res.uploaded);
        const target = blocks[blockIndex];
        if (target && target.type === 'image') {
          const nextBlocks = blocks.map((b, i) =>
            i === blockIndex ? { ...target, src: up.name, alt: target.alt || up.name.replace(/\.[^.]+$/, '') } : b
          );
          updateSideBlocks(side, nextBlocks);
        }
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleUploadAudioInsert = async (
    file: File,
    side: 'q' | 'a',
    blocks: CardMarkBlock[],
    blockIndex: number
  ) => {
    setUploadingMedia(true);
    try {
      const encoded = await readFileAsBase64(file);
      const res = await uploadCardMarkMedia([encoded]);
      if (res.success && res.uploaded && res.uploaded[0]) {
        const up = res.uploaded[0];
        setLocalAudioCache((prev) => ({
          ...prev,
          [up.name]: encoded.base64,
        }));
        onMediaUploaded?.(res.uploaded);
        const block = blocks[blockIndex];
        if (block) {
          const current = getBlockText(block);
          replaceBlockText(side, blocks, blockIndex, `${current ? `${current} ` : ''}@[${up.name}]`);
        }
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  // Delegated interactive handler inside Live Preview (audio playback & blanks checking)
  const handlePreviewClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (!target || !target.closest) return;

    const audioBtn = target.closest('.cm-audio-btn') as HTMLElement | null;
    if (audioBtn) {
      const key = audioBtn.getAttribute('data-cm-audio-key');
      const ref = audioBtn.getAttribute('data-cm-audio-ref');
      const sayText = audioBtn.getAttribute('data-cm-say-text') || '';
      const sayVoice = audioBtn.getAttribute('data-cm-say-voice') || 'en_US-lessac-medium';
      const saySpeed = Number(audioBtn.getAttribute('data-cm-say-speed') || '1') || 1.0;

      if (ref) {
        const asset = mergedAudioAssets[ref];
        if (asset?.base64) {
          handlePlayBase64Audio(asset.base64, asset.mimeType || 'audio/mpeg');
          return;
        }
      }

      if (key) {
        const existing = mergedAudioAssets[key];
        if (existing?.base64) {
          handlePlayBase64Audio(existing.base64, existing.mimeType || 'audio/wav');
          return;
        }
        if (sayText) {
          audioBtn.classList.add('is-playing');
          try {
            const synth = await synthesizeCardMarkTts({
              text: sayText,
              voice: sayVoice,
              speed: saySpeed,
              key,
            });
            if (synth.success && synth.audioBase64) {
              setLocalAudioCache((prev) => ({ ...prev, [key]: synth.audioBase64! }));
              handlePlayBase64Audio(synth.audioBase64, synth.mimeType || 'audio/wav');
            }
          } finally {
            audioBtn.classList.remove('is-playing');
          }
        }
      }
      return;
    }

    const checkBtn = target.closest('.cm-blank-check-btn');
    const revealBtn = target.closest('.cm-blank-reveal-btn');
    if (checkBtn || revealBtn) {
      const scope = (checkBtn || revealBtn)?.closest('.cm-side-content') as HTMLElement | null;
      evaluatePreviewBlanks(scope, Boolean(revealBtn));
    }
  };

  const evaluatePreviewBlanks = (scope: HTMLElement | null, revealOnly: boolean) => {
    if (!scope) return;
    const inputs = scope.querySelectorAll<HTMLInputElement>('.cm-blank-input');
    const resultBox = scope.querySelector<HTMLElement>('.cm-blank-result');
    if (!inputs.length) return;

    let correctCount = 0;
    const details: string[] = [];

    inputs.forEach((input) => {
      const expectedList = decodeBlankAnswers(input.getAttribute('data-answers'));
      const userVal = normalizeBlankAns(input.value);
      const slot = input.closest('.cm-blank-slot');
      const tag = slot?.querySelector<HTMLElement>('.cm-blank-answer-tag') || null;
      const expectedDisplay = expectedList.join(' / ');

      if (revealOnly) {
        input.value = expectedList[0] || '';
        input.classList.remove('is-incorrect');
        input.classList.add('is-correct');
        if (tag) tag.textContent = expectedDisplay;
        correctCount++;
        return;
      }

      const isMatch = expectedList.some((ans) => normalizeBlankAns(ans) === userVal);
      if (isMatch) {
        correctCount++;
        input.classList.remove('is-incorrect');
        input.classList.add('is-correct');
        if (tag) tag.textContent = '';
      } else {
        input.classList.remove('is-correct');
        input.classList.add('is-incorrect');
        if (tag) tag.textContent = expectedDisplay;
        details.push(expectedDisplay);
      }
    });

    if (resultBox) {
      if (revealOnly) {
        resultBox.className = 'cm-blank-result is-correct';
        resultBox.textContent = 'Answers revealed.';
      } else if (correctCount === inputs.length) {
        resultBox.className = 'cm-blank-result is-correct';
        resultBox.textContent = `Correct! (${correctCount}/${inputs.length})`;
      } else {
        resultBox.className = 'cm-blank-result is-incorrect';
        resultBox.textContent = `${correctCount}/${inputs.length} correct. Expected: ${details.join(', ')}`;
      }
    }
  };

  const handlePreviewKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (e.key === 'Enter' && target?.classList?.contains('cm-blank-input')) {
      e.preventDefault();
      evaluatePreviewBlanks(target.closest('.cm-side-content'), false);
    }
  };

  const handleAddTag = () => {
    const clean = newTag.trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      onChange({ q, a, deck, tags: [...tags, clean] });
    }
    setNewTag('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    onChange({ q, a, deck, tags: tags.filter((t) => t !== tagToRemove) });
  };

  const handleSwitchContentKind = (side: 'q' | 'a', targetKind: CardMarkContentKind) => {
    const currentVal = side === 'q' ? q : a;
    const currentDoc = side === 'q' ? qDoc : aDoc;
    if (currentDoc.kind === targetKind) return;

    const extractMarkdownText = (): string => {
      if (typeof currentVal === 'string') return currentVal;
      if (currentVal.type === 'markdown') return currentVal.content;
      if (currentVal.type === 'html') return currentVal.html;
      if (currentVal.type === 'svg') return currentVal.content;
      if (currentVal.type === 'mixed') {
        const mdBlock = currentVal.blocks.find((b) => b.type === 'markdown');
        return mdBlock && mdBlock.type === 'markdown' ? mdBlock.content : '';
      }
      return '';
    };

    let nextVal: CardMarkValue;
    if (targetKind === 'legacy') {
      nextVal = extractMarkdownText() || 'Text here';
    } else if (targetKind === 'markdown') {
      nextVal = { type: 'markdown', content: extractMarkdownText() || '# Heading\n\nText here' };
    } else if (targetKind === 'html') {
      if (typeof currentVal !== 'string' && currentVal.type === 'mixed') {
        const htmlBlk = currentVal.blocks.find((b) => b.type === 'html');
        if (htmlBlk && htmlBlk.type === 'html') {
          nextVal = { type: 'html', html: htmlBlk.html, css: htmlBlk.css || '' };
          updateSideValue(side, nextVal);
          return;
        }
      }
      const txt = extractMarkdownText();
      nextVal = {
        type: 'html',
        html: `<div class="cm-v2-card">\n  <h2>${txt ? txt.slice(0, 80).replace(/</g, '&lt;') : 'Title'}</h2>\n  <p>Content here</p>\n</div>`,
        css: `.cm-v2-card {\n  padding: 24px;\n  border-radius: 16px;\n  background: #1e293b;\n  color: #f8fafc;\n}\n.cm-v2-card h2 {\n  margin: 0 0 8px 0;\n  color: #818cf8;\n}`,
      };
    } else if (targetKind === 'svg') {
      nextVal = {
        type: 'svg',
        content: `<svg viewBox="0 0 400 180" xmlns="http://www.w3.org/2000/svg">\n  <rect x="10" y="10" width="380" height="160" rx="20" fill="#1e1b4b"/>\n  <circle cx="200" cy="75" r="35" fill="#6366f1"/>\n  <text x="200" y="140" text-anchor="middle" font-size="18" fill="#e0e7ff">SVG Diagram</text>\n</svg>`,
      };
    } else {
      // mixed
      const initialBlocks: CardMarkMixedBlock[] = [];
      if (typeof currentVal === 'string') {
        initialBlocks.push({ type: 'markdown', content: currentVal || '# Heading' });
      } else if (currentVal.type === 'markdown') {
        initialBlocks.push({ type: 'markdown', content: currentVal.content || '# Heading' });
      } else if (currentVal.type === 'html') {
        initialBlocks.push({ type: 'html', html: currentVal.html, css: currentVal.css });
      } else if (currentVal.type === 'svg') {
        initialBlocks.push({ type: 'svg', content: currentVal.content });
      }
      nextVal = { type: 'mixed', blocks: initialBlocks };
    }
    updateSideValue(side, nextVal);
  };

  const renderSideBlocksEditor = (side: 'q' | 'a', title: string, blocks: CardMarkBlock[]) => {
    const sideVal = side === 'q' ? q : a;
    const sideDoc = side === 'q' ? qDoc : aDoc;
    const sideKind = sideDoc.kind;
    const rawEditorString =
      typeof sideVal === 'string' ? sideVal : JSON.stringify(sideVal, null, 2);

    return (
      <div
        className={`rounded-xl border p-3.5 space-y-3 ${
          isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-white border-slate-200 shadow-2xs'
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                side === 'q'
                  ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              }`}
            >
              {side === 'q' ? 'Q • Front' : 'A • Back'}
            </span>
            <h3 className={`text-xs font-bold ${isDark ? 'text-zinc-200' : 'text-slate-800'}`}>
              {title}
            </h3>
            <div
              className={`inline-flex rounded-md border p-0.5 text-[10px] font-semibold ${
                isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-slate-100 border-slate-200'
              }`}
            >
              {(
                [
                  { id: 'legacy', label: '1.0' },
                  { id: 'markdown', label: 'MD' },
                  { id: 'html', label: 'HTML+CSS' },
                  { id: 'svg', label: 'SVG' },
                  { id: 'mixed', label: 'Mixed' },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => handleSwitchContentKind(side, k.id)}
                  className={`px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                    sideKind === k.id
                      ? 'bg-blue-600 text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-zinc-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          {(sideKind === 'legacy' || sideKind === 'markdown') && (
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { type: 'heading' as const, label: 'Heading', icon: HeadingIcon },
                { type: 'paragraph' as const, label: 'Text', icon: Type },
                { type: 'example' as const, label: 'Example', icon: MessageSquareQuote },
                { type: 'quote' as const, label: 'Note', icon: Quote },
                { type: 'list' as const, label: 'List', icon: ListIcon },
                { type: 'table' as const, label: 'Table', icon: TableIcon },
                { type: 'image' as const, label: 'Image', icon: ImageIcon },
                { type: 'divider' as const, label: 'Line', icon: Minus },
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.type}
                    type="button"
                    onClick={() => handleAddBlock(side, blocks, btn.type)}
                    className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-zinc-800/80 border-zinc-700 text-zinc-300 hover:bg-zinc-700 hover:text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Plus className="w-3 h-3 opacity-70" />
                    <Icon className="w-3 h-3" />
                    <span>{btn.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {showRawSource && (
          <div className="space-y-1">
            <label className={`text-[11px] font-semibold ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              Raw CardMark ({side === 'q' ? 'Front q' : 'Back a'}):
            </label>
            <textarea
              rows={5}
              dir="auto"
              value={rawEditorString}
              onChange={(e) => {
                const rawText = e.target.value;
                const trimmed = rawText.trim();
                if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
                  try {
                    const parsed = JSON.parse(trimmed);
                    if (isCardMarkContentObject(parsed)) {
                      updateSideValue(side, parsed);
                      return;
                    }
                  } catch {
                    // Fall through to string if not valid JSON yet
                  }
                }
                updateSideValue(side, rawText);
              }}
              className={`w-full rounded-lg border p-2.5 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                isDark
                  ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>
        )}

        {sideKind === 'html' && sideDoc.v2Content?.type === 'html' ? (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label className={`text-[11px] font-semibold uppercase tracking-wide ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                HTML
              </label>
              <textarea
                rows={6}
                dir="ltr"
                value={sideDoc.v2Content.html}
                onChange={(e) =>
                  updateSideValue(side, {
                    type: 'html',
                    html: e.target.value,
                    css: sideDoc.v2Content?.type === 'html' ? sideDoc.v2Content.css || '' : '',
                  })
                }
                placeholder='<div class="cm-v2-card">...</div>'
                className={`w-full rounded-lg border p-2.5 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                  isDark ? 'bg-zinc-950 border-zinc-800 text-zinc-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
            </div>
            <div className="space-y-1">
              <label className={`text-[11px] font-semibold uppercase tracking-wide ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                CSS (Isolated / Scoped)
              </label>
              <textarea
                rows={5}
                dir="ltr"
                value={sideDoc.v2Content.css || ''}
                onChange={(e) =>
                  updateSideValue(side, {
                    type: 'html',
                    html: sideDoc.v2Content?.type === 'html' ? sideDoc.v2Content.html : '',
                    css: e.target.value,
                  })
                }
                placeholder='.cm-v2-card { padding: 24px; border-radius: 16px; }'
                className={`w-full rounded-lg border p-2.5 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                  isDark ? 'bg-zinc-950 border-zinc-800 text-zinc-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                }`}
              />
            </div>
          </div>
        ) : sideKind === 'svg' && sideDoc.v2Content?.type === 'svg' ? (
          <div className="space-y-1.5">
            <label className={`text-[11px] font-semibold uppercase tracking-wide ${isDark ? 'text-zinc-400' : 'text-slate-600'}`}>
              SVG Markup (include viewBox for responsive scaling)
            </label>
            <textarea
              rows={8}
              dir="ltr"
              value={sideDoc.v2Content.content}
              onChange={(e) =>
                updateSideValue(side, {
                  type: 'svg',
                  content: e.target.value,
                })
              }
              placeholder='<svg viewBox="0 0 400 180" xmlns="http://www.w3.org/2000/svg">...</svg>'
              className={`w-full rounded-lg border p-2.5 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                isDark ? 'bg-zinc-950 border-zinc-800 text-zinc-100' : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>
        ) : sideKind === 'mixed' && sideDoc.v2Content?.type === 'mixed' ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>Add block:</span>
              <button
                type="button"
                onClick={() =>
                  updateSideValue(side, {
                    type: 'mixed',
                    blocks: [...(sideDoc.v2Content?.type === 'mixed' ? sideDoc.v2Content.blocks : []), { type: 'markdown', content: '# Heading\n\nText' }],
                  })
                }
                className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                + Markdown
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSideValue(side, {
                    type: 'mixed',
                    blocks: [
                      ...(sideDoc.v2Content?.type === 'mixed' ? sideDoc.v2Content.blocks : []),
                      { type: 'html', html: '<div class="cm-box">HTML Block</div>', css: '.cm-box { padding: 16px; border-radius: 12px; background: #1e293b; }' },
                    ],
                  })
                }
                className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                + HTML / CSS
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSideValue(side, {
                    type: 'mixed',
                    blocks: [
                      ...(sideDoc.v2Content?.type === 'mixed' ? sideDoc.v2Content.blocks : []),
                      { type: 'svg', content: '<svg viewBox="0 0 300 120" xmlns="http://www.w3.org/2000/svg"><circle cx="150" cy="60" r="35" fill="#6366f1"/></svg>' },
                    ],
                  })
                }
                className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  isDark ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                + SVG
              </button>
            </div>

            {sideDoc.v2Content.blocks.map((mBlk, mIdx) => {
              const mixedBlocks = sideDoc.v2Content?.type === 'mixed' ? sideDoc.v2Content.blocks : [];
              const updateMixedBlock = (nextBlk: CardMarkMixedBlock) => {
                updateSideValue(side, {
                  type: 'mixed',
                  blocks: mixedBlocks.map((b, i) => (i === mIdx ? nextBlk : b)),
                });
              };
              const moveMixedBlock = (dir: -1 | 1) => {
                const target = mIdx + dir;
                if (target < 0 || target >= mixedBlocks.length) return;
                const copy = [...mixedBlocks];
                const [moved] = copy.splice(mIdx, 1);
                copy.splice(target, 0, moved);
                updateSideValue(side, { type: 'mixed', blocks: copy });
              };
              const deleteMixedBlock = () => {
                updateSideValue(side, {
                  type: 'mixed',
                  blocks: mixedBlocks.filter((_, i) => i !== mIdx),
                });
              };

              return (
                <div
                  key={mIdx}
                  className={`rounded-lg border p-2.5 space-y-2 ${
                    isDark ? 'bg-zinc-950/60 border-zinc-800' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                      #{mIdx + 1} • {mBlk.type}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={mIdx === 0}
                        onClick={() => moveMixedBlock(-1)}
                        className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={mIdx === mixedBlocks.length - 1}
                        onClick={() => moveMixedBlock(1)}
                        className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={deleteMixedBlock}
                        className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                        title="Delete block"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {mBlk.type === 'markdown' && (
                    <textarea
                      rows={4}
                      dir="auto"
                      value={mBlk.content}
                      onChange={(e) => updateMixedBlock({ type: 'markdown', content: e.target.value })}
                      className={`w-full rounded border p-2 text-xs font-mono ${
                        isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                  )}
                  {mBlk.type === 'html' && (
                    <div className="space-y-2">
                      <textarea
                        rows={4}
                        dir="ltr"
                        value={mBlk.html}
                        onChange={(e) => updateMixedBlock({ type: 'html', html: e.target.value, css: mBlk.css })}
                        placeholder="HTML..."
                        className={`w-full rounded border p-2 text-xs font-mono ${
                          isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                      />
                      <textarea
                        rows={3}
                        dir="ltr"
                        value={mBlk.css || ''}
                        onChange={(e) => updateMixedBlock({ type: 'html', html: mBlk.html, css: e.target.value })}
                        placeholder="CSS..."
                        className={`w-full rounded border p-2 text-xs font-mono ${
                          isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                      />
                    </div>
                  )}
                  {mBlk.type === 'svg' && (
                    <textarea
                      rows={5}
                      dir="ltr"
                      value={mBlk.content}
                      onChange={(e) => updateMixedBlock({ type: 'svg', content: e.target.value })}
                      placeholder="<svg viewBox=...>...</svg>"
                      className={`w-full rounded border p-2 text-xs font-mono ${
                        isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : blocks.length === 0 ? (
          <div
            className={`text-xs py-6 text-center rounded-lg border border-dashed ${
              isDark ? 'border-zinc-800 text-zinc-500' : 'border-slate-200 text-slate-400'
            }`}
          >
            No blocks yet. Add a heading, text, example, list, table, or image above.
          </div>
        ) : (
          <div className="space-y-2.5">
            {blocks.map((block, bIdx) => {
              const isTextCapable =
                block.type === 'heading' ||
                block.type === 'paragraph' ||
                block.type === 'example' ||
                block.type === 'quote';
              const blockRawText = isTextCapable ? getBlockText(block) : '';
              const sayMatches = isTextCapable ? extractSayMatchesFromText(blockRawText) : [];

              return (
                <div
                  key={`${block.id}_${bIdx}`}
                  className={`rounded-lg border p-2.5 space-y-2 transition-colors ${
                    isDark
                      ? 'bg-zinc-950/70 border-zinc-800 hover:border-zinc-700'
                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Block Header */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          block.type === 'heading'
                            ? 'bg-purple-500/15 text-purple-400'
                            : block.type === 'example'
                            ? 'bg-blue-500/15 text-blue-400'
                            : block.type === 'quote'
                            ? 'bg-amber-500/15 text-amber-400'
                            : block.type === 'image'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : block.type === 'table'
                            ? 'bg-cyan-500/15 text-cyan-400'
                            : 'bg-zinc-500/15 text-zinc-400'
                        }`}
                      >
                        {block.type === 'quote' ? 'Note >>>' : block.type}
                      </span>

                      {block.type === 'heading' && (
                        <select
                          value={block.level}
                          onChange={(e) => {
                            const lvl = Number(e.target.value) as 1 | 2 | 3;
                            const nextBlocks = blocks.map((b, i) =>
                              i === bIdx && b.type === 'heading' ? { ...b, level: lvl } : b
                            );
                            updateSideBlocks(side, nextBlocks);
                          }}
                          className={`text-[11px] rounded px-1.5 py-0.5 border ${
                            isDark
                              ? 'bg-zinc-900 border-zinc-700 text-zinc-200'
                              : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        >
                          <option value={1}>H1 (#)</option>
                          <option value={2}>H2 (##)</option>
                          <option value={3}>H3 (###)</option>
                        </select>
                      )}

                      {block.type === 'list' && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextBlocks = blocks.map((b, i) =>
                              i === bIdx && b.type === 'list' ? { ...b, ordered: !b.ordered } : b
                            );
                            updateSideBlocks(side, nextBlocks);
                          }}
                          className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                            isDark
                              ? 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {block.ordered ? '1. Numbered' : '- Bulleted'}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {isTextCapable && (
                        <>
                          <button
                            type="button"
                            onClick={() => insertTokenInBlock(side, blocks, bIdx, 'bold')}
                            title="Wrap with **bold**"
                            className={`px-1.5 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                              isDark
                                ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            B
                          </button>
                          <button
                            type="button"
                            onClick={() => insertTokenInBlock(side, blocks, bIdx, 'italic')}
                            title="Wrap with *italic*"
                            className={`px-1.5 py-0.5 rounded text-[11px] italic border cursor-pointer ${
                              isDark
                                ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            I
                          </button>
                          <button
                            type="button"
                            onClick={() => insertTokenInBlock(side, blocks, bIdx, 'code')}
                            title="Inline code `...`"
                            className={`px-1.5 py-0.5 rounded text-[11px] font-mono border cursor-pointer ${
                              isDark
                                ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {'` `'}
                          </button>
                          <button
                            type="button"
                            onClick={() => insertTokenInBlock(side, blocks, bIdx, 'blank')}
                            title="Interactive blank {{answer}}"
                            className="px-1.5 py-0.5 rounded text-[11px] font-mono border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            {'{{blank}}'}
                          </button>
                          <button
                            type="button"
                            onClick={() => insertTokenInBlock(side, blocks, bIdx, 'say')}
                            title="Add Piper voice [[say]] directive"
                            className="px-1.5 py-0.5 rounded text-[11px] font-medium border border-blue-500/40 bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 flex items-center gap-1 cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>Voice</span>
                          </button>
                          <label
                            title="Upload audio file & insert @[file]"
                            className={`px-1.5 py-0.5 rounded text-[11px] border cursor-pointer flex items-center gap-1 ${
                              isDark
                                ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <Upload className="w-3 h-3" />
                            <span>@[audio]</span>
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadAudioInsert(file, side, blocks, bIdx);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={bIdx === 0}
                        onClick={() => handleMoveBlock(side, blocks, bIdx, -1)}
                        className="p-1 rounded text-zinc-400 hover:text-zinc-200 disabled:opacity-30 cursor-pointer"
                        title="Move block up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={bIdx === blocks.length - 1}
                        onClick={() => handleMoveBlock(side, blocks, bIdx, 1)}
                        className="p-1 rounded text-zinc-400 hover:text-zinc-200 disabled:opacity-30 cursor-pointer"
                        title="Move block down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(side, blocks, bIdx)}
                        className="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        title="Delete block"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Block Body */}
                  {isTextCapable && (
                    <>
                      <textarea
                        rows={block.type === 'heading' ? 1 : Math.min(5, Math.max(2, blockRawText.split('\n').length))}
                        dir="auto"
                        value={blockRawText}
                        onFocus={(e) => {
                          activeTextareaRef.current = { el: e.target, side, blockIndex: bIdx };
                        }}
                        onChange={(e) => replaceBlockText(side, blocks, bIdx, e.target.value)}
                        className={`w-full rounded-md border px-2.5 py-2 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
                          block.type === 'example'
                            ? 'border-l-4 border-l-blue-500'
                            : block.type === 'quote'
                            ? 'border-l-4 border-l-amber-400'
                            : ''
                        } ${
                          isDark
                            ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                            : 'bg-white border-slate-200 text-slate-900'
                        }`}
                      />

                      {/* [[say]] Voice Chips */}
                      {sayMatches.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {sayMatches.map((sm, sIdx) => {
                              const isEditing =
                                editingSay?.side === side &&
                                editingSay?.blockIndex === bIdx &&
                                editingSay?.sayIndex === sIdx;
                              const isTesting = testingVoiceKey === sm.key;
                              return (
                                <div
                                  key={`${sm.key}_${sIdx}`}
                                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] border ${
                                    isEditing
                                      ? 'border-blue-500 bg-blue-500/20 text-blue-300'
                                      : isDark
                                      ? 'border-blue-500/30 bg-blue-500/10 text-blue-300'
                                      : 'border-blue-200 bg-blue-50 text-blue-700'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleTestVoice(sm.text, sm.voice, sm.speed, sm.key)}
                                    title="Test voice with Piper"
                                    className="hover:opacity-80 cursor-pointer"
                                  >
                                    {isTesting ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Play className="w-3 h-3 fill-current" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingSay(
                                        isEditing ? null : { side, blockIndex: bIdx, sayIndex: sIdx }
                                      )
                                    }
                                    className="font-medium truncate max-w-[200px] cursor-pointer"
                                  >
                                    “{sm.text}” • {sm.voice} • {sm.speed}x
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateSayDirective(side, blocks, bIdx, sIdx, (m) => m.text)
                                    }
                                    title="Remove [[say]] directive (keep text)"
                                    className="opacity-70 hover:opacity-100 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>

                          {editingSay?.side === side &&
                            editingSay?.blockIndex === bIdx &&
                            sayMatches[editingSay.sayIndex] && (() => {
                              const currentSay = sayMatches[editingSay.sayIndex];
                              return (
                                <div
                                  className={`p-2.5 rounded-lg border grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs ${
                                    isDark
                                      ? 'bg-zinc-900 border-blue-500/40 text-zinc-200'
                                      : 'bg-blue-50/70 border-blue-200 text-slate-800'
                                  }`}
                                >
                                  <div className="sm:col-span-2">
                                    <label className="text-[10px] font-bold uppercase opacity-70 block mb-1">
                                      Spoken Text
                                    </label>
                                    <input
                                      type="text"
                                      dir="auto"
                                      value={currentSay.text}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        handleUpdateSayDirective(
                                          side,
                                          blocks,
                                          bIdx,
                                          editingSay.sayIndex,
                                          (m) =>
                                            `[[say voice=${m.voice} lang=${m.lang} speed=${m.speed}]]${val}[[/say]]`
                                        );
                                      }}
                                      className={`w-full rounded px-2 py-1 text-xs border ${
                                        isDark
                                          ? 'bg-zinc-950 border-zinc-700 text-zinc-100'
                                          : 'bg-white border-slate-300 text-slate-900'
                                      }`}
                                    />
                                  </div>

                                  <div>
                                    <label className="text-[10px] font-bold uppercase opacity-70 block mb-1">
                                      Piper Voice Model
                                    </label>
                                    {availableVoices.length > 0 ? (
                                      <select
                                        value={currentSay.voice}
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          handleUpdateSayDirective(
                                            side,
                                            blocks,
                                            bIdx,
                                            editingSay.sayIndex,
                                            (m) =>
                                              `[[say voice=${v} lang=${m.lang} speed=${m.speed}]]${m.text}[[/say]]`
                                          );
                                        }}
                                        className={`w-full rounded px-2 py-1 text-xs border ${
                                          isDark
                                            ? 'bg-zinc-950 border-zinc-700 text-zinc-100'
                                            : 'bg-white border-slate-300 text-slate-900'
                                        }`}
                                      >
                                        {!availableVoices.some((v) => v.id === currentSay.voice) && (
                                          <option value={currentSay.voice}>{currentSay.voice}</option>
                                        )}
                                        {availableVoices.map((v) => (
                                          <option key={v.id} value={v.id}>
                                            {v.name || v.id}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <input
                                        type="text"
                                        value={currentSay.voice}
                                        onChange={(e) => {
                                          const v = e.target.value.trim() || 'en_US-lessac-medium';
                                          handleUpdateSayDirective(
                                            side,
                                            blocks,
                                            bIdx,
                                            editingSay.sayIndex,
                                            (m) =>
                                              `[[say voice=${v} lang=${m.lang} speed=${m.speed}]]${m.text}[[/say]]`
                                          );
                                        }}
                                        className={`w-full rounded px-2 py-1 text-xs border font-mono ${
                                          isDark
                                            ? 'bg-zinc-950 border-zinc-700 text-zinc-100'
                                            : 'bg-white border-slate-300 text-slate-900'
                                        }`}
                                      />
                                    )}
                                  </div>

                                  <div className="flex items-end gap-2">
                                    <div className="flex-1">
                                      <label className="text-[10px] font-bold uppercase opacity-70 block mb-1">
                                        Speed ({currentSay.speed}x)
                                      </label>
                                      <input
                                        type="range"
                                        min="0.5"
                                        max="1.6"
                                        step="0.05"
                                        value={currentSay.speed}
                                        onChange={(e) => {
                                          const sp = Number(e.target.value);
                                          handleUpdateSayDirective(
                                            side,
                                            blocks,
                                            bIdx,
                                            editingSay.sayIndex,
                                            (m) =>
                                              `[[say voice=${m.voice} lang=${m.lang} speed=${sp}]]${m.text}[[/say]]`
                                          );
                                        }}
                                        className="w-full"
                                      />
                                    </div>
                                    <div className="w-20">
                                      <label className="text-[10px] font-bold uppercase opacity-70 block mb-1">
                                        Lang
                                      </label>
                                      <input
                                        type="text"
                                        value={currentSay.lang}
                                        onChange={(e) => {
                                          const lg = e.target.value.trim() || 'en-US';
                                          handleUpdateSayDirective(
                                            side,
                                            blocks,
                                            bIdx,
                                            editingSay.sayIndex,
                                            (m) =>
                                              `[[say voice=${m.voice} lang=${lg} speed=${m.speed}]]${m.text}[[/say]]`
                                          );
                                        }}
                                        className={`w-full rounded px-2 py-1 text-xs border font-mono ${
                                          isDark
                                            ? 'bg-zinc-950 border-zinc-700 text-zinc-100'
                                            : 'bg-white border-slate-300 text-slate-900'
                                        }`}
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}
                        </div>
                      )}
                    </>
                  )}

                  {block.type === 'list' && (
                    <div className="space-y-1.5">
                      {block.items.map((itemInlines, iIdx) => {
                        const itemText = inlineToCardMark(itemInlines);
                        return (
                          <div key={iIdx} className="flex items-center gap-1.5">
                            <span className="text-[11px] font-mono opacity-60 w-5 text-center shrink-0">
                              {block.ordered ? `${iIdx + 1}.` : '•'}
                            </span>
                            <input
                              type="text"
                              dir="auto"
                              value={itemText}
                              onChange={(e) => {
                                const parsed = parseCardMarkDocument(e.target.value).blocks[0];
                                const nextInlines =
                                  parsed && 'inlines' in parsed
                                    ? parsed.inlines
                                    : [{ type: 'text' as const, text: e.target.value }];
                                const nextItems = block.items.map((it, k) =>
                                  k === iIdx ? nextInlines : it
                                );
                                const nextBlocks = blocks.map((b, k) =>
                                  k === bIdx && b.type === 'list' ? { ...b, items: nextItems } : b
                                );
                                updateSideBlocks(side, nextBlocks);
                              }}
                              className={`flex-1 rounded px-2 py-1 text-xs border ${
                                isDark
                                  ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                                  : 'bg-white border-slate-200 text-slate-900'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextItems = block.items.filter((_, k) => k !== iIdx);
                                const nextBlocks = blocks.map((b, k) =>
                                  k === bIdx && b.type === 'list' ? { ...b, items: nextItems } : b
                                );
                                updateSideBlocks(side, nextBlocks);
                              }}
                              className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          const nextItems = [...block.items, [{ type: 'text' as const, text: 'New item' }]];
                          const nextBlocks = blocks.map((b, k) =>
                            k === bIdx && b.type === 'list' ? { ...b, items: nextItems } : b
                          );
                          updateSideBlocks(side, nextBlocks);
                        }}
                        className="text-[11px] text-blue-400 hover:text-blue-300 flex items-center gap-1 pt-0.5 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add list item</span>
                      </button>
                    </div>
                  )}

                  {block.type === 'table' && (
                    <div className="space-y-2 overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr>
                            {block.headers.map((h, cIdx) => (
                              <th key={cIdx} className="p-1">
                                <input
                                  type="text"
                                  dir="auto"
                                  value={inlineToCardMark(h)}
                                  onChange={(e) => {
                                    const parsed = parseCardMarkDocument(e.target.value).blocks[0];
                                    const cellInlines =
                                      parsed && 'inlines' in parsed
                                        ? parsed.inlines
                                        : [{ type: 'text' as const, text: e.target.value }];
                                    const nextHeaders = block.headers.map((hdr, k) =>
                                      k === cIdx ? cellInlines : hdr
                                    );
                                    const nextBlocks = blocks.map((b, k) =>
                                      k === bIdx && b.type === 'table'
                                        ? { ...b, headers: nextHeaders }
                                        : b
                                    );
                                    updateSideBlocks(side, nextBlocks);
                                  }}
                                  className={`w-full rounded px-2 py-1 font-bold border ${
                                    isDark
                                      ? 'bg-zinc-900 border-zinc-700 text-zinc-100'
                                      : 'bg-white border-slate-300 text-slate-900'
                                  }`}
                                />
                              </th>
                            ))}
                            <th className="w-6" />
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="p-1">
                                  <input
                                    type="text"
                                    dir="auto"
                                    value={inlineToCardMark(cell)}
                                    onChange={(e) => {
                                      const parsed = parseCardMarkDocument(e.target.value).blocks[0];
                                      const cellInlines =
                                        parsed && 'inlines' in parsed
                                          ? parsed.inlines
                                          : [{ type: 'text' as const, text: e.target.value }];
                                      const nextRows = block.rows.map((rw, rk) =>
                                        rk === rIdx
                                          ? rw.map((cl, ck) => (ck === cIdx ? cellInlines : cl))
                                          : rw
                                      );
                                      const nextBlocks = blocks.map((b, k) =>
                                        k === bIdx && b.type === 'table'
                                          ? { ...b, rows: nextRows }
                                          : b
                                      );
                                      updateSideBlocks(side, nextBlocks);
                                    }}
                                    className={`w-full rounded px-2 py-1 border ${
                                      isDark
                                        ? 'bg-zinc-950 border-zinc-800 text-zinc-200'
                                        : 'bg-white border-slate-200 text-slate-800'
                                    }`}
                                  />
                                </td>
                              ))}
                              <td className="p-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextRows = block.rows.filter((_, rk) => rk !== rIdx);
                                    const nextBlocks = blocks.map((b, k) =>
                                      k === bIdx && b.type === 'table'
                                        ? { ...b, rows: nextRows }
                                        : b
                                    );
                                    updateSideBlocks(side, nextBlocks);
                                  }}
                                  className="text-rose-400 hover:text-rose-300 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="flex items-center gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            const emptyRow = block.headers.map(() => [
                              { type: 'text' as const, text: '...' },
                            ]);
                            const nextBlocks = blocks.map((b, k) =>
                              k === bIdx && b.type === 'table'
                                ? { ...b, rows: [...b.rows, emptyRow] }
                                : b
                            );
                            updateSideBlocks(side, nextBlocks);
                          }}
                          className="text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add row</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextHeaders = [
                              ...block.headers,
                              [{ type: 'text' as const, text: `Col ${block.headers.length + 1}` }],
                            ];
                            const nextRows = block.rows.map((r) => [
                              ...r,
                              [{ type: 'text' as const, text: '...' }],
                            ]);
                            const nextBlocks = blocks.map((b, k) =>
                              k === bIdx && b.type === 'table'
                                ? { ...b, headers: nextHeaders, rows: nextRows }
                                : b
                            );
                            updateSideBlocks(side, nextBlocks);
                          }}
                          className="text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add column</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {block.type === 'image' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] font-bold uppercase opacity-60 block mb-1">
                          Image Path / Filename / URL
                        </label>
                        <input
                          type="text"
                          value={block.src}
                          onChange={(e) => {
                            const nextSrc = e.target.value;
                            const nextBlocks = blocks.map((b, k) =>
                              k === bIdx && b.type === 'image' ? { ...b, src: nextSrc } : b
                            );
                            updateSideBlocks(side, nextBlocks);
                          }}
                          placeholder="/path/to/cell.png or cell.png"
                          className={`w-full rounded px-2 py-1.5 border font-mono ${
                            isDark
                              ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                              : 'bg-white border-slate-200 text-slate-900'
                          }`}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase opacity-60 block mb-1">
                          Caption / Alt Text
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="auto"
                            value={block.alt}
                            onChange={(e) => {
                              const nextAlt = e.target.value;
                              const nextBlocks = blocks.map((b, k) =>
                                k === bIdx && b.type === 'image' ? { ...b, alt: nextAlt } : b
                              );
                              updateSideBlocks(side, nextBlocks);
                            }}
                            placeholder="Description..."
                            className={`flex-1 rounded px-2 py-1.5 border ${
                              isDark
                                ? 'bg-zinc-900 border-zinc-800 text-zinc-100'
                                : 'bg-white border-slate-200 text-slate-900'
                            }`}
                          />
                          <label className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer shrink-0 flex items-center gap-1">
                            {uploadingMedia ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>Browse</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadImageForBlock(file, side, blocks, bIdx);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>

                      {(() => {
                        const resolved =
                          mergedImageAssets[block.src] ||
                          mergedImageAssets[sanitizeLocalImageFileName(block.src)];
                        const imgSrc =
                          resolved?.dataUri ||
                          (/^https?:\/\//i.test(block.src) ? block.src : undefined);
                        if (!imgSrc) return null;
                        return (
                          <div className="sm:col-span-2 pt-1">
                            <img
                              src={imgSrc}
                              alt={block.alt}
                              className="max-h-36 rounded-md border border-zinc-700 object-contain bg-black/20 p-1"
                            />
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {block.type === 'divider' && (
                    <div className="py-1 flex items-center gap-2 text-[11px] opacity-60">
                      <div className="flex-1 h-px bg-current" />
                      <span className="font-mono">--- Divider ---</span>
                      <div className="flex-1 h-px bg-current" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      {/* Top Toolbar */}
      <div
        className={`rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
          isDark ? 'bg-zinc-900/90 border-zinc-800' : 'bg-white border-slate-200 shadow-2xs'
        }`}
      >
        <div className="flex items-center gap-2 flex-wrap">
          {typeof totalCards === 'number' && totalCards > 1 && (
            <div className="flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={onPrevious}
                disabled={!onPrevious || (cardIndex ?? 0) <= 0}
                className={`p-1.5 rounded-lg border disabled:opacity-35 cursor-pointer ${
                  isDark
                    ? 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono font-semibold px-1.5">
                {(cardIndex ?? 0) + 1} / {totalCards}
              </span>
              <button
                type="button"
                onClick={onNext}
                disabled={!onNext || (cardIndex ?? 0) >= totalCards - 1}
                className={`p-1.5 rounded-lg border disabled:opacity-35 cursor-pointer ${
                  isDark
                    ? 'border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Layout Mode */}
          <div
            className={`inline-flex rounded-lg p-0.5 border ${
              isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            {[
              { id: 'split' as const, label: 'Split', icon: Columns },
              { id: 'edit' as const, label: 'Editor', icon: Edit3 },
              { id: 'preview' as const, label: 'Preview', icon: Eye },
            ].map((m) => {
              const Icon = m.icon;
              const active = layoutMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLayoutMode(m.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : isDark
                      ? 'text-zinc-400 hover:text-zinc-100'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Side Filter */}
          <div
            className={`inline-flex rounded-lg p-0.5 border ${
              isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-slate-100 border-slate-200'
            }`}
          >
            {(['both', 'front', 'back'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setActiveSide(s)}
                className={`px-2 py-1 rounded-md text-xs font-medium capitalize cursor-pointer ${
                  activeSide === s
                    ? isDark
                      ? 'bg-zinc-800 text-white'
                      : 'bg-white text-slate-900 shadow-2xs'
                    : isDark
                    ? 'text-zinc-400 hover:text-zinc-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Mobile / Desktop Preview Width */}
          {layoutMode !== 'edit' && (
            <div
              className={`inline-flex rounded-lg p-0.5 border ${
                isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setViewMode('desktop')}
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'desktop'
                    ? 'bg-blue-600 text-white'
                    : isDark
                    ? 'text-zinc-400'
                    : 'text-slate-600'
                }`}
                title="Desktop preview"
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('mobile')}
                className={`p-1.5 rounded-md cursor-pointer ${
                  viewMode === 'mobile'
                    ? 'bg-blue-600 text-white'
                    : isDark
                    ? 'text-zinc-400'
                    : 'text-slate-600'
                }`}
                title="Mobile preview"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowRawSource((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
              showRawSource
                ? 'border-blue-500/50 bg-blue-500/15 text-blue-400'
                : isDark
                ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                : 'border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Raw CardMark</span>
          </button>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`text-[11px] font-mono px-2 py-1 rounded border ${
              isDark
                ? 'bg-zinc-950 border-zinc-800 text-zinc-400'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            Minimal Dark
          </span>

          {onGenerateAudio && allSayDirectivesCount > 0 && (
            <button
              type="button"
              disabled={isGeneratingAudio}
              onClick={onGenerateAudio}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
            >
              {isGeneratingAudio ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>Generate Audio ({allSayDirectivesCount})</span>
            </button>
          )}

          {onSaveToAnki && (
            <button
              type="button"
              disabled={isSaving || allParseErrors.length > 0}
              onClick={onSaveToAnki}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-1.5 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{noteId ? 'Update in Anki' : 'Create in Anki'}</span>
            </button>
          )}

          {noteId && onOpenInAnki && (
            <button
              type="button"
              onClick={() => onOpenInAnki(noteId)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 cursor-pointer ${
                isDark
                  ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Anki #{noteId}</span>
            </button>
          )}
        </div>
      </div>

      {/* Deck & Tags Bar */}
      <div
        className={`rounded-xl border px-3 py-2 flex flex-wrap items-center gap-3 ${
          isDark ? 'bg-zinc-900/60 border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2 min-w-[210px]">
          <span className={`text-[11px] font-bold uppercase ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
            Deck:
          </span>
          <input
            type="text"
            list="cardmark-editor-decks"
            value={deck}
            onChange={(e) => onChange({ q, a, deck: e.target.value, tags })}
            className={`flex-1 rounded-md border px-2 py-1 text-xs ${
              isDark
                ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          />
          {availableDecks.length > 0 && (
            <datalist id="cardmark-editor-decks">
              {availableDecks.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap flex-1">
          <Tag className={`w-3.5 h-3.5 ${isDark ? 'text-zinc-500' : 'text-slate-400'}`} />
          {tags.map((tg) => (
            <span
              key={tg}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                isDark
                  ? 'bg-zinc-800 border-zinc-700 text-zinc-200'
                  : 'bg-slate-100 border-slate-200 text-slate-800'
              }`}
            >
              <span>{tg}</span>
              <button
                type="button"
                onClick={() => handleRemoveTag(tg)}
                className="opacity-65 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <input
            type="text"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddTag();
              }
            }}
            placeholder="Add tag + Enter"
            className={`w-28 rounded-md border px-2 py-0.5 text-[11px] ${
              isDark
                ? 'bg-zinc-950 border-zinc-800 text-zinc-200 placeholder-zinc-600'
                : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
            }`}
          />
        </div>
      </div>

      {/* Status & Parse Errors */}
      {(statusMessage || statusError || allParseErrors.length > 0) && (
        <div className="space-y-1.5">
          {statusMessage && (
            <div className="px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
          {statusError && (
            <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{statusError}</span>
            </div>
          )}
          {allParseErrors.length > 0 && (
            <div className="px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 text-xs space-y-1">
              {allParseErrors.map((err, i) => (
                <div key={i} className="flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {err.field ? `[${err.field}] ` : ''}
                    {err.line ? `Line ${err.line}: ` : ''}
                    {err.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split / Single Content Area */}
      <div
        className={`flex-1 min-h-0 grid gap-3 ${
          layoutMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* Visual Block Editor Pane */}
        {layoutMode !== 'preview' && (
          <div className="space-y-3 overflow-y-auto pr-0.5">
            {(activeSide === 'both' || activeSide === 'front') &&
              renderSideBlocksEditor('q', 'Question / Front Side', qDoc.blocks)}
            {(activeSide === 'both' || activeSide === 'back') &&
              renderSideBlocksEditor('a', 'Answer / Back Side', aDoc.blocks)}
          </div>
        )}

        {/* Live Minimal Dark Card Preview Pane */}
        {layoutMode !== 'edit' && (
          <div
            className={`rounded-xl border p-3 overflow-y-auto flex flex-col items-center ${
              isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-slate-200/70 border-slate-300'
            }`}
          >
            <style>{scopedPreviewCss}</style>
            <div
              ref={previewContainerRef}
              onClick={handlePreviewClick}
              onKeyDown={handlePreviewKeyDown}
              className={`cm-preview-root w-full transition-all ${
                viewMode === 'mobile' ? 'max-w-[385px]' : 'max-w-full'
              }`}
            >
              <div className="cm-card-wrapper">
                <div className="cm-card">
                  {(activeSide === 'both' || activeSide === 'front') && (
                    <div
                      className={activeSide === 'both' ? 'cm-back-question' : ''}
                      dangerouslySetInnerHTML={{ __html: frontPreviewHtml }}
                    />
                  )}
                  {activeSide === 'both' && <hr className="cm-divider cm-qa-divider" />}
                  {(activeSide === 'both' || activeSide === 'back') && (
                    <div dangerouslySetInnerHTML={{ __html: backPreviewHtml }} />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
