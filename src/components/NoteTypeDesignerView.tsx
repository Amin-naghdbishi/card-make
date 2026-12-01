import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  CustomNoteTypeTheme,
  DesignerBaseTheme,
  DesignerBlock,
  DesignerBlockStyle,
  DesignerBlockType,
  DesignerFieldBinding,
} from '../types';
import {
  createDesignerBlock,
  createEmptyCustomTheme,
  DESIGNER_FONTS,
  makeQuestionPromptFromAnswer,
} from '../utils/customNoteTypeThemes';
import { useCustomNoteTypes } from '../context/CustomNoteTypeContext';
import { useAppTheme } from '../context/ThemeContext';
import { syncCustomNoteTypeToAnki } from '../services/api';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  CheckCircle2,
  Copy,
  FilePlus,
  GripVertical,
  Highlighter,
  Image as ImageIcon,
  Italic,
  LayoutTemplate,
  Link as LinkIcon,
  Minus,
  Moon,
  Plus,
  Save,
  Scissors,
  Sun,
  Trash2,
  Type,
  Underline,
  Upload,
  X,
} from 'lucide-react';

interface NoteTypeDesignerViewProps {
  settings: AppSettings;
  onActivateCustomTheme?: (theme: CustomNoteTypeTheme) => void;
}

const BLOCK_CATALOG: Array<{
  type: DesignerBlockType;
  label: string;
  desc: string;
}> = [
  { type: 'word', label: 'Word', desc: 'Main word with phonetic below' },
  { type: 'image', label: 'Image', desc: 'Upload, link & store image' },
  { type: 'normal', label: 'Normal', desc: 'Bordered auto-growing rich text' },
  { type: 'question', label: 'Question', desc: 'Blank sentence + Check button' },
];

interface DragState {
  source: 'palette' | 'canvas';
  blockType: DesignerBlockType;
  blockId?: string;
  blockSnapshot?: DesignerBlock;
  pointerX: number;
  pointerY: number;
  startX: number;
  startY: number;
  active: boolean;
}

interface DropTarget {
  index: number;
  rowTargetBlockId?: string;
  rowPosition?: 'left' | 'right';
}

/**
 * Selection-preserving Color Picker Square for Top Toolbar
 */
const DesignerColorSquare: React.FC<{
  label: string;
  value: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  onChange: (color: string) => void;
}> = ({ label, value, icon, disabled, onChange }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <button
      type="button"
      disabled={disabled}
      title={`${label}: ${value}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.preventDefault();
        if (!disabled && inputRef.current) {
          inputRef.current.click();
        }
      }}
      className={`inline-flex items-center gap-1.5 px-2 py-1 border text-xs transition-colors rounded-none ${
        disabled
          ? 'opacity-40 cursor-not-allowed border-zinc-300 dark:border-zinc-700'
          : 'cursor-pointer border-zinc-300 dark:border-zinc-700 hover:border-blue-500 bg-white dark:bg-zinc-900'
      }`}
    >
      {icon}
      <span
        className="w-3.5 h-3.5 border border-zinc-400 dark:border-zinc-500 inline-block shrink-0"
        style={{ backgroundColor: value }}
      />
      <input
        ref={inputRef}
        type="color"
        value={value.startsWith('#') && value.length === 7 ? value : '#0F172A'}
        onInput={(e) => onChange(e.currentTarget.value)}
        onChange={(e) => onChange(e.currentTarget.value)}
        className="sr-only pointer-events-none"
        tabIndex={-1}
      />
    </button>
  );
};

/**
 * Uncontrolled-while-focused ContentEditable block editor
 */
const DesignerEditable: React.FC<{
  value: string;
  onChange: (html: string) => void;
  onFocusEl?: (el: HTMLElement) => void;
  onSelectionCheck?: (el: HTMLElement) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  dir?: 'auto' | 'ltr' | 'rtl';
  tagName?: 'div' | 'h1' | 'p' | 'span';
  plainTextOnly?: boolean;
}> = ({
  value,
  onChange,
  onFocusEl,
  onSelectionCheck,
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

  const emitChange = () => {
    if (!elRef.current || composingRef.current) return;
    const rawText = (elRef.current.innerText || '').replace(/[\u200B-\u200D\uFEFF\n\r]/g, '').trim();
    const hasMedia = Boolean(elRef.current.querySelector('img, svg'));
    if (!rawText && !hasMedia) {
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
      data-placeholder={placeholder}
      onInput={emitChange}
      onBlur={() => {
        emitChange();
      }}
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
        emitChange();
      }}
      onFocus={(e: React.FocusEvent<HTMLElement>) => {
        if (onFocusEl) onFocusEl(e.currentTarget);
      }}
      className={`designer-editable outline-none ${className}`}
      style={{
        minHeight: '1.25em',
        wordBreak: 'break-word',
        overflowWrap: 'break-word',
        cursor: 'text',
        ...style,
      }}
    />
  );
};

export const NoteTypeDesignerView: React.FC<NoteTypeDesignerViewProps> = ({
  settings,
  onActivateCustomTheme,
}) => {
  const { isDark } = useAppTheme();
  const {
    customThemes,
    saveCustomTheme,
    deleteCustomTheme,
  } = useCustomNoteTypes();

  const [draftTheme, setDraftTheme] = useState<CustomNoteTypeTheme>(() =>
    createEmptyCustomTheme('New Minimal Theme', 'minimal-light')
  );
  const [selectedSavedId, setSelectedSavedId] = useState<string>('');
  const [activeSide, setActiveSide] = useState<'front' | 'back'>('back');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Rename inline modal / input
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  // Image URL input popover
  const [imageUrlModalBlockId, setImageUrlModalBlockId] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const imageUploadTargetBlockIdRef = useRef<string | null>(null);

  // Question block interactive test state in Designer
  const [questionTestInputs, setQuestionTestInputs] = useState<Record<string, string>>({});
  const [questionTestResults, setQuestionTestResults] = useState<
    Record<string, { status: 'correct' | 'incorrect' | 'empty'; message: string }>
  >({});
  const [questionSelectionMap, setQuestionSelectionMap] = useState<
    Record<string, { selectedText: string }>
  >({});

  // Rich-text selection tracking for top formatting toolbar
  const activeEditableRef = useRef<{
    el: HTMLElement;
    blockId: string;
    field: 'normal' | 'word' | 'phonetic' | 'question';
  } | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [hasActiveTextSelection, setHasActiveTextSelection] = useState(false);

  // Drag & Drop + Resize state
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const blockElsRef = useRef<Record<string, HTMLDivElement | null>>({});

  // Resize tracking
  const resizeRef = useRef<{
    blockId: string;
    edge: 'right' | 'bottom';
    startX: number;
    startY: number;
    startWidthPx: number;
    startHeightPx: number;
    canvasWidthPx: number;
  } | null>(null);

  // Load first saved theme on mount if available and draft is still untouched empty
  const didAutoLoadRef = useRef(false);
  useEffect(() => {
    if (didAutoLoadRef.current) return;
    if (customThemes.length > 0) {
      didAutoLoadRef.current = true;
      const target =
        (settings.activeCustomThemeId &&
          customThemes.find((t) => t.id === settings.activeCustomThemeId)) ||
        customThemes[0];
      setDraftTheme(JSON.parse(JSON.stringify(target)));
      setSelectedSavedId(target.id);
    }
  }, [customThemes, settings.activeCustomThemeId]);

  const currentBlocks = useMemo(
    () =>
      (activeSide === 'front' ? draftTheme.frontBlocks : draftTheme.backBlocks)
        .slice()
        .sort((a, b) => a.order - b.order),
    [activeSide, draftTheme.frontBlocks, draftTheme.backBlocks]
  );

  const selectedBlock = useMemo(
    () => currentBlocks.find((b) => b.id === selectedBlockId) || null,
    [currentBlocks, selectedBlockId]
  );

  const isCanvasLight = draftTheme.baseTheme === 'minimal-light';

  const showStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3200);
  }, []);

  // Track text selection inside Designer editables
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) {
        setHasActiveTextSelection(false);
        return;
      }
      const range = sel.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const el = (
        container.nodeType === Node.ELEMENT_NODE
          ? (container as HTMLElement)
          : container.parentElement
      )?.closest('.designer-editable') as HTMLElement | null;

      if (el && canvasRef.current?.contains(el)) {
        savedRangeRef.current = range.cloneRange();
        setHasActiveTextSelection(!range.collapsed);
      } else {
        setHasActiveTextSelection(false);
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const updateCurrentSideBlocks = useCallback(
    (updater: (blocks: DesignerBlock[]) => DesignerBlock[]) => {
      setDraftTheme((prev) => {
        const list = activeSide === 'front' ? prev.frontBlocks : prev.backBlocks;
        const nextList = updater(list).map((b, idx) => ({ ...b, order: idx }));
        return {
          ...prev,
          [activeSide === 'front' ? 'frontBlocks' : 'backBlocks']: nextList,
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [activeSide]
  );

  const updateBlockById = useCallback(
    (blockId: string, updater: (blk: DesignerBlock) => DesignerBlock) => {
      updateCurrentSideBlocks((blocks) =>
        blocks.map((b) => (b.id === blockId ? updater(b) : b))
      );
    },
    [updateCurrentSideBlocks]
  );

  const updateSelectedBlockStyle = useCallback(
    (stylePatch: Partial<DesignerBlockStyle>) => {
      if (!selectedBlockId) return;
      updateBlockById(selectedBlockId, (blk) => ({
        ...blk,
        style: {
          ...blk.style,
          ...stylePatch,
        },
      }));
    },
    [selectedBlockId, updateBlockById]
  );

  // Add block to current side
  const addBlock = useCallback(
    (type: DesignerBlockType, insertAtIndex?: number, rowTargetBlockId?: string, rowPosition?: 'left' | 'right') => {
      const newBlock = createDesignerBlock(
        type,
        activeSide,
        draftTheme.baseTheme,
        currentBlocks.length
      );

      updateCurrentSideBlocks((blocks) => {
        const sorted = [...blocks].sort((a, b) => a.order - b.order);

        if (rowTargetBlockId && rowPosition) {
          const targetIdx = sorted.findIndex((b) => b.id === rowTargetBlockId);
          if (targetIdx !== -1) {
            const targetBlk = sorted[targetIdx];
            const groupId = targetBlk.rowGroup || `row_${Date.now().toString(36)}`;
            const updatedTarget: DesignerBlock = {
              ...targetBlk,
              rowGroup: groupId,
              width:
                targetBlk.type === 'image'
                  ? targetBlk.width || '128px'
                  : targetBlk.width === '100%' || !targetBlk.width
                  ? 'calc(100% - 148px)'
                  : targetBlk.width,
            };
            const pairedBlock: DesignerBlock = {
              ...newBlock,
              rowGroup: groupId,
              width:
                newBlock.type === 'image'
                  ? '128px'
                  : updatedTarget.type === 'image'
                  ? 'calc(100% - 148px)'
                  : '48%',
            };
            const next = [...sorted];
            next[targetIdx] = updatedTarget;
            if (rowPosition === 'left') {
              next.splice(targetIdx, 0, pairedBlock);
            } else {
              next.splice(targetIdx + 1, 0, pairedBlock);
            }
            return next;
          }
        }

        const idx =
          typeof insertAtIndex === 'number'
            ? Math.max(0, Math.min(sorted.length, insertAtIndex))
            : sorted.length;
        const next = [...sorted];
        next.splice(idx, 0, newBlock);
        return next;
      });

      setSelectedBlockId(newBlock.id);
    },
    [activeSide, currentBlocks.length, draftTheme.baseTheme, updateCurrentSideBlocks]
  );

  const deleteBlock = useCallback(
    (blockId: string) => {
      updateCurrentSideBlocks((blocks) => blocks.filter((b) => b.id !== blockId));
      if (selectedBlockId === blockId) {
        setSelectedBlockId(null);
      }
    },
    [selectedBlockId, updateCurrentSideBlocks]
  );

  // Move/Reorder existing block on canvas
  const moveBlock = useCallback(
    (blockId: string, target: DropTarget) => {
      updateCurrentSideBlocks((blocks) => {
        const sorted = [...blocks].sort((a, b) => a.order - b.order);
        const fromIdx = sorted.findIndex((b) => b.id === blockId);
        if (fromIdx === -1) return sorted;

        const moving = { ...sorted[fromIdx] };
        const without = sorted.filter((b) => b.id !== blockId);

        if (target.rowTargetBlockId && target.rowPosition && target.rowTargetBlockId !== blockId) {
          const tIdx = without.findIndex((b) => b.id === target.rowTargetBlockId);
          if (tIdx !== -1) {
            const targetBlk = without[tIdx];
            const groupId = targetBlk.rowGroup || `row_${Date.now().toString(36)}`;
            without[tIdx] = {
              ...targetBlk,
              rowGroup: groupId,
              width:
                targetBlk.type === 'image'
                  ? targetBlk.width || '128px'
                  : targetBlk.width === '100%' || !targetBlk.width
                  ? 'calc(100% - 148px)'
                  : targetBlk.width,
            };
            moving.rowGroup = groupId;
            if (moving.type === 'image') {
              moving.width = moving.width && moving.width !== '100%' ? moving.width : '128px';
            } else if (without[tIdx].type === 'image') {
              moving.width = 'calc(100% - 148px)';
            } else {
              moving.width = '48%';
            }
            const insertAt = target.rowPosition === 'left' ? tIdx : tIdx + 1;
            without.splice(insertAt, 0, moving);
            return without;
          }
        }

        // Dropping into normal vertical slot clears rowGroup
        moving.rowGroup = undefined;
        if (moving.type !== 'image' && (moving.width === '48%' || moving.width === 'calc(100% - 148px)')) {
          moving.width = '100%';
        }
        let insertIdx = target.index;
        if (fromIdx < target.index) insertIdx = Math.max(0, insertIdx - 1);
        insertIdx = Math.max(0, Math.min(without.length, insertIdx));
        without.splice(insertIdx, 0, moving);
        return without;
      });
    },
    [updateCurrentSideBlocks]
  );

  // Pointer-based Drag & Drop handler
  const computeDropTarget = useCallback(
    (clientX: number, clientY: number): DropTarget | null => {
      if (!canvasRef.current) return null;
      const canvasRect = canvasRef.current.getBoundingClientRect();
      if (
        clientX < canvasRect.left - 30 ||
        clientX > canvasRect.right + 30 ||
        clientY < canvasRect.top - 30 ||
        clientY > canvasRect.bottom + 30
      ) {
        return null;
      }

      if (currentBlocks.length === 0) {
        return { index: 0 };
      }

      for (let i = 0; i < currentBlocks.length; i++) {
        const blk = currentBlocks[i];
        const el = blockElsRef.current[blk.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();

        // Check if cursor is vertically within this block
        if (clientY >= rect.top && clientY <= rect.bottom) {
          const relX = clientX - rect.left;
          const edgeThreshold = Math.min(72, rect.width * 0.22);
          if (relX < edgeThreshold) {
            return { index: i, rowTargetBlockId: blk.id, rowPosition: 'left' };
          }
          if (rect.width - relX < edgeThreshold) {
            return { index: i + 1, rowTargetBlockId: blk.id, rowPosition: 'right' };
          }
          const midY = rect.top + rect.height / 2;
          return { index: clientY < midY ? i : i + 1 };
        }

        if (clientY < rect.top) {
          return { index: i };
        }
      }

      return { index: currentBlocks.length };
    },
    [currentBlocks]
  );

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      const isActive = dragState.active || dist > 6;
      setDragState((prev) =>
        prev
          ? {
              ...prev,
              pointerX: e.clientX,
              pointerY: e.clientY,
              active: isActive,
            }
          : null
      );
      if (isActive) {
        setDropTarget(computeDropTarget(e.clientX, e.clientY));
      }
    };

    const handleUp = (e: PointerEvent) => {
      if (dragState.active) {
        const target = computeDropTarget(e.clientX, e.clientY);
        if (target) {
          if (dragState.source === 'palette') {
            addBlock(
              dragState.blockType,
              target.index,
              target.rowTargetBlockId,
              target.rowPosition
            );
          } else if (dragState.source === 'canvas' && dragState.blockId) {
            moveBlock(dragState.blockId, target);
          }
        }
      } else if (dragState.source === 'palette') {
        // Simple click on palette item adds block
        addBlock(dragState.blockType);
      }
      setDragState(null);
      setDropTarget(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragState, computeDropTarget, addBlock, moveBlock]);

  // Block Resize Pointer Listeners
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const r = resizeRef.current;
      if (!r) return;
      if (r.edge === 'right') {
        const nextPx = Math.max(96, Math.min(r.canvasWidthPx, r.startWidthPx + (e.clientX - r.startX)));
        const pct = Math.round((nextPx / r.canvasWidthPx) * 100);
        const widthVal = pct >= 97 ? '100%' : `${Math.round(nextPx)}px`;
        updateBlockById(r.blockId, (blk) => ({ ...blk, width: widthVal }));
      } else if (r.edge === 'bottom') {
        const nextH = Math.max(40, Math.min(500, r.startHeightPx + (e.clientY - r.startY)));
        updateBlockById(r.blockId, (blk) => ({ ...blk, minHeight: Math.round(nextH) }));
      }
    };
    const handleUp = () => {
      resizeRef.current = null;
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [updateBlockById]);

  // Apply formatting from Top Toolbar (to selected text if selection exists, else to whole selected block!)
  const applyToolbarFormat = useCallback(
    (
      action:
        | { type: 'bold' }
        | { type: 'italic' }
        | { type: 'underline' }
        | { type: 'fontFamily'; value: string }
        | { type: 'fontSize'; value: number }
        | { type: 'textColor'; value: string }
        | { type: 'highlight'; value: string }
        | { type: 'textAlign'; value: 'left' | 'center' | 'right' }
        | { type: 'dir'; value: 'auto' | 'ltr' | 'rtl' }
    ) => {
      if (!selectedBlock) return;

      const sel = window.getSelection();
      const range = savedRangeRef.current;
      const activeEd = activeEditableRef.current;
      const hasInlineSelection =
        range &&
        !range.collapsed &&
        activeEd &&
        activeEd.blockId === selectedBlock.id &&
        activeEd.el.contains(range.commonAncestorContainer);

      if (
        hasInlineSelection &&
        sel &&
        (action.type === 'bold' ||
          action.type === 'italic' ||
          action.type === 'underline' ||
          action.type === 'textColor' ||
          action.type === 'highlight' ||
          action.type === 'fontFamily' ||
          action.type === 'fontSize')
      ) {
        try {
          sel.removeAllRanges();
          sel.addRange(range);
          activeEd.el.focus();
        } catch {}

        if (action.type === 'bold') {
          document.execCommand('styleWithCSS', false, 'true');
          document.execCommand('bold', false);
        } else if (action.type === 'italic') {
          document.execCommand('styleWithCSS', false, 'true');
          document.execCommand('italic', false);
        } else if (action.type === 'underline') {
          document.execCommand('styleWithCSS', false, 'true');
          document.execCommand('underline', false);
        } else if (action.type === 'textColor') {
          document.execCommand('styleWithCSS', false, 'true');
          document.execCommand('foreColor', false, action.value);
        } else if (action.type === 'highlight') {
          document.execCommand('styleWithCSS', false, 'true');
          if (!document.execCommand('hiliteColor', false, action.value)) {
            document.execCommand('backColor', false, action.value);
          }
        } else if (action.type === 'fontFamily' || action.type === 'fontSize') {
          const span = document.createElement('span');
          if (action.type === 'fontFamily') span.style.fontFamily = action.value;
          if (action.type === 'fontSize') span.style.fontSize = `${action.value}px`;
          try {
            const contents = range.extractContents();
            span.appendChild(contents);
            range.insertNode(span);
            const nextRange = document.createRange();
            nextRange.selectNodeContents(span);
            sel.removeAllRanges();
            sel.addRange(nextRange);
            savedRangeRef.current = nextRange.cloneRange();
          } catch {}
        }

        if (sel.rangeCount > 0) {
          savedRangeRef.current = sel.getRangeAt(0).cloneRange();
        }

        const updatedHtml = activeEd.el.innerHTML;
        updateBlockById(selectedBlock.id, (blk) => {
          if (activeEd.field === 'normal') return { ...blk, htmlContent: updatedHtml };
          if (activeEd.field === 'word') return { ...blk, wordText: updatedHtml };
          if (activeEd.field === 'phonetic') return { ...blk, phoneticText: activeEd.el.textContent || '' };
          return blk;
        });
        return;
      }

      // Apply to whole block style
      if (action.type === 'bold') {
        updateSelectedBlockStyle({ bold: !selectedBlock.style?.bold });
      } else if (action.type === 'italic') {
        updateSelectedBlockStyle({ italic: !selectedBlock.style?.italic });
      } else if (action.type === 'underline') {
        updateSelectedBlockStyle({ underline: !selectedBlock.style?.underline });
      } else if (action.type === 'fontFamily') {
        updateSelectedBlockStyle({ fontFamily: action.value });
      } else if (action.type === 'fontSize') {
        updateSelectedBlockStyle({ fontSize: action.value });
      } else if (action.type === 'textColor') {
        updateSelectedBlockStyle({ textColor: action.value });
      } else if (action.type === 'highlight') {
        updateSelectedBlockStyle({
          highlightColor:
            selectedBlock.style?.highlightColor === action.value ? undefined : action.value,
        });
      } else if (action.type === 'textAlign') {
        updateSelectedBlockStyle({ textAlign: action.value });
      } else if (action.type === 'dir') {
        updateSelectedBlockStyle({ dir: action.value });
      }
    },
    [selectedBlock, updateBlockById, updateSelectedBlockStyle]
  );

  // Switch Base Note Type (Minimal Light / Minimal Dark)
  const handleSwitchBaseTheme = (nextBase: DesignerBaseTheme) => {
    setDraftTheme((prev) => {
      const wasLight = prev.baseTheme === 'minimal-light';
      const isNextLight = nextBase === 'minimal-light';
      if (wasLight === isNextLight) return prev;

      const adaptBlocks = (blocks: DesignerBlock[]) =>
        blocks.map((b) => {
          const nextStyle = { ...b.style };
          if (
            nextStyle.textColor === '#0F172A' ||
            nextStyle.textColor === '#F4F4F5'
          ) {
            nextStyle.textColor = isNextLight ? '#0F172A' : '#F4F4F5';
          }
          if (
            nextStyle.borderColor === '#CBD5E1' ||
            nextStyle.borderColor === '#3F3F45'
          ) {
            nextStyle.borderColor = isNextLight ? '#CBD5E1' : '#3F3F45';
          }
          if (
            nextStyle.backgroundColor === '#FFFFFF' ||
            nextStyle.backgroundColor === '#26262A' ||
            nextStyle.backgroundColor === '#F8FAFC' ||
            nextStyle.backgroundColor === '#232326'
          ) {
            nextStyle.backgroundColor =
              b.type === 'image'
                ? isNextLight
                  ? '#F8FAFC'
                  : '#232326'
                : isNextLight
                ? '#FFFFFF'
                : '#26262A';
          }
          return { ...b, style: nextStyle };
        });

      return {
        ...prev,
        baseTheme: nextBase,
        frontBlocks: adaptBlocks(prev.frontBlocks),
        backBlocks: adaptBlocks(prev.backBlocks),
      };
    });
  };

  // Theme CRUD Actions
  const handleSaveTheme = async () => {
    const cleanName = draftTheme.name.trim();
    if (!cleanName) {
      showStatus('Please enter a theme name first.');
      return;
    }
    setIsSaving(true);
    try {
      const saved = await saveCustomTheme({
        ...draftTheme,
        name: cleanName,
      });
      setDraftTheme(JSON.parse(JSON.stringify(saved)));
      setSelectedSavedId(saved.id);
      if (settings.anki?.url) {
        syncCustomNoteTypeToAnki(saved.id, settings.anki.url).catch(() => {});
      }
      showStatus(`✓ Saved "${saved.name}"`);
    } catch (err: any) {
      showStatus(`✕ ${err?.message || 'Save failed'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleNewTheme = () => {
    const fresh = createEmptyCustomTheme('New Minimal Theme', draftTheme.baseTheme);
    setDraftTheme(fresh);
    setSelectedSavedId('');
    setSelectedBlockId(null);
    showStatus('Started a new blank theme.');
  };

  const handleDuplicateTheme = async () => {
    const copyName = `${draftTheme.name.trim() || 'Theme'} Copy`;
    const duplicated: CustomNoteTypeTheme = {
      ...JSON.parse(JSON.stringify(draftTheme)),
      id: `theme_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: copyName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setIsSaving(true);
    try {
      const saved = await saveCustomTheme(duplicated);
      setDraftTheme(JSON.parse(JSON.stringify(saved)));
      setSelectedSavedId(saved.id);
      showStatus(`✓ Duplicated as "${saved.name}"`);
    } catch (err: any) {
      showStatus(`✕ ${err?.message || 'Duplicate failed'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmRename = async () => {
    const clean = renameDraft.trim();
    if (!clean) {
      setIsRenaming(false);
      return;
    }
    const updated: CustomNoteTypeTheme = {
      ...draftTheme,
      name: clean,
    };
    setDraftTheme(updated);
    setIsRenaming(false);
    if (selectedSavedId) {
      try {
        const saved = await saveCustomTheme(updated);
        setDraftTheme(JSON.parse(JSON.stringify(saved)));
        showStatus(`✓ Renamed to "${saved.name}"`);
      } catch (err: any) {
        showStatus(`✕ ${err?.message || 'Rename failed'}`);
      }
    }
  };

  const handleDeleteTheme = async () => {
    if (!selectedSavedId) return;
    if (!window.confirm(`Delete theme "${draftTheme.name}"?`)) return;
    try {
      await deleteCustomTheme(selectedSavedId);
      const remaining = customThemes.filter((t) => t.id !== selectedSavedId);
      if (remaining.length > 0) {
        setDraftTheme(JSON.parse(JSON.stringify(remaining[0])));
        setSelectedSavedId(remaining[0].id);
      } else {
        setDraftTheme(createEmptyCustomTheme('New Minimal Theme', draftTheme.baseTheme));
        setSelectedSavedId('');
      }
      setSelectedBlockId(null);
      showStatus('✓ Theme deleted');
    } catch (err: any) {
      showStatus(`✕ ${err?.message || 'Delete failed'}`);
    }
  };

  const handleSelectSavedTheme = (id: string) => {
    if (!id) {
      handleNewTheme();
      return;
    }
    const found = customThemes.find((t) => t.id === id);
    if (found) {
      setDraftTheme(JSON.parse(JSON.stringify(found)));
      setSelectedSavedId(found.id);
      setSelectedBlockId(null);
    }
  };

  // Image Upload Handler
  const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetBlockId = imageUploadTargetBlockIdRef.current;
    e.target.value = '';
    if (!file || !targetBlockId) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        updateBlockById(targetBlockId, (blk) => ({
          ...blk,
          imageBase64: dataUrl,
          imageFileName: file.name,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  // Question Blank Marker & Check Runner
  const handleMarkQuestionBlank = (blockId: string) => {
    const selInfo = questionSelectionMap[blockId];
    const selectedText = selInfo?.selectedText?.trim();
    if (!selectedText) return;

    updateBlockById(blockId, (blk) => {
      const baseSentence = blk.questionSentence || blk.questionPrompt || '';
      const nextPrompt = makeQuestionPromptFromAnswer(baseSentence, selectedText);
      return {
        ...blk,
        questionSentence: baseSentence,
        questionPrompt: nextPrompt,
        correctAnswer: selectedText,
      };
    });
    setQuestionSelectionMap((prev) => {
      const copy = { ...prev };
      delete copy[blockId];
      return copy;
    });
  };

  const handleCheckQuestionTest = (blk: DesignerBlock) => {
    const typed = (questionTestInputs[blk.id] || '').trim();
    const answer = (blk.correctAnswer || '').trim();
    if (!typed) {
      setQuestionTestResults((prev) => ({
        ...prev,
        [blk.id]: { status: 'empty', message: 'Please type an answer first.' },
      }));
      return;
    }
    if (!answer) {
      setQuestionTestResults((prev) => ({
        ...prev,
        [blk.id]: { status: 'empty', message: 'Select part of the sentence as the blank answer first.' },
      }));
      return;
    }
    if (typed.toLowerCase() === answer.toLowerCase()) {
      setQuestionTestResults((prev) => ({
        ...prev,
        [blk.id]: { status: 'correct', message: `✓ Correct: ${answer}` },
      }));
    } else {
      setQuestionTestResults((prev) => ({
        ...prev,
        [blk.id]: {
          status: 'incorrect',
          message: `✕ Your answer: "${typed}" — Correct: "${answer}"`,
        },
      }));
    }
  };

  // Group blocks into render rows for Canvas (preserving rowGroup side-by-side pairs)
  const renderRows = useMemo(() => {
    const groups: Array<{ rowKey: string; blocks: DesignerBlock[] }> = [];
    for (const blk of currentBlocks) {
      if (blk.rowGroup && groups.length > 0) {
        const last = groups[groups.length - 1];
        if (last.blocks[0].rowGroup === blk.rowGroup) {
          last.blocks.push(blk);
          continue;
        }
      }
      groups.push({ rowKey: blk.id, blocks: [blk] });
    }
    return groups;
  }, [currentBlocks]);

  // Render a single block inside the Canvas (or floating WYSIWYG drag preview)
  const renderBlockContent = (blk: DesignerBlock, isDragGhost = false) => {
    const st = blk.style || {};
    const commonTextStyle: React.CSSProperties = {
      fontFamily: st.fontFamily || DESIGNER_FONTS[0].value,
      fontSize: st.fontSize ? `${st.fontSize}px` : undefined,
      color: st.textColor || (isCanvasLight ? '#0F172A' : '#F4F4F5'),
      backgroundColor: st.highlightColor || undefined,
      fontWeight: st.bold ? 700 : undefined,
      fontStyle: st.italic ? 'italic' : undefined,
      textDecoration: st.underline ? 'underline' : undefined,
      textAlign: st.textAlign || undefined,
      direction: st.dir && st.dir !== 'auto' ? st.dir : undefined,
    };

    if (blk.type === 'word') {
      return (
        <div
          className="flex flex-col"
          style={{
            textAlign: st.textAlign || (blk.side === 'front' ? 'center' : 'left'),
            padding: `${st.padding ?? 4}px`,
          }}
        >
          {isDragGhost ? (
            <>
              <div
                style={{
                  ...commonTextStyle,
                  fontSize: `${st.fontSize || 34}px`,
                  fontWeight: st.bold === false ? 400 : 800,
                  lineHeight: 1.2,
                }}
              >
                {blk.wordText ? blk.wordText.replace(/<[^>]+>/g, '') : 'Word'}
              </div>
              {blk.showPhonetic !== false && (
                <div
                  style={{
                    fontFamily: "'Charis SIL', Georgia, serif",
                    fontSize: `${blk.phoneticFontSize || 18}px`,
                    color: blk.phoneticColor || (isCanvasLight ? '#64748B' : '#9CA3AF'),
                    marginTop: '4px',
                  }}
                >
                  {blk.phoneticText || '/ˈwɜːrd/'}
                </div>
              )}
            </>
          ) : (
            <>
              <DesignerEditable
                value={blk.wordText || ''}
                onChange={(val) => updateBlockById(blk.id, (b) => ({ ...b, wordText: val }))}
                onFocusEl={(el) => {
                  activeEditableRef.current = { el, blockId: blk.id, field: 'word' };
                  setSelectedBlockId(blk.id);
                }}
                placeholder="Word"
                tagName="h1"
                dir={st.dir || 'auto'}
                style={{
                  ...commonTextStyle,
                  fontSize: `${st.fontSize || 34}px`,
                  fontWeight: st.bold === false ? 400 : 800,
                  lineHeight: 1.2,
                  margin: 0,
                }}
              />
              {blk.showPhonetic !== false && (
                <DesignerEditable
                  value={blk.phoneticText || ''}
                  onChange={(val) => updateBlockById(blk.id, (b) => ({ ...b, phoneticText: val }))}
                  onFocusEl={(el) => {
                    activeEditableRef.current = { el, blockId: blk.id, field: 'phonetic' };
                    setSelectedBlockId(blk.id);
                  }}
                  placeholder="/phonetic/"
                  plainTextOnly={true}
                  tagName="div"
                  style={{
                    fontFamily: "'Charis SIL', 'Doulos SIL', Georgia, serif",
                    fontSize: `${blk.phoneticFontSize || 18}px`,
                    color: blk.phoneticColor || (isCanvasLight ? '#64748B' : '#9CA3AF'),
                    marginTop: '4px',
                    lineHeight: 1.35,
                  }}
                />
              )}
            </>
          )}
        </div>
      );
    }

    if (blk.type === 'image') {
      const frameStyle: React.CSSProperties = {
        border: `${st.borderWidth ?? 1.5}px solid ${
          st.borderColor || (isCanvasLight ? '#CBD5E1' : '#3F3F45')
        }`,
        borderRadius: `${st.borderRadius ?? 14}px`,
        backgroundColor: st.backgroundColor || (isCanvasLight ? '#F8FAFC' : '#232326'),
        padding: `${st.padding ?? 6}px`,
        height: `${blk.minHeight || 128}px`,
      };

      const imgSrc = blk.imageBase64
        ? blk.imageBase64.startsWith('data:')
          ? blk.imageBase64
          : `data:image/jpeg;base64,${blk.imageBase64}`
        : '';

      return (
        <div
          className="relative flex items-center justify-center overflow-hidden group/img"
          style={frameStyle}
        >
          {imgSrc ? (
            <>
              <img
                src={imgSrc}
                alt={blk.imageFileName || 'Card image'}
                className="w-full h-full rounded-lg pointer-events-none"
                style={{ objectFit: blk.imageFit || 'cover' }}
              />
              {!isDragGhost && (
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      imageUploadTargetBlockIdRef.current = blk.id;
                      imageFileInputRef.current?.click();
                    }}
                    className="p-1.5 bg-white text-zinc-900 rounded text-[11px] font-medium cursor-pointer"
                    title="Replace Image"
                  >
                    <Upload className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateBlockById(blk.id, (b) => ({
                        ...b,
                        imageBase64: undefined,
                        imageFileName: undefined,
                      }));
                    }}
                    className="p-1.5 bg-rose-600 text-white rounded text-[11px] font-medium cursor-pointer"
                    title="Remove Image"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 text-center px-2">
              <ImageIcon
                className={`w-5 h-5 ${isCanvasLight ? 'text-slate-400' : 'text-zinc-500'}`}
              />
              {isDragGhost ? (
                <span className={`text-[11px] ${isCanvasLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                  Image
                </span>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedBlockId(blk.id);
                      imageUploadTargetBlockIdRef.current = blk.id;
                      imageFileInputRef.current?.click();
                    }}
                    className="px-2 py-0.5 text-[10px] font-medium border border-zinc-300 dark:border-zinc-600 hover:border-blue-500 text-zinc-600 dark:text-zinc-300 cursor-pointer bg-white/80 dark:bg-zinc-800"
                  >
                    Upload
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedBlockId(blk.id);
                      setImageUrlModalBlockId(blk.id);
                      setImageUrlInput('');
                    }}
                    className="px-2 py-0.5 text-[10px] font-medium border border-zinc-300 dark:border-zinc-600 hover:border-blue-500 text-zinc-600 dark:text-zinc-300 cursor-pointer bg-white/80 dark:bg-zinc-800"
                  >
                    URL
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    if (blk.type === 'question') {
      const qBoxStyle: React.CSSProperties = {
        border: `${st.borderWidth ?? 1.5}px solid ${
          st.borderColor || (isCanvasLight ? '#CBD5E1' : '#3F3F45')
        }`,
        borderRadius: `${st.borderRadius ?? 14}px`,
        backgroundColor: st.backgroundColor && st.backgroundColor !== 'transparent' ? st.backgroundColor : 'transparent',
        padding: `${st.padding ?? 16}px`,
        minHeight: blk.minHeight ? `${blk.minHeight}px` : undefined,
      };
      const displayPrompt =
        blk.questionPrompt ||
        makeQuestionPromptFromAnswer(blk.questionSentence || '', blk.correctAnswer || '') ||
        blk.questionSentence ||
        '';
      const pendingSelection = questionSelectionMap[blk.id]?.selectedText;
      const testResult = questionTestResults[blk.id];

      return (
        <div className="flex flex-col items-center gap-3" style={qBoxStyle}>
          {isDragGhost ? (
            <div
              style={{
                ...commonTextStyle,
                fontSize: `${st.fontSize || 18}px`,
                width: '100%',
                textAlign: st.textAlign || 'center',
              }}
            >
              {displayPrompt || 'Complete the ______ here.'}
            </div>
          ) : (
            <div className="w-full space-y-1.5">
              {/* Sentence Editor */}
              <DesignerEditable
                value={blk.questionSentence || ''}
                onChange={(val) => {
                  updateBlockById(blk.id, (b) => ({
                    ...b,
                    questionSentence: val,
                    questionPrompt: b.correctAnswer
                      ? makeQuestionPromptFromAnswer(val, b.correctAnswer)
                      : val,
                  }));
                }}
                onFocusEl={(el) => {
                  activeEditableRef.current = { el, blockId: blk.id, field: 'question' };
                  setSelectedBlockId(blk.id);
                }}
                onSelectionCheck={(el) => {
                  const sel = window.getSelection();
                  const text = sel ? sel.toString().trim() : '';
                  if (text && sel && sel.rangeCount > 0 && el.contains(sel.getRangeAt(0).commonAncestorContainer)) {
                    setQuestionSelectionMap((prev) => ({
                      ...prev,
                      [blk.id]: { selectedText: text },
                    }));
                  } else {
                    setQuestionSelectionMap((prev) => {
                      if (!prev[blk.id]) return prev;
                      const copy = { ...prev };
                      delete copy[blk.id];
                      return copy;
                    });
                  }
                }}
                placeholder="Type sentence, then select a word to make a blank..."
                plainTextOnly={true}
                tagName="div"
                dir={st.dir || 'auto'}
                style={{
                  ...commonTextStyle,
                  fontSize: `${st.fontSize || 18}px`,
                  lineHeight: 1.45,
                  width: '100%',
                  textAlign: st.textAlign || 'center',
                }}
              />

              {/* Contextual Make Blank Button when user selects part of sentence */}
              {pendingSelection && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkQuestionBlank(blk.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold rounded-full shadow-xs cursor-pointer"
                  >
                    <Scissors className="w-3 h-3" />
                    <span>Make "{pendingSelection}" the Blank</span>
                  </button>
                </div>
              )}

              {/* Preview of blanked sentence + Answer setting when block is selected or blank is set */}
              {(blk.correctAnswer || selectedBlockId === blk.id) && (
                <div
                  className={`flex flex-wrap items-center justify-center gap-2 text-[11px] pt-1 ${
                    isCanvasLight ? 'text-slate-500' : 'text-zinc-400'
                  }`}
                >
                  {blk.questionPrompt && blk.questionPrompt.includes('______') && (
                    <span className="px-2 py-0.5 border border-zinc-300 dark:border-zinc-700 rounded">
                      Preview: {blk.questionPrompt}
                    </span>
                  )}
                  <label className="inline-flex items-center gap-1">
                    <span>Answer:</span>
                    <input
                      type="text"
                      value={blk.correctAnswer || ''}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const ans = e.target.value;
                        updateBlockById(blk.id, (b) => ({
                          ...b,
                          correctAnswer: ans,
                          questionPrompt: makeQuestionPromptFromAnswer(
                            b.questionSentence || '',
                            ans
                          ),
                        }));
                      }}
                      placeholder="Correct answer..."
                      className={`px-2 py-0.5 text-[11px] border outline-none focus:border-blue-500 w-36 ${
                        isCanvasLight
                          ? 'bg-slate-50 border-slate-300 text-slate-900'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-100'
                      }`}
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Minimal Pill Input & Blue Pill Check Button */}
          <div className="w-full max-w-[380px] flex flex-col gap-2.5">
            <input
              type="text"
              readOnly={isDragGhost}
              value={isDragGhost ? '' : questionTestInputs[blk.id] || ''}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                const v = e.target.value;
                setQuestionTestInputs((prev) => ({ ...prev, [blk.id]: v }));
                setQuestionTestResults((prev) => {
                  if (!prev[blk.id]) return prev;
                  const c = { ...prev };
                  delete c[blk.id];
                  return c;
                });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCheckQuestionTest(blk);
                }
              }}
              placeholder={blk.inputPlaceholder || 'Type answer here...'}
              className={`w-full px-4 py-2.5 text-sm font-medium rounded-full border outline-none transition-colors ${
                isCanvasLight
                  ? 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#3B82F6]'
                  : 'bg-[#232326] border-[#4A4A52] text-[#F4F4F5] placeholder:text-[#8E929B] focus:border-[#3B82F6]'
              }`}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!isDragGhost) handleCheckQuestionTest(blk);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold text-sm py-2.5 px-5 rounded-full cursor-pointer transition-colors"
            >
              <Check className="w-4 h-4 stroke-[2.75]" />
              <span>{blk.checkButtonText || 'Check'}</span>
            </button>
          </div>

          {!isDragGhost && testResult && (
            <div
              className={`w-full max-w-[380px] rounded-xl px-3 py-2 text-xs text-center border ${
                testResult.status === 'correct'
                  ? isCanvasLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
                  : testResult.status === 'incorrect'
                  ? isCanvasLight
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-rose-950/40 border-rose-700/50 text-rose-200'
                  : isCanvasLight
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-amber-950/40 border-amber-700/50 text-amber-200'
              }`}
            >
              {testResult.message}
            </div>
          )}
        </div>
      );
    }

    // Normal block (always bordered, auto-grows vertically with unlimited content)
    const normalBoxStyle: React.CSSProperties = {
      border: `${st.borderWidth ?? 1.5}px solid ${
        st.borderColor || (isCanvasLight ? '#CBD5E1' : '#3F3F45')
      }`,
      borderRadius: `${st.borderRadius ?? 10}px`,
      backgroundColor: st.backgroundColor || (isCanvasLight ? '#FFFFFF' : '#26262A'),
      padding: `${st.padding ?? 12}px`,
      minHeight: blk.minHeight ? `${blk.minHeight}px` : '56px',
      height: 'auto',
    };

    return (
      <div style={normalBoxStyle}>
        {isDragGhost ? (
          <div
            style={{
              ...commonTextStyle,
              fontSize: `${st.fontSize || 15}px`,
              lineHeight: 1.6,
            }}
            dangerouslySetInnerHTML={{
              __html:
                blk.htmlContent ||
                `<span style="opacity:0.45;">Normal text block...</span>`,
            }}
          />
        ) : (
          <DesignerEditable
            value={blk.htmlContent || ''}
            onChange={(val) => updateBlockById(blk.id, (b) => ({ ...b, htmlContent: val }))}
            onFocusEl={(el) => {
              activeEditableRef.current = { el, blockId: blk.id, field: 'normal' };
              setSelectedBlockId(blk.id);
            }}
            placeholder={blk.placeholder || 'Write text...'}
            dir={st.dir || 'auto'}
            style={{
              ...commonTextStyle,
              fontSize: `${st.fontSize || 15}px`,
              lineHeight: 1.6,
              minHeight: '1.5em',
            }}
          />
        )}
      </div>
    );
  };

  return (
    <div className="w-full flex flex-col min-h-[calc(100vh-8rem)] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181B]">
      {/* Hidden File Input for Image Block Upload */}
      <input
        ref={imageFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileSelected}
      />

      {/* Designer Placeholder CSS */}
      <style>{`
        .designer-editable:empty::before {
          content: attr(data-placeholder);
          opacity: 0.38;
          pointer-events: none;
        }
      `}</style>

      {/* ============================================================ */}
      {/* 1. TOP TOOLBAR (Theme Controls + Formatting Tools)           */}
      {/* ============================================================ */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#1E1E22] select-none">
        {/* Row 1: Base Note Type, Saved Theme Switcher, Theme Name, Save/CRUD */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            {/* Base Model Selector: Minimal Light / Minimal Dark */}
            <div className="inline-flex border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => handleSwitchBaseTheme('minimal-light')}
                className={`px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  draftTheme.baseTheme === 'minimal-light'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Minimal Light</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchBaseTheme('minimal-dark')}
                className={`px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors border-l border-zinc-300 dark:border-zinc-700 ${
                  draftTheme.baseTheme === 'minimal-dark'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Minimal Dark</span>
              </button>
            </div>

            {/* Front / Back Toggle */}
            <div className="inline-flex border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => {
                  setActiveSide('front');
                  setSelectedBlockId(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  activeSide === 'front'
                    ? 'bg-zinc-800 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Front
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSide('back');
                  setSelectedBlockId(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors border-l border-zinc-300 dark:border-zinc-700 ${
                  activeSide === 'back'
                    ? 'bg-zinc-800 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Back
              </button>
            </div>

            {/* Saved Themes Selector */}
            <select
              value={selectedSavedId}
              onChange={(e) => handleSelectSavedTheme(e.target.value)}
              className="text-xs font-medium px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 cursor-pointer max-w-[180px]"
              title="Load Saved Theme"
            >
              <option value="">-- New Theme --</option>
              {customThemes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.baseTheme === 'minimal-light' ? 'Light' : 'Dark'})
                </option>
              ))}
            </select>

            {/* Theme Name Input / Rename */}
            {isRenaming ? (
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleConfirmRename();
                    if (e.key === 'Escape') setIsRenaming(false);
                  }}
                  autoFocus
                  className="text-xs font-medium px-2 py-1 border border-blue-500 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 outline-none w-44"
                />
                <button
                  type="button"
                  onClick={handleConfirmRename}
                  className="px-2 py-1 bg-blue-600 text-white text-xs cursor-pointer"
                >
                  OK
                </button>
              </div>
            ) : (
              <input
                type="text"
                value={draftTheme.name}
                onChange={(e) =>
                  setDraftTheme((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Theme name..."
                className="text-xs font-medium px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 outline-none focus:border-blue-500 w-44"
              />
            )}
          </div>

          {/* Right Theme Actions: Save, New, Rename, Duplicate, Delete */}
          <div className="flex flex-wrap items-center gap-1.5">
            {statusMsg && (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 mr-1 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {statusMsg}
              </span>
            )}
            <button
              type="button"
              onClick={handleSaveTheme}
              disabled={isSaving}
              className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={handleNewTheme}
              className="px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              title="New Blank Theme"
            >
              <FilePlus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
            {selectedSavedId && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRenameDraft(draftTheme.name);
                    setIsRenaming(true);
                  }}
                  className="px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateTheme}
                  className="px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-400 text-zinc-700 dark:text-zinc-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                  title="Duplicate Theme"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  onClick={handleDeleteTheme}
                  className="px-2 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-rose-500 text-rose-600 dark:text-rose-400 text-xs font-medium inline-flex items-center cursor-pointer"
                  title="Delete Theme"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            {selectedSavedId && onActivateCustomTheme && (
              <button
                type="button"
                onClick={() => {
                  const current = customThemes.find((t) => t.id === selectedSavedId) || draftTheme;
                  onActivateCustomTheme(current);
                  showStatus(`✓ "${current.name}" set as active Note Type`);
                }}
                className={`px-2.5 py-1 border text-xs font-medium cursor-pointer transition-colors ${
                  settings.activeCustomThemeId === selectedSavedId
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-blue-500'
                }`}
              >
                {settings.activeCustomThemeId === selectedSavedId ? '✓ Active' : 'Set Active'}
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Text & Block Formatting Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5">
          {/* Font Family */}
          <select
            disabled={!selectedBlock || selectedBlock.type === 'image'}
            value={selectedBlock?.style?.fontFamily || DESIGNER_FONTS[0].value}
            onChange={(e) =>
              applyToolbarFormat({ type: 'fontFamily', value: e.target.value })
            }
            className="text-xs px-2 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 outline-none disabled:opacity-40 max-w-[160px]"
            title="Font Family"
          >
            {DESIGNER_FONTS.map((f) => (
              <option key={f.label} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          {/* Font Size */}
          <div className="inline-flex items-center border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
            <button
              type="button"
              disabled={!selectedBlock || selectedBlock.type === 'image'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const cur = selectedBlock?.style?.fontSize || (selectedBlock?.type === 'word' ? 34 : 15);
                applyToolbarFormat({ type: 'fontSize', value: Math.max(10, cur - 1) });
              }}
              className="px-1.5 py-1 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              title="Decrease Font Size"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="px-1.5 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 min-w-[34px] text-center">
              {selectedBlock
                ? `${selectedBlock.style?.fontSize || (selectedBlock.type === 'word' ? 34 : selectedBlock.type === 'question' ? 18 : 15)}px`
                : '--'}
            </span>
            <button
              type="button"
              disabled={!selectedBlock || selectedBlock.type === 'image'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const cur = selectedBlock?.style?.fontSize || (selectedBlock?.type === 'word' ? 34 : 15);
                applyToolbarFormat({ type: 'fontSize', value: Math.min(72, cur + 1) });
              }}
              className="px-1.5 py-1 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              title="Increase Font Size"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {/* Bold, Italic, Underline */}
          <div className="inline-flex border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
            <button
              type="button"
              disabled={!selectedBlock || selectedBlock.type === 'image'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyToolbarFormat({ type: 'bold' })}
              className={`p-1.5 cursor-pointer disabled:opacity-40 ${
                selectedBlock?.style?.bold
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedBlock || selectedBlock.type === 'image'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyToolbarFormat({ type: 'italic' })}
              className={`p-1.5 border-l border-zinc-300 dark:border-zinc-700 cursor-pointer disabled:opacity-40 ${
                selectedBlock?.style?.italic
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedBlock || selectedBlock.type === 'image'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyToolbarFormat({ type: 'underline' })}
              className={`p-1.5 border-l border-zinc-300 dark:border-zinc-700 cursor-pointer disabled:opacity-40 ${
                selectedBlock?.style?.underline
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Text Color & Highlight */}
          <DesignerColorSquare
            label="Text Color"
            disabled={!selectedBlock || selectedBlock.type === 'image'}
            value={
              selectedBlock?.style?.textColor ||
              (isCanvasLight ? '#0F172A' : '#F4F4F5')
            }
            icon={<Type className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />}
            onChange={(c) => applyToolbarFormat({ type: 'textColor', value: c })}
          />
          <DesignerColorSquare
            label="Highlight"
            disabled={!selectedBlock || selectedBlock.type === 'image'}
            value={selectedBlock?.style?.highlightColor || '#FEF08A'}
            icon={<Highlighter className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300" />}
            onChange={(c) => applyToolbarFormat({ type: 'highlight', value: c })}
          />

          {/* Align */}
          <div className="inline-flex border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
            {(['left', 'center', 'right'] as const).map((al, idx) => {
              const Icon = al === 'left' ? AlignLeft : al === 'center' ? AlignCenter : AlignRight;
              return (
                <button
                  key={al}
                  type="button"
                  disabled={!selectedBlock || selectedBlock.type === 'image'}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyToolbarFormat({ type: 'textAlign', value: al })}
                  className={`p-1.5 cursor-pointer disabled:opacity-40 ${
                    idx > 0 ? 'border-l border-zinc-300 dark:border-zinc-700' : ''
                  } ${
                    selectedBlock?.style?.textAlign === al
                      ? 'bg-blue-600 text-white'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                  title={`Align ${al}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          {/* Direction */}
          <select
            disabled={!selectedBlock || selectedBlock.type === 'image'}
            value={selectedBlock?.style?.dir || 'auto'}
            onChange={(e) =>
              applyToolbarFormat({
                type: 'dir',
                value: e.target.value as 'auto' | 'ltr' | 'rtl',
              })
            }
            className="text-xs px-2 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 outline-none disabled:opacity-40"
            title="Text Direction"
          >
            <option value="auto">Dir: Auto</option>
            <option value="ltr">LTR</option>
            <option value="rtl">RTL</option>
          </select>

          {/* Optional Block Border & Field Binding for Normal Block */}
          {selectedBlock && (selectedBlock.type === 'normal' || selectedBlock.type === 'question' || selectedBlock.type === 'image') && (
            <DesignerColorSquare
              label="Border Color"
              value={
                selectedBlock.style?.borderColor ||
                (isCanvasLight ? '#CBD5E1' : '#3F3F45')
              }
              icon={<span className="text-[10px] font-semibold text-zinc-500">Border</span>}
              onChange={(c) => updateSelectedBlockStyle({ borderColor: c })}
            />
          )}

          {selectedBlock?.type === 'normal' && (
            <select
              value={selectedBlock.fieldBinding || 'none'}
              onChange={(e) =>
                updateBlockById(selectedBlock.id, (b) => ({
                  ...b,
                  fieldBinding: e.target.value as DesignerFieldBinding,
                }))
              }
              className="text-xs px-2 py-1 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 outline-none"
              title="Optional AI field auto-fill when generating cards"
            >
              <option value="none">Free Text</option>
              <option value="meaningFa">Auto: Meaning</option>
              <option value="definitionEn">Auto: Definition</option>
              <option value="example">Auto: Example</option>
              <option value="translationFa">Auto: Translation</option>
              <option value="mnemonic">Auto: Memory Aid</option>
            </select>
          )}

          {/* Selected Block Spacing / Offset / Delete */}
          {selectedBlock && (
            <div className="ml-auto flex items-center gap-1.5">
              <label className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>Gap</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={selectedBlock.marginTop ?? 0}
                  onChange={(e) =>
                    updateBlockById(selectedBlock.id, (b) => ({
                      ...b,
                      marginTop: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-12 px-1 py-0.5 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-[11px] font-mono"
                />
              </label>
              <button
                type="button"
                onClick={() => deleteBlock(selectedBlock.id)}
                className="px-2 py-1 border border-zinc-300 dark:border-zinc-700 hover:border-rose-500 text-rose-600 dark:text-rose-400 text-xs inline-flex items-center gap-1 cursor-pointer bg-white dark:bg-zinc-900"
                title="Delete Selected Block"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {hasActiveTextSelection && (
            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 px-1.5">
              Selection active
            </span>
          )}
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2 & 3. MAIN WORKSPACE: CENTER CANVAS + RIGHT BLOCKS PANEL    */}
      {/* ============================================================ */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* CENTER CANVAS */}
        <div
          className={`flex-1 min-w-0 p-6 sm:p-10 overflow-y-auto flex flex-col items-center justify-start ${
            isDark ? 'bg-[#111113]' : 'bg-[#F1F5F9]'
          }`}
          onClick={() => setSelectedBlockId(null)}
        >
          <div
            ref={canvasRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[660px] min-h-[440px] transition-colors relative flex flex-col"
            style={{
              backgroundColor: isCanvasLight ? '#FFFFFF' : '#2B2B2E',
              color: isCanvasLight ? '#0F172A' : '#F4F4F5',
              border: `1px solid ${isCanvasLight ? '#E2E8F0' : '#3F3F45'}`,
              borderRadius: '14px',
              padding: '28px',
              boxShadow: isCanvasLight
                ? '0 8px 28px rgba(15, 23, 42, 0.06)'
                : '0 8px 28px rgba(0, 0, 0, 0.35)',
            }}
          >
            {/* Empty Canvas State */}
            {currentBlocks.length === 0 && (
              <div
                className={`flex-1 flex flex-col items-center justify-center py-16 text-center border border-dashed rounded-xl ${
                  isCanvasLight
                    ? 'border-slate-300 text-slate-400'
                    : 'border-zinc-700 text-zinc-500'
                }`}
              >
                <LayoutTemplate className="w-8 h-8 mb-2 opacity-60" />
                <p className="text-xs font-medium">
                  {activeSide === 'front' ? 'Front' : 'Back'} canvas is blank ({isCanvasLight ? 'Minimal Light' : 'Minimal Dark'})
                </p>
                <p className="text-[11px] mt-1 opacity-80">
                  Drag blocks from the right panel or click them to add.
                </p>
              </div>
            )}

            {/* Blocks Flow */}
            <div className="flex flex-col w-full">
              {renderRows.map((row) => {
                const isRowGroup = row.blocks.length > 1;
                return (
                  <div
                    key={row.rowKey}
                    className={
                      isRowGroup
                        ? 'flex flex-wrap items-center justify-between gap-4 w-full'
                        : 'w-full'
                    }
                  >
                    {row.blocks.map((blk) => {
                      const idxInList = currentBlocks.findIndex((b) => b.id === blk.id);
                      const isSelected = selectedBlockId === blk.id;
                      const showInsertBefore =
                        dropTarget &&
                        !dropTarget.rowTargetBlockId &&
                        dropTarget.index === idxInList;
                      const showSideLeft =
                        dropTarget?.rowTargetBlockId === blk.id &&
                        dropTarget.rowPosition === 'left';
                      const showSideRight =
                        dropTarget?.rowTargetBlockId === blk.id &&
                        dropTarget.rowPosition === 'right';

                      return (
                        <React.Fragment key={blk.id}>
                          {showInsertBefore && (
                            <div className="h-1 w-full bg-blue-500 rounded-full my-1.5 transition-all" />
                          )}
                          <div
                            ref={(el) => {
                              blockElsRef.current[blk.id] = el;
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBlockId(blk.id);
                            }}
                            style={{
                              width: blk.width || '100%',
                              maxWidth: '100%',
                              marginTop: `${blk.marginTop ?? 0}px`,
                              marginBottom: `${blk.marginBottom ?? 10}px`,
                              marginLeft: blk.offsetX ? `${blk.offsetX}px` : undefined,
                            }}
                            className={`relative group/blk transition-shadow ${
                              isSelected
                                ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-transparent rounded-xl'
                                : 'hover:ring-1 hover:ring-blue-400/50 rounded-xl'
                            }`}
                          >
                            {/* Side Drop Indicators */}
                            {showSideLeft && (
                              <div className="absolute top-0 bottom-0 -left-2 w-1.5 bg-blue-500 rounded-full z-20" />
                            )}
                            {showSideRight && (
                              <div className="absolute top-0 bottom-0 -right-2 w-1.5 bg-blue-500 rounded-full z-20" />
                            )}

                            {/* Floating Drag & Delete Handle on Hover/Select */}
                            <div
                              className={`absolute -top-3 left-2 z-10 flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold border shadow-xs transition-opacity ${
                                isSelected
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover/blk:opacity-100'
                              } ${
                                isCanvasLight
                                  ? 'bg-white border-slate-300 text-slate-700'
                                  : 'bg-zinc-800 border-zinc-600 text-zinc-200'
                              }`}
                            >
                              <span
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  setSelectedBlockId(blk.id);
                                  setDragState({
                                    source: 'canvas',
                                    blockType: blk.type,
                                    blockId: blk.id,
                                    blockSnapshot: blk,
                                    pointerX: e.clientX,
                                    pointerY: e.clientY,
                                    startX: e.clientX,
                                    startY: e.clientY,
                                    active: false,
                                  });
                                }}
                                className="inline-flex items-center gap-0.5 cursor-grab active:cursor-grabbing uppercase"
                                title="Drag to move or place side-by-side"
                              >
                                <GripVertical className="w-3 h-3" />
                                <span>{blk.type}</span>
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteBlock(blk.id);
                                }}
                                className="ml-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                                title="Remove Block"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>

                            {renderBlockContent(blk, false)}

                            {/* Resize Handles when Selected */}
                            {isSelected && (
                              <>
                                {/* Right Width Handle */}
                                <div
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    const el = blockElsRef.current[blk.id];
                                    const cEl = canvasRef.current;
                                    if (!el || !cEl) return;
                                    resizeRef.current = {
                                      blockId: blk.id,
                                      edge: 'right',
                                      startX: e.clientX,
                                      startY: e.clientY,
                                      startWidthPx: el.getBoundingClientRect().width,
                                      startHeightPx: el.getBoundingClientRect().height,
                                      canvasWidthPx: cEl.getBoundingClientRect().width - 56,
                                    };
                                  }}
                                  className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-7 bg-blue-600 rounded-full cursor-ew-resize shadow z-20"
                                  title="Drag to resize width"
                                />
                                {/* Bottom Min-Height Handle */}
                                <div
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    const el = blockElsRef.current[blk.id];
                                    const cEl = canvasRef.current;
                                    if (!el || !cEl) return;
                                    resizeRef.current = {
                                      blockId: blk.id,
                                      edge: 'bottom',
                                      startX: e.clientX,
                                      startY: e.clientY,
                                      startWidthPx: el.getBoundingClientRect().width,
                                      startHeightPx: el.getBoundingClientRect().height,
                                      canvasWidthPx: cEl.getBoundingClientRect().width - 56,
                                    };
                                  }}
                                  className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-7 h-2.5 bg-blue-600 rounded-full cursor-ns-resize shadow z-20"
                                  title="Drag to resize height"
                                />
                              </>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                );
              })}

              {dropTarget &&
                !dropTarget.rowTargetBlockId &&
                dropTarget.index >= currentBlocks.length && (
                  <div className="h-1 w-full bg-blue-500 rounded-full my-1.5 transition-all" />
                )}
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* 3. RIGHT PANEL — BLOCKS                                      */}
        {/* ============================================================ */}
        <aside className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-zinc-200 dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#18181B] p-4 flex flex-col gap-3 select-none">
          <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
              Blocks
            </span>
            <span className="text-[11px] text-zinc-400">Drag or click</span>
          </div>

          <div className="space-y-2.5">
            {BLOCK_CATALOG.map((item) => {
              const isCardLight = draftTheme.baseTheme === 'minimal-light';
              return (
                <div
                  key={item.type}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    const snap = createDesignerBlock(
                      item.type,
                      activeSide,
                      draftTheme.baseTheme,
                      currentBlocks.length
                    );
                    setDragState({
                      source: 'palette',
                      blockType: item.type,
                      blockSnapshot: snap,
                      pointerX: e.clientX,
                      pointerY: e.clientY,
                      startX: e.clientX,
                      startY: e.clientY,
                      active: false,
                    });
                  }}
                  className="p-2.5 border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-blue-500 cursor-grab active:cursor-grabbing transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.label}
                    </span>
                    <span className="text-[10px] text-zinc-400">{item.desc}</span>
                  </div>

                  {/* Mini WYSIWYG Preview matching real Minimal Block */}
                  <div
                    className="p-2.5 rounded-lg border pointer-events-none"
                    style={{
                      backgroundColor: isCardLight ? '#FFFFFF' : '#2B2B2E',
                      borderColor: isCardLight ? '#E2E8F0' : '#3F3F45',
                      color: isCardLight ? '#0F172A' : '#F4F4F5',
                    }}
                  >
                    {item.type === 'word' && (
                      <div>
                        <div className="text-base font-extrabold leading-tight">Word</div>
                        <div
                          className="text-[11px] mt-0.5"
                          style={{
                            fontFamily: "'Charis SIL', serif",
                            color: isCardLight ? '#64748B' : '#9CA3AF',
                          }}
                        >
                          /ˈwɜːrd/
                        </div>
                      </div>
                    )}

                    {item.type === 'image' && (
                      <div className="flex justify-center">
                        <div
                          className="w-14 h-14 rounded-xl border flex items-center justify-center"
                          style={{
                            borderColor: isCardLight ? '#CBD5E1' : '#45454C',
                            backgroundColor: isCardLight ? '#F8FAFC' : '#232326',
                          }}
                        >
                          <ImageIcon className="w-5 h-5 opacity-50" />
                        </div>
                      </div>
                    )}

                    {item.type === 'normal' && (
                      <div
                        className="p-2 rounded-md border text-[11px]"
                        style={{
                          borderColor: isCardLight ? '#CBD5E1' : '#3F3F45',
                          backgroundColor: isCardLight ? '#FFFFFF' : '#26262A',
                        }}
                      >
                        Free text content...
                      </div>
                    )}

                    {item.type === 'question' && (
                      <div className="space-y-1.5 text-center">
                        <div className="text-[11px] font-medium">
                          Fill in the <span className="border-b border-blue-500 text-blue-500 px-1">____</span>
                        </div>
                        <div
                          className="w-full py-1 px-2.5 rounded-full border text-[10px] text-left opacity-70"
                          style={{
                            borderColor: isCardLight ? '#CBD5E1' : '#4A4A52',
                            backgroundColor: isCardLight ? '#F8FAFC' : '#232326',
                          }}
                        >
                          Type answer here...
                        </div>
                        <div className="w-full py-1 rounded-full bg-[#3B82F6] text-white text-[10px] font-semibold">
                          ✓ Check
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Image URL Modal */}
      {imageUrlModalBlockId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md p-4 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <LinkIcon className="w-3.5 h-3.5 text-blue-500" />
                Image URL
              </span>
              <button
                type="button"
                onClick={() => setImageUrlModalBlockId(null)}
                className="text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              placeholder="https://.../image.png"
              className="w-full p-2 text-xs border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImageUrlModalBlockId(null)}
                className="px-3 py-1.5 text-xs border border-zinc-300 dark:border-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const url = imageUrlInput.trim();
                  if (!url) return;
                  const targetId = imageUrlModalBlockId;
                  setImageUrlModalBlockId(null);
                  try {
                    const res = await fetch('/api/smart-images/download', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ url, word: draftTheme.name }),
                    });
                    const data = await res.json();
                    if (data.success && data.imageBase64) {
                      updateBlockById(targetId, (b) => ({
                        ...b,
                        imageBase64: `data:image/jpeg;base64,${data.imageBase64}`,
                        imageFileName: data.imageFileName || 'theme_image.jpg',
                      }));
                    }
                  } catch {}
                }}
                className="px-3 py-1.5 text-xs bg-blue-600 text-white font-semibold cursor-pointer"
              >
                Add Image
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating WYSIWYG Drag Preview (Exact Real Block Look) */}
      {dragState?.active && dragState.blockSnapshot && (
        <div
          className="fixed pointer-events-none z-[9999] shadow-2xl rounded-xl opacity-95"
          style={{
            left: dragState.pointerX + 12,
            top: dragState.pointerY + 12,
            width:
              dragState.blockSnapshot.type === 'image'
                ? dragState.blockSnapshot.width || '140px'
                : '340px',
            backgroundColor: isCanvasLight ? '#FFFFFF' : '#2B2B2E',
            color: isCanvasLight ? '#0F172A' : '#F4F4F5',
            border: '1.5px solid #3B82F6',
            padding: '10px',
          }}
        >
          {renderBlockContent(dragState.blockSnapshot, true)}
        </div>
      )}
    </div>
  );
};
