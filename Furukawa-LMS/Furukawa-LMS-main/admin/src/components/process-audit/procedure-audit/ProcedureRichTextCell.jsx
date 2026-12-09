import React, { useLayoutEffect, useRef } from 'react';

export function applySelectionFormat(command, value) {
  let sel = window.getSelection();
  if ((!sel || sel.rangeCount === 0) && window.__procSavedRange) {
    sel?.removeAllRanges();
    sel?.addRange(window.__procSavedRange);
    sel = window.getSelection();
  }
  let editableHost = null;
  let range = null;
  if (sel && sel.rangeCount > 0) {
    range = sel.getRangeAt(0);
    let node = range.commonAncestorContainer;
    if (node.nodeType === 3) node = node.parentNode;
    editableHost = node?.closest?.('[contenteditable="true"]');
  }
  if (!editableHost && window.__procLastEditable && document.contains(window.__procLastEditable)) {
    editableHost = window.__procLastEditable;
    editableHost.focus();
    sel = window.getSelection();
    if (sel && sel.rangeCount > 0) range = sel.getRangeAt(0);
  }
  if (!editableHost) return;
  try {
    document.execCommand('styleWithCSS', false, true);
  } catch { }
  if (command === 'fontSizePx') {
    if (range && !range.collapsed) {
      document.execCommand('fontSize', false, '7');
      const fontEls = editableHost.querySelectorAll('font[size="7"]');
      fontEls.forEach((el) => {
        const span = document.createElement('span');
        span.style.fontSize = `${value}px`;
        span.innerHTML = el.innerHTML;
        el.replaceWith(span);
      });
    } else {
      editableHost.style.fontSize = `${value}px`;
    }
  } else if (command === 'hiliteColor') {
    if (!document.execCommand('hiliteColor', false, value)) {
      document.execCommand('backColor', false, value);
    }
  } else {
    document.execCommand(command, false, value);
  }
  const updatedSel = window.getSelection();
  if (updatedSel && updatedSel.rangeCount > 0) {
    window.__procSavedRange = updatedSel.getRangeAt(0).cloneRange();
  }
  editableHost.dispatchEvent(new Event('input', { bubbles: true }));
}

export default function ProcedureRichTextCell({ value, readOnly, style, onChange, onFocusCell, ...props }) {
  const ref = useRef(null);
  const escapeToHtml = (raw) => {
    const str = String(raw ?? '');
    if (/<(span|b|strong|i|em|u|s|strike|font|br|div|p|ul|ol|li)[\s>]/i.test(str)) return str;
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>');
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || document.activeElement === el) return;
    const nextHtml = escapeToHtml(value);
    if (el.innerHTML !== nextHtml) {
      el.innerHTML = nextHtml;
    }
  }, [value]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      window.__procSavedRange = sel.getRangeAt(0).cloneRange();
    }
  };

  return (
    <div
      {...props}
      ref={ref}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      onFocus={(e) => {
        window.__procLastEditable = e.currentTarget;
        saveSelection();
        onFocusCell?.(e);
      }}
      onKeyUp={saveSelection}
      onMouseUp={saveSelection}
      onInput={(e) => onChange(e.currentTarget.innerHTML)}
      onBlur={(e) => {
        saveSelection();
        onChange(e.currentTarget.innerHTML);
      }}
      className="process-audit-excel-cell"
      style={{
        ...style,
        outline: 'none',
        cursor: readOnly ? 'default' : 'text',
        overflow: 'visible',
      }}
    />
  );
}
