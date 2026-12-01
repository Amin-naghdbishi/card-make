import {
  CardData,
  CustomBlockRuntimeValue,
  CustomNoteTypeTheme,
  DesignerBaseTheme,
  DesignerBlock,
  DesignerBlockStyle,
  DesignerBlockType,
} from '../types';
import { escapeHtml, renderMarkdown } from './markdown';

export const DESIGNER_FONTS = [
  { label: 'System Sans', value: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  { label: 'Vazirmatn (Persian/Clean)', value: "'Vazirmatn', Tahoma, sans-serif" },
  { label: 'Charis SIL (IPA/Serif)', value: "'Charis SIL', Georgia, serif" },
  { label: 'Georgia Serif', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Inter / Modern', value: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif' },
  { label: 'Monospace', value: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' },
];

export function getSafeBlockKey(blockId: string): string {
  return blockId.replace(/[^a-zA-Z0-9_]/g, '_');
}

export function getBlockAnkiFieldNames(block: DesignerBlock): string[] {
  const key = getSafeBlockKey(block.id);
  if (block.type === 'normal') {
    return [`Block_${key}`];
  }
  if (block.type === 'question') {
    return [`Block_${key}_Prompt`, `Block_${key}_Answer`];
  }
  if (block.type === 'image') {
    return [`Block_${key}_Image`];
  }
  if (block.type === 'word') {
    return [`Block_${key}_Word`, `Block_${key}_Phonetic`];
  }
  return [];
}

export function getCustomThemeAnkiFields(
  theme: CustomNoteTypeTheme,
  baseFields: string[]
): string[] {
  const set = new Set<string>(baseFields);
  for (const blk of [...theme.frontBlocks, ...theme.backBlocks]) {
    for (const f of getBlockAnkiFieldNames(blk)) {
      set.add(f);
    }
  }
  return Array.from(set);
}

export function buildCustomAnkiModelName(themeName: string): string {
  const clean = (themeName || 'Custom Minimal').trim();
  if (/^AI Vocabulary\s*-/i.test(clean)) return clean;
  return `AI Vocabulary - ${clean}`;
}

export function createDesignerBlock(
  type: DesignerBlockType,
  side: 'front' | 'back',
  baseTheme: DesignerBaseTheme,
  order: number
): DesignerBlock {
  const isLight = baseTheme === 'minimal-light';
  const id = `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const defaultTextColor = isLight ? '#0F172A' : '#F4F4F5';
  const defaultBorderColor = isLight ? '#CBD5E1' : '#3F3F45';
  const defaultPhoneticColor = isLight ? '#64748B' : '#9CA3AF';

  if (type === 'word') {
    return {
      id,
      type: 'word',
      side,
      order,
      width: '100%',
      marginTop: 0,
      marginBottom: 12,
      align: side === 'front' ? 'center' : 'left',
      wordText: '',
      phoneticText: '',
      phoneticFontSize: 18,
      phoneticColor: defaultPhoneticColor,
      showPhonetic: true,
      style: {
        fontFamily: DESIGNER_FONTS[0].value,
        fontSize: 34,
        textColor: defaultTextColor,
        bold: true,
        textAlign: side === 'front' ? 'center' : 'left',
        dir: 'auto',
        padding: 4,
      },
    };
  }

  if (type === 'image') {
    return {
      id,
      type: 'image',
      side,
      order,
      width: '128px',
      minHeight: 128,
      marginTop: 4,
      marginBottom: 12,
      align: side === 'front' ? 'center' : 'left',
      imageFit: 'cover',
      style: {
        borderColor: defaultBorderColor,
        borderWidth: 1.5,
        borderRadius: 14,
        backgroundColor: isLight ? '#F8FAFC' : '#232326',
        padding: 6,
      },
    };
  }

  if (type === 'question') {
    return {
      id,
      type: 'question',
      side,
      order,
      width: '100%',
      minHeight: 110,
      marginTop: 6,
      marginBottom: 12,
      align: 'center',
      questionSentence: '',
      questionPrompt: '',
      correctAnswer: '',
      inputPlaceholder: 'Type answer here...',
      checkButtonText: 'Check',
      style: {
        fontFamily: DESIGNER_FONTS[0].value,
        fontSize: 20,
        textColor: defaultTextColor,
        borderColor: defaultBorderColor,
        borderWidth: 1.5,
        borderRadius: 14,
        backgroundColor: 'transparent',
        textAlign: 'center',
        dir: 'auto',
        padding: 16,
      },
    };
  }

  // 'normal' block - always has a clean frame/border by default
  return {
    id,
    type: 'normal',
    side,
    order,
    width: '100%',
    minHeight: 56,
    marginTop: 4,
    marginBottom: 10,
    align: 'left',
    htmlContent: '',
    placeholder: 'Write text...',
    fieldBinding: 'none',
    style: {
      fontFamily: DESIGNER_FONTS[0].value,
      fontSize: 15,
      textColor: defaultTextColor,
      borderColor: defaultBorderColor,
      borderWidth: 1.5,
      borderRadius: 10,
      backgroundColor: isLight ? '#FFFFFF' : '#26262A',
      textAlign: 'left',
      dir: 'auto',
      padding: 12,
    },
  };
}

export function createEmptyCustomTheme(
  name: string = 'Untitled Theme',
  baseTheme: DesignerBaseTheme = 'minimal-light'
): CustomNoteTypeTheme {
  const now = new Date().toISOString();
  return {
    id: `theme_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Untitled Theme',
    baseTheme,
    ankiModelName: buildCustomAnkiModelName(name),
    frontBlocks: [],
    backBlocks: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function makeQuestionPromptFromAnswer(
  sentence: string,
  answer: string
): string {
  const cleanSentence = (sentence || '').trim();
  const cleanAnswer = (answer || '').trim();
  if (!cleanSentence) return cleanAnswer ? '______' : '';
  if (!cleanAnswer) return cleanSentence;
  if (cleanSentence.includes('______')) return cleanSentence;

  const escaped = cleanAnswer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordRegex = new RegExp(`\\b${escaped}\\b`, 'i');
  if (wordRegex.test(cleanSentence)) {
    return cleanSentence.replace(wordRegex, '______');
  }
  const idx = cleanSentence.toLowerCase().indexOf(cleanAnswer.toLowerCase());
  if (idx !== -1) {
    return (
      cleanSentence.slice(0, idx) +
      '______' +
      cleanSentence.slice(idx + cleanAnswer.length)
    );
  }
  return cleanSentence;
}

export function normalizeBaseThemeCss(baseTheme: DesignerBaseTheme, cardBg?: string, cardBorder?: string): string {
  const isLight = baseTheme === 'minimal-light';
  const bg = cardBg || (isLight ? '#FFFFFF' : '#2B2B2E');
  const fg = isLight ? '#0F172A' : '#F4F4F5';
  const muted = isLight ? '#64748B' : '#9CA3AF';
  const border = cardBorder || (isLight ? '#CBD5E1' : '#3F3F45');
  const inputBg = isLight ? '#F8FAFC' : '#232326';
  const inputBorder = isLight ? '#CBD5E1' : '#4A4A52';

  return `
.card {
  background-color: ${bg} !important;
  color: ${fg} !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
  margin: 0 !important;
  padding: 0 !important;
  min-height: 100vh !important;
  width: 100% !important;
  box-sizing: border-box !important;
}
.nightMode .card, .nightMode.card {
  background-color: ${bg} !important;
  color: ${fg} !important;
}
.minimal-card-wrapper.designer-card-wrapper {
  width: 100% !important;
  min-height: 100vh !important;
  background-color: ${bg} !important;
  color: ${fg} !important;
  box-sizing: border-box !important;
  display: flex !important;
  flex-direction: column !important;
}
.minimal-card.designer-card {
  width: 100% !important;
  flex: 1 !important;
  background-color: ${bg} !important;
  ${cardBorder ? `border: 1.5px solid ${border} !important;` : 'border: none !important;'}
  padding: 24px 28px !important;
  box-sizing: border-box !important;
  display: flex !important;
  flex-direction: column !important;
}
.designer-blocks-flow {
  display: flex !important;
  flex-direction: column !important;
  width: 100% !important;
}
.designer-row-group {
  display: flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 16px !important;
  width: 100% !important;
}
.designer-block {
  box-sizing: border-box !important;
  max-width: 100% !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
}
.designer-word-block {
  display: flex !important;
  flex-direction: column !important;
}
.designer-word-title {
  margin: 0 !important;
  line-height: 1.2 !important;
  letter-spacing: -0.02em !important;
}
.designer-phonetic-sub {
  margin-top: 4px !important;
  font-family: 'Charis SIL', 'Doulos SIL', 'DejaVu Sans', serif !important;
  line-height: 1.35 !important;
  color: ${muted};
}
.designer-normal-block {
  height: auto !important;
  line-height: 1.6 !important;
}
.designer-normal-content p {
  margin: 0 0 4px 0;
}
.designer-normal-content p:last-child {
  margin-bottom: 0;
}
.designer-image-frame {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
}
.designer-image-frame:empty {
  display: none !important;
}
.designer-image-frame img {
  width: 100% !important;
  height: 100% !important;
  display: block !important;
  border-radius: 8px !important;
}
.designer-question-block {
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  gap: 12px !important;
}
.designer-q-prompt {
  width: 100% !important;
  line-height: 1.45 !important;
}
.designer-q-blank {
  display: inline-block !important;
  min-width: 64px !important;
  border-bottom: 2px solid #3B82F6 !important;
  padding: 0 6px !important;
  color: #3B82F6 !important;
  font-weight: 700 !important;
}
.designer-q-controls {
  width: 100% !important;
  max-width: 420px !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 10px !important;
  touch-action: auto !important;
  pointer-events: auto !important;
}
.designer-q-input {
  width: 100% !important;
  box-sizing: border-box !important;
  padding: 12px 18px !important;
  font-family: inherit !important;
  font-size: 15px !important;
  font-weight: 500 !important;
  border: 1.5px solid ${inputBorder} !important;
  border-radius: 9999px !important;
  background-color: ${inputBg} !important;
  color: ${fg} !important;
  outline: none !important;
  -webkit-user-select: text !important;
  user-select: text !important;
  touch-action: manipulation !important;
  pointer-events: auto !important;
}
.designer-q-input:focus {
  border-color: #3B82F6 !important;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.22) !important;
}
.designer-q-check {
  width: 100% !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 8px !important;
  background-color: #3B82F6 !important;
  color: #FFFFFF !important;
  font-weight: 600 !important;
  font-size: 15px !important;
  padding: 12px 20px !important;
  border: none !important;
  border-radius: 9999px !important;
  cursor: pointer !important;
}
.designer-q-check:hover {
  background-color: #2563EB !important;
}
.designer-q-result {
  width: 100% !important;
  max-width: 420px !important;
  border-radius: 12px !important;
  padding: 10px 14px !important;
  font-size: 14px !important;
  text-align: center !important;
  display: none;
}
.designer-q-result.is-visible {
  display: block !important;
}
.designer-q-result.is-correct {
  background-color: ${isLight ? '#F0FDF4' : 'rgba(16, 185, 129, 0.14)'} !important;
  border: 1px solid ${isLight ? '#BBF7D0' : 'rgba(52, 211, 153, 0.35)'} !important;
  color: ${isLight ? '#166534' : '#A7F3D0'} !important;
}
.designer-q-result.is-incorrect {
  background-color: ${isLight ? '#FEF2F2' : 'rgba(239, 68, 68, 0.14)'} !important;
  border: 1px solid ${isLight ? '#FECACA' : 'rgba(248, 113, 113, 0.35)'} !important;
  color: ${isLight ? '#991B1B' : '#FECACA'} !important;
}
.designer-q-result.is-empty {
  background-color: ${isLight ? '#FFFBEB' : 'rgba(245, 158, 11, 0.14)'} !important;
  border: 1px solid ${isLight ? '#FDE68A' : 'rgba(251, 191, 36, 0.35)'} !important;
  color: ${isLight ? '#92400E' : '#FDE68A'} !important;
}
`;
}

export const DESIGNER_QUESTION_ANKI_SCRIPT = `
<script>
(function() {
  function normAns(s) {
    return (s || '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim()
      .toLowerCase();
  }
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  window.checkDesignerQuestion = function(btn) {
    var box = btn && btn.closest ? btn.closest('.designer-question-block') : null;
    if (!box) return;
    var input = box.querySelector('.designer-q-input');
    var targetEl = box.querySelector('.designer-q-target');
    var resultEl = box.querySelector('.designer-q-result');
    if (!input || !targetEl || !resultEl) return;

    var rawTarget = (targetEl.textContent || targetEl.innerText || '').trim();
    var userRaw = (input.value || '').trim();
    resultEl.classList.remove('is-correct', 'is-incorrect', 'is-empty');
    resultEl.classList.add('is-visible');

    if (!userRaw) {
      resultEl.classList.add('is-empty');
      resultEl.innerHTML = '<span>Please type an answer first.</span>';
      return;
    }

    if (!rawTarget) {
      resultEl.classList.add('is-empty');
      resultEl.innerHTML = '<span>No target answer configured for this question.</span>';
      return;
    }

    if (normAns(userRaw) === normAns(rawTarget)) {
      resultEl.classList.add('is-correct');
      resultEl.innerHTML = '<div style="font-weight:700;">✓ Correct!</div><div style="margin-top:4px;font-weight:700;">' + esc(rawTarget) + '</div>';
      input.style.borderColor = '#10B981';
    } else {
      resultEl.classList.add('is-incorrect');
      resultEl.innerHTML = '<div style="font-weight:700;">✕ Incorrect</div><div style="margin-top:4px;">Your answer: <span style="text-decoration:line-through;font-weight:600;">' + esc(userRaw) + '</span> &rarr; Correct: <span style="font-weight:700;">' + esc(rawTarget) + '</span></div>';
      input.style.borderColor = '#EF4444';
    }
  };

  var inputs = document.querySelectorAll('.designer-q-input');
  for (var i = 0; i < inputs.length; i++) {
    (function(inp) {
      inp.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' || e.keyCode === 13) {
          e.preventDefault();
          var box = inp.closest('.designer-question-block');
          var btn = box ? box.querySelector('.designer-q-check') : null;
          if (btn) window.checkDesignerQuestion(btn);
        }
      });
    })(inputs[i]);
  }
})();
</script>
`;

function styleToInlineCss(style: DesignerBlockStyle, block: DesignerBlock, baseTheme: DesignerBaseTheme): string {
  const isLight = baseTheme === 'minimal-light';
  const parts: string[] = [];

  if (block.width) {
    parts.push(`width: ${block.width};`);
  } else {
    parts.push('width: 100%;');
  }
  if (block.minHeight && block.type !== 'image') {
    parts.push(`min-height: ${block.minHeight}px;`);
  }
  if (typeof block.marginTop === 'number') {
    parts.push(`margin-top: ${block.marginTop}px;`);
  }
  if (typeof block.marginBottom === 'number') {
    parts.push(`margin-bottom: ${block.marginBottom}px;`);
  }
  if (typeof block.offsetX === 'number' && block.offsetX !== 0) {
    parts.push(`margin-left: ${block.offsetX}px;`);
  } else if (!block.rowGroup) {
    if (block.align === 'center') parts.push('margin-left: auto; margin-right: auto;');
    else if (block.align === 'right') parts.push('margin-left: auto; margin-right: 0;');
  }

  if (style.fontFamily) parts.push(`font-family: ${style.fontFamily};`);
  if (style.fontSize) parts.push(`font-size: ${style.fontSize}px;`);
  if (style.textColor) parts.push(`color: ${style.textColor};`);
  if (style.highlightColor) parts.push(`background-color: ${style.highlightColor};`);
  else if (style.backgroundColor && style.backgroundColor !== 'transparent') {
    parts.push(`background-color: ${style.backgroundColor};`);
  }

  if (block.type === 'normal') {
    const bw = style.borderWidth ?? 1.5;
    const bc = style.borderColor || (isLight ? '#CBD5E1' : '#3F3F45');
    const br = style.borderRadius ?? 10;
    const pad = style.padding ?? 12;
    parts.push(`border: ${bw}px solid ${bc};`);
    parts.push(`border-radius: ${br}px;`);
    parts.push(`padding: ${pad}px;`);
  } else if (block.type === 'question') {
    const bw = style.borderWidth ?? 1.5;
    const bc = style.borderColor || (isLight ? '#CBD5E1' : '#3F3F45');
    const br = style.borderRadius ?? 14;
    const pad = style.padding ?? 16;
    parts.push(`border: ${bw}px solid ${bc};`);
    parts.push(`border-radius: ${br}px;`);
    parts.push(`padding: ${pad}px;`);
  } else if (block.type === 'image') {
    const bw = style.borderWidth ?? 1.5;
    const bc = style.borderColor || (isLight ? '#CBD5E1' : '#3F3F45');
    const br = style.borderRadius ?? 14;
    const pad = style.padding ?? 6;
    parts.push(`border: ${bw}px solid ${bc};`);
    parts.push(`border-radius: ${br}px;`);
    parts.push(`padding: ${pad}px;`);
    if (style.backgroundColor) parts.push(`background-color: ${style.backgroundColor};`);
    if (block.minHeight) parts.push(`height: ${block.minHeight}px;`);
  } else if (typeof style.padding === 'number') {
    parts.push(`padding: ${style.padding}px;`);
  }

  if (style.bold) parts.push('font-weight: 700;');
  if (style.italic) parts.push('font-style: italic;');
  if (style.underline) parts.push('text-decoration: underline;');
  if (style.textAlign) parts.push(`text-align: ${style.textAlign};`);
  if (style.dir && style.dir !== 'auto') parts.push(`direction: ${style.dir};`);

  return parts.join(' ');
}

function groupBlocksForRendering(blocks: DesignerBlock[]): Array<DesignerBlock[]> {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  const groups: Array<DesignerBlock[]> = [];
  for (const blk of sorted) {
    if (blk.rowGroup && groups.length > 0) {
      const lastGroup = groups[groups.length - 1];
      if (lastGroup[0].rowGroup === blk.rowGroup) {
        lastGroup.push(blk);
        continue;
      }
    }
    groups.push([blk]);
  }
  return groups;
}

function formatQuestionPromptHtml(prompt: string): string {
  const safe = escapeHtml(prompt || '');
  return safe.replace(/______+/g, '<span class="designer-q-blank">______</span>');
}

function compileSingleBlockAnkiHtml(
  block: DesignerBlock,
  theme: CustomNoteTypeTheme,
  staticMediaOut: Array<{ fileName: string; base64: string }>
): string {
  const key = getSafeBlockKey(block.id);
  const inlineCss = styleToInlineCss(block.style || {}, block, theme.baseTheme);
  const dirAttr = block.style?.dir ? ` dir="${block.style.dir}"` : ' dir="auto"';

  if (block.type === 'word') {
    const savedWord = (block.wordText || '').trim();
    const savedPhonetic = (block.phoneticText || '').trim();
    const phoneticSize = block.phoneticFontSize || 18;
    const phoneticColor = block.phoneticColor ? `color: ${block.phoneticColor};` : '';
    const showPhonetic = block.showPhonetic !== false;

    const wordField = `Block_${key}_Word`;
    const phoneticField = `Block_${key}_Phonetic`;

    const wordExpr = `{{#${wordField}}}{{${wordField}}}{{/${wordField}}}{{^${wordField}}}{{#Word}}{{Word}}{{/Word}}{{^Word}}${savedWord}{{/Word}}{{/${wordField}}}`;
    const phoneticExpr = `{{#${phoneticField}}}{{${phoneticField}}}{{/${phoneticField}}}{{^${phoneticField}}}{{#Phonetic}}{{Phonetic}}{{/Phonetic}}{{^Phonetic}}${savedPhonetic}{{/Phonetic}}{{/${phoneticField}}}`;

    return `
<div class="designer-block designer-word-block" style="${inlineCss}"${dirAttr}>
  <h1 class="minimal-word designer-word-title" style="font-size: ${block.style?.fontSize || 34}px; ${block.style?.textColor ? `color: ${block.style.textColor};` : ''}">${wordExpr}</h1>
  ${showPhonetic ? `<div class="minimal-phonetic designer-phonetic-sub" style="font-size: ${phoneticSize}px; ${phoneticColor}">${phoneticExpr}</div>` : ''}
</div>`;
  }

  if (block.type === 'image') {
    const imgField = `Block_${key}_Image`;
    let staticImgTag = '';
    if (block.imageBase64) {
      const ext = block.imageBase64.includes('image/png') || block.imageBase64.startsWith('iVBORw0KGgo') ? 'png' : 'jpg';
      const fileName = `_designer_img_${getSafeBlockKey(theme.id)}_${key}.${ext}`;
      staticMediaOut.push({ fileName, base64: block.imageBase64 });
      staticImgTag = `<img src="${fileName}" alt="${escapeHtml(theme.name)}" style="object-fit: ${block.imageFit || 'cover'};" />`;
    }

    return `
<div class="designer-block minimal-image-frame designer-image-frame" style="${inlineCss}">
  {{#${imgField}}}{{${imgField}}}{{/${imgField}}}{{^${imgField}}}{{#CardImage}}{{CardImage}}{{/CardImage}}{{^CardImage}}${staticImgTag}{{/CardImage}}{{/${imgField}}}
</div>`;
  }

  if (block.type === 'question') {
    const promptField = `Block_${key}_Prompt`;
    const answerField = `Block_${key}_Answer`;
    const savedPromptRaw =
      (block.questionPrompt || '').trim() ||
      makeQuestionPromptFromAnswer(block.questionSentence || '', block.correctAnswer || '');
    const savedAnswerRaw = (block.correctAnswer || '').trim();
    const savedPromptFormatted = formatQuestionPromptHtml(savedPromptRaw);
    const placeholder = escapeHtml(block.inputPlaceholder || 'Type answer here...');
    const btnText = escapeHtml(block.checkButtonText || 'Check');

    const promptExpr = `{{#${promptField}}}{{${promptField}}}{{/${promptField}}}{{^${promptField}}}${savedPromptFormatted || '{{SpellingSentence}}'}{{/${promptField}}}`;
    const answerExpr = `{{#${answerField}}}{{${answerField}}}{{/${answerField}}}{{^${answerField}}}${escapeHtml(savedAnswerRaw) || '{{Word}}'}{{/${answerField}}}`;

    return `
<div class="designer-block designer-question-block" style="${inlineCss}"${dirAttr}>
  <div class="designer-q-target" style="display: none;">${answerExpr}</div>
  <div class="designer-q-prompt" style="font-size: ${block.style?.fontSize || 20}px;">${promptExpr}</div>
  <div class="designer-q-controls tappable">
    <input
      type="text"
      class="spelling-input minimal-input minimal-pill-input designer-q-input tappable"
      placeholder="${placeholder}"
      autocomplete="off"
      autocorrect="off"
      autocapitalize="none"
      spellcheck="false"
      inputmode="text"
      enterkeyhint="done"
    />
    <button type="button" class="spelling-check-btn minimal-btn minimal-pill-btn designer-q-check tappable" onclick="checkDesignerQuestion(this)">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
      <span>${btnText}</span>
    </button>
  </div>
  <div class="spelling-result minimal-result designer-q-result"></div>
</div>`;
  }

  // Normal block
  const fieldName = `Block_${key}`;
  const savedHtml = block.htmlContent || '';
  const bindingMap: Record<string, string> = {
    meaningFa: 'Meaning',
    definitionEn: 'EnglishDefinition',
    example: 'Example',
    translationFa: 'Translation',
    mnemonic: 'Mnemonic',
  };
  const boundAnkiField = block.fieldBinding && block.fieldBinding !== 'none' ? bindingMap[block.fieldBinding] : '';
  const fallbackContent = boundAnkiField
    ? `{{#${boundAnkiField}}}{{${boundAnkiField}}}{{/${boundAnkiField}}}{{^${boundAnkiField}}}${savedHtml}{{/${boundAnkiField}}}`
    : savedHtml;

  return `
<div class="designer-block designer-normal-block" style="${inlineCss}"${dirAttr}>
  <div class="designer-normal-content">{{#${fieldName}}}{{${fieldName}}}{{/${fieldName}}}{{^${fieldName}}}${fallbackContent}{{/${fieldName}}}</div>
</div>`;
}

function compileBlocksSideHtml(
  blocks: DesignerBlock[],
  theme: CustomNoteTypeTheme,
  staticMediaOut: Array<{ fileName: string; base64: string }>
): string {
  const groups = groupBlocksForRendering(blocks);
  if (groups.length === 0) return '';

  return groups
    .map((group) => {
      if (group.length === 1) {
        return compileSingleBlockAnkiHtml(group[0], theme, staticMediaOut);
      }
      const inner = group
        .map((blk) => compileSingleBlockAnkiHtml(blk, theme, staticMediaOut))
        .join('\n');
      return `<div class="designer-row-group">${inner}</div>`;
    })
    .join('\n');
}

export function compileCustomThemeToAnki(theme: CustomNoteTypeTheme): {
  frontHtml: string;
  backHtml: string;
  css: string;
  staticMedia: Array<{ fileName: string; base64: string }>;
  hasQuestionOnFront: boolean;
  hasQuestionOnBack: boolean;
} {
  const staticMedia: Array<{ fileName: string; base64: string }> = [];
  const frontBlocksHtml = compileBlocksSideHtml(theme.frontBlocks, theme, staticMedia);
  const backBlocksHtml = compileBlocksSideHtml(theme.backBlocks, theme, staticMedia);

  const hasQuestionOnFront = theme.frontBlocks.some((b) => b.type === 'question');
  const hasQuestionOnBack = theme.backBlocks.some((b) => b.type === 'question');

  const cssHeader = `/* CUSTOM_THEME_ID: ${theme.id} */\n/* BASE_THEME: ${theme.baseTheme} */\n`;
  const css = cssHeader + normalizeBaseThemeCss(theme.baseTheme, theme.cardBackgroundColor, theme.cardBorderColor);

  const frontHtml = `
<div class="minimal-card-wrapper theme-minimal designer-card-wrapper">
  <div class="minimal-card minimal-front-card designer-card">
    <div class="designer-blocks-flow">
      ${frontBlocksHtml}
    </div>
    {{#CustomFrontSections}}
    {{CustomFrontSections}}
    {{/CustomFrontSections}}
  </div>
</div>
${hasQuestionOnFront ? DESIGNER_QUESTION_ANKI_SCRIPT : ''}
`.trim();

  const backHtml = `
<div class="minimal-card-wrapper theme-minimal designer-card-wrapper">
  <div class="minimal-card minimal-back-card designer-card">
    <div class="designer-blocks-flow">
      ${backBlocksHtml}
    </div>
    {{#CustomBackSections}}
    {{CustomBackSections}}
    {{/CustomBackSections}}
    {{^CustomBackSections}}
    {{#CustomSections}}
    {{CustomSections}}
    {{/CustomSections}}
    {{/CustomBackSections}}
    {{#MainBoxStyles}}
    {{MainBoxStyles}}
    {{/MainBoxStyles}}
  </div>
</div>
${hasQuestionOnBack ? DESIGNER_QUESTION_ANKI_SCRIPT : ''}
`.trim();

  return {
    frontHtml,
    backHtml,
    css,
    staticMedia,
    hasQuestionOnFront,
    hasQuestionOnBack,
  };
}

export function buildCustomThemeAnkiFields(
  theme: CustomNoteTypeTheme,
  cardData: CardData,
  staticMediaOut: Array<{ fileName: string; base64: string }> = []
): Record<string, string> {
  const result: Record<string, string> = {};
  const runtimeValues = cardData.customThemeBlockValues || {};

  for (const blk of [...theme.frontBlocks, ...theme.backBlocks]) {
    const key = getSafeBlockKey(blk.id);
    const rv = runtimeValues[blk.id] || {};

    if (blk.type === 'normal') {
      let val = rv.htmlContent;
      if (val === undefined && blk.fieldBinding && blk.fieldBinding !== 'none') {
        const boundRaw = (cardData as any)[blk.fieldBinding];
        if (typeof boundRaw === 'string' && boundRaw.trim()) {
          val = renderMarkdown(boundRaw.trim());
        }
      }
      if (val === undefined) {
        val = blk.htmlContent || '';
      }
      result[`Block_${key}`] = val;
    } else if (blk.type === 'word') {
      result[`Block_${key}_Word`] = (rv.wordText ?? cardData.word ?? blk.wordText ?? '').trim();
      result[`Block_${key}_Phonetic`] = (rv.phoneticText ?? cardData.phonetic ?? blk.phoneticText ?? '').trim();
    } else if (blk.type === 'image') {
      const imgB64 = rv.imageBase64 || cardData.imageBase64 || blk.imageBase64;
      const imgFile = rv.imageFileName || cardData.imageFileName || blk.imageFileName;
      if (imgB64 && imgFile) {
        staticMediaOut.push({ fileName: imgFile, base64: imgB64 });
        result[`Block_${key}_Image`] = `<img src="${imgFile}" class="card-illustration" alt="${escapeHtml(cardData.word || theme.name)}" style="object-fit: ${blk.imageFit || 'cover'};" />`;
      } else if (imgB64 && !imgFile) {
        const ext = imgB64.includes('image/png') || imgB64.startsWith('iVBORw0KGgo') ? 'png' : 'jpg';
        const generatedName = `card_${Date.now()}_${key}.${ext}`;
        staticMediaOut.push({ fileName: generatedName, base64: imgB64 });
        result[`Block_${key}_Image`] = `<img src="${generatedName}" class="card-illustration" alt="${escapeHtml(cardData.word || theme.name)}" style="object-fit: ${blk.imageFit || 'cover'};" />`;
      } else if (imgFile) {
        result[`Block_${key}_Image`] = `<img src="${imgFile}" class="card-illustration" alt="${escapeHtml(cardData.word || theme.name)}" style="object-fit: ${blk.imageFit || 'cover'};" />`;
      } else {
        result[`Block_${key}_Image`] = '';
      }
    } else if (blk.type === 'question') {
      const rawPrompt =
        rv.questionPrompt ||
        makeQuestionPromptFromAnswer(
          rv.questionSentence || blk.questionSentence || '',
          rv.correctAnswer || blk.correctAnswer || ''
        ) ||
        blk.questionPrompt ||
        cardData.spellingSentence ||
        '';
      const rawAnswer =
        (rv.correctAnswer ?? blk.correctAnswer ?? cardData.word ?? '').trim();
      result[`Block_${key}_Prompt`] = formatQuestionPromptHtml(rawPrompt);
      result[`Block_${key}_Answer`] = rawAnswer.replace(/<[^>]+>/g, '').trim();
    }
  }

  return result;
}

export function parseCustomThemeAnkiFields(
  theme: CustomNoteTypeTheme,
  ankiFields: Record<string, string>
): Record<string, CustomBlockRuntimeValue> {
  const values: Record<string, CustomBlockRuntimeValue> = {};

  for (const blk of [...theme.frontBlocks, ...theme.backBlocks]) {
    const key = getSafeBlockKey(blk.id);
    if (blk.type === 'normal') {
      const val = ankiFields[`Block_${key}`];
      if (val !== undefined) {
        values[blk.id] = { htmlContent: val };
      }
    } else if (blk.type === 'word') {
      const w = ankiFields[`Block_${key}_Word`];
      const p = ankiFields[`Block_${key}_Phonetic`];
      if (w !== undefined || p !== undefined) {
        values[blk.id] = { wordText: w, phoneticText: p };
      }
    } else if (blk.type === 'question') {
      const promptHtml = ankiFields[`Block_${key}_Prompt`] || '';
      const answer = ankiFields[`Block_${key}_Answer`] || '';
      if (promptHtml || answer) {
        const plainPrompt = promptHtml
          .replace(/<span[^>]*class="[^"]*designer-q-blank[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '______')
          .replace(/<[^>]+>/g, '')
          .trim();
        values[blk.id] = {
          questionPrompt: plainPrompt,
          correctAnswer: answer.replace(/<[^>]+>/g, '').trim(),
        };
      }
    } else if (blk.type === 'image') {
      const imgHtml = ankiFields[`Block_${key}_Image`] || '';
      const m = imgHtml.match(/<img\s+[^>]*src=["']([^"']+)["']/i);
      if (m) {
        values[blk.id] = { imageFileName: m[1] };
      }
    }
  }

  return values;
}

/**
 * Renders HTML preview for a custom theme (used in Personalization CardPreview)
 */
export function renderCustomThemePreviewHtml(
  theme: CustomNoteTypeTheme,
  cardData: CardData,
  side: 'front' | 'back'
): { html: string; css: string } {
  const compiled = compileCustomThemeToAnki(theme);
  const blocks = side === 'front' ? theme.frontBlocks : theme.backBlocks;
  const groups = groupBlocksForRendering(blocks);
  const rvMap = cardData.customThemeBlockValues || {};

  const renderPreviewBlock = (blk: DesignerBlock): string => {
    const inlineCss = styleToInlineCss(blk.style || {}, blk, theme.baseTheme);
    const rv = rvMap[blk.id] || {};
    const dirAttr = blk.style?.dir ? ` dir="${blk.style.dir}"` : ' dir="auto"';

    if (blk.type === 'word') {
      const w = rv.wordText || cardData.word || blk.wordText || 'Word';
      const p = rv.phoneticText || cardData.phonetic || blk.phoneticText || '/IPA/';
      const showP = blk.showPhonetic !== false;
      const pSize = blk.phoneticFontSize || 18;
      const pCol = blk.phoneticColor ? `color: ${blk.phoneticColor};` : '';
      return `
        <div class="designer-block designer-word-block" style="${inlineCss}"${dirAttr}>
          <h1 class="minimal-word designer-word-title" style="font-size: ${blk.style?.fontSize || 34}px; ${blk.style?.textColor ? `color: ${blk.style.textColor};` : ''}">${w}</h1>
          ${showP ? `<div class="minimal-phonetic designer-phonetic-sub" style="font-size: ${pSize}px; ${pCol}">${escapeHtml(p)}</div>` : ''}
        </div>`;
    }

    if (blk.type === 'image') {
      const imgB64 = rv.imageBase64 || cardData.imageBase64 || blk.imageBase64;
      const src = imgB64
        ? imgB64.startsWith('data:')
          ? imgB64
          : `data:${imgB64.startsWith('iVBORw0KGgo') ? 'image/png' : 'image/jpeg'};base64,${imgB64}`
        : '';
      if (!src) {
        return `
          <div class="designer-block minimal-image-frame designer-image-frame" style="${inlineCss}; opacity: 0.55; font-size: 11px;">
            <span>Image</span>
          </div>`;
      }
      return `
        <div class="designer-block minimal-image-frame designer-image-frame" style="${inlineCss}">
          <img src="${src}" alt="" style="object-fit: ${blk.imageFit || 'cover'};" />
        </div>`;
    }

    if (blk.type === 'question') {
      const prompt =
        rv.questionPrompt ||
        makeQuestionPromptFromAnswer(
          rv.questionSentence || blk.questionSentence || '',
          rv.correctAnswer || blk.correctAnswer || ''
        ) ||
        blk.questionPrompt ||
        cardData.spellingSentence ||
        'Type your question sentence...';
      const ph = escapeHtml(blk.inputPlaceholder || 'Type answer here...');
      const btn = escapeHtml(blk.checkButtonText || 'Check');
      return `
        <div class="designer-block designer-question-block" style="${inlineCss}"${dirAttr}>
          <div class="designer-q-prompt" style="font-size: ${blk.style?.fontSize || 20}px;">${formatQuestionPromptHtml(prompt)}</div>
          <div class="designer-q-controls">
            <input type="text" readonly class="spelling-input minimal-input minimal-pill-input designer-q-input" placeholder="${ph}" />
            <button type="button" class="spelling-check-btn minimal-btn minimal-pill-btn designer-q-check">✓ ${btn}</button>
          </div>
        </div>`;
    }

    // Normal
    let content = rv.htmlContent;
    if (content === undefined && blk.fieldBinding && blk.fieldBinding !== 'none') {
      const bound = (cardData as any)[blk.fieldBinding];
      if (typeof bound === 'string' && bound.trim()) {
        content = renderMarkdown(bound.trim());
      }
    }
    if (content === undefined) {
      content = blk.htmlContent || `<span style="opacity:0.45;">${escapeHtml(blk.placeholder || 'Text block')}</span>`;
    }

    return `
      <div class="designer-block designer-normal-block" style="${inlineCss}"${dirAttr}>
        <div class="designer-normal-content">${content}</div>
      </div>`;
  };

  const body = groups
    .map((g) => {
      if (g.length === 1) return renderPreviewBlock(g[0]);
      return `<div class="designer-row-group">${g.map(renderPreviewBlock).join('')}</div>`;
    })
    .join('\n');

  const html = `
<div class="minimal-card-wrapper theme-minimal designer-card-wrapper">
  <div class="minimal-card ${side === 'front' ? 'minimal-front-card' : 'minimal-back-card'} designer-card">
    <div class="designer-blocks-flow">
      ${body || '<div style="opacity:0.4;font-size:13px;text-align:center;padding:32px 0;">Empty Minimal Canvas</div>'}
    </div>
  </div>
</div>`;

  return { html, css: compiled.css };
}
