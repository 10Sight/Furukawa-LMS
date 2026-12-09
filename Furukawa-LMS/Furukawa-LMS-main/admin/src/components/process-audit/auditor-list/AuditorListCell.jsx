import React, { useLayoutEffect, useRef } from 'react';

// In-flow editors let native table layout size rows, including merged cells.
export default function AuditorListCell({ value, style, ...props }) {
  const ref = useRef(null);
  const resize = () => {
    const editor = ref.current;
    if (!editor) return;
    editor.style.height = '0px';
    editor.style.height = `${Math.max(28, editor.scrollHeight + 2)}px`;
  };
  useLayoutEffect(resize, [value, style?.fontFamily, style?.fontSize, style?.fontWeight]);
  useLayoutEffect(() => {
    const editor = ref.current;
    let width = editor.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (editor.offsetWidth !== width) {
        width = editor.offsetWidth;
        resize();
      }
    });
    observer.observe(editor);
    return () => observer.disconnect();
  }, []);
  return <textarea {...props} ref={ref} value={value} rows={1} wrap="soft"
    className="process-audit-excel-cell auditor-list-auto-cell"
    style={{ ...style, position: 'static', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'normal', width: '100%', minWidth: 0, maxWidth: '100%', lineHeight: 1.25, paddingTop: 4, paddingBottom: 4 }} />;
}
