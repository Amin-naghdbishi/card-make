import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CardData,
  CustomBlockRuntimeValue,
  CustomNoteTypeTheme,
  DesignerBlock,
} from '../types';
import { DESIGNER_FONTS, makeQuestionPromptFromAnswer } from '../utils/customNoteTypeThemes';
import { renderMarkdown } from '../utils/markdown';
import { Check, Scissors, Search } from 'lucide-react';

interface CustomMinimalBlocksEditorProps {
  theme: CustomNoteTypeTheme;
  cardData: CardData | null;
  activeSide: 'front' | 'back';
  emptyWordPlaceholder?: string;
  onCardChange?: (updated: CardData) => void;
  onFocusField?: (info: { element: HTMLElement; fieldName: string; blockId?: string }) => void;
  onOpenImageSearch?: () => void;
  onRemoveImage?: () => void;
}

const BlockEditable: React.FC<{
  value: string;
  onChange: (val: string) => void;
  onFocus?: (el: HTMLElement) => void;
  onSelectionCheck?: (el: HTMLElement) => void;
  fieldName: string;
  blockId?: string;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  dir?: 'auto' | 'ltr' | 'rtl';
  tagName?: 'div' | 'h1' | 'p';
  plainTextOnly?: boolean;
}> = ({
  value,
  onChange,
  onFocus,
  onSelectionCheck,
  fieldName,
  blockId,
  placeholder = '',
  className = '',
  style = {},
  dir = 'auto',
  tagName = 'div',
  plainTextOnly = false,
}) => {
  const elRef = useRef<HTMLElement>(null);
  const composingRef = useRef(false);

  useEffect(() => {
    if (!elRef.current) return;
    if (document.activeElement !== elRef.current) {
      if (plainTextOnly) {
        if (elRef.current.textContent !== value) {
          elRef.current.textContent = value;
        }
      } else if (elRef.current.innerHTML !== value) {
        elRef.current.innerHTML = value;
      }
    }
  }, [value, plainTextOnly]);

  const handleInput = () => {
    if (!elRef.current || composingRef.current) return;
    const raw = (elRef.current.innerText || '').replace(/[\u200B-\u200D\uFEFF\n\r]/g, '').trim();
    const hasMedia = Boolean(elRef.current.querySelector('img, svg'));
    if (!raw && !hasMedia) {
      onChange('');
      return;
    }
    onChange(plainTextOnly ? (elRef.current.textContent || '') : elRef.current.innerHTML);
  };

  const Tag = tagName as any;

  return (
    <Tag
      ref={elRef}
      contentEditable
      suppressContentEditableWarning
      dir={dir}
      data-field-name={fieldName}
      data-block-id={blockId}
      data-placeholder={placeholder}
      onInput={handleInput}
      onBlur={handleInput}
      onMouseUp={() => {
        if (elRef.current && onSelectionCheck) onSelectionCheck(elRef.current);
      }}
      onKeyUp={() => {
        if (elRef.current && onSelectionCheck) onSelectionCheck(elRef.current);
      }}
      onCompositionStart={() => {
        composingRef.current = true;
      }}
      onCompositionEnd={() => {
        composingRef.current = false;
        handleInput();
      }}
      onFocus={(e: React.FocusEvent<HTMLElement>) => {
        if (onFocus) onFocus(e.currentTarget);
      }}
      className={`theme-editable-field ${className}`}
      style={{
        outline: 'none',
        minHeight: '1.2em',
        wordBreak: 'break-word',
        overflowWrap: 'break-word',
        cursor: 'text',
        ...style,
      }}
    />
  );
};

export const CustomMinimalBlocksEditor: React.FC<CustomMinimalBlocksEditorProps> = ({
  theme,
  cardData,
  activeSide,
  emptyWordPlaceholder = 'Word',
  onCardChange,
  onFocusField,
  onOpenImageSearch,
  onRemoveImage,
}) => {
  const isLight = theme.baseTheme === 'minimal-light';
  const blocks = useMemo(
    () =>
      (activeSide === 'front' ? theme.frontBlocks : theme.backBlocks)
        .slice()
        .sort((a, b) => a.order - b.order),
    [activeSide, theme.frontBlocks, theme.backBlocks]
  );

  const [qInputs, setQInputs] = useState<Record<string, string>>({});
  const [qResults, setQResults] = useState<
    Record<string, { status: 'correct' | 'incorrect' | 'empty'; message: string }>
  >({});
  const [qSelection, setQSelection] = useState<Record<string, string>>({});

  const updateRuntimeBlock = (
    blockId: string,
    patch: Partial<CustomBlockRuntimeValue>,
    extraCardPatch?: Partial<CardData>
  ) => {
    if (!cardData || !onCardChange) return;
    const prevMap = cardData.customThemeBlockValues || {};
    const nextMap: Record<string, CustomBlockRuntimeValue> = {
      ...prevMap,
      [blockId]: {
        ...(prevMap[blockId] || {}),
        ...patch,
      },
    };
    onCardChange({
      ...cardData,
      customThemeId: theme.id,
      customThemeBlockValues: nextMap,
      ...(extraCardPatch || {}),
    });
  };

  const rows = useMemo(() => {
    const groups: DesignerBlock[][] = [];
    for (const blk of blocks) {
      if (blk.rowGroup && groups.length > 0 && groups[groups.length - 1][0].rowGroup === blk.rowGroup) {
        groups[groups.length - 1].push(blk);
      } else {
        groups.push([blk]);
      }
    }
    return groups;
  }, [blocks]);

  const renderBlock = (blk: DesignerBlock) => {
    const st = blk.style || {};
    const rv = cardData?.customThemeBlockValues?.[blk.id] || {};
    const textStyle: React.CSSProperties = {
      fontFamily: st.fontFamily || DESIGNER_FONTS[0].value,
      fontSize: st.fontSize ? `${st.fontSize}px` : undefined,
      color: st.textColor || (isLight ? '#0F172A' : '#F4F4F5'),
      backgroundColor: st.highlightColor || undefined,
      fontWeight: st.bold ? 700 : undefined,
      fontStyle: st.italic ? 'italic' : undefined,
      textDecoration: st.underline ? 'underline' : undefined,
      textAlign: st.textAlign || undefined,
      direction: st.dir && st.dir !== 'auto' ? st.dir : undefined,
    };

    if (blk.type === 'word') {
      const wordVal = rv.wordText ?? cardData?.word ?? blk.wordText ?? '';
      const phoneticVal = rv.phoneticText ?? cardData?.phonetic ?? blk.phoneticText ?? '';
      return (
        <div
          className="designer-word-block"
          style={{
            padding: `${st.padding ?? 4}px`,
            textAlign: st.textAlign || (blk.side === 'front' ? 'center' : 'left'),
          }}
        >
          <BlockEditable
            value={wordVal}
            onChange={(val) => {
              if (!cardData || !onCardChange) return;
              updateRuntimeBlock(blk.id, { wordText: val }, { word: val });
            }}
            onFocus={(el) => onFocusField?.({ element: el, fieldName: 'word' })}
            fieldName="word"
            placeholder={emptyWordPlaceholder}
            tagName="h1"
            dir={st.dir || 'auto'}
            className="minimal-word"
            style={{
              ...textStyle,
              fontSize: `${st.fontSize || 34}px`,
              fontWeight: st.bold === false ? 400 : 800,
              margin: 0,
              lineHeight: 1.2,
            }}
          />
          {blk.showPhonetic !== false && (
            <BlockEditable
              value={phoneticVal}
              onChange={(val) => {
                if (!cardData || !onCardChange) return;
                updateRuntimeBlock(blk.id, { phoneticText: val }, { phonetic: val });
              }}
              onFocus={(el) => onFocusField?.({ element: el, fieldName: 'phonetic' })}
              fieldName="phonetic"
              placeholder="/IPA/"
              plainTextOnly={true}
              tagName="div"
              className="minimal-phonetic"
              style={{
                fontFamily: "'Charis SIL', 'Doulos SIL', Georgia, serif",
                fontSize: `${blk.phoneticFontSize || 18}px`,
                color: blk.phoneticColor || (isLight ? '#64748B' : '#9CA3AF'),
                marginTop: '4px',
              }}
            />
          )}
        </div>
      );
    }

    if (blk.type === 'image') {
      const rawImg = rv.imageBase64 || cardData?.imageBase64 || blk.imageBase64;
      const src = rawImg
        ? rawImg.startsWith('data:')
          ? rawImg
          : `data:${rawImg.startsWith('iVBORw0KGgo') ? 'image/png' : 'image/jpeg'};base64,${rawImg}`
        : '';
      const frameStyle: React.CSSProperties = {
        border: `${st.borderWidth ?? 1.5}px solid ${
          st.borderColor || (isLight ? '#CBD5E1' : '#3F3F45')
        }`,
        borderRadius: `${st.borderRadius ?? 14}px`,
        backgroundColor: st.backgroundColor || (isLight ? '#F8FAFC' : '#232326'),
        padding: `${st.padding ?? 6}px`,
        height: `${blk.minHeight || 128}px`,
      };

      if (src) {
        return (
          <div className="minimal-image-frame relative group" style={frameStyle}>
            <img
              src={src}
              alt={cardData?.word || theme.name}
              className="card-illustration"
              style={{ objectFit: blk.imageFit || 'cover' }}
            />
            {onRemoveImage && (
              <button
                type="button"
                onClick={onRemoveImage}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center shadow cursor-pointer"
                title="Remove Image"
              >
                ✕
              </button>
            )}
          </div>
        );
      }

      return onOpenImageSearch ? (
        <button
          type="button"
          onClick={onOpenImageSearch}
          style={frameStyle}
          className={`w-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
            isLight
              ? 'text-slate-400 hover:border-blue-500 hover:text-blue-500'
              : 'text-zinc-500 hover:border-blue-400 hover:text-blue-400'
          }`}
        >
          <Search className="w-4 h-4" />
          <span>+ Image</span>
        </button>
      ) : (
        <div style={frameStyle} className="w-full flex items-center justify-center text-[11px] opacity-50">
          Image
        </div>
      );
    }

    if (blk.type === 'question') {
      const sentenceVal =
        rv.questionSentence ??
        rv.questionPrompt ??
        blk.questionSentence ??
        blk.questionPrompt ??
        cardData?.spellingSentence ??
        '';
      const answerVal = rv.correctAnswer ?? blk.correctAnswer ?? cardData?.word ?? '';
      const promptPreview =
        rv.questionPrompt ||
        makeQuestionPromptFromAnswer(sentenceVal, answerVal) ||
        blk.questionPrompt ||
        sentenceVal;

      const qBoxStyle: React.CSSProperties = {
        border: `${st.borderWidth ?? 1.5}px solid ${
          st.borderColor || (isLight ? '#CBD5E1' : '#3F3F45')
        }`,
        borderRadius: `${st.borderRadius ?? 14}px`,
        backgroundColor: st.backgroundColor && st.backgroundColor !== 'transparent' ? st.backgroundColor : 'transparent',
        padding: `${st.padding ?? 16}px`,
        minHeight: blk.minHeight ? `${blk.minHeight}px` : undefined,
      };

      const checkAnswer = () => {
        const typed = (qInputs[blk.id] || '').trim();
        const target = String(answerVal || '').replace(/<[^>]+>/g, '').trim();
        if (!typed) {
          setQResults((prev) => ({
            ...prev,
            [blk.id]: { status: 'empty', message: 'Please type an answer first.' },
          }));
          return;
        }
        if (!target) {
          setQResults((prev) => ({
            ...prev,
            [blk.id]: { status: 'empty', message: 'Set a target answer first.' },
          }));
          return;
        }
        if (typed.toLowerCase() === target.toLowerCase()) {
          setQResults((prev) => ({
            ...prev,
            [blk.id]: { status: 'correct', message: `✓ Correct: ${target}` },
          }));
        } else {
          setQResults((prev) => ({
            ...prev,
            [blk.id]: { status: 'incorrect', message: `✕ Target: ${target}` },
          }));
        }
      };

      const selText = qSelection[blk.id];
      const res = qResults[blk.id];

      return (
        <div className="flex flex-col items-center gap-3" style={qBoxStyle}>
          <div className="w-full space-y-1.5">
            <BlockEditable
              value={sentenceVal}
              onChange={(val) =>
                updateRuntimeBlock(blk.id, {
                  questionSentence: val,
                  questionPrompt: makeQuestionPromptFromAnswer(val, answerVal),
                })
              }
              onFocus={(el) => onFocusField?.({ element: el, fieldName: 'customThemeQuestion', blockId: blk.id })}
              onSelectionCheck={(el) => {
                const sel = window.getSelection();
                const t = sel ? sel.toString().trim() : '';
                if (t && sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
                  setQSelection((prev) => ({ ...prev, [blk.id]: t }));
                } else {
                  setQSelection((prev) => {
                    if (!prev[blk.id]) return prev;
                    const c = { ...prev };
                    delete c[blk.id];
                    return c;
                  });
                }
              }}
              fieldName="customThemeQuestion"
              blockId={blk.id}
              placeholder="Question sentence..."
              plainTextOnly={true}
              dir={st.dir || 'auto'}
              style={{
                ...textStyle,
                fontSize: `${st.fontSize || 18}px`,
                lineHeight: 1.45,
                textAlign: st.textAlign || 'center',
              }}
            />

            {selText && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    updateRuntimeBlock(blk.id, {
                      questionSentence: sentenceVal,
                      questionPrompt: makeQuestionPromptFromAnswer(sentenceVal, selText),
                      correctAnswer: selText,
                    });
                    setQSelection((prev) => {
                      const c = { ...prev };
                      delete c[blk.id];
                      return c;
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-600 text-white text-[11px] font-semibold rounded-full cursor-pointer"
                >
                  <Scissors className="w-3 h-3" />
                  <span>Make "{selText}" Blank</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] opacity-80">
              {promptPreview && promptPreview.includes('______') && (
                <span className="px-2 py-0.5 border border-zinc-300 dark:border-zinc-700 rounded">
                  {promptPreview}
                </span>
              )}
              <label className="inline-flex items-center gap-1">
                <span>Answer:</span>
                <input
                  type="text"
                  value={answerVal}
                  onChange={(e) =>
                    updateRuntimeBlock(blk.id, {
                      correctAnswer: e.target.value,
                      questionPrompt: makeQuestionPromptFromAnswer(sentenceVal, e.target.value),
                    })
                  }
                  placeholder="Correct answer..."
                  className={`px-2 py-0.5 text-[11px] border outline-none w-32 ${
                    isLight
                      ? 'bg-slate-50 border-slate-300 text-slate-900'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-100'
                  }`}
                />
              </label>
            </div>
          </div>

          <div className="minimal-spelling-area spelling-interactive-area w-full max-w-[380px]">
            <input
              type="text"
              value={qInputs[blk.id] || ''}
              onChange={(e) => {
                setQInputs((prev) => ({ ...prev, [blk.id]: e.target.value }));
                setQResults((prev) => {
                  if (!prev[blk.id]) return prev;
                  const c = { ...prev };
                  delete c[blk.id];
                  return c;
                });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  checkAnswer();
                }
              }}
              placeholder={blk.inputPlaceholder || 'Type answer here...'}
              className="spelling-input minimal-input minimal-pill-input"
            />
            <button
              type="button"
              onClick={checkAnswer}
              className="spelling-check-btn minimal-btn minimal-pill-btn cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.75]" />
              <span>{blk.checkButtonText || 'Check'}</span>
            </button>
          </div>

          {res && (
            <div
              className={`spelling-result ${
                res.status === 'correct'
                  ? 'is-correct'
                  : res.status === 'incorrect'
                  ? 'is-incorrect'
                  : 'is-empty'
              }`}
            >
              {res.message}
            </div>
          )}
        </div>
      );
    }

    // Normal block
    let normalVal = rv.htmlContent;
    if (normalVal === undefined && blk.fieldBinding && blk.fieldBinding !== 'none' && cardData) {
      const bound = (cardData as any)[blk.fieldBinding];
      if (typeof bound === 'string' && bound.trim()) {
        normalVal = renderMarkdown(bound.trim());
      }
    }
    if (normalVal === undefined) {
      normalVal = blk.htmlContent || '';
    }

    const normalBoxStyle: React.CSSProperties = {
      border: `${st.borderWidth ?? 1.5}px solid ${
        st.borderColor || (isLight ? '#CBD5E1' : '#3F3F45')
      }`,
      borderRadius: `${st.borderRadius ?? 10}px`,
      backgroundColor: st.backgroundColor || (isLight ? '#FFFFFF' : '#26262A'),
      padding: `${st.padding ?? 12}px`,
      minHeight: blk.minHeight ? `${blk.minHeight}px` : '56px',
      height: 'auto',
    };

    return (
      <div style={normalBoxStyle}>
        <BlockEditable
          value={normalVal}
          onChange={(val) => {
            const extra: Partial<CardData> | undefined =
              blk.fieldBinding && blk.fieldBinding !== 'none'
                ? { [blk.fieldBinding]: val }
                : undefined;
            updateRuntimeBlock(blk.id, { htmlContent: val }, extra);
          }}
          onFocus={(el) =>
            onFocusField?.({
              element: el,
              fieldName: 'customThemeNormal',
              blockId: blk.id,
            })
          }
          fieldName="customThemeNormal"
          blockId={blk.id}
          placeholder={blk.placeholder || 'Write text...'}
          dir={st.dir || 'auto'}
          style={{
            ...textStyle,
            fontSize: `${st.fontSize || 15}px`,
            lineHeight: 1.6,
          }}
        />
      </div>
    );
  };

  return (
    <div className="minimal-card-wrapper theme-minimal designer-card-wrapper">
      <div className={`minimal-card ${activeSide === 'front' ? 'minimal-front-card' : 'minimal-back-card'} designer-card`}>
        {blocks.length === 0 ? (
          <div className="py-10 text-center text-xs opacity-50">
            No blocks designed on {activeSide} side of "{theme.name}".
          </div>
        ) : (
          <div className="designer-blocks-flow w-full">
            {rows.map((row, idx) => (
              <div
                key={`${row[0].id}_${idx}`}
                className={
                  row.length > 1
                    ? 'flex flex-wrap items-center justify-between gap-4 w-full'
                    : 'w-full'
                }
              >
                {row.map((blk) => (
                  <div
                    key={blk.id}
                    style={{
                      width: blk.width || '100%',
                      maxWidth: '100%',
                      marginTop: `${blk.marginTop ?? 0}px`,
                      marginBottom: `${blk.marginBottom ?? 10}px`,
                      marginLeft: blk.offsetX ? `${blk.offsetX}px` : undefined,
                    }}
                  >
                    {renderBlock(blk)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
