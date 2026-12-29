import React, { useEffect, useRef } from 'react';

interface WordLikeCellProps {
  value: string;
  onChange: (value: string) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLDivElement>) => void;
  onEnterAddRow?: () => void;
  placeholder?: string;
  className?: string;
  align?: 'left' | 'center' | 'right';
  autoFocusEnd?: boolean;
}

/**
 * Word-like contentEditable table cell:
 * - Natural multi-line wrapping just like a Word table cell
 * - Cursor stays rock-steady while typing (only syncs DOM when not focused)
 * - Supports direct multi-cell Ctrl+V paste from Word, Excel, or Google Docs
 */
export const WordLikeCell: React.FC<WordLikeCellProps> = ({
  value,
  onChange,
  onPaste,
  onEnterAddRow,
  placeholder = '',
  className = '',
  align = 'left',
  autoFocusEnd = false,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const focusedRef = useRef(false);
  const pendingSyncRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (focusedRef.current && !pendingSyncRef.current) return;
    pendingSyncRef.current = false;
    const next = value || '';
    if (el.innerText !== next) {
      el.innerText = next;
    }
  }, [value]);

  useEffect(() => {
    if (!autoFocusEnd || !ref.current) return;
    const el = ref.current;
    el.focus();
    const sel = window.getSelection();
    if (sel) {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }, [autoFocusEnd]);

  const handleInput = () => {
    const el = ref.current;
    if (!el) return;
    const text = el.innerText.replace(/\r\n/g, '\n');
    onChange(text === '\n' ? '' : text);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (onPaste) {
      onPaste(e);
      if (e.defaultPrevented) {
        // Tell the next render pass to push the newly pasted value into the focused cell
        pendingSyncRef.current = true;
        return;
      }
    }
    // Keep plain clean text when pasting a single value into one cell (no ugly Word inline font HTML)
    const plain = e.clipboardData.getData('text/plain');
    if (plain !== undefined) {
      e.preventDefault();
      document.execCommand('insertText', false, plain);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && onEnterAddRow) {
      e.preventDefault();
      onEnterAddRow();
    }
  };

  const alignClass =
    align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left';

  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      data-placeholder={placeholder}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        handleInput();
      }}
      onInput={handleInput}
      onPaste={handlePaste}
      onKeyDown={handleKeyDown}
      className={`min-h-[26px] w-full px-1.5 py-1 outline-none break-words whitespace-pre-wrap leading-snug focus:bg-blue-50/70 focus:ring-1 focus:ring-inset focus:ring-[#1B365D]/40 empty:before:content-[attr(data-placeholder)] empty:before:text-slate-300 empty:before:pointer-events-none ${alignClass} ${className}`}
    />
  );
};
