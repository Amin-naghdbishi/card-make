import {
  CardMarkBlock,
  CardMarkDocument,
  CardMarkHtmlContent,
  CardMarkInline,
  CardMarkResolvedAudioAsset,
  CardMarkResolvedImageAsset,
  CardMarkSvgContent,
  CardMarkValue,
} from './types';
import { escapeHtml } from '../utils/markdown';
import { parseCardMarkDocument, sanitizeAudioFileName } from './parser';
import {
  computeCssScopeId,
  sanitizeCardMarkHtml,
  sanitizeCardMarkSvg,
  scopeCardMarkCss,
} from './sanitizer';

export interface RenderCardMarkOptions {
  mode: 'preview' | 'anki';
  audioAssets?: Record<string, CardMarkResolvedAudioAsset>;
  imageAssets?: Record<string, CardMarkResolvedImageAsset>;
  interactiveBlanks?: boolean;
}

function sanitizeImageFilenameForAnki(src: string): string {
  const clean = src.split('?')[0].split('#')[0].trim();
  const parts = clean.split(/[\\/]/);
  const last = parts[parts.length - 1] || 'image.png';
  return last.replace(/[^\w.\-\u0600-\u06FF]/g, '_');
}

function renderSpeakerSvg(): string {
  return '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
}

function renderInlinesHtml(inlines: CardMarkInline[], options: RenderCardMarkOptions): string {
  return inlines
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtml(node.text).replace(/\n/g, '<br />');
        case 'bold':
          return `<strong class="cm-bold">${renderInlinesHtml(node.children, options)}</strong>`;
        case 'italic':
          return `<em class="cm-italic">${renderInlinesHtml(node.children, options)}</em>`;
        case 'strike':
          return `<del class="cm-strike">${renderInlinesHtml(node.children, options)}</del>`;
        case 'code':
          return `<code class="cm-code">${escapeHtml(node.text)}</code>`;
        case 'say': {
          if (options.mode === 'anki') {
            const asset = options.audioAssets?.[node.key];
            const soundTag = asset?.fileName ? `[sound:${escapeHtml(asset.fileName)}]` : '';
            return soundTag ? `<span class="cm-say-inline">${soundTag}</span>` : '';
          } else {
            const asset = options.audioAssets?.[node.key];
            const hasAudio = Boolean(asset?.base64);
            const title = hasAudio
              ? `Play (${node.voice} • ${node.speed}x)`
              : `Synthesize & play (${node.voice} • ${node.speed}x)`;
            return `<span class="cm-say-inline"><button type="button" class="cm-audio-btn" data-cm-audio-key="${escapeHtml(
              node.key
            )}" data-cm-say-text="${escapeHtml(node.text)}" data-cm-say-voice="${escapeHtml(
              node.voice
            )}" data-cm-say-speed="${node.speed}" title="${escapeHtml(title)}">${renderSpeakerSvg()}</button></span>`;
          }
        }
        case 'audio': {
          const fileName = options.audioAssets?.[node.ref]?.fileName || sanitizeAudioFileName(node.ref);
          if (options.mode === 'anki') {
            return `<span class="cm-audio-ref">[sound:${escapeHtml(fileName)}]</span>`;
          }
          return `<button type="button" class="cm-audio-btn cm-audio-file-btn" data-cm-audio-ref="${escapeHtml(
            node.ref
          )}" title="Play ${escapeHtml(fileName)}">${renderSpeakerSvg()}<span>${escapeHtml(fileName)}</span></button>`;
        }
        case 'blank': {
          const encodedAnswers = escapeHtml(node.acceptedAnswers.join('|||'));
          const orderBadge =
            typeof node.order === 'number'
              ? `<span class="cm-blank-order">${node.order}</span>`
              : '';
          const placeholder = node.order ? `#${node.order}` : '...';
          return `<span class="cm-blank-slot">${orderBadge}<input type="text" dir="auto" class="cm-blank-input" data-blank-index="${
            node.index
          }" data-answers="${encodedAnswers}"${
            node.order !== undefined ? ` data-order="${node.order}"` : ''
          } placeholder="${escapeHtml(
            placeholder
          )}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" /><span class="cm-blank-answer-tag"></span></span>`;
        }
        case 'image': {
          const resolved = options.imageAssets?.[node.src];
          if (options.mode === 'anki') {
            const fileName = resolved?.fileName || sanitizeImageFilenameForAnki(node.src);
            return `<img class="cm-image cm-image-inline" src="${escapeHtml(fileName)}" alt="${escapeHtml(node.alt)}" />`;
          }
          if (resolved?.dataUri) {
            return `<img class="cm-image cm-image-inline" src="${escapeHtml(resolved.dataUri)}" alt="${escapeHtml(node.alt)}" />`;
          }
          return `<span class="cm-image-missing">[Image: ${escapeHtml(node.alt || node.src)}]</span>`;
        }
        default:
          return '';
      }
    })
    .join('');
}

function renderBlockHtml(block: CardMarkBlock, options: RenderCardMarkOptions): string {
  switch (block.type) {
    case 'heading': {
      const tag = `h${block.level}`;
      return `<${tag} class="cm-heading cm-heading-${block.level}" dir="auto">${renderInlinesHtml(
        block.inlines,
        options
      )}</${tag}>`;
    }
    case 'paragraph': {
      return `<p class="cm-paragraph" dir="auto">${renderInlinesHtml(block.inlines, options)}</p>`;
    }
    case 'example': {
      return `<div class="cm-example" dir="auto">${renderInlinesHtml(block.inlines, options)}</div>`;
    }
    case 'quote': {
      return `<blockquote class="cm-quote" dir="auto">${renderInlinesHtml(block.inlines, options)}</blockquote>`;
    }
    case 'list': {
      const tag = block.ordered ? 'ol' : 'ul';
      const itemsHtml = block.items
        .map((item) => `<li class="cm-list-item" dir="auto">${renderInlinesHtml(item, options)}</li>`)
        .join('');
      return `<${tag} class="cm-list ${block.ordered ? 'cm-list-ordered' : 'cm-list-unordered'}" dir="auto">${itemsHtml}</${tag}>`;
    }
    case 'table': {
      const ths = block.headers
        .map((h) => `<th dir="auto">${renderInlinesHtml(h, options)}</th>`)
        .join('');
      const trs = block.rows
        .map(
          (row) =>
            `<tr>${row
              .map((cell) => `<td dir="auto">${renderInlinesHtml(cell, options)}</td>`)
              .join('')}</tr>`
        )
        .join('');
      return `<div class="cm-table-wrap"><table class="cm-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
    }
    case 'image': {
      const resolved = options.imageAssets?.[block.src];
      const captionHtml = block.alt
        ? `<figcaption class="cm-image-caption" dir="auto">${escapeHtml(block.alt)}</figcaption>`
        : '';

      if (options.mode === 'anki') {
        const fileName = resolved?.fileName || sanitizeImageFilenameForAnki(block.src);
        return `<figure class="cm-image-figure"><img class="cm-image" src="${escapeHtml(
          fileName
        )}" alt="${escapeHtml(block.alt)}" />${captionHtml}</figure>`;
      }

      if (resolved?.dataUri) {
        return `<figure class="cm-image-figure"><img class="cm-image" src="${escapeHtml(
          resolved.dataUri
        )}" alt="${escapeHtml(block.alt)}" />${captionHtml}</figure>`;
      }

      const isHttp = /^https?:\/\//i.test(block.src);
      if (isHttp) {
        return `<figure class="cm-image-figure"><img class="cm-image" src="${escapeHtml(
          block.src
        )}" alt="${escapeHtml(block.alt)}" />${captionHtml}</figure>`;
      }

      return `<div class="cm-image-missing" dir="auto"><span>Image not loaded: <code>${escapeHtml(
        block.src
      )}</code>${block.alt ? ` (${escapeHtml(block.alt)})` : ''}</span></div>`;
    }
    case 'divider':
      return '<hr class="cm-divider" />';
    default:
      return '';
  }
}

function renderV2HtmlBlock(content: CardMarkHtmlContent, seedSuffix: string = ''): string {
  const safeHtml = sanitizeCardMarkHtml(content.html || '');
  const scopeClass = computeCssScopeId(`${content.html || ''}\n/*css*/\n${content.css || ''}${seedSuffix}`);
  const scopedCss = scopeCardMarkCss(content.css, `.${scopeClass}`);
  const styleTag = scopedCss ? `<style>${scopedCss}</style>\n` : '';
  return `<div class="cm-v2-html-block ${scopeClass}">${styleTag}${safeHtml}</div>`;
}

function renderV2SvgBlock(content: CardMarkSvgContent): string {
  const safeSvg = sanitizeCardMarkSvg(content.content || '');
  return `<div class="cm-v2-svg-block">${safeSvg}</div>`;
}

export function renderCardMarkHtml(
  docOrSource: CardMarkDocument | CardMarkValue,
  options: RenderCardMarkOptions
): string {
  const isDoc =
    docOrSource !== null &&
    typeof docOrSource === 'object' &&
    'blocks' in docOrSource &&
    'kind' in docOrSource;
  const doc: CardMarkDocument = isDoc
    ? (docOrSource as CardMarkDocument)
    : parseCardMarkDocument(docOrSource as CardMarkValue);

  let innerHtml = '';

  if (doc.kind === 'html' && doc.v2Content?.type === 'html') {
    innerHtml = renderV2HtmlBlock(doc.v2Content, '_root');
  } else if (doc.kind === 'svg' && doc.v2Content?.type === 'svg') {
    innerHtml = renderV2SvgBlock(doc.v2Content);
  } else if (doc.kind === 'mixed' && doc.v2Content?.type === 'mixed') {
    const parts: string[] = [];
    doc.v2Content.blocks.forEach((blk, idx) => {
      if (blk.type === 'markdown') {
        const subDoc = doc.v2MixedBlockDocs?.[idx] || parseCardMarkDocument(blk.content);
        const subHtml = subDoc.blocks.map((b) => renderBlockHtml(b, options)).join('\n');
        if (subHtml) {
          parts.push(`<div class="cm-v2-md-block">${subHtml}</div>`);
        }
      } else if (blk.type === 'html') {
        parts.push(renderV2HtmlBlock(blk, `_blk_${idx}`));
      } else if (blk.type === 'svg') {
        parts.push(renderV2SvgBlock(blk));
      }
    });
    innerHtml = parts.join('\n');
  } else {
    innerHtml = doc.blocks.map((b) => renderBlockHtml(b, options)).join('\n');
  }

  let blanksControlsHtml = '';
  if (doc.blanks.length > 0 && options.interactiveBlanks !== false) {
    blanksControlsHtml = `
<div class="cm-blank-controls">
  <div class="cm-blank-actions">
    <button type="button" class="cm-blank-check-btn">Check Answer</button>
    <button type="button" class="cm-blank-reveal-btn">Reveal</button>
  </div>
  <div class="cm-blank-result"></div>
</div>`;
  }

  return `<div class="cm-side-content${doc.kind !== 'legacy' ? ' cm-v2-side' : ''}">\n${innerHtml}${blanksControlsHtml}\n</div>`;
}
