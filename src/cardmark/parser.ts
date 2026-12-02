import {
  CardMarkAudioRef,
  CardMarkBatchParseResult,
  CardMarkBlankInfo,
  CardMarkBlock,
  CardMarkCardInput,
  CardMarkContentObject,
  CardMarkDocument,
  CardMarkImageRef,
  CardMarkInline,
  CardMarkMixedBlock,
  CardMarkParseError,
  CardMarkParsedCard,
  CardMarkSayDirective,
  CardMarkValue,
} from './types';

function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (ch + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${p1}${p2}`;
}

export function normalizeSaySpeed(rawSpeed?: number | string): number {
  if (typeof rawSpeed === 'number' && Number.isFinite(rawSpeed) && rawSpeed > 0) {
    return Number(Math.max(0.25, Math.min(3.0, rawSpeed)).toFixed(2));
  }
  if (typeof rawSpeed === 'string' && rawSpeed.trim()) {
    const parsed = Number(rawSpeed.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      return Number(Math.max(0.25, Math.min(3.0, parsed)).toFixed(2));
    }
  }
  return 1.0;
}

export function computeSayKey(text: string, voice: string, speed: number): string {
  const normalizedText = text.replace(/\s+/g, ' ').trim();
  const normalizedVoice = (voice || 'en_US-lessac-medium').trim();
  const normalizedSpeed = normalizeSaySpeed(speed).toFixed(2);
  return `say_${fnv1aHex(`${normalizedVoice}|${normalizedSpeed}|${normalizedText}`)}`;
}

export function isCardMarkContentObject(val: unknown): val is CardMarkContentObject {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const t = (val as any).type;
  return t === 'markdown' || t === 'html' || t === 'svg' || t === 'mixed';
}

export function serializeCardMarkValueForKey(val: CardMarkValue): string {
  return typeof val === 'string' ? val.trim() : JSON.stringify(val);
}

/**
 * Used ONLY when loading stored CardMarkQ/CardMarkA strings back from Anki,
 * where v2 objects were serialized as JSON strings.
 */
export function parseStoredAnkiCardMarkValue(raw: string): CardMarkValue {
  const trimmed = (raw || '').trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (isCardMarkContentObject(parsed)) {
        return parsed;
      }
    } catch {
      // Not a v2 JSON object; treat as legacy CardMark 1.0 string
    }
  }
  return raw;
}

export function computeCardKey(q: CardMarkValue, a: CardMarkValue): string {
  return `cm_${fnv1aHex(`${serializeCardMarkValueForKey(q)}\n---\n${serializeCardMarkValueForKey(a)}`)}`;
}

export function sanitizeAudioFileName(ref: string): string {
  const trimmed = ref.trim();
  const slashParts = trimmed.split(/[\\/]/);
  const base = slashParts[slashParts.length - 1] || trimmed;
  return base.replace(/[^\w.\-\u0600-\u06FF]/g, '_');
}

export function parseSayAttributes(
  attrString: string,
  line: number,
  context: { cardIndex?: number; field?: 'q' | 'a' },
  errors: CardMarkParseError[]
): { voice: string; lang: string; speed: number } {
  let voice = 'en_US-lessac-medium';
  let lang = 'en-US';
  let speed = 1.0;

  const attrRegex = /([a-zA-Z_][a-zA-Z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(attrString)) !== null) {
    const key = m[1].toLowerCase();
    const val = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (key === 'voice') {
      if (val) voice = val;
    } else if (key === 'lang' || key === 'language') {
      if (val) lang = val;
    } else if (key === 'speed') {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0 || n > 4) {
        errors.push({
          ...context,
          line,
          message: `Invalid speed="${val}" in [[say]] directive. Speed must be a number between 0.25 and 3.0.`,
        });
      } else {
        speed = normalizeSaySpeed(n);
      }
    }
  }

  return { voice, lang, speed };
}

interface ParseInlineState {
  sayDirectives: Map<string, CardMarkSayDirective>;
  images: Map<string, CardMarkImageRef>;
  existingAudios: Map<string, CardMarkAudioRef>;
  blanks: CardMarkBlankInfo[];
  errors: CardMarkParseError[];
  context: { cardIndex?: number; field?: 'q' | 'a' };
  line: number;
}

function pushText(out: CardMarkInline[], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.type === 'text') {
    last.text += text;
  } else {
    out.push({ type: 'text', text });
  }
}

export function parseInlines(input: string, state: ParseInlineState): CardMarkInline[] {
  const out: CardMarkInline[] = [];
  let i = 0;

  while (i < input.length) {
    // 1. Escaped character
    if (input[i] === '\\' && i + 1 < input.length) {
      pushText(out, input[i + 1]);
      i += 2;
      continue;
    }

    // 2. [[say ...]]...[[/say]]
    if (input.startsWith('[[say', i)) {
      const openEnd = input.indexOf(']]', i);
      if (openEnd === -1) {
        state.errors.push({
          ...state.context,
          line: state.line,
          message: 'Unclosed [[say ... tag (missing "]]").',
        });
        pushText(out, input.slice(i));
        break;
      }
      const closeStart = input.indexOf('[[/say]]', openEnd + 2);
      if (closeStart === -1) {
        state.errors.push({
          ...state.context,
          line: state.line,
          message: 'Unclosed [[say]] directive (missing "[[/say]]").',
        });
        pushText(out, input.slice(i));
        break;
      }

      const attrStr = input.slice(i + 5, openEnd);
      const innerRaw = input.slice(openEnd + 2, closeStart);
      const innerText = innerRaw.replace(/\s+/g, ' ').trim();
      const attrs = parseSayAttributes(attrStr, state.line, state.context, state.errors);

      if (!innerText) {
        state.errors.push({
          ...state.context,
          line: state.line,
          message: 'Empty [[say]]...[[/say]] block has no text to speak.',
        });
      } else {
        const key = computeSayKey(innerText, attrs.voice, attrs.speed);
        if (!state.sayDirectives.has(key)) {
          state.sayDirectives.set(key, {
            key,
            text: innerText,
            voice: attrs.voice,
            lang: attrs.lang,
            speed: attrs.speed,
          });
        }
        out.push({
          type: 'say',
          key,
          text: innerText,
          voice: attrs.voice,
          lang: attrs.lang,
          speed: attrs.speed,
        });
      }
      i = closeStart + '[[/say]]'.length;
      continue;
    }

    // Orphan closing tag
    if (input.startsWith('[[/say]]', i)) {
      state.errors.push({
        ...state.context,
        line: state.line,
        message: 'Unexpected closing "[[/say]]" without matching "[[say ...]]".',
      });
      i += '[[/say]]'.length;
      continue;
    }

    // 3. Existing audio @[filename.mp3]
    if (input.startsWith('@[', i)) {
      const endBracket = input.indexOf(']', i + 2);
      if (endBracket !== -1) {
        const ref = input.slice(i + 2, endBracket).trim();
        if (!ref) {
          state.errors.push({
            ...state.context,
            line: state.line,
            message: 'Empty audio reference "@[]". Provide a filename like "@[pronunciation.mp3]".',
          });
        } else {
          const fileName = sanitizeAudioFileName(ref);
          if (!state.existingAudios.has(ref)) {
            state.existingAudios.set(ref, { ref, fileName });
          }
          out.push({
            type: 'audio',
            ref,
            fileName,
          });
        }
        i = endBracket + 1;
        continue;
      }
    }

    // 4. Interactive blank {{...}}
    if (input.startsWith('{{', i)) {
      const endCurly = input.indexOf('}}', i + 2);
      if (endCurly === -1) {
        state.errors.push({
          ...state.context,
          line: state.line,
          message: 'Unclosed interactive blank "{{" (missing "}}").',
        });
        pushText(out, input.slice(i));
        break;
      }
      const raw = input.slice(i + 2, endCurly).trim();
      if (!raw) {
        state.errors.push({
          ...state.context,
          line: state.line,
          message: 'Empty blank "{{}}" has no expected answer.',
        });
      } else {
        let order: number | undefined;
        let answersPart = raw;
        const orderMatch = raw.match(/^(\d+)\s*:\s*(.+)$/);
        if (orderMatch) {
          order = parseInt(orderMatch[1], 10);
          answersPart = orderMatch[2].trim();
        }
        const acceptedAnswers = answersPart
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
        if (acceptedAnswers.length === 0) {
          state.errors.push({
            ...state.context,
            line: state.line,
            message: `Blank "{{${raw}}}" contains no valid accepted answer.`,
          });
        } else {
          const idx = state.blanks.length;
          state.blanks.push({
            index: idx,
            order,
            acceptedAnswers,
            raw,
          });
          out.push({
            type: 'blank',
            index: idx,
            order,
            acceptedAnswers,
            raw,
          });
        }
      }
      i = endCurly + 2;
      continue;
    }

    // 5. Inline image ![alt](src)
    if (input.startsWith('![', i)) {
      const closeAlt = input.indexOf(']', i + 2);
      if (closeAlt !== -1 && input[closeAlt + 1] === '(') {
        const closeSrc = input.indexOf(')', closeAlt + 2);
        if (closeSrc !== -1) {
          const alt = input.slice(i + 2, closeAlt).trim();
          const src = input.slice(closeAlt + 2, closeSrc).trim();
          if (src) {
            if (!state.images.has(src)) {
              state.images.set(src, { alt, src });
            }
            out.push({ type: 'image', alt, src });
            i = closeSrc + 1;
            continue;
          }
        }
      }
    }

    // 6. Inline code `...`
    if (input[i] === '`') {
      const endTick = input.indexOf('`', i + 1);
      if (endTick !== -1) {
        out.push({ type: 'code', text: input.slice(i + 1, endTick) });
        i = endTick + 1;
        continue;
      }
    }

    // 7. Strikethrough ~~...~~
    if (input.startsWith('~~', i)) {
      const endStrike = input.indexOf('~~', i + 2);
      if (endStrike !== -1 && endStrike > i + 2) {
        const inner = input.slice(i + 2, endStrike);
        out.push({ type: 'strike', children: parseInlines(inner, state) });
        i = endStrike + 2;
        continue;
      }
    }

    // 8. Bold **...**
    if (input.startsWith('**', i)) {
      const endBold = input.indexOf('**', i + 2);
      if (endBold !== -1 && endBold > i + 2) {
        const inner = input.slice(i + 2, endBold);
        out.push({ type: 'bold', children: parseInlines(inner, state) });
        i = endBold + 2;
        continue;
      }
    }

    // 9. Italic *...*
    if (input[i] === '*' && input[i + 1] !== '*') {
      let endItalic = -1;
      for (let j = i + 1; j < input.length; j++) {
        if (input[j] === '*' && input[j + 1] !== '*' && input[j - 1] !== '*') {
          endItalic = j;
          break;
        }
      }
      if (endItalic !== -1 && endItalic > i + 1) {
        const inner = input.slice(i + 1, endItalic);
        out.push({ type: 'italic', children: parseInlines(inner, state) });
        i = endItalic + 1;
        continue;
      }
    }

    // Regular character
    pushText(out, input[i]);
    i += 1;
  }

  return out;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((c) => c.trim());
}

function makeBlockId(index: number, prefix: string): string {
  return `blk_${prefix}_${index}`;
}

function emptyCardMarkDocument(
  kind: CardMarkDocument['kind'],
  source: CardMarkValue,
  errors: CardMarkParseError[] = []
): CardMarkDocument {
  return {
    kind,
    source,
    blocks: [],
    sayDirectives: [],
    images: [],
    existingAudios: [],
    blanks: [],
    errors,
  };
}

function parseCardMarkV2Object(
  input: unknown,
  context: { cardIndex?: number; field?: 'q' | 'a' } = {}
): CardMarkDocument {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return emptyCardMarkDocument('legacy', '', [
      {
        ...context,
        message: 'CardMark 2.0 content must be a string or an object with a "type" field.',
      },
    ]);
  }

  const obj = input as Record<string, any>;
  const contentType = obj.type;

  if (contentType === 'markdown') {
    if (typeof obj.content !== 'string') {
      return emptyCardMarkDocument('markdown', obj as CardMarkContentObject, [
        {
          ...context,
          message: 'CardMark 2.0 "markdown" content requires a string "content" field.',
        },
      ]);
    }
    const parsed = parseCardMarkLegacyString(obj.content, context);
    return {
      ...parsed,
      kind: 'markdown',
      source: { type: 'markdown', content: obj.content },
      v2Content: { type: 'markdown', content: obj.content },
    };
  }

  if (contentType === 'html') {
    const errors: CardMarkParseError[] = [];
    if (typeof obj.html !== 'string') {
      errors.push({
        ...context,
        message: 'CardMark 2.0 "html" content requires a string "html" field.',
      });
    }
    if (obj.css !== undefined && typeof obj.css !== 'string') {
      errors.push({
        ...context,
        message: 'CardMark 2.0 "html" field "css" must be a string if provided.',
      });
    }
    const htmlStr = typeof obj.html === 'string' ? obj.html : '';
    const cssStr = typeof obj.css === 'string' ? obj.css : undefined;
    const v2: CardMarkContentObject =
      cssStr !== undefined ? { type: 'html', html: htmlStr, css: cssStr } : { type: 'html', html: htmlStr };
    return {
      ...emptyCardMarkDocument('html', v2, errors),
      v2Content: v2,
    };
  }

  if (contentType === 'svg') {
    const errors: CardMarkParseError[] = [];
    const svgStr = typeof obj.content === 'string' ? obj.content : '';
    if (typeof obj.content !== 'string' || !svgStr.trim()) {
      errors.push({
        ...context,
        message: 'CardMark 2.0 "svg" content requires a non-empty string "content" field.',
      });
    } else if (!/<svg[\s>]/i.test(svgStr)) {
      errors.push({
        ...context,
        message: 'CardMark 2.0 "svg" content must contain a valid <svg> root element.',
      });
    }
    const v2: CardMarkContentObject = { type: 'svg', content: svgStr };
    return {
      ...emptyCardMarkDocument('svg', v2, errors),
      v2Content: v2,
    };
  }

  if (contentType === 'mixed') {
    const errors: CardMarkParseError[] = [];
    if (!Array.isArray(obj.blocks) || obj.blocks.length === 0) {
      errors.push({
        ...context,
        message: 'CardMark 2.0 "mixed" content requires a non-empty "blocks" array.',
      });
      const v2: CardMarkContentObject = { type: 'mixed', blocks: [] };
      return {
        ...emptyCardMarkDocument('mixed', v2, errors),
        v2Content: v2,
        v2MixedBlockDocs: [],
      };
    }

    const validBlocks: CardMarkMixedBlock[] = [];
    const mixedDocs: Array<CardMarkDocument | null> = [];
    const sayMap = new Map<string, CardMarkSayDirective>();
    const imgMap = new Map<string, CardMarkImageRef>();
    const audioMap = new Map<string, CardMarkAudioRef>();
    const blanks: CardMarkBlankInfo[] = [];

    obj.blocks.forEach((rawBlk: any, bIdx: number) => {
      if (!rawBlk || typeof rawBlk !== 'object' || Array.isArray(rawBlk)) {
        errors.push({
          ...context,
          message: `Mixed block #${bIdx + 1} must be an object with "type".`,
        });
        return;
      }

      if (rawBlk.type === 'markdown') {
        if (typeof rawBlk.content !== 'string' || !rawBlk.content.trim()) {
          errors.push({
            ...context,
            message: `Mixed block #${bIdx + 1} ("markdown") requires a non-empty string "content".`,
          });
          return;
        }
        const subDoc = parseCardMarkLegacyString(rawBlk.content, context);
        validBlocks.push({ type: 'markdown', content: rawBlk.content });
        mixedDocs.push(subDoc);
        errors.push(...subDoc.errors);
        for (const s of subDoc.sayDirectives) sayMap.set(s.key, s);
        for (const im of subDoc.images) imgMap.set(im.src, im);
        for (const au of subDoc.existingAudios) audioMap.set(au.ref, au);
        for (const bl of subDoc.blanks) {
          blanks.push({ ...bl, index: blanks.length });
        }
      } else if (rawBlk.type === 'html') {
        if (typeof rawBlk.html !== 'string' || !rawBlk.html.trim()) {
          errors.push({
            ...context,
            message: `Mixed block #${bIdx + 1} ("html") requires a non-empty string "html".`,
          });
          return;
        }
        if (rawBlk.css !== undefined && typeof rawBlk.css !== 'string') {
          errors.push({
            ...context,
            message: `Mixed block #${bIdx + 1} ("html") field "css" must be a string.`,
          });
        }
        const blk: CardMarkMixedBlock =
          typeof rawBlk.css === 'string'
            ? { type: 'html', html: rawBlk.html, css: rawBlk.css }
            : { type: 'html', html: rawBlk.html };
        validBlocks.push(blk);
        mixedDocs.push(null);
      } else if (rawBlk.type === 'svg') {
        if (typeof rawBlk.content !== 'string' || !rawBlk.content.trim()) {
          errors.push({
            ...context,
            message: `Mixed block #${bIdx + 1} ("svg") requires a non-empty string "content".`,
          });
          return;
        }
        if (!/<svg[\s>]/i.test(rawBlk.content)) {
          errors.push({
            ...context,
            message: `Mixed block #${bIdx + 1} ("svg") must contain a valid <svg> element.`,
          });
        }
        validBlocks.push({ type: 'svg', content: rawBlk.content });
        mixedDocs.push(null);
      } else {
        errors.push({
          ...context,
          message: `Mixed block #${bIdx + 1} has unsupported type "${String(rawBlk.type)}". Allowed: markdown, html, svg.`,
        });
      }
    });

    const v2: CardMarkContentObject = { type: 'mixed', blocks: validBlocks };
    return {
      kind: 'mixed',
      source: v2,
      blocks: [],
      v2Content: v2,
      v2MixedBlockDocs: mixedDocs,
      sayDirectives: Array.from(sayMap.values()),
      images: Array.from(imgMap.values()),
      existingAudios: Array.from(audioMap.values()),
      blanks,
      errors,
    };
  }

  return emptyCardMarkDocument('legacy', '', [
    {
      ...context,
      message: `Unsupported CardMark 2.0 content type "${String(contentType)}". Expected "markdown", "html", "svg", or "mixed".`,
    },
  ]);
}

export function parseCardMarkDocument(
  source: CardMarkValue,
  context: { cardIndex?: number; field?: 'q' | 'a' } = {}
): CardMarkDocument {
  if (typeof source !== 'string') {
    return parseCardMarkV2Object(source, context);
  }
  return parseCardMarkLegacyString(source, context);
}

function parseCardMarkLegacyString(
  source: string,
  context: { cardIndex?: number; field?: 'q' | 'a' } = {}
): CardMarkDocument {
  const normalized = (source || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: CardMarkBlock[] = [];
  const sayDirectives = new Map<string, CardMarkSayDirective>();
  const images = new Map<string, CardMarkImageRef>();
  const existingAudios = new Map<string, CardMarkAudioRef>();
  const blanks: CardMarkBlankInfo[] = [];
  const errors: CardMarkParseError[] = [];

  const parseLineInlines = (text: string, lineNum: number) =>
    parseInlines(text, {
      sayDirectives,
      images,
      existingAudios,
      blanks,
      errors,
      context,
      line: lineNum,
    });

  let i = 0;
  let blockIdx = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Check if a multi-line [[say ...]] opens without closing on the same line
    if (trimmed.includes('[[say') && !trimmed.includes('[[/say]]')) {
      const startLine = i + 1;
      const chunk: string[] = [rawLine];
      let closed = false;
      let j = i + 1;
      while (j < lines.length) {
        chunk.push(lines[j]);
        if (lines[j].includes('[[/say]]')) {
          closed = true;
          j++;
          break;
        }
        j++;
      }
      const combined = chunk.join(' ').trim();
      blocks.push({
        id: makeBlockId(blockIdx++, 'p'),
        type: 'paragraph',
        inlines: parseLineInlines(combined, startLine),
      });
      if (!closed) {
        // parseLineInlines already emits unclosed error, ensure i advances
        i = lines.length;
      } else {
        i = j;
      }
      continue;
    }

    // 1. Divider ---
    if (/^-{3,}$/.test(trimmed)) {
      blocks.push({
        id: makeBlockId(blockIdx++, 'hr'),
        type: 'divider',
      });
      i++;
      continue;
    }

    // 2. Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({
        id: makeBlockId(blockIdx++, 'h'),
        type: 'heading',
        level,
        inlines: parseLineInlines(headingMatch[2], i + 1),
      });
      i++;
      continue;
    }

    // 3. Standalone Image ![alt](src)
    const standaloneImg = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (standaloneImg) {
      const alt = standaloneImg[1].trim();
      const src = standaloneImg[2].trim();
      if (!images.has(src)) {
        images.set(src, { alt, src });
      }
      blocks.push({
        id: makeBlockId(blockIdx++, 'img'),
        type: 'image',
        alt,
        src,
      });
      i++;
      continue;
    }

    // 4. Quote >>> (MUST be checked before > example)
    if (trimmed.startsWith('>>>')) {
      const quoteLines: string[] = [];
      const startLine = i + 1;
      while (i < lines.length && lines[i].trim().startsWith('>>>')) {
        quoteLines.push(lines[i].trim().replace(/^>>>\s?/, ''));
        i++;
      }
      blocks.push({
        id: makeBlockId(blockIdx++, 'quote'),
        type: 'quote',
        inlines: parseLineInlines(quoteLines.join('\n'), startLine),
      });
      continue;
    }

    // 5. Example >
    if (trimmed.startsWith('>')) {
      const exampleLines: string[] = [];
      const startLine = i + 1;
      while (i < lines.length && lines[i].trim().startsWith('>') && !lines[i].trim().startsWith('>>>')) {
        exampleLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({
        id: makeBlockId(blockIdx++, 'ex'),
        type: 'example',
        inlines: parseLineInlines(exampleLines.join('\n'), startLine),
      });
      continue;
    }

    // 6. Table |...| followed by separator row |---|
    if (trimmed.startsWith('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
      const headerCells = splitTableRow(trimmed);
      const headers = headerCells.map((cell) => parseLineInlines(cell, i + 1));
      i += 2; // skip header + separator
      const rows: CardMarkInline[][][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowCells = splitTableRow(lines[i]);
        const normalizedRow: CardMarkInline[][] = [];
        for (let c = 0; c < headers.length; c++) {
          normalizedRow.push(parseLineInlines(rowCells[c] ?? '', i + 1));
        }
        rows.push(normalizedRow);
        i++;
      }
      blocks.push({
        id: makeBlockId(blockIdx++, 'tbl'),
        type: 'table',
        headers,
        rows,
      });
      continue;
    }

    // 7. Unordered list (- ... or * ...)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: CardMarkInline[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^[-*]\s+/, '');
        items.push(parseLineInlines(itemText, i + 1));
        i++;
      }
      blocks.push({
        id: makeBlockId(blockIdx++, 'ul'),
        type: 'list',
        ordered: false,
        items,
      });
      continue;
    }

    // 8. Ordered list (1. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: CardMarkInline[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push(parseLineInlines(itemText, i + 1));
        i++;
      }
      blocks.push({
        id: makeBlockId(blockIdx++, 'ol'),
        type: 'list',
        ordered: true,
        items,
      });
      continue;
    }

    // 9. Paragraph: accumulate consecutive plain lines until blank line or block marker
    const paraLines: string[] = [];
    const startLine = i + 1;
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (!curTrim) break;
      if (
        /^-{3,}$/.test(curTrim) ||
        /^#{1,3}\s+/.test(curTrim) ||
        /^!\[([^\]]*)\]\(([^)]+)\)$/.test(curTrim) ||
        curTrim.startsWith('>') ||
        /^[-*]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        (curTrim.startsWith('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }

      // Handle multi-line [[say ...]] inside paragraph accumulation
      if (curTrim.includes('[[say') && !curTrim.includes('[[/say]]')) {
        const sayParts: string[] = [curTrim];
        i++;
        while (i < lines.length) {
          sayParts.push(lines[i].trim());
          if (lines[i].includes('[[/say]]')) {
            i++;
            break;
          }
          i++;
        }
        paraLines.push(sayParts.join(' '));
        continue;
      }

      paraLines.push(curTrim);
      i++;
    }

    if (paraLines.length > 0) {
      blocks.push({
        id: makeBlockId(blockIdx++, 'p'),
        type: 'paragraph',
        inlines: parseLineInlines(paraLines.join('\n'), startLine),
      });
    }
  }

  return {
    kind: 'legacy',
    source,
    blocks,
    sayDirectives: Array.from(sayDirectives.values()),
    images: Array.from(images.values()),
    existingAudios: Array.from(existingAudios.values()),
    blanks,
    errors,
  };
}

export function inlineToCardMark(inlines: CardMarkInline[]): string {
  return inlines
    .map((node) => {
      switch (node.type) {
        case 'text':
          return node.text;
        case 'bold':
          return `**${inlineToCardMark(node.children)}**`;
        case 'italic':
          return `*${inlineToCardMark(node.children)}*`;
        case 'strike':
          return `~~${inlineToCardMark(node.children)}~~`;
        case 'code':
          return `\`${node.text}\``;
        case 'say':
          return `[[say voice=${node.voice} lang=${node.lang} speed=${node.speed}]]${node.text}[[/say]]`;
        case 'audio':
          return `@[${node.ref}]`;
        case 'blank':
          return `{{${node.raw}}}`;
        case 'image':
          return `![${node.alt}](${node.src})`;
        default:
          return '';
      }
    })
    .join('');
}

export function blocksToCardMark(blocks: CardMarkBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'heading':
          return `${'#'.repeat(block.level)} ${inlineToCardMark(block.inlines)}`;
        case 'paragraph':
          return inlineToCardMark(block.inlines);
        case 'example':
          return inlineToCardMark(block.inlines)
            .split('\n')
            .map((l) => `> ${l}`)
            .join('\n');
        case 'quote':
          return inlineToCardMark(block.inlines)
            .split('\n')
            .map((l) => `>>> ${l}`)
            .join('\n');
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
        case 'image':
          return `![${block.alt}](${block.src})`;
        case 'divider':
          return '---';
        default:
          return '';
      }
    })
    .filter((s) => s !== '')
    .join('\n\n');
}

function stripHtmlTagsForTitle(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractCardTitleFromCardMark(q: CardMarkValue): string {
  const doc = parseCardMarkDocument(q);
  if (doc.kind === 'html' && doc.v2Content?.type === 'html') {
    const plain = stripHtmlTagsForTitle(doc.v2Content.html);
    return plain ? plain.slice(0, 72) : 'HTML Card';
  }
  if (doc.kind === 'svg' && doc.v2Content?.type === 'svg') {
    const textMatches = Array.from(doc.v2Content.content.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/gi))
      .map((m) => stripHtmlTagsForTitle(m[1] || ''))
      .filter(Boolean);
    if (textMatches.length > 0) return textMatches.join(' ').slice(0, 72);
    return 'SVG Diagram';
  }
  if (doc.kind === 'mixed' && doc.v2Content?.type === 'mixed') {
    for (let i = 0; i < doc.v2Content.blocks.length; i++) {
      const blk = doc.v2Content.blocks[i];
      if (blk.type === 'markdown') {
        const title = extractCardTitleFromCardMark(blk.content);
        if (title && title !== 'Untitled Card') return title;
      } else if (blk.type === 'html') {
        const plain = stripHtmlTagsForTitle(blk.html);
        if (plain) return plain.slice(0, 72);
      } else if (blk.type === 'svg') {
        const title = extractCardTitleFromCardMark(blk);
        if (title) return title;
      }
    }
    return 'Mixed Card';
  }

  for (const b of doc.blocks) {
    if (b.type === 'heading' || b.type === 'paragraph' || b.type === 'example' || b.type === 'quote') {
      const plain = b.inlines
        .map((n) => {
          if (n.type === 'text' || n.type === 'code' || n.type === 'say') return n.text;
          if (n.type === 'bold' || n.type === 'italic' || n.type === 'strike') {
            return inlineToCardMark(n.children).replace(/[*~`]/g, '');
          }
          if (n.type === 'blank') return '____';
          return '';
        })
        .join('')
        .trim();
      if (plain) return plain.slice(0, 72);
    }
    if (b.type === 'image') {
      return b.alt || b.src;
    }
  }
  return typeof q === 'string' ? q.trim().slice(0, 72) || 'Untitled Card' : 'Untitled Card';
}

export function parseCardMarkBatchObject(
  input: unknown,
  defaultDeck: string = 'English::Vocabulary'
): CardMarkBatchParseResult {
  const errors: CardMarkParseError[] = [];
  let deck = defaultDeck;
  let rawCards: any[] = [];

  if (Array.isArray(input)) {
    rawCards = input;
  } else if (input && typeof input === 'object') {
    const obj = input as Record<string, any>;
    if (typeof obj.deck === 'string' && obj.deck.trim()) {
      deck = obj.deck.trim();
    } else if (obj.deck !== undefined && typeof obj.deck !== 'string') {
      errors.push({ field: 'deck', message: '"deck" must be a non-empty string.' });
    }

    if (Array.isArray(obj.cards)) {
      rawCards = obj.cards;
    } else if (obj.q !== undefined || obj.a !== undefined) {
      // Also accept a single-card JSON object gracefully
      rawCards = [obj];
    } else {
      errors.push({ field: 'cards', message: 'JSON must include a "cards" array.' });
    }
  } else {
    errors.push({ field: 'json', message: 'Root JSON value must be an object with "cards": [...].' });
  }

  if (rawCards.length === 0 && errors.length === 0) {
    errors.push({ field: 'cards', message: '"cards" array is empty. Add at least one card with "q" and "a".' });
  }

  const cards: CardMarkParsedCard[] = [];
  const allSayMap = new Map<string, CardMarkSayDirective>();
  const allImagesMap = new Map<string, CardMarkImageRef>();
  const allAudiosMap = new Map<string, CardMarkAudioRef>();

  rawCards.forEach((rawCard, idx) => {
    const cardErrors: CardMarkParseError[] = [];
    if (!rawCard || typeof rawCard !== 'object') {
      const err: CardMarkParseError = { cardIndex: idx, field: 'cards', message: `Card #${idx + 1} must be an object.` };
      errors.push(err);
      return;
    }

    const qIsString = typeof rawCard.q === 'string';
    const qIsObject = rawCard.q !== null && typeof rawCard.q === 'object' && !Array.isArray(rawCard.q);
    const aIsString = typeof rawCard.a === 'string';
    const aIsObject = rawCard.a !== null && typeof rawCard.a === 'object' && !Array.isArray(rawCard.a);

    const q: CardMarkValue = qIsString ? rawCard.q : qIsObject ? rawCard.q : '';
    const a: CardMarkValue = aIsString ? rawCard.a : aIsObject ? rawCard.a : '';

    if ((!qIsString && !qIsObject) || (qIsString && !rawCard.q.trim())) {
      cardErrors.push({
        cardIndex: idx,
        field: 'q',
        message: `Card #${idx + 1}: "q" (Front) must be a non-empty string or a CardMark 2.0 content object.`,
      });
    }
    if (!aIsString && !aIsObject) {
      cardErrors.push({
        cardIndex: idx,
        field: 'a',
        message: `Card #${idx + 1}: "a" (Back) must be a string or a CardMark 2.0 content object.`,
      });
    }

    let tags: string[] = [];
    if (Array.isArray(rawCard.tags)) {
      tags = rawCard.tags.map((t: any) => String(t).trim()).filter(Boolean);
    } else if (typeof rawCard.tags === 'string') {
      tags = rawCard.tags.split(',').map((t: string) => t.trim()).filter(Boolean);
    } else if (rawCard.tags !== undefined) {
      cardErrors.push({
        cardIndex: idx,
        field: 'tags',
        message: `Card #${idx + 1}: "tags" must be an array of strings.`,
      });
    }

    const cardDeck = typeof rawCard.deck === 'string' && rawCard.deck.trim() ? rawCard.deck.trim() : deck;

    const qDoc = parseCardMarkDocument(q, { cardIndex: idx, field: 'q' });
    const aDoc = parseCardMarkDocument(a, { cardIndex: idx, field: 'a' });

    cardErrors.push(...qDoc.errors, ...aDoc.errors);
    errors.push(...cardErrors);

    const cardSayMap = new Map<string, CardMarkSayDirective>();
    for (const s of [...qDoc.sayDirectives, ...aDoc.sayDirectives]) {
      cardSayMap.set(s.key, s);
      allSayMap.set(s.key, s);
    }

    const cardImgMap = new Map<string, CardMarkImageRef>();
    for (const im of [...qDoc.images, ...aDoc.images]) {
      cardImgMap.set(im.src, im);
      allImagesMap.set(im.src, im);
    }

    const cardAudioMap = new Map<string, CardMarkAudioRef>();
    for (const au of [...qDoc.existingAudios, ...aDoc.existingAudios]) {
      cardAudioMap.set(au.ref, au);
      allAudiosMap.set(au.ref, au);
    }

    cards.push({
      index: idx,
      deck: cardDeck,
      tags,
      q,
      a,
      qDoc,
      aDoc,
      sayDirectives: Array.from(cardSayMap.values()),
      images: Array.from(cardImgMap.values()),
      existingAudios: Array.from(cardAudioMap.values()),
      cardKey: computeCardKey(q, a),
      errors: cardErrors,
    });
  });

  return {
    valid: errors.length === 0,
    deck,
    cards,
    allSayDirectives: Array.from(allSayMap.values()),
    allImages: Array.from(allImagesMap.values()),
    allExistingAudios: Array.from(allAudiosMap.values()),
    errors,
  };
}

function scanBalancedJsonContainer(
  input: string,
  startPos: number,
  openChar: '{' | '[',
  closeChar: '}' | ']'
): { endPos: number; closed: boolean } {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startPos; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === openChar) {
      depth++;
    } else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return { endPos: i, closed: true };
      }
    }
  }
  return { endPos: input.length - 1, closed: false };
}

function parseCardMarkStream(
  rawInput: string,
  defaultDeck: string
): CardMarkBatchParseResult | null {
  const errors: CardMarkParseError[] = [];
  const collectedCards: any[] = [];
  let activeDeck = defaultDeck;
  let firstExplicitDeck: string | null = null;
  let sawDirectiveOrCard = false;

  let pos = 0;
  let line = 1;

  const advanceLineCount = (from: number, to: number) => {
    for (let k = from; k < to; k++) {
      if (rawInput[k] === '\n') line++;
    }
  };

  while (pos < rawInput.length) {
    const ch = rawInput[pos];
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === ',') {
      if (ch === '\n') line++;
      pos++;
      continue;
    }

    // Check @path "Deck::Subdeck" directive
    if (rawInput.startsWith('@path', pos) && (pos + 5 >= rawInput.length || /[\s"']/.test(rawInput[pos + 5]))) {
      sawDirectiveOrCard = true;
      const lineEndIdx = rawInput.indexOf('\n', pos);
      const endOfLine = lineEndIdx === -1 ? rawInput.length : lineEndIdx;
      const rawLine = rawInput.slice(pos, endOfLine).trim();
      const arg = rawLine.slice(5).trim();

      if (!arg) {
        errors.push({
          field: 'deck',
          line,
          message: `Line ${line}: @path cannot be empty. Use @path "Deck::Subdeck".`,
        });
      } else if (!arg.startsWith('"') || !arg.endsWith('"') || arg.length < 2) {
        errors.push({
          field: 'deck',
          line,
          message: `Line ${line}: @path must be enclosed in double quotes, e.g. @path "English::Vocabulary::Verbs".`,
        });
      } else {
        const inner = arg.slice(1, -1).trim();
        if (!inner) {
          errors.push({
            field: 'deck',
            line,
            message: `Line ${line}: @path cannot be empty.`,
          });
        } else {
          const segments = inner.split('::').map((s) => s.trim());
          if (segments.some((s) => !s)) {
            errors.push({
              field: 'deck',
              line,
              message: `Line ${line}: Invalid @path "${inner}". Subdeck names separated by "::" cannot be empty.`,
            });
          } else {
            const normalizedPath = segments.join('::');
            activeDeck = normalizedPath;
            if (!firstExplicitDeck) firstExplicitDeck = normalizedPath;
          }
        }
      }

      pos = endOfLine === rawInput.length ? endOfLine : endOfLine + 1;
      if (endOfLine !== rawInput.length) line++;
      continue;
    }

    if (ch === '{') {
      sawDirectiveOrCard = true;
      const startLine = line;
      const { endPos, closed } = scanBalancedJsonContainer(rawInput, pos, '{', '}');
      if (!closed) {
        errors.push({
          field: 'json',
          line: startLine,
          message: `Line ${startLine}: Unclosed JSON card object "{".`,
        });
        break;
      }

      const slice = rawInput.slice(pos, endPos + 1);
      try {
        const obj = JSON.parse(slice);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          if (Array.isArray(obj.cards)) {
            const batchDeck =
              typeof obj.deck === 'string' && obj.deck.trim() ? obj.deck.trim() : activeDeck;
            activeDeck = batchDeck;
            if (!firstExplicitDeck) firstExplicitDeck = batchDeck;
            for (const c of obj.cards) {
              if (c && typeof c === 'object') {
                collectedCards.push({
                  ...c,
                  deck: typeof c.deck === 'string' && c.deck.trim() ? c.deck.trim() : activeDeck,
                });
              } else {
                collectedCards.push(c);
              }
            }
          } else {
            const cardDeck =
              typeof obj.deck === 'string' && obj.deck.trim() ? obj.deck.trim() : activeDeck;
            collectedCards.push({ ...obj, deck: cardDeck });
          }
        } else {
          errors.push({
            field: 'cards',
            line: startLine,
            message: `Line ${startLine}: Card entry must be a JSON object with "q" and "a".`,
          });
        }
      } catch (err: any) {
        errors.push({
          field: 'json',
          line: startLine,
          message: `Line ${startLine}: Invalid JSON in card object: ${err?.message || 'Unable to parse'}`,
        });
      }

      advanceLineCount(pos, endPos + 1);
      pos = endPos + 1;
      continue;
    }

    if (ch === '[') {
      sawDirectiveOrCard = true;
      const startLine = line;
      const { endPos, closed } = scanBalancedJsonContainer(rawInput, pos, '[', ']');
      if (!closed) {
        errors.push({
          field: 'json',
          line: startLine,
          message: `Line ${startLine}: Unclosed JSON array "[".`,
        });
        break;
      }
      const slice = rawInput.slice(pos, endPos + 1);
      try {
        const arr = JSON.parse(slice);
        if (Array.isArray(arr)) {
          for (const c of arr) {
            if (c && typeof c === 'object') {
              collectedCards.push({
                ...c,
                deck: typeof c.deck === 'string' && c.deck.trim() ? c.deck.trim() : activeDeck,
              });
            } else {
              collectedCards.push(c);
            }
          }
        }
      } catch (err: any) {
        errors.push({
          field: 'json',
          line: startLine,
          message: `Line ${startLine}: Invalid JSON array: ${err?.message || 'Unable to parse'}`,
        });
      }
      advanceLineCount(pos, endPos + 1);
      pos = endPos + 1;
      continue;
    }

    // Unexpected character outside @path or {...}
    const lineEndIdx = rawInput.indexOf('\n', pos);
    const endOfLine = lineEndIdx === -1 ? rawInput.length : lineEndIdx;
    const snippet = rawInput.slice(pos, endOfLine).trim().slice(0, 40);
    if (!sawDirectiveOrCard && !rawInput.includes('@path')) {
      return null;
    }
    errors.push({
      field: 'json',
      line,
      message: `Line ${line}: Unexpected syntax "${snippet}". Expected @path "..." or a card JSON object {...}.`,
    });
    pos = endOfLine === rawInput.length ? endOfLine : endOfLine + 1;
    if (endOfLine !== rawInput.length) line++;
  }

  if (!sawDirectiveOrCard && errors.length === 0) {
    return null;
  }

  if (collectedCards.length === 0) {
    if (errors.length === 0) {
      errors.push({
        field: 'cards',
        message: 'No cards found. Add at least one { "q": "...", "a": "..." } card object.',
      });
    }
    return {
      valid: false,
      deck: firstExplicitDeck || activeDeck || defaultDeck,
      cards: [],
      allSayDirectives: [],
      allImages: [],
      allExistingAudios: [],
      errors,
    };
  }

  const resolvedBatchDeck = firstExplicitDeck || defaultDeck;
  const parsedBatch = parseCardMarkBatchObject(
    { deck: resolvedBatchDeck, cards: collectedCards },
    resolvedBatchDeck
  );
  const combinedErrors = [...errors, ...parsedBatch.errors];
  return {
    ...parsedBatch,
    valid: combinedErrors.length === 0,
    errors: combinedErrors,
  };
}

export function validateAndParseCardMarkJson(
  rawJson: string,
  defaultDeck: string = 'English::Vocabulary'
): CardMarkBatchParseResult {
  const trimmed = (rawJson || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      deck: defaultDeck,
      cards: [],
      allSayDirectives: [],
      allImages: [],
      allExistingAudios: [],
      errors: [{ field: 'json', message: 'JSON input is empty.' }],
    };
  }

  try {
    const parsed = JSON.parse(trimmed);
    return parseCardMarkBatchObject(parsed, defaultDeck);
  } catch (err: any) {
    const streamResult = parseCardMarkStream(trimmed, defaultDeck);
    if (streamResult) {
      return streamResult;
    }
    return {
      valid: false,
      deck: defaultDeck,
      cards: [],
      allSayDirectives: [],
      allImages: [],
      allExistingAudios: [],
      errors: [{ field: 'json', message: `Invalid JSON syntax: ${err?.message || 'Unable to parse JSON'}` }],
    };
  }
}

export function serializeCardMarkBatchJson(
  deck: string,
  cards: Array<CardMarkCardInput>
): string {
  const payload = {
    deck: deck || 'English::Vocabulary',
    cards: cards.map((c) => {
      const item: CardMarkCardInput = {
        q: c.q,
        a: c.a,
      };
      if (c.tags && c.tags.length > 0) item.tags = c.tags;
      if (c.deck && c.deck !== deck) item.deck = c.deck;
      return item;
    }),
  };
  return JSON.stringify(payload, null, 2);
}

export function serializeCardMarkStream(
  defaultDeck: string,
  cards: Array<CardMarkCardInput>
): string {
  let lastPath: string | null = null;
  const chunks: string[] = [];
  for (const c of cards) {
    const cardPath = (c.deck || defaultDeck || 'English::Vocabulary').trim();
    if (cardPath !== lastPath) {
      chunks.push(`@path "${cardPath}"`);
      lastPath = cardPath;
    }
    const item: Record<string, any> = { q: c.q, a: c.a };
    if (c.tags && c.tags.length > 0) item.tags = c.tags;
    chunks.push(JSON.stringify(item, null, 2));
  }
  return chunks.join('\n\n');
}

export const SAMPLE_CARDMARK_JSON = JSON.stringify(
  {
    deck: 'English::Vocabulary',
    cards: [
      {
        q: `# **Abandon**

[[say voice=en_US-lessac-medium lang=en-US speed=0.8]]Abandon[[/say]]

> He {{abandoned}} his car in the snow.`,
        a: `# رها کردن، ترک کردن

- **Part of speech:** verb
- **IPA:** \`/əˈbændən/\`

## مثال‌ها
> [[say voice=en_US-lessac-medium lang=en-US speed=0.9]]He abandoned his car in the snow.[[/say]]

>>> نکته: از نظر ساختاری برای تأکید روی «ترک کامل» استفاده می‌شود.

| Word | Verb Form | Meaning |
| --- | --- | --- |
| abandon | abandoned | رها کردن |`,
        tags: ['verbs', 'b1'],
      },
      {
        q: `## ساختار سلول

آب از دو عنصر {{1:هیدروژن|H2}} و {{2:اکسیژن|O2}} تشکیل شده است.

Hello, [[say voice=en_US-lessac-medium lang=en-US speed=0.8]]how are you[[/say]] today?`,
        a: `### اجزای اصلی سلول

1. هسته
2. سیتوپلاسم
3. غشای سلولی

---

[[say voice=en_US-lessac-medium lang=en-US speed=0.85]]Hello[[/say]], [[say voice=en_GB-alba-medium lang=en-GB speed=1.0]]welcome[[/say]]!`,
        tags: ['biology', 'cardmark'],
      },
    ],
  },
  null,
  2
);
