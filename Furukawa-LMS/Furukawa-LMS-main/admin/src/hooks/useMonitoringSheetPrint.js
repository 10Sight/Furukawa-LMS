import { useEffect } from "react";
import { flushSync } from "react-dom";

/**
 * Prints a monitoring sheet (16-Day, 3-Day or 10 Cycle) as A4 landscape pages.
 *
 * The on-screen sheet is far too wide for one page, so when printing starts a static copy split
 * into page-sized parts by `buildCopy` (see utils/monitoringSheetPrint.js) is added to <body>, and it is removed when printing ends. It listens to
 * the browser's print events, so the Print button, Ctrl+P and Save as PDF all behave the same.
 *
 * A sheet that shows its rows in pages passes `setShowAllRows`, a state setter that is switched on
 * only while the copy is made, so the print has every row. Both functions must be stable.
 */
export default function useMonitoringSheetPrint(sheetRef, buildCopy, setShowAllRows = null) {
    useEffect(() => {
        let copy = null;
        const removeCopy = () => {
            copy?.remove();
            copy = null;
        };
        const addCopy = () => {
            removeCopy();
            const sheet = sheetRef.current;
            // Not on screen (e.g. the Mentee Feedback tab is open): print the page as usual.
            if (!sheet || sheet.getClientRects().length === 0) return;
            // flushSync: the browser prints as soon as this handler returns.
            if (setShowAllRows) flushSync(() => setShowAllRows(true));
            try {
                copy = buildCopy(sheet);
            } finally {
                if (setShowAllRows) flushSync(() => setShowAllRows(false));
            }
            document.body.appendChild(copy);
        };
        window.addEventListener("beforeprint", addCopy);
        window.addEventListener("afterprint", removeCopy);
        return () => {
            window.removeEventListener("beforeprint", addCopy);
            window.removeEventListener("afterprint", removeCopy);
            removeCopy();
        };
    }, [sheetRef, buildCopy, setShowAllRows]);
}
