import { useRef, useState, useLayoutEffect, useEffect, useCallback } from 'react';

/**
 * SignatureCell:
 * A specialized cell component for signature/footer fields (Deptt, Request By, Approved By).
 * 
 * Features:
 * 1. Typing Alignment: Text appears centered horizontally and vertically while actively typing/focused.
 * 2. Post-Enter Alignment: Pressing Enter submits/saves the input, smoothly shifting the text
 *    to the bottom-right corner of the cell.
 * 3. Blur: Clicking outside also commits and aligns the text to the bottom-right corner.
 * 4. Multi-line support: Shift + Enter allows multi-line text if needed, while plain Enter commits.
 */
export default function SignatureCell({
    value = '',
    onChange,
    placeholder = '',
    ariaLabel,
    minHeight = 46,
    disabled = false,
}) {
    const [isTyping, setIsTyping] = useState(false);
    const textareaRef = useRef(null);

    // Dynamically adjust textarea height to content so it positions accurately in the flex box
    const adjustHeight = useCallback(() => {
        const el = textareaRef.current;
        if (!el) return;

        el.style.height = 'auto';
        let targetHeight = el.scrollHeight;

        const strVal = String(el.value || '');
        if (strVal.endsWith('\n')) {
            const computedStyle = window.getComputedStyle(el);
            const lineHeight = parseFloat(computedStyle.lineHeight) || 18;
            const lineCount = strVal.split('\n').length;
            const estimatedMin = lineCount * lineHeight;
            if (targetHeight < estimatedMin) {
                targetHeight = estimatedMin;
            }
        }

        // Keep content height compact for crisp vertical alignment
        targetHeight = Math.max(targetHeight, 20);
        el.style.height = `${targetHeight}px`;
    }, []);

    useLayoutEffect(() => {
        adjustHeight();
    }, [value, adjustHeight]);

    useEffect(() => {
        const el = textareaRef.current;
        if (!el) return;
        adjustHeight();

        if (typeof window !== 'undefined' && window.ResizeObserver) {
            const ro = new ResizeObserver(() => {
                adjustHeight();
            });
            ro.observe(el);
            return () => ro.disconnect();
        }
    }, [adjustHeight]);

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.stopPropagation();

            if (!e.shiftKey) {
                // Enter submits/saves the input: prevent newline, shift alignment to bottom-right, and blur
                e.preventDefault();
                setIsTyping(false);
                textareaRef.current?.blur();
            }
        }
    };

    const handleFocus = () => {
        setIsTyping(true);
    };

    const handleBlur = () => {
        setIsTyping(false);
    };

    const handleChange = (e) => {
        if (!isTyping) {
            setIsTyping(true);
        }
        if (onChange) {
            onChange(e);
        }
    };

    return (
        <div
            onClick={() => textareaRef.current?.focus()}
            style={{ minHeight: `${minHeight}px` }}
            className={`w-full flex flex-col px-2 py-1 cursor-text box-border transition-all duration-150 ${
                isTyping
                    ? 'justify-center items-center'
                    : 'justify-end items-end'
            }`}
        >
            <textarea
                ref={textareaRef}
                rows={1}
                value={value}
                disabled={disabled}
                placeholder={placeholder}
                aria-label={ariaLabel}
                spellCheck={false}
                onFocus={handleFocus}
                onBlur={handleBlur}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                style={{
                    textAlign: isTyping ? 'center' : 'right',
                    resize: 'none',
                    overflow: 'hidden',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    overflowWrap: 'break-word',
                    fieldSizing: 'content',
                }}
                className={`w-full bg-transparent border-0 outline-none leading-snug text-black font-normal text-[13.5px] p-0 block box-border transition-all duration-150 ${
                    isTyping ? 'focus:bg-blue-50/40 rounded px-1' : ''
                }`}
            />
        </div>
    );
}
