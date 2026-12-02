function fnv1aShort(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function computeCssScopeId(seed: string): string {
  return `cm-v2-s-${fnv1aShort(seed)}`;
}

function isDangerousUrl(rawUrl: string): boolean {
  const cleaned = rawUrl
    .replace(/[\u0000-\u001f\u007f\s]+/g, '')
    .toLowerCase();
  if (
    cleaned.startsWith('javascript:') ||
    cleaned.startsWith('vbscript:') ||
    cleaned.startsWith('data:text/html') ||
    cleaned.startsWith('data:application/') ||
    cleaned.startsWith('data:image/svg+xml')
  ) {
    return true;
  }
  return false;
}

function stripDangerousAttributes(markup: string): string {
  // Remove inline event handlers: onclick="...", onload='...', onmouseover=fn()
  let out = markup.replace(
    /\s+on[a-zA-Z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );
  // Remove srcdoc and formaction
  out = out.replace(
    /\s+(?:srcdoc|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );
  // Neutralize dangerous URLs in href, src, xlink:href, action, poster, background, data
  out = out.replace(
    /\s+(href|src|xlink:href|action|poster|background|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (full, attrName, dq, sq, uq) => {
      const val = dq ?? sq ?? uq ?? '';
      if (isDangerousUrl(val)) {
        return ` ${attrName}="#"`;
      }
      return full;
    }
  );
  return out;
}

/**
 * Sanitizes CardMark 2.0 HTML by removing executable tags, inline JS event
 * handlers, and dangerous URI schemes.
 */
export function sanitizeCardMarkHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  let out = String(rawHtml);

  // Remove dangerous container tags and their contents
  out = out.replace(
    /<\s*(script|style|iframe|object|embed|applet|noscript|template)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  // Remove unclosed/self-closing dangerous tags
  out = out.replace(
    /<\s*\/?\s*(script|style|iframe|object|embed|applet|meta|link|base|form|noscript|template)\b[^>]*\/?>/gi,
    ''
  );

  out = stripDangerousAttributes(out);
  return out.trim();
}

/**
 * Sanitizes CardMark 2.0 SVG markup by removing scripts, foreignObject,
 * executable event handlers, and dangerous href/xlink:href URLs.
 */
export function sanitizeCardMarkSvg(rawSvg: string): string {
  if (!rawSvg) return '';
  let out = String(rawSvg);

  out = out.replace(
    /<\s*(script|foreignObject|iframe|object|embed|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  out = out.replace(
    /<\s*\/?\s*(script|foreignObject|iframe|object|embed|style)\b[^>]*\/?>/gi,
    ''
  );
  // Block <animate attributeName="href" ...> or <set attributeName="on..." ...>
  out = out.replace(
    /<\s*(?:animate|set)\b[^>]*attributeName\s*=\s*["']?\s*(?:href|xlink:href|on[a-z]+)[^>]*(?:\/>|>[\s\S]*?<\s*\/\s*(?:animate|set)\s*>)/gi,
    ''
  );

  out = stripDangerousAttributes(out);
  return out.trim();
}

function sanitizeCssDeclarations(declarations: string): string {
  return declarations
    .replace(/expression\s*\([^)]*\)/gi, 'none')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/-moz-binding\s*:[^;]+;?/gi, '')
    .replace(/behavior\s*:[^;]+;?/gi, '')
    .replace(/url\s*\(\s*["']?\s*(?:javascript|vbscript|data:text\/html)[^)]*\)/gi, 'none');
}

function scopeSelectorList(selectorText: string, scopeSelector: string): string {
  return selectorText
    .split(',')
    .map((part) => {
      const trimmed = part.trim();
      if (!trimmed) return '';
      if (/^(html|body|:root|\*)$/i.test(trimmed)) {
        return scopeSelector;
      }
      // Replace leading html/body/:root with scopeSelector
      const replaced = trimmed.replace(/^(?:html|body|:root)(?=[\s.:#\[>+~]|$)/i, scopeSelector);
      if (replaced.startsWith(scopeSelector)) {
        return replaced;
      }
      return `${scopeSelector} ${replaced}`;
    })
    .filter(Boolean)
    .join(', ');
}

function scopeCssBlock(cssText: string, scopeSelector: string): string {
  let out = '';
  let i = 0;
  const len = cssText.length;

  while (i < len) {
    // Skip whitespace
    if (/\s/.test(cssText[i])) {
      out += cssText[i++];
      continue;
    }

    // Handle @rules
    if (cssText[i] === '@') {
      const braceIdx = cssText.indexOf('{', i);
      const semiIdx = cssText.indexOf(';', i);

      if (semiIdx !== -1 && (braceIdx === -1 || semiIdx < braceIdx)) {
        const atRule = cssText.slice(i, semiIdx + 1);
        // Strip @import and @charset for isolation
        if (!/^@(import|charset)\b/i.test(atRule.trim())) {
          out += atRule;
        }
        i = semiIdx + 1;
        continue;
      }

      if (braceIdx === -1) break;

      const atHeader = cssText.slice(i, braceIdx).trim();
      // Find matching closing brace
      let depth = 0;
      let endIdx = braceIdx;
      while (endIdx < len) {
        if (cssText[endIdx] === '{') depth++;
        else if (cssText[endIdx] === '}') {
          depth--;
          if (depth === 0) break;
        }
        endIdx++;
      }
      const inner = cssText.slice(braceIdx + 1, endIdx);

      if (/^@(?:media|supports|layer|container)\b/i.test(atHeader)) {
        out += `${atHeader} {\n${scopeCssBlock(inner, scopeSelector)}\n}\n`;
      } else if (/^@(?:-webkit-|-moz-)?keyframes\b/i.test(atHeader)) {
        out += `${atHeader} {\n${sanitizeCssDeclarations(inner)}\n}\n`;
      } else {
        out += `${atHeader} {\n${sanitizeCssDeclarations(inner)}\n}\n`;
      }
      i = endIdx + 1;
      continue;
    }

    // Normal rule: selector { declarations }
    const braceIdx = cssText.indexOf('{', i);
    if (braceIdx === -1) break;
    const selectorText = cssText.slice(i, braceIdx).trim();

    let depth = 0;
    let endIdx = braceIdx;
    while (endIdx < len) {
      if (cssText[endIdx] === '{') depth++;
      else if (cssText[endIdx] === '}') {
        depth--;
        if (depth === 0) break;
      }
      endIdx++;
    }
    const body = cssText.slice(braceIdx + 1, endIdx);
    const scopedSelector = scopeSelectorList(selectorText, scopeSelector);
    const safeBody = sanitizeCssDeclarations(body);

    if (scopedSelector) {
      out += `${scopedSelector} { ${safeBody.trim()} }\n`;
    }
    i = endIdx + 1;
  }

  return out;
}

/**
 * Sanitizes and scopes CardMark 2.0 CSS so styles only apply inside `scopeSelector`
 * and cannot leak into the host application or other cards.
 */
export function scopeCardMarkCss(rawCss: string | undefined, scopeSelector: string): string {
  if (!rawCss || !rawCss.trim()) return '';
  // Strip CSS comments first to avoid comment-obfuscated attacks
  const withoutComments = String(rawCss).replace(/\/\*[\s\S]*?\*\//g, '');
  return scopeCssBlock(withoutComments, scopeSelector).trim();
}
