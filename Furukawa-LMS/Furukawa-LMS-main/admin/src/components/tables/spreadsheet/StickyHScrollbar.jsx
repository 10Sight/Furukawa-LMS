import { cn } from "@/utils/classNames.js";
import { usesOverlayScrollbars } from "./useStickyHScroll.js";

/**
 * The stand-in scrollbar, inside the sheet-tab bar (which is positioned, being
 * sticky). Always there outside full screen, hidden while not needed, so it's
 * already in step with the grid when it shows.
 */
export default function StickyHScrollbar({ proxyRef, bar }) {
    const overlay = typeof document !== "undefined" && usesOverlayScrollbars();
    return (
        <div
            ref={proxyRef}
            aria-hidden="true"
            tabIndex={-1}
            className={cn(
                "absolute bottom-full overflow-x-auto overflow-y-hidden bg-white",
                !bar.visible && "invisible pointer-events-none",
                // Scrollbars that show only while scrolling: one that's always there.
                overlay && "[&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-track]:bg-slate-100 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-400",
            )}
            style={{ left: bar.left, width: bar.trackWidth || "100%" }}
        >
            <div style={{ width: bar.spacerWidth, height: 1 }} />
        </div>
    );
}
