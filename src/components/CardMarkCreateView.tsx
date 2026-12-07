import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Upload,
  Plus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Volume2,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  ExternalLink,
  Save,
  Bold,
  Italic,
  Strikethrough,
  Code2,
  X,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  ArrowLeftRight,
  Heading as HeadingIcon,
  Type,
  MessageSquareQuote,
  Quote,
  List as ListIcon,
  Table as TableIcon,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Eye,
  Edit3,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { AppSettings, AppTheme } from '../types';
import {
  CARDMARK_MINIMAL_DARK_CSS,
  CardMarkBlock,
  CardMarkInline,
  CardMarkManagedCard,
  CardMarkResolvedAudioAsset,
  CardMarkResolvedImageAsset,
  CardMarkValue,
  SAMPLE_CARDMARK_JSON,
  blocksToCardMark,
  computeSayKey,
  extractCardTitleFromCardMark,
  inlineToCardMark,
  isCardMarkContentObject,
  parseCardMarkDocument,
  renderCardMarkHtml,
  sanitizeAudioFileName,
  serializeCardMarkBatchJson,
  serializeCardMarkStream,
  validateAndParseCardMarkJson,
} from '../cardmark';
import {
  getAnkiDecks,
  getTTSVoices,
  importCardMarkBatch,
  openInAnki,
  previewCardMark,
  synthesizeCardMarkTts,
  updateCardMarkNote,
  uploadCardMarkMedia,
} from '../services/api';
import type { PiperVoice } from '../../server/piper';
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

function escapeHtmlStr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodePreviewBlankAnswers(attr: string | null): string[] {
  if (!attr) return [];
  return attr
    .split('|||')
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizePreviewBlankAns(val: string): string {
  return val.trim().replace(/\s+/g, ' ').toLowerCase();
}

function parseSingleInlineLine(raw: string): CardMarkInline[] {
  if (!raw) return [{ type: 'text', text: '' }];
  const parsedDoc = parseCardMarkDocument(raw.replace(/\n+/g, '\n'));
  const combined: CardMarkInline[] = [];
  parsedDoc.blocks.forEach((b, idx) => {
    if (idx > 0) combined.push({ type: 'text', text: '\n' });
    if ('inlines' in b) combined.push(...b.inlines);
  });
  return combined.length > 0 ? combined : [{ type: 'text', text: raw }];
}

function domChildrenToCardMark(parent: Node): string {
  let out = '';
  const children = Array.from(parent.childNodes);
  for (let idx = 0; idx < children.length; idx++) {
    const child = children[idx];
    if (child.nodeType === Node.TEXT_NODE) {
      out += (child.textContent || '').replace(/\u00A0/g, ' ');
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as HTMLElement;

    const rawToken = el.getAttribute('data-cm-raw');
    if (rawToken !== null) {
      out += rawToken;
      continue;
    }

    const tag = el.tagName.toUpperCase();
    if (tag === 'BR') {
      // Skip trailing sentinel <br> browsers add at end of contentEditable
      if (idx === children.length - 1) continue;
      out += '\n';
      continue;
    }

    const inner = domChildrenToCardMark(el);
    if (tag === 'STRONG' || tag === 'B') {
      out += inner ? `**${inner}**` : '';
    } else if (tag === 'EM' || tag === 'I') {
      out += inner ? `*${inner}*` : '';
    } else if (tag === 'DEL' || tag === 'S' || tag === 'STRIKE') {
      out += inner ? `~~${inner}~~` : '';
    } else if (tag === 'CODE') {
      const codeTxt = (el.textContent || '').replace(/\u00A0/g, ' ');
      out += codeTxt ? `\`${codeTxt}\`` : '';
    } else if (tag === 'DIV' || tag === 'P') {
      if (idx > 0 && !out.endsWith('\n')) out += '\n';
      out += inner;
    } else {
      out += inner;
    }
  }
  return out;
}

function buildSayChipHtml(params: {
  text: string;
  voice: string;
  lang: string;
  speed: number;
  key: string;
  cardIsDark: boolean;
  hasAudio: boolean;
  isPlaying: boolean;
  isSynthPlay: boolean;
  isRegen: boolean;
  errMsg?: string;
}): string {
  const {
    text,
    voice,
    lang,
    speed,
    key,
    cardIsDark,
    hasAudio,
    isPlaying,
    isSynthPlay,
    isRegen,
    errMsg,
  } = params;
  const rawTag = `[[say voice=${voice} lang=${lang} speed=${speed}]]${text}[[/say]]`;
  const chipCls = cardIsDark
    ? 'inline-flex flex-wrap items-center gap-1.5 px-1.5 py-0.5 rounded-md border align-baseline mx-0.5 bg-blue-500/10 border-blue-500/25 text-zinc-100 select-none'
    : 'inline-flex flex-wrap items-center gap-1.5 px-1.5 py-0.5 rounded-md border align-baseline mx-0.5 bg-blue-50/80 border-blue-200 text-slate-900 select-none';
  const playBtnCls = isPlaying
    ? 'inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer bg-blue-600 text-white'
    : hasAudio
    ? cardIsDark
      ? 'inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35'
      : 'inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
    : cardIsDark
    ? 'inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer bg-blue-500/20 text-blue-300 hover:bg-blue-500/35'
    : 'inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer bg-blue-100 text-blue-700 hover:bg-blue-200';
  const regenBtnCls = cardIsDark
    ? 'inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
    : 'inline-flex items-center justify-center rounded-full p-1 transition-colors cursor-pointer text-slate-500 hover:text-slate-900 hover:bg-slate-200';

  const speakerSvg = isSynthPlay
    ? '<svg class="w-2.5 h-2.5 sm:w-3 sm:h-3 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>'
    : '<svg class="w-2.5 h-2.5 sm:w-3 sm:h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';

  const regenSvg = `<svg class="w-2.5 h-2.5 sm:w-3 sm:h-3 ${isRegen ? 'animate-spin text-blue-400' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>`;

  const errHtml = errMsg
    ? `<span class="inline-flex items-center gap-0.5 text-[10px] text-rose-400 font-medium" title="${escapeHtmlStr(errMsg)}">! ${escapeHtmlStr(errMsg.slice(0, 28))}</span>`
    : '';

  return `<span contenteditable="false" data-cm-raw="${escapeHtmlStr(rawTag)}" data-cm-say-key="${escapeHtmlStr(key)}" data-cm-say-text="${escapeHtmlStr(text)}" data-cm-say-voice="${escapeHtmlStr(voice)}" data-cm-say-lang="${escapeHtmlStr(lang)}" data-cm-say-speed="${speed}" class="${chipCls}"><span class="cm-ce-say-text cursor-text" title="Double-click to edit spoken text">${escapeHtmlStr(text)}</span><span class="inline-flex items-center gap-0.5"><button type="button" tabindex="-1" data-cm-action="play" title="${escapeHtmlStr(hasAudio ? `Play (${voice} • ${speed}x)` : `Generate & play (${voice} • ${speed}x)`)}" class="${playBtnCls}">${speakerSvg}</button><button type="button" tabindex="-1" data-cm-action="regen" title="Regenerate this audio segment" class="${regenBtnCls}">${regenSvg}</button></span>${errHtml}</span>`;
}

function buildEditableHtml(
  inlines: CardMarkInline[],
  side: 'q' | 'a',
  opts: {
    cardIsDark: boolean;
    mergedAudioAssets: Record<string, CardMarkResolvedAudioAsset>;
    mergedImageAssets: Record<string, CardMarkResolvedImageAsset>;
    playingAudioKey: string | null;
    synthesizingPlayKey: string | null;
    regeneratingAudioKeys: Record<string, boolean>;
    audioErrors: Record<string, string>;
    blankInputs: Record<string, string>;
    blankResults: Record<string, 'correct' | 'incorrect' | null>;
  }
): string {
  return inlines
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtmlStr(node.text).replace(/\n/g, '<br />');
        case 'bold':
          return `<strong>${buildEditableHtml(node.children, side, opts)}</strong>`;
        case 'italic':
          return `<em>${buildEditableHtml(node.children, side, opts)}</em>`;
        case 'strike':
          return `<del>${buildEditableHtml(node.children, side, opts)}</del>`;
        case 'code':
          return `<code dir="ltr" class="font-mono text-[0.88em] px-1.5 py-0.5 rounded border mx-0.5 ${
            opts.cardIsDark ? 'bg-zinc-950 border-zinc-700 text-zinc-200' : 'bg-zinc-100 border-zinc-200 text-zinc-800'
          }">${escapeHtmlStr(node.text)}</code>`;
        case 'say': {
          const asset = opts.mergedAudioAssets[node.key];
          return buildSayChipHtml({
            text: node.text,
            voice: node.voice,
            lang: node.lang,
            speed: node.speed,
            key: node.key,
            cardIsDark: opts.cardIsDark,
            hasAudio: Boolean(asset?.base64),
            isPlaying: opts.playingAudioKey === node.key,
            isSynthPlay: opts.synthesizingPlayKey === node.key,
            isRegen: Boolean(opts.regeneratingAudioKeys[node.key]),
            errMsg: opts.audioErrors[node.key] || asset?.error,
          });
        }
        case 'audio': {
          const cleanName = sanitizeAudioFileName(node.ref);
          const asset = opts.mergedAudioAssets[node.ref] || opts.mergedAudioAssets[cleanName];
          const errKey = `ref:${node.ref}`;
          const isPlaying = opts.playingAudioKey === errKey;
          const btnCls = isPlaying
            ? 'bg-blue-600 border-blue-500 text-white'
            : asset?.base64
            ? opts.cardIsDark
              ? 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
              : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
            : opts.cardIsDark
            ? 'bg-zinc-900 border-zinc-800 text-zinc-500'
            : 'bg-slate-50 border-slate-200 text-slate-400';
          return `<span contenteditable="false" data-cm-raw="@[${escapeHtmlStr(node.ref)}]" class="inline-flex items-center gap-1 align-middle mx-0.5 select-none"><button type="button" tabindex="-1" data-cm-action="audio-ref" data-cm-audio-ref="${escapeHtmlStr(node.ref)}" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-medium border cursor-pointer ${btnCls}"><svg class="w-2.5 h-2.5 sm:w-3 sm:h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg><span>${escapeHtmlStr(cleanName)}</span></button></span>`;
        }
        case 'blank': {
          const bKey = `${side}_${node.index}`;
          const status = opts.blankResults[bKey];
          const val = opts.blankInputs[bKey] ?? '';
          const orderHtml =
            typeof node.order === 'number'
              ? `<span class="text-[10px] font-bold px-1 py-0.5 rounded border ${
                  opts.cardIsDark
                    ? 'bg-blue-500/15 border-blue-500/30 text-blue-300'
                    : 'bg-blue-50 border-blue-200 text-blue-700'
                }">${node.order}</span>`
              : '';
          const inputCls =
            status === 'correct'
              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
              : status === 'incorrect'
              ? 'border-rose-500 bg-rose-500/15 text-rose-300'
              : opts.cardIsDark
              ? 'border-zinc-600 bg-zinc-950 text-zinc-100 focus:border-blue-500'
              : 'border-slate-300 bg-slate-50 text-slate-900 focus:border-blue-500';
          const ansHtml =
            status === 'incorrect'
              ? `<span class="text-[11px] font-semibold text-emerald-400">${escapeHtmlStr(node.acceptedAnswers.join(' / '))}</span>`
              : '';
          return `<span contenteditable="false" data-cm-raw="{{${escapeHtmlStr(node.raw)}}}" class="inline-flex items-center gap-1 align-middle mx-1 select-none">${orderHtml}<input type="text" dir="auto" data-cm-blank-input="${escapeHtmlStr(bKey)}" data-cm-blank-side="${side}" value="${escapeHtmlStr(val)}" placeholder="${escapeHtmlStr(node.order ? `#${node.order}` : '...')}" class="w-28 sm:w-32 px-2 py-0.5 text-xs sm:text-sm font-medium rounded border outline-none text-center transition-colors ${inputCls}" />${ansHtml}</span>`;
        }
        case 'image': {
          const resolved = opts.mergedImageAssets[node.src];
          const isHttp = /^https?:\/\//i.test(node.src);
          const imgSrc = resolved?.dataUri || (isHttp ? node.src : '');
          const rawImg = `![${node.alt}](${node.src})`;
          if (imgSrc) {
            return `<span contenteditable="false" data-cm-raw="${escapeHtmlStr(rawImg)}" class="inline-block align-middle mx-1"><img src="${escapeHtmlStr(imgSrc)}" alt="${escapeHtmlStr(node.alt)}" class="inline-block max-h-24 rounded border border-zinc-700/40 object-contain" /></span>`;
          }
          return `<span contenteditable="false" data-cm-raw="${escapeHtmlStr(rawImg)}" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-dashed text-[11px] mx-1 ${
            opts.cardIsDark ? 'border-zinc-700 text-zinc-400' : 'border-slate-300 text-slate-500'
          }">[${escapeHtmlStr(node.alt || node.src)}]</span>`;
        }
        default:
          return '';
      }
    })
    .join('');
}

interface CardMarkEditableSpanProps {
  inlines: CardMarkInline[];
  side: 'q' | 'a';
  tagName?: 'h1' | 'h2' | 'h3' | 'p' | 'div' | 'span';
  dir?: 'auto' | 'ltr' | 'rtl';
  className?: string;
  placeholder?: string;
  singleLine?: boolean;
  cardIsDark: boolean;
  mergedAudioAssets: Record<string, CardMarkResolvedAudioAsset>;
  mergedImageAssets: Record<string, CardMarkResolvedImageAsset>;
  playingAudioKey: string | null;
  synthesizingPlayKey: string | null;
  regeneratingAudioKeys: Record<string, boolean>;
  audioErrors: Record<string, string>;
  blankInputs: Record<string, string>;
  blankResults: Record<string, 'correct' | 'incorrect' | null>;
  availableVoices: PiperVoice[];
  onChangeCardMark: (newInlineCardMark: string) => void;
  onFocusElement?: (el: HTMLElement, syncFn: () => void) => void;
  onBlurElement?: () => void;
  onPlaySay: (text: string, voice: string, speed: number, key: string) => void;
  onRegenSay: (text: string, voice: string, speed: number, key: string) => void;
  onPlayAudioRef: (ref: string) => void;
  onBlankInputChange: (bKey: string, value: string) => void;
  onEvaluateBlanks: (side: 'q' | 'a') => void;
}

const CardMarkEditableSpan: React.FC<CardMarkEditableSpanProps> = ({
  inlines,
  side,
  tagName = 'p',
  dir = 'auto',
  className = '',
  placeholder = '',
  singleLine = false,
  cardIsDark,
  mergedAudioAssets,
  mergedImageAssets,
  playingAudioKey,
  synthesizingPlayKey,
  regeneratingAudioKeys,
  audioErrors,
  blankInputs,
  blankResults,
  availableVoices,
  onChangeCardMark,
  onFocusElement,
  onBlurElement,
  onPlaySay,
  onRegenSay,
  onPlayAudioRef,
  onBlankInputChange,
  onEvaluateBlanks,
}) => {
  const elRef = useRef<HTMLElement>(null);
  const isEditingSayChipRef = useRef(false);
  const sayClickTimerRef = useRef<number | null>(null);

  const renderedHtml = useMemo(
    () =>
      buildEditableHtml(inlines, side, {
        cardIsDark,
        mergedAudioAssets,
        mergedImageAssets,
        playingAudioKey,
        synthesizingPlayKey,
        regeneratingAudioKeys,
        audioErrors,
        blankInputs,
        blankResults,
      }),
    [
      inlines,
      side,
      cardIsDark,
      mergedAudioAssets,
      mergedImageAssets,
      playingAudioKey,
      synthesizingPlayKey,
      regeneratingAudioKeys,
      audioErrors,
      blankInputs,
      blankResults,
    ]
  );

  useEffect(() => {
    const el = elRef.current;
    if (!el || isEditingSayChipRef.current) return;
    const activeEl = document.activeElement;
    if (activeEl === el || (activeEl && el.contains(activeEl) && activeEl.tagName === 'INPUT')) {
      return;
    }
    if (el.innerHTML !== renderedHtml) {
      el.innerHTML = renderedHtml;
    }
  }, [renderedHtml]);

  const emitChangeFromDom = useCallback(() => {
    if (!elRef.current) return;
    const nextRaw = domChildrenToCardMark(elRef.current);
    onChangeCardMark(nextRaw);
  }, [onChangeCardMark]);

  const handleInput = (e: React.FormEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target && target.tagName === 'INPUT') {
      const bKey = target.getAttribute('data-cm-blank-input');
      if (bKey) {
        onBlankInputChange(bKey, (target as HTMLInputElement).value);
      }
      return;
    }
    emitChangeFromDom();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target && target.tagName === 'INPUT') {
      const bSide = target.getAttribute('data-cm-blank-side') as 'q' | 'a' | null;
      if (e.key === 'Enter' && bSide) {
        e.preventDefault();
        e.stopPropagation();
        target.blur();
        onEvaluateBlanks(bSide);
      }
      return;
    }
    if (singleLine && e.key === 'Enter') {
      e.preventDefault();
      elRef.current?.blur();
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (!target || !target.closest) return;

    const playBtn = target.closest('[data-cm-action="play"]') as HTMLElement | null;
    if (playBtn) {
      e.preventDefault();
      e.stopPropagation();
      if (document.activeElement === elRef.current) elRef.current?.blur();
      const chip = playBtn.closest('[data-cm-say-key]') as HTMLElement | null;
      if (chip) {
        const key = chip.getAttribute('data-cm-say-key') || '';
        const text = chip.getAttribute('data-cm-say-text') || '';
        const voice = chip.getAttribute('data-cm-say-voice') || 'en_US-lessac-medium';
        const speed = Number(chip.getAttribute('data-cm-say-speed') || '1') || 1;
        onPlaySay(text, voice, speed, key || computeSayKey(text, voice, speed));
      }
      return;
    }

    const regenBtn = target.closest('[data-cm-action="regen"]') as HTMLElement | null;
    if (regenBtn) {
      e.preventDefault();
      e.stopPropagation();
      if (document.activeElement === elRef.current) elRef.current?.blur();
      const chip = regenBtn.closest('[data-cm-say-key]') as HTMLElement | null;
      if (chip) {
        const key = chip.getAttribute('data-cm-say-key') || '';
        const text = chip.getAttribute('data-cm-say-text') || '';
        const voice = chip.getAttribute('data-cm-say-voice') || 'en_US-lessac-medium';
        const speed = Number(chip.getAttribute('data-cm-say-speed') || '1') || 1;
        onRegenSay(text, voice, speed, key || computeSayKey(text, voice, speed));
      }
      return;
    }

    const audioRefBtn = target.closest('[data-cm-action="audio-ref"]') as HTMLElement | null;
    if (audioRefBtn) {
      e.preventDefault();
      e.stopPropagation();
      const ref = audioRefBtn.getAttribute('data-cm-audio-ref') || '';
      if (ref) onPlayAudioRef(ref);
      return;
    }

    const sayTextEl = target.closest('.cm-ce-say-text') as HTMLElement | null;
    if (sayTextEl && !isEditingSayChipRef.current) {
      const sayChip = sayTextEl.closest('[data-cm-say-key]') as HTMLElement | null;
      if (!sayChip) return;
      e.preventDefault();
      e.stopPropagation();
      if (sayClickTimerRef.current) {
        window.clearTimeout(sayClickTimerRef.current);
      }
      sayClickTimerRef.current = window.setTimeout(() => {
        sayClickTimerRef.current = null;
        if (isEditingSayChipRef.current || !sayTextEl.isConnected) return;
        const origText = sayChip.getAttribute('data-cm-say-text') || sayTextEl.textContent || '';
        const voice = sayChip.getAttribute('data-cm-say-voice') || 'en_US-lessac-medium';
        const lang = sayChip.getAttribute('data-cm-say-lang') || 'en-US';
        const speed = sayChip.getAttribute('data-cm-say-speed') || '1';

        const input = document.createElement('input');
        input.type = 'text';
        input.dir = 'auto';
        input.value = origText;
        input.setAttribute('data-cm-say-editing', 'true');
        input.className =
          'bg-transparent border-b border-blue-400 outline-none text-inherit text-sm px-0.5 min-w-[90px]';

        isEditingSayChipRef.current = true;
        sayTextEl.replaceWith(input);
        input.focus();
        input.select();

        let finished = false;
        const finishTextEdit = (commit: boolean) => {
          if (finished) return;
          finished = true;
          const nextVal = commit ? input.value.trim() || origText : origText;
          const restoredSpan = document.createElement('span');
          restoredSpan.className = 'cm-ce-say-text cursor-text';
          restoredSpan.title = 'Click to edit text • Double-click to choose Piper voice';
          restoredSpan.textContent = nextVal;

          if (commit && nextVal !== origText) {
            const nextRaw = `[[say voice=${voice} lang=${lang} speed=${speed}]]${nextVal}[[/say]]`;
            sayChip.setAttribute('data-cm-raw', nextRaw);
            sayChip.setAttribute('data-cm-say-text', nextVal);
            sayChip.setAttribute('data-cm-say-key', computeSayKey(nextVal, voice, Number(speed) || 1));
          }

          input.replaceWith(restoredSpan);
          isEditingSayChipRef.current = false;
          if (commit && nextVal !== origText) {
            emitChangeFromDom();
          }
        };

        input.addEventListener('keydown', (ke) => {
          if (ke.key === 'Enter') {
            ke.preventDefault();
            ke.stopPropagation();
            finishTextEdit(true);
          } else if (ke.key === 'Escape') {
            ke.preventDefault();
            ke.stopPropagation();
            finishTextEdit(false);
          }
        });
        input.addEventListener('blur', () => finishTextEdit(true));
      }, 220);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (sayClickTimerRef.current) {
      window.clearTimeout(sayClickTimerRef.current);
      sayClickTimerRef.current = null;
    }
    const target = e.target as HTMLElement;
    if (!target || !target.closest) return;
    if (target.closest('button')) return;

    const sayChip = target.closest('[data-cm-say-key]') as HTMLElement | null;
    if (!sayChip) return;

    e.preventDefault();
    e.stopPropagation();

    const textSpan = sayChip.querySelector('.cm-ce-say-text') as HTMLElement | null;
    if (!textSpan) return;

    const origText = sayChip.getAttribute('data-cm-say-text') || textSpan.textContent || '';
    const origVoice = sayChip.getAttribute('data-cm-say-voice') || 'en_US-lessac-medium';
    const lang = sayChip.getAttribute('data-cm-say-lang') || 'en-US';
    const speed = sayChip.getAttribute('data-cm-say-speed') || '1';

    const select = document.createElement('select');
    select.setAttribute('data-cm-say-editing', 'true');
    select.className = cardIsDark
      ? 'bg-zinc-900 border border-blue-500 text-zinc-100 text-xs px-1.5 py-0.5 outline-none rounded-none max-w-[200px]'
      : 'bg-white border border-blue-500 text-zinc-900 text-xs px-1.5 py-0.5 outline-none rounded-none max-w-[200px]';

    const voiceList = availableVoices.length > 0
      ? availableVoices
      : [{ id: origVoice, name: origVoice } as PiperVoice];
    if (!voiceList.some((v) => v.id === origVoice)) {
      const opt = document.createElement('option');
      opt.value = origVoice;
      opt.textContent = origVoice;
      select.appendChild(opt);
    }
    for (const v of voiceList) {
      const opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.name || v.id;
      if (v.id === origVoice) opt.selected = true;
      select.appendChild(opt);
    }

    isEditingSayChipRef.current = true;
    textSpan.replaceWith(select);
    select.focus();

    let finished = false;
    const finishEdit = (commit: boolean) => {
      if (finished) return;
      finished = true;
      const nextVoice = commit ? select.value || origVoice : origVoice;
      const restoredSpan = document.createElement('span');
      restoredSpan.className = 'cm-ce-say-text cursor-text';
      restoredSpan.title = 'Double-click to choose Piper voice model';
      restoredSpan.textContent = origText;

      if (commit && nextVoice !== origVoice) {
        const nextRaw = `[[say voice=${nextVoice} lang=${lang} speed=${speed}]]${origText}[[/say]]`;
        sayChip.setAttribute('data-cm-raw', nextRaw);
        sayChip.setAttribute('data-cm-say-voice', nextVoice);
      }

      select.replaceWith(restoredSpan);
      isEditingSayChipRef.current = false;
      if (commit && nextVoice !== origVoice) {
        emitChangeFromDom();
      }
    };

    select.addEventListener('change', () => finishEdit(true));
    select.addEventListener('keydown', (ke) => {
      if (ke.key === 'Escape') {
        ke.preventDefault();
        ke.stopPropagation();
        finishEdit(false);
      }
    });
    select.addEventListener('blur', () => finishEdit(false));
  };

  const Tag = tagName as any;

  return (
    <Tag
      ref={elRef}
      contentEditable
      suppressContentEditableWarning
      dir={dir}
      data-placeholder={placeholder}
      onFocus={() => {
        if (elRef.current) onFocusElement?.(elRef.current, emitChangeFromDom);
      }}
      onBlur={() => {
        emitChangeFromDom();
        onBlurElement?.();
      }}
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      className={`outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-zinc-500 empty:before:pointer-events-none ${className}`}
    />
  );
};

export const CardMarkCreateView: React.FC<CardMarkCreateViewProps> = ({ settings }) => {
  const { isDark } = useAppTheme();
  const { isRTL } = useTranslation();

  // Workspace layout state (Step A)
  const [isLeftDrawerOpen, setIsLeftDrawerOpen] = useState<boolean>(true);
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(true);
  const [previewWidthPct, setPreviewWidthPct] = useState<number>(32);
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [previewViewMode, setPreviewViewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [isResizingPreview, setIsResizingPreview] = useState<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  const initialDeck = settings.anki?.defaultDeck || 'English::Vocabulary';
  const [rawJson, setRawJson] = useState<string>(SAMPLE_CARDMARK_JSON);
  const [targetDeck, setTargetDeck] = useState<string>(initialDeck);
  const [availableDecks, setAvailableDecks] = useState<string[]>([]);
  const [availableVoices, setAvailableVoices] = useState<PiperVoice[]>([]);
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
  const [isSavingSingle, setIsSavingSingle] = useState(false);
  const [isShowingInAnki, setIsShowingInAnki] = useState(false);
  const [ankiFeedback, setAnkiFeedback] = useState<string | null>(null);
  const [isGeneratingCardAudio, setIsGeneratingCardAudio] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const insertImageInputRef = useRef<HTMLInputElement>(null);
  const activeEditableRef = useRef<{ el: HTMLElement; sync: () => void } | null>(null);
  const qRawTextareaRef = useRef<HTMLTextAreaElement>(null);
  const aRawTextareaRef = useRef<HTMLTextAreaElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [activeField, setActiveField] = useState<'q' | 'a'>('a');
  const [hasActiveEditable, setHasActiveEditable] = useState(false);
  const [sideView, setSideView] = useState<'both' | 'q' | 'a'>('both');
  const [rawEditMode, setRawEditMode] = useState<boolean>(false);
  const [cardThemeStyle, setCardThemeStyle] = useState<'minimal-dark' | 'minimal-light'>(
    isDark ? 'minimal-dark' : 'minimal-light'
  );
  const [isNoteTypeMenuOpen, setIsNoteTypeMenuOpen] = useState(false);
  const noteTypeMenuRef = useRef<HTMLDivElement>(null);
  const [cardCustomBg, setCardCustomBg] = useState<string>('');
  const [cardCustomBorder, setCardCustomBorder] = useState<string>('');
  const [showAddBoxMenu, setShowAddBoxMenu] = useState<boolean>(false);
  const [editingImageBlock, setEditingImageBlock] = useState<{ side: 'q' | 'a'; blockIndex: number } | null>(null);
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
  }, [settings.anki?.url]);

  useEffect(() => {
    setCardThemeStyle(isDark ? 'minimal-dark' : 'minimal-light');
  }, [isDark]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (noteTypeMenuRef.current && !noteTypeMenuRef.current.contains(e.target as Node)) {
        setIsNoteTypeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const parsedBatch = useMemo(
    () => validateAndParseCardMarkJson(rawJson, targetDeck),
    [rawJson, targetDeck]
  );

  useEffect(() => {
    if (parsedBatch.cards.length === 0 && selectedIndex !== 0) {
      setSelectedIndex(0);
    } else if (parsedBatch.cards.length > 0 && selectedIndex >= parsedBatch.cards.length) {
      setSelectedIndex(parsedBatch.cards.length - 1);
    }
  }, [parsedBatch.cards.length, selectedIndex]);

  const selectedCard = parsedBatch.cards[selectedIndex] || null;
  const selectedMeta = selectedCard ? managedMeta[selectedCard.index] : undefined;

  useEffect(() => {
    setEditingImageBlock(null);
    setHasActiveEditable(false);
    activeEditableRef.current = null;
    setBlankInputs({});
    setBlankResults({});
    setBlankMessage({});
    setAudioErrors({});
    setAnkiFeedback(null);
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

  const frontPreviewHtml = useMemo(
    () =>
      qDoc
        ? renderCardMarkHtml(qDoc, {
            mode: 'preview',
            audioAssets: mergedAudioAssets,
            imageAssets: mergedImageAssets,
            interactiveBlanks: true,
          })
        : '',
    [qDoc, mergedAudioAssets, mergedImageAssets]
  );

  const backPreviewHtml = useMemo(
    () =>
      aDoc
        ? renderCardMarkHtml(aDoc, {
            mode: 'preview',
            audioAssets: mergedAudioAssets,
            imageAssets: mergedImageAssets,
            interactiveBlanks: true,
          })
        : '',
    [aDoc, mergedAudioAssets, mergedImageAssets]
  );

  const scopedPreviewCss = useMemo(() => {
    const base =
      CARDMARK_MINIMAL_DARK_CSS.replace(/\.card,/g, '.cm-preview-root .card,')
        .replace(/\.nightMode \.card,/g, '.cm-preview-root .nightMode .card,')
        .replace(/\.nightMode\.card/g, '.cm-preview-root .nightMode.card') +
      `\n.cm-preview-root .cm-card-wrapper { min-height: auto !important; border-radius: var(--radius-md) !important; }`;

    if (cardThemeStyle === 'minimal-light') {
      return (
        base +
        `\n.cm-preview-root.cm-preview-light .cm-card-wrapper { background-color: #FFFFFF !important; color: #18181B !important; border: 1px solid #E4E4E7 !important; }
.cm-preview-root.cm-preview-light .cm-heading,
.cm-preview-root.cm-preview-light .cm-heading-2,
.cm-preview-root.cm-preview-light .cm-bold { color: #18181B !important; }
.cm-preview-root.cm-preview-light .cm-heading-2 { border-bottom-color: #E4E4E7 !important; }
.cm-preview-root.cm-preview-light .cm-heading-3,
.cm-preview-root.cm-preview-light .cm-paragraph,
.cm-preview-root.cm-preview-light .cm-italic { color: #27272A !important; }
.cm-preview-root.cm-preview-light .cm-divider { border-top-color: #E4E4E7 !important; }
.cm-preview-root.cm-preview-light .cm-blank-input { background-color: #F4F4F5 !important; color: #18181B !important; border-color: #D4D4D8 !important; }`
      );
    }

    return base;
  }, [cardThemeStyle]);

  const handleStartPreviewResize = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;

      const startX = e.clientX;
      const startWidthPct = previewWidthPct;
      setIsResizingPreview(true);

      const onMouseMove = (moveEvt: MouseEvent) => {
        const rawDelta = startX - moveEvt.clientX;
        const directionalDelta = isRTL ? -rawDelta : rawDelta;
        const deltaPct = (directionalDelta / rect.width) * 100;
        const clamped = Math.min(45, Math.max(22, startWidthPct + deltaPct));
        setPreviewWidthPct(Number(clamped.toFixed(1)));
      };

      const onMouseUp = () => {
        setIsResizingPreview(false);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [previewWidthPct, isRTL]
  );

  const handleSplitterKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const growKey = isRTL ? 'ArrowRight' : 'ArrowLeft';
    const shrinkKey = isRTL ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === growKey) {
      e.preventDefault();
      setPreviewWidthPct((prev) => Math.min(45, prev + 2));
    } else if (e.key === shrinkKey) {
      e.preventDefault();
      setPreviewWidthPct((prev) => Math.max(22, prev - 2));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setPreviewWidthPct(22);
    } else if (e.key === 'End') {
      e.preventDefault();
      setPreviewWidthPct(45);
    }
  };

  const evaluateLivePreviewBlanks = (scope: HTMLElement | null, revealOnly: boolean) => {
    if (!scope) return;
    const inputs = scope.querySelectorAll<HTMLInputElement>('.cm-blank-input');
    const resultBox = scope.querySelector<HTMLElement>('.cm-blank-result');
    if (!inputs.length) return;

    let correctCount = 0;
    const details: string[] = [];

    inputs.forEach((input) => {
      const expectedList = decodePreviewBlankAnswers(input.getAttribute('data-answers'));
      const userVal = normalizePreviewBlankAns(input.value);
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

      const isMatch = expectedList.some((ans) => normalizePreviewBlankAns(ans) === userVal);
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

  const handlePreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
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
        handlePlayExistingAudioRef(ref);
        return;
      }
      if (key) {
        handlePlayOrSynthAudio(sayText, sayVoice, saySpeed, key);
      }
      return;
    }

    const checkBtn = target.closest('.cm-blank-check-btn');
    const revealBtn = target.closest('.cm-blank-reveal-btn');
    if (checkBtn || revealBtn) {
      const scope = (checkBtn || revealBtn)?.closest('.cm-side-content') as HTMLElement | null;
      evaluateLivePreviewBlanks(scope, Boolean(revealBtn));
    }
  };

  const handlePreviewKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (e.key === 'Enter' && target?.classList?.contains('cm-blank-input')) {
      e.preventDefault();
      evaluateLivePreviewBlanks(target.closest('.cm-side-content'), false);
    }
  };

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

  const handleClearJson = () => {
    setRawJson('');
    setManagedMeta({});
    setSelectedIndex(0);
    setEditingImageBlock(null);
    setHasActiveEditable(false);
    activeEditableRef.current = null;
    setBannerMessage(null);
    setBannerError(null);
    setAnkiFeedback(null);
  };

  const handleRawJsonChange = (nextText: string) => {
    setRawJson(nextText);
    const trimmed = nextText.trim();
    if (!trimmed) {
      setManagedMeta({});
      setSelectedIndex(0);
      setBannerMessage(null);
      setBannerError(null);
      setAnkiFeedback(null);
      return;
    }
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object' && !Array.isArray(obj) && typeof obj.deck === 'string' && obj.deck.trim()) {
        setTargetDeck(obj.deck.trim());
      }
      const nextParsed = validateAndParseCardMarkJson(nextText, targetDeck);
      if (nextParsed.cards.length === 0) {
        setManagedMeta({});
        setSelectedIndex(0);
      }
    } catch {
      // Ignore partial JSON while typing
    }
  };

  const usesPathStreamSyntax = /^\s*@path\b/m.test(rawJson);

  const serializeCardsPreservingFormat = useCallback(
    (
      defaultDeck: string,
      cardsList: Array<{ q: CardMarkValue; a: CardMarkValue; tags: string[]; deck?: string }>
    ) => {
      return usesPathStreamSyntax
        ? serializeCardMarkStream(defaultDeck, cardsList)
        : serializeCardMarkBatchJson(defaultDeck, cardsList);
    },
    [usesPathStreamSyntax]
  );

  const handleDeckChange = (nextDeck: string) => {
    setTargetDeck(nextDeck);
    if (parsedBatch.cards.length > 0) {
      const updated = serializeCardsPreservingFormat(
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
    (next: { q: CardMarkValue; a: CardMarkValue; deck: string; tags: string[] }) => {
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
      setRawJson(serializeCardsPreservingFormat(effectiveDeck, updatedCards));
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
    [selectedCard, parsedBatch.cards, parsedBatch.deck, targetDeck, serializeCardsPreservingFormat]
  );

  const handleDeleteCurrentCard = () => {
    if (!selectedCard) return;
    const effectiveDeck = targetDeck || parsedBatch.deck || 'English::Vocabulary';
    const remainingCards = parsedBatch.cards
      .filter((c) => c.index !== selectedCard.index)
      .map((c) => ({
        q: c.q,
        a: c.a,
        tags: c.tags,
        deck: c.deck !== effectiveDeck ? c.deck : undefined,
      }));
    setRawJson(serializeCardsPreservingFormat(effectiveDeck, remainingCards));
    setSelectedIndex((prev) => {
      if (remainingCards.length === 0) return 0;
      return Math.min(prev, remainingCards.length - 1);
    });
    setManagedMeta((prev) => {
      const next: Record<number, ManagedCardMeta> = {};
      Object.entries(prev).forEach(([key, val]) => {
        const idx = Number(key);
        if (idx < selectedCard.index) {
          next[idx] = val;
        } else if (idx > selectedCard.index) {
          next[idx - 1] = val;
        }
      });
      return next;
    });
  };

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
    setRawJson(serializeCardsPreservingFormat(effectiveDeck, nextCards));
    setSelectedIndex(nextCards.length - 1);
  };

  const handleShowInAnki = async () => {
    const noteId = selectedMeta?.noteId;
    if (!noteId) return;
    setIsShowingInAnki(true);
    setAnkiFeedback(null);
    setBannerError(null);
    try {
      const res = await openInAnki({ noteId, url: settings.anki?.url });
      if (res.success) {
        setAnkiFeedback(`✓ Opened #${noteId}`);
        setTimeout(() => setAnkiFeedback(null), 3500);
      } else {
        const msg = res.error || 'Anki is not running or note not found';
        setAnkiFeedback(`✕ ${msg}`);
        setBannerError(`Could not open Note #${noteId} in Anki: ${msg}`);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to connect to Anki';
      setAnkiFeedback(`✕ ${msg}`);
      setBannerError(`Could not connect to Anki: ${msg}`);
    } finally {
      setIsShowingInAnki(false);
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

  const updateCardField = (side: 'q' | 'a', nextVal: CardMarkValue) => {
    if (!selectedCard) return;
    const currentSideVal = side === 'q' ? selectedCard.q : selectedCard.a;
    const resolvedNextVal: CardMarkValue =
      typeof nextVal === 'string' &&
      typeof currentSideVal !== 'string' &&
      currentSideVal?.type === 'markdown'
        ? { type: 'markdown', content: nextVal }
        : nextVal;
    handleEditorChange({
      q: side === 'q' ? resolvedNextVal : selectedCard.q,
      a: side === 'a' ? resolvedNextVal : selectedCard.a,
      deck: selectedCard.deck || targetDeck,
      tags: selectedCard.tags,
    });
  };

  const handleDeleteBlock = (side: 'q' | 'a', blockIndex: number) => {
    if (!selectedCard) return;
    const doc = side === 'q' ? qDoc : aDoc;
    if (!doc) return;
    const nextBlocks = doc.blocks.filter((_, i) => i !== blockIndex);
    setEditingImageBlock(null);
    updateCardField(side, blocksToCardMark(nextBlocks));
  };

  const handleMoveBlock = (side: 'q' | 'a', blockIndex: number, dir: -1 | 1) => {
    if (!selectedCard) return;
    const doc = side === 'q' ? qDoc : aDoc;
    if (!doc) return;
    const targetIdx = blockIndex + dir;
    if (targetIdx < 0 || targetIdx >= doc.blocks.length) return;
    const nextBlocks = [...doc.blocks];
    const [moved] = nextBlocks.splice(blockIndex, 1);
    nextBlocks.splice(targetIdx, 0, moved);
    setEditingImageBlock(null);
    updateCardField(side, blocksToCardMark(nextBlocks));
  };

  const handleUpdateBlockInlines = (side: 'q' | 'a', blockIndex: number, rawInline: string) => {
    if (!selectedCard) return;
    const doc = side === 'q' ? qDoc : aDoc;
    const blocks = doc ? [...doc.blocks] : [];
    const nextInlines = parseSingleInlineLine(rawInline);
    if (blocks.length === 0) {
      if (!rawInline.trim()) return;
      const newBlock: CardMarkBlock = {
        id: `blk_${side}_${Date.now()}`,
        type: 'paragraph',
        inlines: nextInlines,
      };
      updateCardField(side, blocksToCardMark([newBlock]));
      return;
    }
    const target = blocks[blockIndex];
    if (!target) return;
    if (
      target.type === 'heading' ||
      target.type === 'paragraph' ||
      target.type === 'example' ||
      target.type === 'quote'
    ) {
      blocks[blockIndex] = { ...target, inlines: nextInlines };
      updateCardField(side, blocksToCardMark(blocks));
    }
  };

  const handleUpdateListItem = (
    side: 'q' | 'a',
    blockIndex: number,
    itemIndex: number,
    rawInline: string
  ) => {
    if (!selectedCard) return;
    const doc = side === 'q' ? qDoc : aDoc;
    if (!doc) return;
    const blocks = [...doc.blocks];
    const target = blocks[blockIndex];
    if (!target || target.type !== 'list') return;
    const nextItems = target.items.map((it, idx) =>
      idx === itemIndex ? parseSingleInlineLine(rawInline) : it
    );
    blocks[blockIndex] = { ...target, items: nextItems };
    updateCardField(side, blocksToCardMark(blocks));
  };

  const handleUpdateTableCell = (
    side: 'q' | 'a',
    blockIndex: number,
    isHeader: boolean,
    rowIndex: number,
    colIndex: number,
    rawInline: string
  ) => {
    if (!selectedCard) return;
    const doc = side === 'q' ? qDoc : aDoc;
    if (!doc) return;
    const blocks = [...doc.blocks];
    const target = blocks[blockIndex];
    if (!target || target.type !== 'table') return;
    const parsed = parseSingleInlineLine(rawInline);
    if (isHeader) {
      const nextHeaders = target.headers.map((h, i) => (i === colIndex ? parsed : h));
      blocks[blockIndex] = { ...target, headers: nextHeaders };
    } else {
      const nextRows = target.rows.map((r, ri) =>
        ri === rowIndex ? r.map((c, ci) => (ci === colIndex ? parsed : c)) : r
      );
      blocks[blockIndex] = { ...target, rows: nextRows };
    }
    updateCardField(side, blocksToCardMark(blocks));
  };

  const canFormatSelection = Boolean(selectedCard && (rawEditMode || hasActiveEditable));

  const applyRawTextareaFormatting = (prefix: string, suffix: string, fallbackText = 'text') => {
    if (!selectedCard) return;
    const side = activeField;
    const el = side === 'q' ? qRawTextareaRef.current : aRawTextareaRef.current;
    if (!el) return;
    const currentVal = side === 'q' ? selectedCard.q : selectedCard.a;
    if (typeof currentVal !== 'string') return;
    const currentText = currentVal;
    const start = el.selectionStart ?? currentText.length;
    const end = el.selectionEnd ?? currentText.length;
    const selected = currentText.slice(start, end) || fallbackText;
    const nextText = currentText.slice(0, start) + prefix + selected + suffix + currentText.slice(end);
    updateCardField(side, nextText);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const insertHtmlAtContentEditableSelection = (html: string): boolean => {
    const active = activeEditableRef.current;
    if (!active || !active.el) return false;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !active.el.contains(sel.anchorNode)) return false;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const frag = document.createDocumentFragment();
    let lastNode: Node | null = null;
    while (tmp.firstChild) {
      lastNode = tmp.firstChild;
      frag.appendChild(lastNode);
    }
    range.insertNode(frag);
    if (lastNode) {
      const nextRange = document.createRange();
      nextRange.setStartAfter(lastNode);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    active.sync();
    return true;
  };

  const applyFormatting = (
    kind: 'bold' | 'italic' | 'strike' | 'code'
  ) => {
    if (rawEditMode) {
      if (kind === 'bold') applyRawTextareaFormatting('**', '**', 'bold');
      else if (kind === 'italic') applyRawTextareaFormatting('*', '*', 'italic');
      else if (kind === 'strike') applyRawTextareaFormatting('~~', '~~', 'strike');
      else if (kind === 'code') applyRawTextareaFormatting('`', '`', 'code');
      return;
    }

    const active = activeEditableRef.current;
    if (!active || !active.el) return;
    active.el.focus();

    if (kind === 'bold') {
      document.execCommand('bold', false);
      active.sync();
    } else if (kind === 'italic') {
      document.execCommand('italic', false);
      active.sync();
    } else if (kind === 'strike') {
      document.execCommand('strikeThrough', false);
      active.sync();
    } else if (kind === 'code') {
      const sel = window.getSelection();
      const selText = sel && sel.rangeCount > 0 ? sel.toString() : '';
      const text = selText || 'code';
      const cardIsDark = cardThemeStyle === 'minimal-dark';
      const codeCls = cardIsDark
        ? 'font-mono text-[0.88em] px-1.5 py-0.5 rounded border mx-0.5 bg-zinc-950 border-zinc-700 text-zinc-200'
        : 'font-mono text-[0.88em] px-1.5 py-0.5 rounded border mx-0.5 bg-zinc-100 border-zinc-200 text-zinc-800';
      insertHtmlAtContentEditableSelection(`<code dir="ltr" class="${codeCls}">${escapeHtmlStr(text)}</code>`);
    }
  };

  const handleInsertBlock = (
    kind: 'heading' | 'paragraph' | 'example' | 'quote' | 'list' | 'table' | 'divider' | 'say' | 'blank'
  ) => {
    if (!selectedCard) return;

    if (rawEditMode && (kind === 'say' || kind === 'blank')) {
      if (kind === 'say') {
        applyRawTextareaFormatting('[[say voice=en_US-lessac-medium lang=en-US speed=0.9]]', '[[/say]]', 'Speak this');
      } else {
        applyRawTextareaFormatting('{{', '}}', 'answer');
      }
      return;
    }

    if (!rawEditMode && hasActiveEditable && activeEditableRef.current && (kind === 'say' || kind === 'blank')) {
      const sel = window.getSelection();
      const selText =
        sel && sel.rangeCount > 0 && activeEditableRef.current.el.contains(sel.anchorNode)
          ? sel.toString().trim()
          : '';
      const cardIsDark = cardThemeStyle === 'minimal-dark';
      if (kind === 'say') {
        const text = selText || 'Speak this';
        const voice = 'en_US-lessac-medium';
        const speed = 0.9;
        const key = '';
        const chipHtml = buildSayChipHtml({
          text,
          voice,
          lang: 'en-US',
          speed,
          key,
          cardIsDark,
          hasAudio: false,
          isPlaying: false,
          isSynthPlay: false,
          isRegen: false,
        });
        if (insertHtmlAtContentEditableSelection(chipHtml)) return;
      } else {
        const ans = selText || 'answer';
        const blankHtml = `<span contenteditable="false" data-cm-raw="{{${escapeHtmlStr(ans)}}}" class="inline-flex items-center gap-1 align-middle mx-1 select-none"><input type="text" dir="auto" placeholder="..." class="w-28 sm:w-32 px-2 py-0.5 text-xs sm:text-sm font-medium rounded border outline-none text-center ${
          cardIsDark ? 'border-zinc-600 bg-zinc-950 text-zinc-100' : 'border-slate-300 bg-slate-50 text-slate-900'
        }" /></span>`;
        if (insertHtmlAtContentEditableSelection(blankHtml)) return;
      }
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
      if (rawEditMode) {
        applyRawTextareaFormatting(`![${alt}](${up.name})`, '', '');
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

  const renderCardSide = (side: 'q' | 'a', doc: ReturnType<typeof parseCardMarkDocument> | null) => {
    const blocks = doc?.blocks || [];
    const blanks = doc?.blanks || [];
    const cardIsDark = cardThemeStyle === 'minimal-dark';

    if (doc && (doc.kind === 'html' || doc.kind === 'svg' || doc.kind === 'mixed')) {
      const renderedV2Html = renderCardMarkHtml(doc, {
        mode: 'preview',
        audioAssets: mergedAudioAssets,
        imageAssets: mergedImageAssets,
        interactiveBlanks: true,
      });
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 font-bold uppercase tracking-wider">
              CardMark 2.0 • {doc.kind.toUpperCase()}
            </span>
            <button
              type="button"
              onClick={() => setRawEditMode(true)}
              className="text-blue-400 hover:underline cursor-pointer font-medium"
            >
              Edit {doc.kind.toUpperCase()} Source
            </button>
          </div>
          <div
            className="cm-v2-preview-canvas"
            dangerouslySetInnerHTML={{ __html: renderedV2Html }}
          />
        </div>
      );
    }

    const sharedEditableProps = {
      side,
      cardIsDark,
      mergedAudioAssets,
      mergedImageAssets,
      playingAudioKey,
      synthesizingPlayKey,
      regeneratingAudioKeys,
      audioErrors,
      blankInputs,
      blankResults,
      availableVoices,
      onFocusElement: (el: HTMLElement, syncFn: () => void) => {
        setActiveField(side);
        activeEditableRef.current = { el, sync: syncFn };
        setHasActiveEditable(true);
      },
      onBlurElement: () => {
        // Keep brief check in case focus moves to toolbar with preventDefault
        requestAnimationFrame(() => {
          if (!activeEditableRef.current || document.activeElement !== activeEditableRef.current.el) {
            setHasActiveEditable(false);
          }
        });
      },
      onPlaySay: handlePlayOrSynthAudio,
      onRegenSay: handleRegenerateSingleAudio,
      onPlayAudioRef: handlePlayExistingAudioRef,
      onBlankInputChange: (bKey: string, val: string) => {
        setBlankInputs((prev) => ({ ...prev, [bKey]: val }));
        if (blankResults[bKey]) {
          setBlankResults((prev) => ({ ...prev, [bKey]: null }));
        }
      },
      onEvaluateBlanks: (bSide: 'q' | 'a') => evaluateSideBlanks(bSide, false),
    };

    return (
      <div className="space-y-3">
        {blocks.length === 0 ? (
          <CardMarkEditableSpan
            {...sharedEditableProps}
            inlines={[]}
            tagName="p"
            placeholder={side === 'q' ? 'Question / Front...' : 'Answer / Back...'}
            className={`text-[15px] leading-relaxed min-h-[1.5rem] ${
              cardIsDark ? 'text-zinc-200' : 'text-zinc-800'
            }`}
            onChangeCardMark={(val) => handleUpdateBlockInlines(side, 0, val)}
          />
        ) : (
          blocks.map((block, bIdx) => {
            const isEditingImage =
              editingImageBlock?.side === side && editingImageBlock?.blockIndex === bIdx;

            if (isEditingImage && block.type === 'image') {
              return (
                <div
                  key={`${block.id}_${bIdx}`}
                  className={`p-3 border space-y-2 ${
                    cardIsDark ? 'bg-zinc-950/70 border-blue-500/40' : 'bg-slate-50 border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-blue-400">Image Properties</span>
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
                        onClick={() => setEditingImageBlock(null)}
                        className="px-2 py-0.5 text-[11px] bg-blue-600 text-white cursor-pointer"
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
                      className={`px-2 py-1 text-xs border outline-none ${
                        cardIsDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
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
                      className={`px-2 py-1 text-xs border outline-none ${
                        cardIsDark ? 'bg-zinc-900 border-zinc-700 text-zinc-100' : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                  </div>
                </div>
              );
            }

            const hoverRowCls = 'group flex items-start justify-between gap-2';
            const deleteBtn = (
              <div className="opacity-0 group-hover:opacity-100 shrink-0 flex items-center gap-0.5 pt-1 transition-opacity">
                <button
                  type="button"
                  disabled={bIdx === 0}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveBlock(side, bIdx, -1);
                  }}
                  className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  title="Move up"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={bIdx === blocks.length - 1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleMoveBlock(side, bIdx, 1);
                  }}
                  className="p-1 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  title="Move down"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteBlock(side, bIdx);
                  }}
                  className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                  title="Delete block"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );

            switch (block.type) {
              case 'heading': {
                const headingCls =
                  block.level === 1
                    ? 'text-2xl sm:text-3xl font-extrabold tracking-tight'
                    : block.level === 2
                    ? `text-lg sm:text-xl font-bold pb-1.5 border-b ${
                        cardIsDark ? 'border-[#3F3F45]' : 'border-zinc-200'
                      }`
                    : 'text-base font-semibold';
                const tag = block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
                return (
                  <div key={`${block.id}_${bIdx}`} className={hoverRowCls}>
                    <CardMarkEditableSpan
                      {...sharedEditableProps}
                      inlines={block.inlines}
                      tagName={tag}
                      singleLine
                      placeholder="Heading..."
                      className={`${headingCls} ${
                        cardIsDark
                          ? block.level === 3
                            ? 'text-zinc-300'
                            : 'text-white'
                          : block.level === 3
                          ? 'text-zinc-700'
                          : 'text-zinc-900'
                      }`}
                      onChangeCardMark={(val) => handleUpdateBlockInlines(side, bIdx, val)}
                    />
                    {deleteBtn}
                  </div>
                );
              }
              case 'paragraph':
                return (
                  <div key={`${block.id}_${bIdx}`} className={hoverRowCls}>
                    <CardMarkEditableSpan
                      {...sharedEditableProps}
                      inlines={block.inlines}
                      tagName="p"
                      placeholder="Text..."
                      className={`text-[15px] leading-relaxed ${
                        cardIsDark ? 'text-zinc-200' : 'text-zinc-800'
                      }`}
                      onChangeCardMark={(val) => handleUpdateBlockInlines(side, bIdx, val)}
                    />
                    {deleteBtn}
                  </div>
                );
              case 'example':
                return (
                  <div key={`${block.id}_${bIdx}`} className={hoverRowCls}>
                    <div
                      dir="auto"
                      className={`flex items-start gap-3 py-3 border-t border-b text-[15px] leading-relaxed ${
                        cardIsDark
                          ? 'border-[#3F3F45] text-zinc-100'
                          : 'border-zinc-200 text-zinc-800'
                      }`}
                    >
                      <span className="shrink-0 mt-0.5" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
                          <path
                            d="M4 11.5C4 7.36 7.58 4 12 4s8 3.36 8 7.5-3.58 7.5-8 7.5c-1.26 0-2.45-.27-3.51-.75L4.5 19.8l1.12-3.22C4.6 15.23 4 13.44 4 11.5z"
                            fill="#A855F7"
                          />
                        </svg>
                      </span>
                      <div className="flex-1 min-w-0">
                        <CardMarkEditableSpan
                          {...sharedEditableProps}
                          inlines={block.inlines}
                          tagName="div"
                          placeholder="Example sentence..."
                          onChangeCardMark={(val) => handleUpdateBlockInlines(side, bIdx, val)}
                        />
                      </div>
                    </div>
                    {deleteBtn}
                  </div>
                );
              case 'quote':
                return (
                  <div key={`${block.id}_${bIdx}`} className={hoverRowCls}>
                    <blockquote
                      dir="auto"
                      className={`flex items-start gap-3 py-3 border-t border-b text-sm leading-relaxed ${
                        cardIsDark
                          ? 'border-[#3F3F45] text-zinc-300'
                          : 'border-zinc-200 text-zinc-700'
                      }`}
                    >
                      <span className="shrink-0 mt-0.5" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
                          <path
                            d="M12 3a6 6 0 0 0-3.8 10.65c.62.51 1.05 1.24 1.18 2.04l.12.81h5l.12-.81c.13-.8.56-1.53 1.18-2.04A6 6 0 0 0 12 3z"
                            fill="#FB923C"
                          />
                          <path d="M9.7 17.5h4.6M10.3 20h3.4" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                      </span>
                      <div className="flex-1 min-w-0">
                        <CardMarkEditableSpan
                          {...sharedEditableProps}
                          inlines={block.inlines}
                          tagName="div"
                          placeholder="Note..."
                          onChangeCardMark={(val) => handleUpdateBlockInlines(side, bIdx, val)}
                        />
                      </div>
                    </blockquote>
                    {deleteBtn}
                  </div>
                );
              case 'list': {
                const ListTag = block.ordered ? 'ol' : 'ul';
                return (
                  <div key={`${block.id}_${bIdx}`} className={hoverRowCls}>
                    <ListTag
                      dir="auto"
                      className={`pl-5 space-y-1.5 text-[15px] leading-relaxed ${
                        block.ordered ? 'list-decimal' : 'list-disc'
                      } ${cardIsDark ? 'text-zinc-200' : 'text-zinc-800'}`}
                    >
                      {block.items.map((item, itemIdx) => (
                        <li key={itemIdx}>
                          <CardMarkEditableSpan
                            {...sharedEditableProps}
                            inlines={item}
                            tagName="span"
                            singleLine
                            placeholder="List item..."
                            className="inline-block min-w-[60px] w-full"
                            onChangeCardMark={(val) => handleUpdateListItem(side, bIdx, itemIdx, val)}
                          />
                        </li>
                      ))}
                    </ListTag>
                    {deleteBtn}
                  </div>
                );
              }
              case 'table':
                return (
                  <div key={`${block.id}_${bIdx}`} className={hoverRowCls}>
                    <div
                      className={`overflow-x-auto border ${
                        cardIsDark ? 'border-[#3F3F45] bg-[#232326]' : 'border-zinc-200 bg-zinc-50'
                      }`}
                    >
                      <table className="w-full text-xs sm:text-sm border-collapse text-start">
                        <thead>
                          <tr
                            className={
                              cardIsDark
                                ? 'bg-[#202023] border-b border-[#3F3F45] text-white'
                                : 'bg-zinc-100 border-b border-zinc-200 text-zinc-900'
                            }
                          >
                            {block.headers.map((h, hIdx) => (
                              <th key={hIdx} dir="auto" className="px-3.5 py-2.5 font-semibold text-start">
                                <CardMarkEditableSpan
                                  {...sharedEditableProps}
                                  inlines={h}
                                  tagName="span"
                                  singleLine
                                  placeholder="Header..."
                                  className="inline-block min-w-[40px] w-full"
                                  onChangeCardMark={(val) =>
                                    handleUpdateTableCell(side, bIdx, true, 0, hIdx, val)
                                  }
                                />
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={cardIsDark ? 'border-t border-[#323237]' : 'border-t border-zinc-200'}
                            >
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} dir="auto" className="px-3.5 py-2">
                                  <CardMarkEditableSpan
                                    {...sharedEditableProps}
                                    inlines={cell}
                                    tagName="span"
                                    singleLine
                                    placeholder="..."
                                    className="inline-block min-w-[40px] w-full"
                                    onChangeCardMark={(val) =>
                                      handleUpdateTableCell(side, bIdx, false, rIdx, cIdx, val)
                                    }
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {deleteBtn}
                  </div>
                );
              case 'image': {
                const resolved = mergedImageAssets[block.src];
                const isHttp = /^https?:\/\//i.test(block.src);
                const imgSrc = resolved?.dataUri || (isHttp ? block.src : '');
                return (
                  <div
                    key={`${block.id}_${bIdx}`}
                    onClick={() => {
                      setEditingImageBlock({ side, blockIndex: bIdx });
                      setEditingImageMeta({ alt: block.alt, src: block.src });
                    }}
                    className={`${hoverRowCls} cursor-pointer`}
                    title="Click to edit image"
                  >
                    {imgSrc ? (
                      <figure
                        className={`p-2 rounded-xl border inline-flex flex-col items-center gap-1.5 ${
                          cardIsDark ? 'border-[#45454C] bg-[#252528]' : 'border-zinc-200 bg-zinc-50'
                        }`}
                      >
                        <img
                          src={imgSrc}
                          alt={block.alt}
                          className="max-h-60 w-auto rounded-lg object-contain"
                        />
                        {block.alt && (
                          <figcaption className={`text-xs ${cardIsDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                            {block.alt}
                          </figcaption>
                        )}
                      </figure>
                    ) : (
                      <div
                        className={`p-3 border border-dashed text-xs flex items-center justify-between gap-2 ${
                          cardIsDark ? 'border-[#45454C] text-zinc-400' : 'border-zinc-300 text-zinc-500'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <ImageIcon className="w-4 h-4" />
                          <span>Image not loaded: {block.src}</span>
                        </span>
                        <span className="text-[11px] text-blue-400">Click to edit</span>
                      </div>
                    )}
                    {deleteBtn}
                  </div>
                );
              }
              case 'divider':
                return (
                  <div key={`${block.id}_${bIdx}`} className="group relative py-1 flex items-center gap-1">
                    <hr className={`flex-1 border-0 h-px ${cardIsDark ? 'bg-[#3F3F45]' : 'bg-zinc-200'}`} />
                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity">
                      <button
                        type="button"
                        disabled={bIdx === 0}
                        onClick={() => handleMoveBlock(side, bIdx, -1)}
                        className="p-0.5 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        title="Move up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={bIdx === blocks.length - 1}
                        onClick={() => handleMoveBlock(side, bIdx, 1)}
                        className="p-0.5 text-zinc-500 hover:text-zinc-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        title="Move down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(side, bIdx)}
                        className="p-0.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                        title="Delete divider"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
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
              className="px-2.5 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white cursor-pointer rounded-none"
            >
              Check
            </button>
            <button
              type="button"
              onClick={() => evaluateSideBlanks(side, true)}
              className={`px-2.5 py-1 text-xs font-medium border cursor-pointer rounded-none ${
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
    <div className="w-full min-h-[calc(100vh-3rem)] lg:h-[calc(100vh-3rem)] flex flex-col lg:flex-row min-w-0 bg-canvas">
      {/* LEFT DRAWER: Collapsible Batch JSON & Cards List */}
      <aside
        aria-label="Batch JSON and cards list"
        className={
          isLeftDrawerOpen
            ? 'w-full lg:w-[276px] xl:w-[296px] shrink-0 bg-surface border-b lg:border-b-0 lg:border-e border-line p-4 min-w-0 flex flex-col lg:overflow-y-auto'
            : 'hidden'
        }
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Create
          </h2>
          <button
            type="button"
            onClick={() => jsonFileInputRef.current?.click()}
            className="px-2 py-1 text-[11px] font-medium border border-zinc-300 dark:border-zinc-700 hover:border-blue-500 bg-transparent text-zinc-700 dark:text-zinc-300 rounded-none flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Upload className="w-3 h-3" />
            <span>Load .json</span>
          </button>
          <input
            ref={jsonFileInputRef}
            type="file"
            accept=".json,.cardmark,.txt,application/json,text/plain"
            className="hidden"
            onChange={handleLoadJsonFile}
          />
        </div>

        {/* Deck input */}
        <div className="space-y-1 mb-2.5">
          <label className="text-xs font-semibold block text-zinc-700 dark:text-zinc-300">
            Deck
          </label>
          <input
            type="text"
            list="cm-create-decks"
            value={targetDeck}
            onChange={(e) => handleDeckChange(e.target.value)}
            placeholder="English::Vocabulary"
            className="w-full px-2.5 py-1.5 border border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 focus:border-blue-500 bg-transparent text-xs font-medium rounded-none focus:outline-none transition-colors text-zinc-900 dark:text-zinc-100"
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
        <div className="space-y-1 mb-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              CardMark JSON
            </label>
            {rawJson.length > 0 && (
              <button
                type="button"
                onClick={handleClearJson}
                className="text-[11px] text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300 cursor-pointer transition-colors"
                title="Clear JSON input"
              >
                Clear
              </button>
            )}
          </div>
          <textarea
            dir="ltr"
            rows={10}
            spellCheck={false}
            value={rawJson}
            onChange={(e) => handleRawJsonChange(e.target.value)}
            placeholder={'@path "English::Vocabulary::Verbs"\n{\n  "q": "**Abandon**",\n  "a": "ترک کردن، رها کردن"\n}'}
            className={`w-full px-2.5 py-2 border bg-transparent text-[11.5px] font-mono leading-relaxed rounded-none focus:outline-none transition-colors text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 ${
              rawJson.trim().length > 0 && !parsedBatch.valid
                ? 'border-rose-500/70 focus:border-rose-500'
                : 'border-zinc-300 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-600 focus:border-blue-500'
            }`}
          />
        </div>

        <div className="text-xs text-zinc-500 mb-3">
          {parsedBatch.cards.length} cards
        </div>

        {/* JSON Errors (only when non-empty & invalid) */}
        {rawJson.trim().length > 0 && !parsedBatch.valid && parsedBatch.errors.length > 0 && (
          <div className="mb-3 border border-rose-500/35 bg-rose-500/10 p-2 text-[11px] text-rose-500 dark:text-rose-400 space-y-0.5 max-h-24 overflow-y-auto rounded-none">
            {parsedBatch.errors.map((err, i) => (
              <div key={i} className="flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{err.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Skip Duplicates Toggle */}
        <div className="mb-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <label className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer py-1">
            <span>Skip duplicates</span>
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => setSkipDuplicates(e.target.checked)}
              className="w-4 h-4 rounded-none border border-zinc-400 dark:border-zinc-600 accent-blue-600 cursor-pointer"
            />
          </label>
        </div>

        {/* Primary Rectangular Create Button */}
        <div className="mb-4">
          <button
            type="button"
            disabled={isImporting || !parsedBatch.valid || parsedBatch.cards.length === 0}
            onClick={handleImportAll}
            className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-xs rounded-none cursor-pointer transition-colors"
          >
            {isImporting ? 'Creating...' : 'Create'}
          </button>
        </div>

        <div className="my-2 border-t border-zinc-200 dark:border-zinc-800" />

        {/* Cards List */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Cards
            </span>
            <button
              type="button"
              onClick={handleAddCard}
              className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[350px] space-y-1 pr-1 text-xs border border-zinc-200 dark:border-zinc-800 p-1.5 rounded-none">
            {parsedBatch.cards.length === 0 ? (
              <div className="text-zinc-400 text-xs py-4 text-center">
                Paste CardMark JSON to create cards
              </div>
            ) : (
              parsedBatch.cards.map((card, idx) => {
                const isSelected = idx === selectedIndex;
                const meta = managedMeta[card.index];
                const title = extractCardTitleFromCardMark(card.q);

                return (
                  <div
                    key={`${card.index}_${card.cardKey}`}
                    onClick={() => setSelectedIndex(idx)}
                    className={`px-2 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-semibold'
                        : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <span className="truncate flex-1">
                      {title || `Card #${idx + 1}`}
                    </span>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {meta?.status === 'created' && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                          ✓
                        </span>
                      )}
                      {meta?.status === 'duplicate' && (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold text-[11px]">
                          Dup
                        </span>
                      )}
                      {meta?.status === 'edited' && (
                        <span className="text-blue-600 dark:text-blue-400 font-semibold text-[11px]">
                          *
                        </span>
                      )}
                      {meta?.status === 'error' && (
                        <span
                          title={meta.error}
                          className="text-rose-600 dark:text-rose-400 font-semibold text-[11px]"
                        >
                          Error
                        </span>
                      )}
                      {!meta && (
                        <span className="text-zinc-400 font-mono text-[11px]">
                          -
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* RIGHT WORKBENCH: Workspace Layout Strip + Editor / Resizable Preview Split */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {/* Slim Workspace Layout Controls */}
        <div className="h-10 px-3 sm:px-4 border-b border-line bg-surface flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsLeftDrawerOpen((v) => !v)}
              aria-expanded={isLeftDrawerOpen}
              title={isLeftDrawerOpen ? 'Collapse batch drawer' : 'Expand batch drawer'}
              aria-label={isLeftDrawerOpen ? 'Collapse batch drawer' : 'Expand batch drawer'}
              className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-subtle transition-[background-color,color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {isLeftDrawerOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>

            <div className="h-4 w-px bg-line shrink-0" aria-hidden="true" />

            <span className="truncate text-[length:var(--type-sm)] font-medium text-ink">
              {selectedCard
                ? extractCardTitleFromCardMark(selectedCard.q) || `Card #${selectedIndex + 1}`
                : 'No card selected'}
            </span>
            {parsedBatch.cards.length > 0 && (
              <span className="hidden sm:inline text-[length:var(--type-sm)] text-ink-muted tabular-nums shrink-0">
                {selectedIndex + 1}/{parsedBatch.cards.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Mobile (< lg) Editor / Preview Switcher */}
            <div
              role="tablist"
              aria-label="Workspace pane"
              className="inline-flex lg:hidden items-center p-0.5 rounded-[var(--radius-sm)] bg-subtle border border-line"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobilePane === 'editor'}
                onClick={() => setMobilePane('editor')}
                className={`h-6 px-2 rounded-[4px] text-[length:var(--type-sm)] font-medium flex items-center gap-1 cursor-pointer transition-[background-color,color] duration-150 ${
                  mobilePane === 'editor'
                    ? 'bg-surface text-ink'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editor</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobilePane === 'preview'}
                onClick={() => setMobilePane('preview')}
                className={`h-6 px-2 rounded-[4px] text-[length:var(--type-sm)] font-medium flex items-center gap-1 cursor-pointer transition-[background-color,color] duration-150 ${
                  mobilePane === 'preview'
                    ? 'bg-surface text-ink'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
            </div>

            {/* Desktop (lg+) Live Preview Collapse / Expand Toggle */}
            <button
              type="button"
              onClick={() => setIsPreviewOpen((v) => !v)}
              aria-expanded={isPreviewOpen}
              title={isPreviewOpen ? 'Collapse live preview' : 'Show live preview'}
              className="hidden lg:inline-flex h-7 px-2.5 rounded-[var(--radius-sm)] border border-line bg-surface hover:bg-subtle text-[length:var(--type-sm)] font-medium text-ink-secondary hover:text-ink items-center gap-1.5 transition-[background-color,color,border-color] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {isPreviewOpen ? (
                <PanelRightClose className="w-3.5 h-3.5" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5" />
              )}
              <span>Preview</span>
            </button>
          </div>
        </div>

        {/* Split Editor + Live Preview Container */}
        <div
          ref={splitContainerRef}
          className={`flex-1 min-h-0 flex flex-col lg:flex-row min-w-0 ${
            isResizingPreview ? 'select-none' : ''
          }`}
        >
          {/* PRIMARY CARDMARK EDITOR PANE */}
          <div
            className={`flex-1 min-w-0 p-4 sm:p-5 flex-col min-h-0 bg-canvas overflow-y-auto ${
              mobilePane === 'editor' ? 'flex' : 'hidden lg:flex'
            }`}
          >
        {selectedCard ? (
          <div className="w-full flex flex-col gap-0 flex-1 min-h-0">
            {/* 1. TOP CONTEXT BAR: Note Type & Deck | Tags | Show Card in Anki | Save to Anki */}
            <div className="w-full flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800 text-xs">
              {/* Left: Note Type and Deck Selection */}
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0" ref={noteTypeMenuRef}>
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 shrink-0">
                    Note Type
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setIsNoteTypeMenuOpen((prev) => !prev)}
                      aria-expanded={isNoteTypeMenuOpen}
                      aria-haspopup="listbox"
                      className="px-2.5 py-1 text-xs font-medium border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-none cursor-pointer focus:outline-none focus:border-blue-500 hover:border-zinc-400 dark:hover:border-zinc-600 flex items-center gap-1.5 max-w-[165px]"
                    >
                      <span className="truncate">
                        {cardThemeStyle === 'minimal-dark' ? 'Minimal (Dark)' : 'Minimal (Light)'}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </button>

                    {isNoteTypeMenuOpen && (
                      <div
                        role="listbox"
                        className="absolute left-0 top-full mt-1 min-w-[200px] z-50 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 shadow-2xl py-1 rounded-none"
                      >
                        {(
                          [
                            { id: 'minimal-dark', label: 'Minimal (Dark)' },
                            { id: 'minimal-light', label: 'Minimal (Light)' },
                          ] as const
                        ).map((opt) => {
                          const isSel = cardThemeStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={isSel}
                              onClick={() => {
                                setCardThemeStyle(opt.id);
                                setIsNoteTypeMenuOpen(false);
                              }}
                              className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                isSel
                                  ? 'bg-blue-600 text-white font-semibold'
                                  : 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {isSel && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {selectedMeta?.noteId && (
                    <span className="text-[10px] px-1.5 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-none font-semibold">
                      Detected
                    </span>
                  )}
                </div>

                <div className="h-4 w-px bg-zinc-300 dark:bg-zinc-700 hidden sm:block" />

                <div className="flex items-center gap-1.5 min-w-0">
                  <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 shrink-0">
                    Deck
                  </label>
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
                    className="px-2.5 py-1 text-xs font-medium border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-none cursor-pointer focus:outline-none focus:border-blue-500 hover:border-zinc-400 dark:hover:border-zinc-600 max-w-[170px] truncate"
                  >
                    {availableDecks.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                    {!availableDecks.includes(selectedCard.deck || targetDeck) && (
                      <option value={selectedCard.deck || targetDeck}>{selectedCard.deck || targetDeck}</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Right: Tags, Show Card in Anki, and Save to Anki */}
              <div className="flex items-center gap-3 flex-wrap">
                {/* Tags */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Tags</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {selectedCard.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-700 rounded-none font-medium"
                      >
                        <span>{tag}</span>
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
                          className="hover:text-rose-500 cursor-pointer ml-0.5 font-bold"
                          title={`Remove tag ${tag}`}
                        >
                          ×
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
                        className="w-20 px-1.5 py-0.5 text-[11px] border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-none focus:outline-none focus:border-blue-500"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowTagInput(true)}
                        className="w-5 h-5 flex items-center justify-center border border-zinc-300 dark:border-zinc-700 hover:border-blue-500 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded-none cursor-pointer"
                        title="Add tag"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Show Card in Anki Button (always visible, matches Complete by Tag) */}
                <button
                  type="button"
                  onClick={handleShowInAnki}
                  disabled={!selectedMeta?.noteId || isShowingInAnki}
                  title={
                    selectedMeta?.noteId
                      ? `Show Note #${selectedMeta.noteId} in Anki Browser GUI`
                      : 'Save or Create the card in Anki first'
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-none border flex items-center gap-1.5 transition-colors ${
                    selectedMeta?.noteId
                      ? 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-400 dark:text-zinc-600 cursor-not-allowed opacity-50'
                  }`}
                >
                  {isShowingInAnki ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  <span>Show Card in Anki</span>
                </button>
                {ankiFeedback && (
                  <span className="text-[11px] font-mono text-zinc-500">{ankiFeedback}</span>
                )}

                {/* Primary Save to Anki Button */}
                <button
                  type="button"
                  onClick={handleSaveSelectedCardToAnki}
                  disabled={isSavingSingle}
                  className="px-3 py-1 text-xs font-semibold rounded-none bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isSavingSingle ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Save to Anki</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 2. SECOND TOOLBAR: Blue Mode Toggles | BG & Border | Formatting & Insert | Refresh Audio */}
            <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-b border-zinc-200 dark:border-zinc-800 text-xs">
              {/* Left: Blue Toggle Buttons matching Back / Standard */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSideView((prev) => (prev === 'both' ? 'q' : prev === 'q' ? 'a' : 'both'))
                  }
                  className="px-3 py-1 font-semibold rounded-none border bg-blue-600 text-white border-blue-600 hover:bg-blue-500 hover:border-blue-500 active:bg-blue-700 transition-all duration-150 cursor-pointer flex items-center gap-1.5"
                  title="Switch card side view (Front + Back / Front / Back)"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>{sideView === 'both' ? 'Front + Back' : sideView === 'q' ? 'Front' : 'Back'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingImageBlock(null);
                    setRawEditMode((v) => !v);
                  }}
                  className="px-3 py-1 font-semibold rounded-none border bg-blue-600 text-white border-blue-600 hover:bg-blue-500 hover:border-blue-500 active:bg-blue-700 transition-all duration-150 cursor-pointer flex items-center gap-1.5"
                  title="Switch between Visual CardMark and Raw CardMark"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>{rawEditMode ? 'Raw' : 'Visual'}</span>
                </button>
              </div>

              {/* Right: BG/Border Swatches + Formatting Toolbar + Refresh Audio */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5">
                  <label className="flex items-center gap-1 cursor-pointer" title="Card background color">
                    <span className="font-semibold text-zinc-600 dark:text-zinc-400 text-xs">BG</span>
                    <span
                      className="w-5 h-5 border border-zinc-300 dark:border-zinc-700 rounded-none inline-block"
                      style={{
                        backgroundColor:
                          cardCustomBg || (cardThemeStyle === 'minimal-dark' ? '#2B2B2E' : '#FFFFFF'),
                      }}
                    />
                    <input
                      type="color"
                      value={cardCustomBg || (cardThemeStyle === 'minimal-dark' ? '#2B2B2E' : '#FFFFFF')}
                      onChange={(e) => setCardCustomBg(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer" title="Card border color">
                    <span className="font-semibold text-zinc-600 dark:text-zinc-400 text-xs">Border</span>
                    <span
                      className="w-5 h-5 border border-zinc-300 dark:border-zinc-700 rounded-none inline-block"
                      style={{
                        backgroundColor:
                          cardCustomBorder || (cardThemeStyle === 'minimal-dark' ? '#3F3F45' : '#E4E4E7'),
                      }}
                    />
                    <input
                      type="color"
                      value={cardCustomBorder || (cardThemeStyle === 'minimal-dark' ? '#3F3F45' : '#E4E4E7')}
                      onChange={(e) => setCardCustomBorder(e.target.value)}
                      className="sr-only"
                    />
                  </label>
                  {(cardCustomBg || cardCustomBorder) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCardCustomBg('');
                        setCardCustomBorder('');
                      }}
                      className="text-[10px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                      title="Reset card BG/Border"
                    >
                      Reset
                    </button>
                  )}
                </div>

                {/* Formatting & CardMark Insert Toolbar */}
                <div className="flex items-center gap-0.5 border border-zinc-200 dark:border-zinc-800 px-1 py-0.5 bg-white dark:bg-zinc-900 rounded-none">
                  <button
                    type="button"
                    disabled={!canFormatSelection}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormatting('bold')}
                    className="w-6 h-6 font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer rounded-none disabled:opacity-35 disabled:cursor-not-allowed"
                    title={canFormatSelection ? 'Bold (**text**)' : 'Click inside any text to format'}
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canFormatSelection}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormatting('italic')}
                    className="w-6 h-6 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer rounded-none disabled:opacity-35 disabled:cursor-not-allowed"
                    title={canFormatSelection ? 'Italic (*text*)' : 'Click inside any text to format'}
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canFormatSelection}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormatting('strike')}
                    className="w-6 h-6 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer rounded-none disabled:opacity-35 disabled:cursor-not-allowed"
                    title={canFormatSelection ? 'Strikethrough (~~text~~)' : 'Click inside any text to format'}
                  >
                    <Strikethrough className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canFormatSelection}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormatting('code')}
                    className="w-6 h-6 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer rounded-none disabled:opacity-35 disabled:cursor-not-allowed"
                    title={canFormatSelection ? 'Code (`code`)' : 'Click inside any text to format'}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="h-3.5 w-px bg-zinc-300 dark:bg-zinc-700 mx-1" />

                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertBlock('say')}
                    className="px-1.5 h-6 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1 cursor-pointer rounded-none"
                    title="Insert [[say]] voice segment"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Say</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertBlock('blank')}
                    className="px-1.5 h-6 text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center cursor-pointer rounded-none"
                    title="Insert {{blank}} input"
                  >
                    {'{{}}'}
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertImageInputRef.current?.click()}
                    className="w-6 h-6 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 flex items-center justify-center cursor-pointer rounded-none"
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

                {/* Refresh Audio */}
                <button
                  type="button"
                  onClick={handleGenerateSelectedAudio}
                  disabled={isGeneratingCardAudio}
                  className="px-2.5 py-1 font-semibold rounded-none border border-zinc-300 dark:border-zinc-700 hover:border-blue-500 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:text-blue-600 dark:hover:text-blue-400 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {isGeneratingCardAudio ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5 text-blue-500" />
                  )}
                  <span>Refresh Audio</span>
                </button>
              </div>
            </div>

            {/* 3. WORKSPACE CANVAS: Centered Minimal Card + Add Box Outside */}
            <div className="w-full flex-1 flex flex-col items-center justify-start min-h-0 py-4 px-2 sm:px-4 bg-zinc-100 dark:bg-zinc-900/60 overflow-y-auto">
              {(bannerMessage ||
                bannerError ||
                selectedMeta?.error ||
                (qDoc?.errors.length || 0) + (aDoc?.errors.length || 0) > 0) && (
                <div
                  className={`w-full max-w-2xl mb-3 px-3 py-2 text-xs border rounded-none ${
                    bannerError ||
                    selectedMeta?.error ||
                    (qDoc?.errors.length || 0) + (aDoc?.errors.length || 0) > 0
                      ? 'bg-rose-500/10 border-rose-500/40 text-rose-600 dark:text-rose-300'
                      : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {bannerError ||
                    selectedMeta?.error ||
                    qDoc?.errors[0]?.message ||
                    aDoc?.errors[0]?.message ||
                    bannerMessage}
                </div>
              )}

              <div
                className={`w-full max-w-2xl transition-all duration-150 ${
                  cardThemeStyle === 'minimal-dark'
                    ? 'bg-[#2B2B2E] text-zinc-100'
                    : 'bg-white text-zinc-900 border border-zinc-200'
                }`}
                style={{
                  ...(cardCustomBg ? { backgroundColor: cardCustomBg } : {}),
                  ...(cardCustomBorder
                    ? { borderColor: cardCustomBorder, borderStyle: 'solid', borderWidth: '2px' }
                    : {}),
                }}
              >
                {rawEditMode ? (
                  <>
                    {(sideView === 'both' || sideView === 'q') && (
                      <div className="p-6 sm:p-7 space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase text-zinc-400">
                          Question (CardMark)
                        </div>
                        <textarea
                          ref={qRawTextareaRef}
                          dir="auto"
                          value={
                            typeof selectedCard.q === 'string'
                              ? selectedCard.q
                              : JSON.stringify(selectedCard.q, null, 2)
                          }
                          onFocus={() => setActiveField('q')}
                          onChange={(e) => {
                            const txt = e.target.value;
                            const tr = txt.trim();
                            if (tr.startsWith('{') && tr.endsWith('}')) {
                              try {
                                const parsed = JSON.parse(tr);
                                if (isCardMarkContentObject(parsed)) {
                                  updateCardField('q', parsed);
                                  return;
                                }
                              } catch {
                                // Ignore partial JSON while typing
                              }
                            }
                            updateCardField('q', txt);
                          }}
                          rows={Math.max(
                            3,
                            (typeof selectedCard.q === 'string'
                              ? selectedCard.q
                              : JSON.stringify(selectedCard.q, null, 2)
                            ).split('\n').length
                          )}
                          placeholder="Question / Front CardMark..."
                          className="w-full bg-transparent outline-none resize-y text-sm font-mono leading-relaxed"
                        />
                      </div>
                    )}
                    {(sideView === 'both' || sideView === 'a') && (
                      <div
                        className={`p-6 sm:p-7 space-y-1.5 ${
                          sideView === 'both'
                            ? `border-t ${
                                cardThemeStyle === 'minimal-dark' ? 'border-[#3F3F45]' : 'border-zinc-200'
                              }`
                            : ''
                        }`}
                      >
                        <div className="text-[11px] font-semibold uppercase text-zinc-400">
                          Answer (CardMark)
                        </div>
                        <textarea
                          ref={aRawTextareaRef}
                          dir="auto"
                          value={
                            typeof selectedCard.a === 'string'
                              ? selectedCard.a
                              : JSON.stringify(selectedCard.a, null, 2)
                          }
                          onFocus={() => setActiveField('a')}
                          onChange={(e) => {
                            const txt = e.target.value;
                            const tr = txt.trim();
                            if (tr.startsWith('{') && tr.endsWith('}')) {
                              try {
                                const parsed = JSON.parse(tr);
                                if (isCardMarkContentObject(parsed)) {
                                  updateCardField('a', parsed);
                                  return;
                                }
                              } catch {
                                // Ignore partial JSON while typing
                              }
                            }
                            updateCardField('a', txt);
                          }}
                          rows={Math.max(
                            5,
                            (typeof selectedCard.a === 'string'
                              ? selectedCard.a
                              : JSON.stringify(selectedCard.a, null, 2)
                            ).split('\n').length
                          )}
                          placeholder="Answer / Back CardMark..."
                          className="w-full bg-transparent outline-none resize-y text-sm font-mono leading-relaxed"
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {(sideView === 'both' || sideView === 'q') && (
                      <div className="p-6 sm:p-7" onClick={() => setActiveField('q')}>
                        {renderCardSide('q', qDoc)}
                      </div>
                    )}
                    {(sideView === 'both' || sideView === 'a') && (
                      <div
                        onClick={() => setActiveField('a')}
                        className={`p-6 sm:p-7 ${
                          sideView === 'both'
                            ? `border-t ${
                                cardThemeStyle === 'minimal-dark' ? 'border-[#3F3F45]' : 'border-zinc-200'
                              }`
                            : ''
                        }`}
                      >
                        {renderCardSide('a', aDoc)}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* + Add Custom Box Outside the Card (matching UnifiedCardEditor) */}
              <div className="w-full max-w-2xl mt-4 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowAddBoxMenu((v) => !v)}
                  className="w-full py-2 border border-zinc-300 dark:border-zinc-700 hover:border-blue-500 text-zinc-600 dark:text-zinc-400 hover:text-blue-500 text-xs font-semibold rounded-none flex items-center justify-center gap-1.5 cursor-pointer transition-colors bg-white/40 dark:bg-zinc-900/40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Custom Box to {targetSideForInsert === 'q' ? 'Front' : 'Back'}</span>
                </button>

                {showAddBoxMenu && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5">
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
                          onClick={() => {
                            handleInsertBlock(item.kind);
                            setShowAddBoxMenu(false);
                          }}
                          className="py-1.5 px-2 border border-zinc-300 dark:border-zinc-700 hover:border-blue-500 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:text-blue-500 text-xs font-medium rounded-none flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <Icon className="w-3.5 h-3.5 opacity-80" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 4. BOTTOM PAGINATION BAR (exact match to Complete by Tag) */}
            {parsedBatch.cards.length >= 1 && (
              <div className="w-full flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs select-none">
                <button
                  type="button"
                  onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                  disabled={selectedIndex <= 0}
                  className={`px-3 py-1.5 border border-zinc-300 dark:border-zinc-700 rounded-none flex items-center gap-1 transition-colors cursor-pointer ${
                    selectedIndex > 0
                      ? 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                      : 'opacity-40 cursor-not-allowed text-zinc-400'
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-zinc-500">
                    Card {selectedIndex + 1} of {parsedBatch.cards.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleDeleteCurrentCard}
                    title="Delete this card from batch"
                    className="px-2.5 py-1.5 border border-rose-300 dark:border-rose-800/80 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-none flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedIndex((i) => Math.min(parsedBatch.cards.length - 1, i + 1))}
                  disabled={selectedIndex >= parsedBatch.cards.length - 1}
                  className={`px-3 py-1.5 border border-zinc-300 dark:border-zinc-700 rounded-none flex items-center gap-1 transition-colors cursor-pointer ${
                    selectedIndex < parsedBatch.cards.length - 1
                      ? 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                      : 'opacity-40 cursor-not-allowed text-zinc-400'
                  }`}
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="w-full flex-1 flex flex-col items-center justify-center border border-zinc-200 dark:border-zinc-800 bg-zinc-100/50 dark:bg-zinc-900/40 p-8 text-center gap-2 rounded-none">
            <div className="text-sm font-semibold text-zinc-600 dark:text-zinc-300">
              No card selected
            </div>
              <p className="text-xs text-zinc-500 max-w-md">
                Paste valid CardMark JSON or load a .json file on the left to preview and edit cards.
              </p>
            </div>
          )}
          </div>

          {/* DRAGGABLE 1PX SPLIT DIVIDER (Desktop lg+ when Preview is open) */}
          {isPreviewOpen && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize live preview"
              aria-valuemin={22}
              aria-valuemax={45}
              aria-valuenow={Math.round(previewWidthPct)}
              tabIndex={0}
              onMouseDown={handleStartPreviewResize}
              onDoubleClick={() => setPreviewWidthPct(32)}
              onKeyDown={handleSplitterKeyDown}
              title="Drag to resize preview (double-click to reset)"
              className="hidden lg:flex items-stretch justify-center w-[9px] -mx-[4px] z-10 cursor-col-resize select-none group shrink-0 focus-visible:outline-none"
            >
              <span
                className={`w-px transition-colors duration-150 ${
                  isResizingPreview
                    ? 'bg-accent'
                    : 'bg-line group-hover:bg-accent group-focus-visible:bg-accent'
                }`}
              />
            </div>
          )}

          {/* COLLAPSIBLE & RESIZABLE LIVE ANKI PREVIEW PANE */}
          <aside
            aria-label="Live Anki preview"
            style={{ ['--cm-preview-width' as any]: `${previewWidthPct}%` }}
            className={`${
              mobilePane === 'preview'
                ? 'flex'
                : isPreviewOpen
                ? 'hidden lg:flex'
                : 'hidden'
            } w-full lg:w-[var(--cm-preview-width)] shrink-0 flex-col min-h-0 bg-subtle border-t lg:border-t-0 lg:border-s border-line`}
          >
            {/* Preview Header */}
            <div className="h-10 px-3 border-b border-line bg-surface flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Eye className="w-3.5 h-3.5 text-ink-secondary shrink-0" />
                <span className="text-[length:var(--type-sm)] font-medium text-ink truncate">
                  Live Preview
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <div className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] bg-subtle border border-line">
                  <button
                    type="button"
                    onClick={() => setPreviewViewMode('desktop')}
                    title="Desktop card width"
                    aria-label="Desktop card width"
                    aria-pressed={previewViewMode === 'desktop'}
                    className={`w-6 h-6 rounded-[4px] flex items-center justify-center cursor-pointer transition-[background-color,color] duration-150 ${
                      previewViewMode === 'desktop'
                        ? 'bg-surface text-ink'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewMode('mobile')}
                    title="Mobile AnkiDroid width"
                    aria-label="Mobile AnkiDroid width"
                    aria-pressed={previewViewMode === 'mobile'}
                    className={`w-6 h-6 rounded-[4px] flex items-center justify-center cursor-pointer transition-[background-color,color] duration-150 ${
                      previewViewMode === 'mobile'
                        ? 'bg-surface text-ink'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  title="Collapse live preview"
                  aria-label="Collapse live preview"
                  className="hidden lg:flex w-6 h-6 rounded-[var(--radius-sm)] items-center justify-center text-ink-secondary hover:text-ink hover:bg-subtle transition-[background-color,color] duration-150 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Preview Content */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 flex flex-col items-center">
              <style>{scopedPreviewCss}</style>
              {selectedCard && (frontPreviewHtml || backPreviewHtml) ? (
                <div
                  ref={previewContainerRef}
                  onClick={handlePreviewClick}
                  onKeyDown={handlePreviewKeyDown}
                  className={`cm-preview-root w-full transition-[max-width] duration-150 ${
                    cardThemeStyle === 'minimal-light' ? 'cm-preview-light' : ''
                  } ${previewViewMode === 'mobile' ? 'max-w-[385px]' : 'max-w-full'}`}
                >
                  <div
                    className="cm-card-wrapper"
                    style={{
                      ...(cardCustomBg ? { backgroundColor: cardCustomBg } : {}),
                      ...(cardCustomBorder
                        ? { borderColor: cardCustomBorder, borderStyle: 'solid', borderWidth: '2px' }
                        : {}),
                    }}
                  >
                    <div className="cm-card">
                      {(sideView === 'both' || sideView === 'q') && (
                        <div
                          className={sideView === 'both' ? 'cm-back-question' : ''}
                          dangerouslySetInnerHTML={{ __html: frontPreviewHtml }}
                        />
                      )}
                      {sideView === 'both' && <hr className="cm-divider cm-qa-divider" />}
                      {(sideView === 'both' || sideView === 'a') && (
                        <div dangerouslySetInnerHTML={{ __html: backPreviewHtml }} />
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-line rounded-[var(--radius-md)] bg-surface/60">
                  <p className="text-[length:var(--type-sm)] font-medium text-ink-secondary">
                    No card content to preview
                  </p>
                  <p className="mt-1 text-[length:var(--type-sm)] text-ink-muted max-w-[32ch]">
                    Select or add a card in the editor to see its rendered Anki preview.
                  </p>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
