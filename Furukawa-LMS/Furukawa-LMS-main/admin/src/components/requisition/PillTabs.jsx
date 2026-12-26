import { useLayoutEffect, useRef, useState } from 'react';

const SIZES = {
    md: 'px-3.5 sm:px-5 py-2 text-xs sm:text-sm',
    sm: 'px-3 sm:px-4 py-1.5 text-xs sm:text-sm',
};

/**
 * Tab bar with a pill that slides to the active tab (inspired by React Bits' PillNav).
 * The label colour changes at once and only the pill is animated, so switching feels immediate.
 *
 * tabs: [{ id, label, Icon?, count?, domId?, pillClass?, countClass? }]
 */
export default function PillTabs({ tabs, activeId, onSelect, ariaLabel, size = 'md' }) {
    const listRef = useRef(null);
    const [pill, setPill] = useState(null);

    useLayoutEffect(() => {
        const list = listRef.current;
        const measure = () => {
            const active = list.querySelector('[aria-selected="true"]');
            const next = active ? { left: active.offsetLeft, width: active.offsetWidth } : null;
            setPill((prev) => (prev?.left === next?.left && prev?.width === next?.width ? prev : next));
        };
        measure();
        const observer = new ResizeObserver(measure);
        // Tabs are observed too: counts and late-loading fonts change their widths
        [list, ...list.querySelectorAll('[role="tab"]')].forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, [activeId, tabs.length]);

    // Bring the active tab into view when the row is wider than the screen
    useLayoutEffect(() => {
        const active = listRef.current.querySelector('[aria-selected="true"]');
        const scroller = listRef.current.parentElement;
        if (!active) return;
        const start = active.offsetLeft;
        const end = start + active.offsetWidth;
        if (start < scroller.scrollLeft) scroller.scrollLeft = start - 8;
        else if (end > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = end - scroller.clientWidth + 8;
    }, [activeId]);

    const handleKeyDown = (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const index = tabs.findIndex((t) => t.id === activeId);
        const nextIndex = (index + step + tabs.length) % tabs.length;
        onSelect(tabs[nextIndex]);
        listRef.current.querySelectorAll('[role="tab"]')[nextIndex].focus();
    };

    const activeTab = tabs.find((t) => t.id === activeId);

    return (
        <div className="max-w-full overflow-x-auto scrollbar-none">
            <div
                ref={listRef}
                role="tablist"
                aria-label={ariaLabel}
                onKeyDown={handleKeyDown}
                className="relative inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/90 flex-nowrap"
            >
                {pill && (
                    <span
                        aria-hidden="true"
                        style={{ transform: `translateX(${pill.left}px)`, width: pill.width }}
                        className={`absolute left-0 top-1 bottom-1 rounded-lg shadow-sm transition-[transform,width,background-color] duration-200 ease-out motion-reduce:transition-none ${activeTab?.pillClass || 'bg-[#2563EB]'}`}
                    />
                )}
                {tabs.map((tab) => {
                    const { Icon } = tab;
                    const isActive = tab.id === activeId;
                    return (
                        <button
                            key={tab.id}
                            id={tab.domId}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            tabIndex={isActive ? 0 : -1}
                            onClick={() => onSelect(tab)}
                            className={`relative inline-flex items-center gap-1.5 rounded-lg font-semibold whitespace-nowrap select-none flex-shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${SIZES[size]} ${
                                isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                            }`}
                        >
                            {Icon && <Icon className="w-4 h-4 flex-shrink-0" />}
                            <span>{tab.label}</span>
                            {tab.count !== undefined && (
                                <span
                                    className={`px-1.5 rounded-full text-[11px] font-bold ${
                                        isActive ? 'bg-white/20 text-white' : tab.countClass || 'bg-slate-200 text-slate-700'
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
