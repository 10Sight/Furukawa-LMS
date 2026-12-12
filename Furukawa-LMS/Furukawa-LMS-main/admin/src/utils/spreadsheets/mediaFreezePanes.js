// Floating media (pictures, videos, shapes) on a sheet with frozen panes.
//
// Freezing splits the grid into four panes, the way Excel does:
//   corner   rows above the freeze, columns left of it: never scrolls
//   rows     rows above the freeze, the other columns: scrolls left/right only
//   cols     columns left of the freeze, the other rows: scrolls up/down only
//   body     everything else: scrolls both ways
// An item belongs to the pane of the cell it is anchored to, moves the way
// that pane does, and is clipped to it, so it never paints over another pane.
// A single z-index can't do this alone: an item in the frozen rows has to be
// above the frozen-row cells but below the frozen columns, and an item in the
// frozen columns the other way round, so each pane is clipped as well.
//
// Every coordinate here is in the sheet's authored pixels (colOffsets /
// rowOffsets, which start after the row and column headers).

// The grid's stacking order, bottom to top. Everything lives inside the grid's
// own stacking context (it is `isolation: isolate`), so none of these numbers
// compete with the toolbar, the sheet tabs or popovers outside it.
export const GRID_Z = Object.freeze({
    // An ordinary cell's own overlays (comment marker 1, filter button 4,
    // live co-editors 5) sit below everything here.
    MEDIA_BODY: 6,
    CELL_EDITOR: 8,          // a body cell's editor and fill handle, above body media
    FROZEN_CELL: 10,
    MEDIA_ROWS_COLS: 14,     // the frozen-rows and frozen-columns panes' media
    FROZEN_CELL_EDIT: 16,    // a frozen cell being edited, above its pane's media
    FROZEN_CORNER: 20,
    MEDIA_CORNER: 24,
    FROZEN_CORNER_EDIT: 26,
    ROW_HEADER: 30,
    ROW_HEADER_FROZEN: 35,
    COL_HEADER: 40,
    COL_HEADER_FROZEN: 45,
    CORNER_HEADER: 50,
    MEDIA_LIFTED: 55,        // an item being dragged, resized or turned: free of its pane
});

// Which pane an item belongs to: by the cell it is anchored to.
export function mediaPane(item, freezeRows, freezeCols) {
    return {
        rows: freezeRows > 0 && item.row < freezeRows,
        cols: freezeCols > 0 && item.col < freezeCols,
    };
}

// The z-index of a pane's media. A selected item goes one above the others in
// its pane, so its handles aren't hidden under a neighbour.
export function mediaPaneZ(pane, { lifted = false, raised = false } = {}) {
    if (lifted) return GRID_Z.MEDIA_LIFTED;
    const base = pane.rows && pane.cols ? GRID_Z.MEDIA_CORNER : pane.rows || pane.cols ? GRID_Z.MEDIA_ROWS_COLS : GRID_Z.MEDIA_BODY;
    return base + (raised ? 1 : 0);
}

// The style of the box that holds a pane's media and moves the way the pane
// does: sticky along each frozen axis, clipped at the freeze line. `freezeX` /
// `freezeY` are where the frozen columns / rows end. While an item is lifted
// its box keeps moving the same way but stops clipping, so the item can be
// dragged across the freeze line without vanishing at it.
export function mediaPaneStyle(pane, freezeX, freezeY, { lifted = false } = {}) {
    if (!pane.rows && !pane.cols) return null;
    const clip = lifted ? "visible" : "clip";
    if (pane.rows && pane.cols) return { position: "sticky", top: 0, left: 0, width: freezeX, height: freezeY, overflow: clip };
    if (pane.rows) return { position: "sticky", top: 0, height: freezeY, overflowY: clip };
    return { position: "sticky", left: 0, width: freezeX, height: "100%", overflowX: clip };
}

// Where a point the user sees at (vx, vy) in the grid's viewport is on the
// sheet. In a frozen area the view doesn't scroll, so the point is where it
// is; past it, the scroll is added. Pass freezeX / freezeY only when columns /
// rows are frozen (null otherwise): with nothing frozen, all of it scrolls.
export function unprojectViewportPoint(vx, vy, { scrollLeft, scrollTop, freezeX = null, freezeY = null }) {
    return {
        sheetX: freezeX != null && vx < freezeX ? vx : vx + scrollLeft,
        sheetY: freezeY != null && vy < freezeY ? vy : vy + scrollTop,
    };
}

// Where a dropped item lands on the sheet. (left, top) is its box in its own
// pane's coordinates (the sheet position it had plus how far it was dragged);
// the pane decides how far it was scrolled when the user let go of it.
export function mediaDropPoint(left, top, pane, { scrollLeft, scrollTop, freezeX = null, freezeY = null }) {
    const vx = pane.cols ? left : left - scrollLeft;
    const vy = pane.rows ? top : top - scrollTop;
    const { sheetX, sheetY } = unprojectViewportPoint(vx, vy, { scrollLeft, scrollTop, freezeX, freezeY });
    return { left: sheetX, top: sheetY };
}
