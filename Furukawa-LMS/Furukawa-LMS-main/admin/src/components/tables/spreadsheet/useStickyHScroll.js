import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { stickyHScrollMetrics, mapScrollPosition, scrollParentOf } from "../../../utils/spreadsheets/gridViewport.js";

// A horizontal scrollbar for the grid, pinned just above the sheet tabs.
//
// On a page that scrolls around the grid, the sheet tabs stay pinned to the bottom
// of the screen, but the grid's own horizontal scrollbar is at the grid's bottom,
// out of sight until the page has scrolled past the whole grid. This puts a
// stand-in scrollbar on top of the pinned tabs (positioned out of them, so it takes
// up no room and the grid's height never changes for it), in step with the grid
// both ways. Once the page has scrolled far enough for the grid's own scrollbar to
// come out above the tabs, the stand-in goes and the grid's own is in its place.
// Not in full screen, where the grid's own scrollbar is always above the tabs.

const HIDDEN = Object.freeze({ visible: false, left: 0, trackWidth: 0, spacerWidth: 0, height: 0 });

const sameBar = (a, b) => a.visible === b.visible && a.left === b.left && a.trackWidth === b.trackWidth
    && a.spacerWidth === b.spacerWidth && a.height === b.height;

// Whether this browser draws scrollbars over the content, only while scrolling
// (macOS by default): such a stand-in would be an empty strip with nothing to grab.
let overlayScrollbars = null;
export const usesOverlayScrollbars = () => {
    if (overlayScrollbars === null) {
        const probe = document.createElement("div");
        probe.style.cssText = "position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll";
        document.body.appendChild(probe);
        overlayScrollbars = probe.offsetHeight - probe.clientHeight === 0;
        probe.remove();
    }
    return overlayScrollbars;
};

/**
 * @param {object} o
 * @param {{ current: HTMLElement|null }} o.gridRef the grid's scroller
 * @param {{ current: HTMLElement|null }} o.rootRef the whole spreadsheet
 * @param {number} o.contentWidth the width of the grid's columns: more of them
 *   widen what scrolls without resizing any box an observer could see
 * @returns {{ tabBarRef, proxyRef, bar }} refs for the sheet-tab bar and the
 *   stand-in (StickyHScrollbar.jsx), and where the stand-in is and whether it shows;
 *   `bar.height` is what it covers above the tabs while it shows
 */
export function useStickyHScroll({ gridRef, rootRef, isFullScreen, isLoading, activeSheetName, contentWidth, zoom }) {
    const tabBarRef = useRef(null);
    const proxyRef = useRef(null);
    const [bar, setBar] = useState(HIDDEN);
    // Which of the two a scroll is being copied from, until the next frame: the
    // scroll event the copy itself sets off on the other one is then not copied back.
    const lockRef = useRef({ source: null, raf: 0 });
    const scheduleRef = useRef(null);

    const copyScroll = useCallback((source) => {
        const grid = gridRef.current, proxy = proxyRef.current;
        if (!grid || !proxy) return;
        const lock = lockRef.current;
        if (lock.source && lock.source !== source) return;
        lock.source = source;
        cancelAnimationFrame(lock.raf);
        lock.raf = requestAnimationFrame(() => { lock.source = null; });
        const [from, to] = source === "grid" ? [grid, proxy] : [proxy, grid];
        const target = mapScrollPosition(from.scrollLeft, from.scrollWidth - from.clientWidth, to.scrollWidth - to.clientWidth);
        if (Math.abs(to.scrollLeft - target) >= 1) to.scrollLeft = target;
    }, [gridRef]);

    useEffect(() => {
        const grid = gridRef.current, tabBar = tabBarRef.current, proxy = proxyRef.current;
        scheduleRef.current = null;
        if (isFullScreen || !grid || !tabBar || !proxy) {
            setBar(HIDDEN);
            return;
        }
        let raf = 0;
        const measure = () => {
            raf = 0;
            const g = grid.getBoundingClientRect(), t = tabBar.getBoundingClientRect();
            const next = {
                ...stickyHScrollMetrics({
                    isFullScreen,
                    scrollWidth: grid.scrollWidth, clientWidth: grid.clientWidth, offsetWidth: grid.offsetWidth,
                    gridLeft: g.left, gridWidth: g.width, gridBottom: g.bottom,
                    tabBarLeft: t.left, tabBarTop: t.top,
                }),
                height: proxy.offsetHeight,
            };
            setBar((prev) => (sameBar(prev, next) ? prev : next));
        };
        // At most once a frame. The grid's and the stand-in's own sideways scrolls
        // move nothing that's measured here.
        const schedule = (e) => {
            if (e && (e.target === grid || e.target === proxy)) return;
            if (!raf) raf = requestAnimationFrame(measure);
        };
        scheduleRef.current = schedule;
        measure();

        const page = scrollParentOf(rootRef.current);
        const pageScroller = page === document.scrollingElement || page === document.documentElement ? window : page;
        pageScroller.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);
        const ro = new ResizeObserver(() => schedule());
        for (const el of [grid, tabBar, proxy, rootRef.current]) if (el) ro.observe(el);

        const onGridScroll = () => copyScroll("grid");
        const onProxyScroll = () => copyScroll("proxy");
        grid.addEventListener("scroll", onGridScroll, { passive: true });
        proxy.addEventListener("scroll", onProxyScroll, { passive: true });
        return () => {
            scheduleRef.current = null;
            cancelAnimationFrame(raf);
            pageScroller.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
            ro.disconnect();
            grid.removeEventListener("scroll", onGridScroll);
            proxy.removeEventListener("scroll", onProxyScroll);
        };
    }, [gridRef, rootRef, copyScroll, isFullScreen, isLoading, activeSheetName]);

    // Columns added or resized, or a new zoom: measured again, without listening anew.
    useEffect(() => { scheduleRef.current?.(); }, [contentWidth, zoom]);

    // The stand-in put where the grid is once it's laid out to new proportions,
    // unless it's the one being dragged.
    useLayoutEffect(() => {
        if (lockRef.current.source !== "proxy") copyScroll("grid");
    }, [copyScroll, bar.visible, bar.spacerWidth, bar.trackWidth, activeSheetName]);

    useEffect(() => () => cancelAnimationFrame(lockRef.current.raf), []);

    return { tabBarRef, proxyRef, bar };
}
