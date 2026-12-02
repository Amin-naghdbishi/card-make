import {
  ThemeDefinition,
  CardData,
  ThemeId,
  CardType,
  CustomCardBlock,
  MainBoxCustomizations,
  getFrontCustomBlocks,
  getBackCustomBlocks,
} from '../types';
import { renderMarkdown, escapeHtml } from '../utils/markdown';
import { minimalDarkTheme } from './minimal-dark';
import { minimalFrontSpellingHtml } from './templates';

export const CARDMARK_NOTE_TYPE_NAME = 'CardMark Minimal Dark';

export const THEMES: Record<string, ThemeDefinition> = {
  'minimal-dark': minimalDarkTheme,
};

export const THEME_GROUPS = {
  light: [] as Array<{ id: ThemeId; name: string; desc: string }>,
  dark: [
    {
      id: 'minimal-dark' as ThemeId,
      name: 'Minimal (Dark)',
      desc: 'Distraction-free dark Anki card with restrained colors and subtle borders.',
    },
  ],
};

export function getSpellingFrontHtml(_themeId: ThemeId = 'minimal-dark'): string {
  return minimalFrontSpellingHtml;
}

export function makeSpellingSentence(sentence: string, targetWord: string): string {
  if (!sentence) return '______';
  if (!targetWord) return sentence;

  const cleanWord = targetWord.trim();
  const regex = new RegExp(`\\b${cleanWord}(?:ed|ing|s|es|d)?\\b`, 'gi');
  if (regex.test(sentence)) {
    return sentence.replace(regex, '______');
  }

  const directIdx = sentence.toLowerCase().indexOf(cleanWord.toLowerCase());
  if (directIdx !== -1) {
    return sentence.slice(0, directIdx) + '______' + sentence.slice(directIdx + cleanWord.length);
  }

  return `${sentence} [ ______ ]`;
}

export function isRTLText(text?: string): boolean {
  if (!text) return false;
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export function getContrastTextColor(hexColor?: string): string {
  if (!hexColor) return '#ffffff';
  let c = hexColor.replace('#', '');
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  const r = parseInt(c.substring(0, 2), 16) || 0;
  const g = parseInt(c.substring(2, 4), 16) || 0;
  const b = parseInt(c.substring(4, 6), 16) || 0;
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 140 ? '#0f172a' : '#f8fafc';
}

export function getHarmonizedBorder(hexColor?: string): string {
  if (!hexColor || !hexColor.startsWith('#')) return 'rgba(255, 255, 255, 0.2)';
  let c = hexColor.replace('#', '');
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  let r = parseInt(c.substring(0, 2), 16) || 0;
  let g = parseInt(c.substring(2, 4), 16) || 0;
  let b = parseInt(c.substring(4, 6), 16) || 0;
  const isLight = (r * 299 + g * 587 + b * 114) / 1000 >= 140;
  const shift = isLight ? -35 : 45;
  r = Math.min(255, Math.max(0, r + shift));
  g = Math.min(255, Math.max(0, g + shift));
  b = Math.min(255, Math.max(0, b + shift));
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function renderCustomBlocksHtml(
  customBlocks: CustomCardBlock[] | undefined | null,
  _themeId: ThemeId = 'minimal-dark'
): string {
  if (!customBlocks || !Array.isArray(customBlocks) || customBlocks.length === 0) {
    return '';
  }

  const renderedBlocks: string[] = [];

  for (const block of customBlocks) {
    const title = (block.title || '').trim();
    const content = (block.content || '').trim();
    if (!title && !content) continue;

    const bgColor = block.color || '#232326';
    const textColor = block.textColor || getContrastTextColor(bgColor);
    const borderColor = block.borderColor || getHarmonizedBorder(bgColor);
    const dir = block.dir || (isRTLText(content) ? 'rtl' : 'ltr');
    const contentHtml = content ? renderMarkdown(content) : '';

    renderedBlocks.push(`
<div class="minimal-mnemonic-block custom-card-block" style="background-color: ${bgColor} !important; color: ${textColor} !important; border-color: ${borderColor} !important; margin-top: 8px !important;">
  ${title ? `<div class="minimal-mnemonic-label" style="color: ${textColor}; font-weight: 700; opacity: 0.9;">${escapeHtml(title)}</div>` : ''}
  ${contentHtml ? `<div class="minimal-custom-content" dir="${dir}" style="color: ${textColor};">${contentHtml}</div>` : ''}
</div>`);
  }

  return renderedBlocks.join('\n');
}

export function renderMainBoxStyles(
  mainBoxStyles?: MainBoxCustomizations | null,
  _themeId: ThemeId = 'minimal-dark'
): string {
  if (!mainBoxStyles) return '';
  const { meaning, definition, example, mnemonic } = mainBoxStyles;
  if (!meaning && !definition && !example && !mnemonic) return '';

  const cssRules: string[] = [];
  const scriptLines: string[] = [];

  const boxes: Array<{
    key: 'meaning' | 'definition' | 'example' | 'mnemonic';
    style?: typeof meaning;
    cls: string;
    labelCls: string;
  }> = [
    { key: 'meaning', style: meaning, cls: '.minimal-meaning-block', labelCls: '.minimal-meaning-label' },
    { key: 'definition', style: definition, cls: '.minimal-definition-block', labelCls: '.minimal-definition-label' },
    { key: 'example', style: example, cls: '.minimal-example-block', labelCls: '.minimal-example-label' },
    { key: 'mnemonic', style: mnemonic, cls: '.minimal-mnemonic-block', labelCls: '.minimal-mnemonic-label' },
  ];

  for (const box of boxes) {
    if (!box.style) continue;
    const bg = box.style.bgColor;
    const tc = box.style.textColor || (bg ? getContrastTextColor(bg) : undefined);
    const bc = box.style.borderColor || (bg ? getHarmonizedBorder(bg) : undefined);
    if (bg || tc || bc) {
      const parts = [];
      if (bg) parts.push(`background-color: ${bg} !important;`);
      if (bc) parts.push(`border-color: ${bc} !important; border-left-color: ${bc} !important;`);
      if (tc) parts.push(`color: ${tc} !important;`);
      cssRules.push(`${box.cls} { ${parts.join(' ')} }`);
      if (tc) {
        cssRules.push(`${box.cls} * { color: ${tc} !important; }`);
      }
    }
    if (box.style.title?.trim()) {
      scriptLines.push(`setBoxTitle([${JSON.stringify(box.labelCls)}], ${JSON.stringify(box.style.title.trim())});`);
    }
  }

  let result = '';
  if (cssRules.length > 0) {
    result += `<style>\n${cssRules.join('\n')}\n</style>\n`;
  }
  if (scriptLines.length > 0) {
    result += `<script>
(function() {
  function setBoxTitle(selectors, text) {
    if (!text) return;
    for (var i = 0; i < selectors.length; i++) {
      var els = document.querySelectorAll(selectors[i]);
      for (var j = 0; j < els.length; j++) {
        els[j].textContent = text;
      }
    }
  }
  ${scriptLines.join('\n  ')}
})();
</script>\n`;
  }

  return result;
}

export function renderThemeHtml(
  templateHtml: string,
  data: CardData,
  options?: {
    isPreview?: boolean;
    cardType?: 'normal' | 'spelling';
    themeId?: ThemeId;
  }
): string {
  let html = templateHtml;

  let wordAudio = '';
  let exampleAudio = '';
  let definitionAudio = '';
  let wordAudioUsNormal = '';
  let wordAudioUsSlow = '';
  let wordAudioUkNormal = '';
  let wordAudioUkSlow = '';
  let exampleAudioUsNormal = '';
  let exampleAudioUsSlow = '';
  let exampleAudioUkNormal = '';
  let exampleAudioUkSlow = '';
  let definitionAudioUsNormal = '';
  let definitionAudioUsSlow = '';
  let definitionAudioUkNormal = '';
  let definitionAudioUkSlow = '';

  if (options?.isPreview) {
    const makePreviewBtn = (target: string, label: string, b64?: string) => {
      if (!b64) return '';
      return `<button type="button" class="comic-audio-btn minimal-speaker-btn preview-play-btn" data-audio-target="${target}" title="Play ${label}"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`;
    };

    wordAudioUsNormal = makePreviewBtn('word_us_normal', '🇺🇸 Normal', data.wordAudioUsNormalBase64 || data.wordAudioBase64);
    wordAudioUsSlow = makePreviewBtn('word_us_slow', '🇺🇸 Slow', data.wordAudioUsSlowBase64);
    wordAudioUkNormal = makePreviewBtn('word_uk_normal', '🇬🇧 Normal', data.wordAudioUkNormalBase64);
    wordAudioUkSlow = makePreviewBtn('word_uk_slow', '🇬🇧 Slow', data.wordAudioUkSlowBase64);
    exampleAudioUsNormal = makePreviewBtn('example_us_normal', '🇺🇸 Ex Normal', data.exampleAudioUsNormalBase64 || data.exampleAudioBase64);
    exampleAudioUsSlow = makePreviewBtn('example_us_slow', '🇺🇸 Ex Slow', data.exampleAudioUsSlowBase64);
    exampleAudioUkNormal = makePreviewBtn('example_uk_normal', '🇬🇧 Ex Normal', data.exampleAudioUkNormalBase64);
    exampleAudioUkSlow = makePreviewBtn('example_uk_slow', '🇬🇧 Ex Slow', data.exampleAudioUkSlowBase64);
    definitionAudioUsNormal = makePreviewBtn('definition_us_normal', '🇺🇸 Def Normal', data.definitionAudioUsNormalBase64 || data.definitionAudioBase64);
    definitionAudioUsSlow = makePreviewBtn('definition_us_slow', '🇺🇸 Def Slow', data.definitionAudioUsSlowBase64);
    definitionAudioUkNormal = makePreviewBtn('definition_uk_normal', '🇬🇧 Def Normal', data.definitionAudioUkNormalBase64);
    definitionAudioUkSlow = makePreviewBtn('definition_uk_slow', '🇬🇧 Def Slow', data.definitionAudioUkSlowBase64);

    const wordGroup = [wordAudioUsNormal, wordAudioUsSlow, wordAudioUkNormal, wordAudioUkSlow].filter(Boolean).join(' ');
    wordAudio = wordGroup || (data.wordAudioBase64 ? makePreviewBtn('word_us_normal', '🇺🇸 Word', data.wordAudioBase64) : '');

    const exampleGroup = [exampleAudioUsNormal, exampleAudioUsSlow, exampleAudioUkNormal, exampleAudioUkSlow].filter(Boolean).join(' ');
    exampleAudio = exampleGroup || (data.exampleAudioBase64 ? makePreviewBtn('example_us_normal', '🇺🇸 Example', data.exampleAudioBase64) : '');

    const definitionGroup = [definitionAudioUsNormal, definitionAudioUsSlow, definitionAudioUkNormal, definitionAudioUkSlow].filter(Boolean).join(' ');
    definitionAudio = definitionGroup || (data.definitionAudioBase64 ? makePreviewBtn('definition_us_normal', '🇺🇸 Definition', data.definitionAudioBase64) : '');
  } else {
    wordAudioUsNormal = data.wordAudioUsNormalFileName ? `[sound:${data.wordAudioUsNormalFileName}]` : '';
    wordAudioUsSlow = data.wordAudioUsSlowFileName ? `[sound:${data.wordAudioUsSlowFileName}]` : '';
    wordAudioUkNormal = data.wordAudioUkNormalFileName ? `[sound:${data.wordAudioUkNormalFileName}]` : '';
    wordAudioUkSlow = data.wordAudioUkSlowFileName ? `[sound:${data.wordAudioUkSlowFileName}]` : '';
    exampleAudioUsNormal = data.exampleAudioUsNormalFileName ? `[sound:${data.exampleAudioUsNormalFileName}]` : '';
    exampleAudioUsSlow = data.exampleAudioUsSlowFileName ? `[sound:${data.exampleAudioUsSlowFileName}]` : '';
    exampleAudioUkNormal = data.exampleAudioUkNormalFileName ? `[sound:${data.exampleAudioUkNormalFileName}]` : '';
    exampleAudioUkSlow = data.exampleAudioUkSlowFileName ? `[sound:${data.exampleAudioUkSlowFileName}]` : '';
    definitionAudioUsNormal = data.definitionAudioUsNormalFileName ? `[sound:${data.definitionAudioUsNormalFileName}]` : '';
    definitionAudioUsSlow = data.definitionAudioUsSlowFileName ? `[sound:${data.definitionAudioUsSlowFileName}]` : '';
    definitionAudioUkNormal = data.definitionAudioUkNormalFileName ? `[sound:${data.definitionAudioUkNormalFileName}]` : '';
    definitionAudioUkSlow = data.definitionAudioUkSlowFileName ? `[sound:${data.definitionAudioUkSlowFileName}]` : '';

    const allWordSounds = [wordAudioUsNormal, wordAudioUsSlow, wordAudioUkNormal, wordAudioUkSlow].filter(Boolean).join(' ');
    wordAudio = allWordSounds || (data.wordAudioFileName ? `[sound:${data.wordAudioFileName}]` : '');

    const allExampleSounds = [exampleAudioUsNormal, exampleAudioUsSlow, exampleAudioUkNormal, exampleAudioUkSlow].filter(Boolean).join(' ');
    exampleAudio = allExampleSounds || (data.exampleAudioFileName ? `[sound:${data.exampleAudioFileName}]` : '');

    const allDefinitionSounds = [definitionAudioUsNormal, definitionAudioUsSlow, definitionAudioUkNormal, definitionAudioUkSlow].filter(Boolean).join(' ');
    definitionAudio = allDefinitionSounds || (data.definitionAudioFileName ? `[sound:${data.definitionAudioFileName}]` : '');
  }

  let cardImageHtml = '';
  if (options?.isPreview && data.imageBase64) {
    const isPng = data.imageBase64.startsWith('iVBORw0KGgo');
    const mime = isPng ? 'image/png' : 'image/jpeg';
    cardImageHtml = `<img src="data:${mime};base64,${data.imageBase64}" class="card-illustration" alt="${escapeHtml(data.word)}" />`;
  } else if (data.imageFileName) {
    cardImageHtml = `<img src="${data.imageFileName}" class="card-illustration" alt="${escapeHtml(data.word)}" />`;
  }

  const spellingSentence =
    data.spellingSentence !== undefined
      ? data.spellingSentence
      : makeSpellingSentence(data.example || '', data.word || '');

  const activeThemeId: ThemeId = 'minimal-dark';
  const frontBlocks = getFrontCustomBlocks(data);
  const backBlocks = getBackCustomBlocks(data);

  const customFrontSectionsHtml = renderCustomBlocksHtml(frontBlocks, activeThemeId);
  const customBackSectionsHtml = renderCustomBlocksHtml(backBlocks, activeThemeId);

  const replacements: Record<string, string> = {
    '{{Word}}': escapeHtml(data.word || ''),
    '{{Phonetic}}': escapeHtml(data.phonetic || '/.../'),
    '{{PartOfSpeech}}': escapeHtml(data.partOfSpeech || 'word'),
    '{{Meaning}}': renderMarkdown(data.meaningFa || ''),
    '{{EnglishDefinition}}': renderMarkdown(data.definitionEn || ''),
    '{{Example}}': renderMarkdown(data.example || ''),
    '{{Translation}}': renderMarkdown(data.translationFa || ''),
    '{{Mnemonic}}': renderMarkdown(data.mnemonic || ''),
    '{{CardImage}}': cardImageHtml,
    '{{SpellingSentence}}': escapeHtml(spellingSentence),
    '{{WordAudio}}': wordAudio,
    '{{ExampleAudio}}': exampleAudio,
    '{{DefinitionAudio}}': definitionAudio,
    '{{WordAudioUsNormal}}': wordAudioUsNormal,
    '{{WordAudioUsSlow}}': wordAudioUsSlow,
    '{{WordAudioUkNormal}}': wordAudioUkNormal,
    '{{WordAudioUkSlow}}': wordAudioUkSlow,
    '{{ExampleAudioUsNormal}}': exampleAudioUsNormal,
    '{{ExampleAudioUsSlow}}': exampleAudioUsSlow,
    '{{ExampleAudioUkNormal}}': exampleAudioUkNormal,
    '{{ExampleAudioUkSlow}}': exampleAudioUkSlow,
    '{{DefinitionAudioUsNormal}}': definitionAudioUsNormal,
    '{{DefinitionAudioUsSlow}}': definitionAudioUsSlow,
    '{{DefinitionAudioUkNormal}}': definitionAudioUkNormal,
    '{{DefinitionAudioUkSlow}}': definitionAudioUkSlow,
  };

  const audioConditionals: Record<string, boolean> = {
    WordAudioUsNormal: Boolean(wordAudioUsNormal),
    WordAudioUsSlow: Boolean(wordAudioUsSlow),
    WordAudioUkNormal: Boolean(wordAudioUkNormal),
    WordAudioUkSlow: Boolean(wordAudioUkSlow),
    WordAudio: Boolean(wordAudio),
    ExampleAudioUsNormal: Boolean(exampleAudioUsNormal),
    ExampleAudioUsSlow: Boolean(exampleAudioUsSlow),
    ExampleAudioUkNormal: Boolean(exampleAudioUkNormal),
    ExampleAudioUkSlow: Boolean(exampleAudioUkSlow),
    ExampleAudio: Boolean(exampleAudio),
    DefinitionAudioUsNormal: Boolean(definitionAudioUsNormal),
    DefinitionAudioUsSlow: Boolean(definitionAudioUsSlow),
    DefinitionAudioUkNormal: Boolean(definitionAudioUkNormal),
    DefinitionAudioUkSlow: Boolean(definitionAudioUkSlow),
    DefinitionAudio: Boolean(definitionAudio),
  };

  for (const [tag, hasVal] of Object.entries(audioConditionals)) {
    if (hasVal) {
      html = html.replace(new RegExp(`\\{\\{\\^${tag}\\}\\}[\\s\\S]*?\\{\\{\\/${tag}\\}\\}`, 'g'), '');
      html = html.replace(new RegExp(`\\{\\{#${tag}\\}\\}`, 'g'), '');
      html = html.replace(new RegExp(`\\{\\{\\/${tag}\\}\\}`, 'g'), '');
    } else {
      html = html.replace(new RegExp(`\\{\\{#${tag}\\}\\}[\\s\\S]*?\\{\\{\\/${tag}\\}\\}`, 'g'), '');
      html = html.replace(new RegExp(`\\{\\{\\^${tag}\\}\\}`, 'g'), '');
      html = html.replace(new RegExp(`\\{\\{\\/${tag}\\}\\}`, 'g'), '');
    }
  }

  for (const [key, value] of Object.entries(replacements)) {
    html = html.replaceAll(key, value);
  }

  const optionalFieldConditionals: Record<string, boolean> = {
    EnglishDefinition: Boolean(data.definitionEn && data.definitionEn.trim()),
    CardImage: Boolean(cardImageHtml),
    Example: Boolean(data.example && data.example.trim()),
    Translation: Boolean(data.translationFa && data.translationFa.trim()),
    Mnemonic: Boolean(data.mnemonic && data.mnemonic.trim()),
  };
  for (const [tag, hasVal] of Object.entries(optionalFieldConditionals)) {
    if (hasVal) {
      html = html.replace(new RegExp(`\\{\\{#${tag}\\}\\}`, 'g'), '');
      html = html.replace(new RegExp(`\\{\\{\\/${tag}\\}\\}`, 'g'), '');
    } else {
      html = html.replace(new RegExp(`\\{\\{#${tag}\\}\\}[\\s\\S]*?\\{\\{\\/${tag}\\}\\}`, 'g'), '');
    }
  }

  if (customFrontSectionsHtml) {
    html = html.replace(/\{\{#CustomFrontSections\}\}/g, '');
    html = html.replace(/\{\{\/CustomFrontSections\}\}/g, '');
    html = html.replaceAll('{{CustomFrontSections}}', customFrontSectionsHtml);
  } else {
    html = html.replace(/\{\{#CustomFrontSections\}\}[\s\S]*?\{\{\/CustomFrontSections\}\}/g, '');
    html = html.replaceAll('{{CustomFrontSections}}', '');
  }

  if (customBackSectionsHtml) {
    html = html.replace(/\{\{\^CustomBackSections\}\}[\s\S]*?\{\{\/CustomBackSections\}\}/g, '');
    html = html.replace(/\{\{#CustomBackSections\}\}/g, '');
    html = html.replace(/\{\{\/CustomBackSections\}\}/g, '');
    html = html.replaceAll('{{CustomBackSections}}', customBackSectionsHtml);
    html = html.replace(/\{\{#CustomSections\}\}[\s\S]*?\{\{\/CustomSections\}\}/g, '');
    html = html.replaceAll('{{CustomSections}}', '');
  } else {
    html = html.replace(/\{\{#CustomBackSections\}\}[\s\S]*?\{\{\/CustomBackSections\}\}/g, '');
    html = html.replaceAll('{{CustomBackSections}}', '');
    html = html.replace(/\{\{\^CustomBackSections\}\}/g, '');
    html = html.replace(/\{\{\/CustomBackSections\}\}/g, '');
    html = html.replace(/\{\{#CustomSections\}\}[\s\S]*?\{\{\/CustomSections\}\}/g, '');
    html = html.replaceAll('{{CustomSections}}', '');
  }

  const mainBoxStylesHtml = renderMainBoxStyles(data.mainBoxStyles, activeThemeId);
  if (mainBoxStylesHtml) {
    html = html.replace(/\{\{#MainBoxStyles\}\}/g, '');
    html = html.replace(/\{\{\/MainBoxStyles\}\}/g, '');
    html = html.replaceAll('{{MainBoxStyles}}', mainBoxStylesHtml);
  } else {
    html = html.replace(/\{\{#MainBoxStyles\}\}[\s\S]*?\{\{\/MainBoxStyles\}\}/g, '');
    html = html.replaceAll('{{MainBoxStyles}}', '');
  }

  return html;
}

export const SHARED_CARD_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Charis+SIL:ital,wght@0,400;0,700;1,400;1,700&family=Vazirmatn:wght@300;400;500;600;700;800;900&display=swap');

@font-face {
  font-family: 'Charis SIL';
  src: url('_CharisSIL-Regular.woff2') format('woff2'),
       url('/fonts/CharisSIL-Regular.woff2') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Charis SIL';
  src: url('_CharisSIL-Bold.woff2') format('woff2'),
       url('/fonts/CharisSIL-Bold.woff2') format('woff2');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Vazirmatn';
  src: url('_Vazirmatn-Regular.woff2') format('woff2'),
       url('/fonts/Vazirmatn-Regular.woff2') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Vazirmatn';
  src: url('_Vazirmatn-Bold.woff2') format('woff2'),
       url('/fonts/Vazirmatn-Bold.woff2') format('woff2');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}

.minimal-phonetic,
.minimal-ipa,
[data-field-key="phonetic"],
.ipa-symbol {
  font-family: 'Charis SIL', 'Doulos SIL', 'DejaVu Sans', serif !important;
  font-style: normal !important;
  font-feature-settings: "liga" 1, "calt" 1;
}

[dir="rtl"],
.minimal-meaning-block,
.minimal-meaning-text,
.minimal-translation,
.minimal-mnemonic,
[data-field-key="meaningFa"],
[data-field-key="translationFa"],
[data-field-key="mnemonic"] {
  font-family: 'Vazirmatn', Tahoma, 'Segoe UI', sans-serif !important;
}

[dir="rtl"] .ipa-symbol,
[dir="rtl"] [data-field-key="phonetic"] {
  font-family: 'Charis SIL', 'Doulos SIL', 'DejaVu Sans', serif !important;
  direction: ltr !important;
  display: inline-block !important;
}

.minimal-audio-row:empty {
  display: none !important;
}

.custom-card-block {
  margin-top: 8px !important;
  box-sizing: border-box !important;
  position: relative !important;
  padding: 10px 14px !important;
}

.minimal-custom-content {
  font-size: 14px !important;
  line-height: 1.65 !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
}

.card-inline-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
  font-size: 0.9em !important;
  padding: 2px 6px !important;
  border-radius: 4px !important;
  background-color: rgba(128, 128, 128, 0.2) !important;
  border: 1px solid rgba(128, 128, 128, 0.3) !important;
}

.card-bullet-list, .card-number-list,
.minimal-custom-content ul,
.minimal-custom-content ol {
  margin: 6px 0 !important;
  padding-inline-start: 24px !important;
}

.card-bullet-list li, .card-number-list li,
.minimal-custom-content li {
  margin-bottom: 4px !important;
  line-height: 1.5 !important;
}

.card-link {
  color: #38bdf8 !important;
  text-decoration: underline !important;
}
`;

export function resolveThemeFromNoteType(
  _noteType: string = '',
  _fallbackTheme: ThemeId = 'minimal-dark'
): ThemeId {
  return 'minimal-dark';
}

export function getThemedModelName(
  _themeId: ThemeId = 'minimal-dark',
  _cardType: CardType = 'normal'
): string {
  return CARDMARK_NOTE_TYPE_NAME;
}

export function getDefaultNoteType(settings: {
  anki?: { defaultNoteType?: string; noteType?: string };
  theme?: ThemeId;
  defaultCard?: { cardType?: CardType };
}): string {
  if (settings.anki?.defaultNoteType) return settings.anki.defaultNoteType;
  if (settings.anki?.noteType && settings.anki.noteType !== 'AI Vocabulary') return settings.anki.noteType;
  return CARDMARK_NOTE_TYPE_NAME;
}

export function parseCustomBlocksHtml(html?: string, side: 'front' | 'back' = 'back'): CustomCardBlock[] {
  if (!html || typeof html !== 'string' || !html.trim()) return [];

  const blocks: CustomCardBlock[] = [];
  const blockRegex = /<div\s+[^>]*class="[^"]*custom-card-block[^"]*"[^>]*style="([^"]*)"[^>]*>([\s\S]*?)<\/div>\s*(?=(?:<div\s+[^>]*class="[^"]*custom-card-block|$))/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(html)) !== null) {
    const styleAttr = match[1] || '';
    const innerHtml = match[2] || '';

    const bgMatch = styleAttr.match(/background-color:\s*([^;!]+)/i);
    const bgColor = bgMatch ? bgMatch[1].trim() : undefined;

    const textMatch = styleAttr.match(/(?:^|;)\s*color:\s*([^;!]+)/i);
    const textColor = textMatch ? textMatch[1].trim() : undefined;

    const borderMatch = styleAttr.match(/border(?:-color)?:\s*(?:[0-9.]+(?:px|rem)?\s+solid\s+)?([^;!]+)/i);
    const borderColor = borderMatch ? borderMatch[1].trim() : undefined;

    const titleMatch = innerHtml.match(/<(?:span|div)\s+[^>]*class="[^"]*minimal-mnemonic-label[^"]*"[^>]*>([\s\S]*?)<\/(?:span|div)>/i);
    let title = '';
    if (titleMatch) {
      title = titleMatch[1].replace(/<[^>]+>/g, '').trim();
    }

    const contentMatch = innerHtml.match(/<div\s+[^>]*class="[^"]*minimal-custom-content[^"]*"[^>]*dir="([^"]*)"[^>]*>([\s\S]*?)<\/div>/i) ||
      innerHtml.match(/<div\s+[^>]*class="[^"]*minimal-custom-content[^"]*"[^>]*>([\s\S]*?)<\/div>/i);

    let content = '';
    let dir: 'rtl' | 'ltr' | 'auto' | undefined = undefined;
    if (contentMatch) {
      if (contentMatch.length === 3) {
        dir = (contentMatch[1] as any) || undefined;
        content = contentMatch[2].trim();
      } else {
        content = contentMatch[1].trim();
      }
    }

    blocks.push({
      id: `parsed_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title || (side === 'front' ? 'Note / Context' : 'Extra Note'),
      content,
      color: bgColor,
      borderColor,
      textColor,
      dir: dir || 'auto',
      side,
    });
  }

  return blocks;
}

export interface ThemeCardClasses {
  wrapper: string;
  card: string;
  wordSection: string;
  wordTitle: string;
  ipaBadge: string;
  posBadge: string;
  pronunciationBox: string;
  meaningBox: string;
  meaningLabel: string;
  exampleBox: string;
  exampleLabel: string;
  mnemonicBox: string;
  mnemonicLabel: string;
  customBox: string;
  customLabel: string;
}

export function getThemeCardClasses(_themeId: ThemeId = 'minimal-dark'): ThemeCardClasses {
  return {
    wrapper: 'minimal-card-wrapper theme-minimal',
    card: 'minimal-card',
    wordSection: 'minimal-word-header',
    wordTitle: 'minimal-word',
    ipaBadge: 'minimal-ipa',
    posBadge: 'minimal-pos',
    pronunciationBox: 'minimal-audio-row',
    meaningBox: 'minimal-meaning-block',
    meaningLabel: 'minimal-meaning-label',
    exampleBox: 'minimal-example-block',
    exampleLabel: 'minimal-example-label',
    mnemonicBox: 'minimal-mnemonic-block',
    mnemonicLabel: 'minimal-mnemonic-label',
    customBox: 'minimal-mnemonic-block custom-card-block',
    customLabel: 'minimal-mnemonic-label',
  };
}
