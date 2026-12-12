import { test } from "node:test";
import assert from "node:assert/strict";
import { GRID_Z, mediaPane, mediaPaneZ, mediaPaneStyle, unprojectViewportPoint, mediaDropPoint } from "./mediaFreezePanes.js";

// Frozen at C3: rows 1–2 and columns A–B. Row header 40px wide, column header
// row 28px tall, so with 96px columns and 28px rows the frozen columns end at
// 40 + 2 * 96 = 232 and the frozen rows at 28 + 2 * 28 = 84.
const FREEZE_X = 232, FREEZE_Y = 84;
const scrolled = { scrollLeft: 500, scrollTop: 300, freezeX: FREEZE_X, freezeY: FREEZE_Y };

test("nothing frozen: every item is in the body", () => {
    assert.deepEqual(mediaPane({ row: 0, col: 0 }, 0, 0), { rows: false, cols: false });
    assert.deepEqual(mediaPane({ row: 40, col: 9 }, 0, 0), { rows: false, cols: false });
});

test("an item belongs to the pane of its anchor cell", () => {
    assert.deepEqual(mediaPane({ row: 0, col: 0 }, 2, 2), { rows: true, cols: true });   // A1: corner
    assert.deepEqual(mediaPane({ row: 0, col: 3 }, 2, 2), { rows: true, cols: false });  // D1: frozen rows
    assert.deepEqual(mediaPane({ row: 4, col: 0 }, 2, 2), { rows: false, cols: true });  // A5: frozen columns
    assert.deepEqual(mediaPane({ row: 4, col: 4 }, 2, 2), { rows: false, cols: false }); // E5: body
    // The freeze line itself is in the scrolling part.
    assert.deepEqual(mediaPane({ row: 2, col: 2 }, 2, 2), { rows: false, cols: false });
});

test("pane media sits between the cells of its pane and the next pane up", () => {
    const body = mediaPaneZ({ rows: false, cols: false });
    const rows = mediaPaneZ({ rows: true, cols: false });
    const cols = mediaPaneZ({ rows: false, cols: true });
    const corner = mediaPaneZ({ rows: true, cols: true });
    assert.ok(body < GRID_Z.CELL_EDITOR && GRID_Z.CELL_EDITOR < GRID_Z.FROZEN_CELL);
    assert.ok(GRID_Z.FROZEN_CELL < rows && rows === cols && rows < GRID_Z.FROZEN_CELL_EDIT);
    assert.ok(GRID_Z.FROZEN_CELL_EDIT < GRID_Z.FROZEN_CORNER);
    assert.ok(GRID_Z.FROZEN_CORNER < corner && corner < GRID_Z.FROZEN_CORNER_EDIT);
    assert.ok(GRID_Z.FROZEN_CORNER_EDIT < GRID_Z.ROW_HEADER);
    // A selected item is raised over its neighbours but stays in its band.
    assert.ok(mediaPaneZ({ rows: false, cols: false }, { raised: true }) < GRID_Z.CELL_EDITOR);
    assert.ok(mediaPaneZ({ rows: true, cols: false }, { raised: true }) < GRID_Z.FROZEN_CELL_EDIT);
    assert.ok(mediaPaneZ({ rows: true, cols: true }, { raised: true }) < GRID_Z.FROZEN_CORNER_EDIT);
    // Lifted for a gesture: over everything, headers included.
    assert.ok(mediaPaneZ({ rows: false, cols: false }, { lifted: true }) > GRID_Z.CORNER_HEADER);
});

test("each frozen pane sticks along its frozen axes and clips at the freeze line", () => {
    assert.equal(mediaPaneStyle({ rows: false, cols: false }, FREEZE_X, FREEZE_Y), null);
    assert.deepEqual(mediaPaneStyle({ rows: true, cols: false }, FREEZE_X, FREEZE_Y),
        { position: "sticky", top: 0, height: FREEZE_Y, overflowY: "clip" });
    assert.deepEqual(mediaPaneStyle({ rows: false, cols: true }, FREEZE_X, FREEZE_Y),
        { position: "sticky", left: 0, width: FREEZE_X, height: "100%", overflowX: "clip" });
    assert.deepEqual(mediaPaneStyle({ rows: true, cols: true }, FREEZE_X, FREEZE_Y),
        { position: "sticky", top: 0, left: 0, width: FREEZE_X, height: FREEZE_Y, overflow: "clip" });
});

test("a lifted item keeps its pane's movement but isn't clipped", () => {
    assert.equal(mediaPaneStyle({ rows: true, cols: true }, FREEZE_X, FREEZE_Y, { lifted: true }).overflow, "visible");
    assert.equal(mediaPaneStyle({ rows: true, cols: false }, FREEZE_X, FREEZE_Y, { lifted: true }).overflowY, "visible");
    assert.equal(mediaPaneStyle({ rows: false, cols: true }, FREEZE_X, FREEZE_Y, { lifted: true }).overflowX, "visible");
});

test("unprojecting: frozen areas don't scroll, the rest does", () => {
    assert.deepEqual(unprojectViewportPoint(100, 50, scrolled), { sheetX: 100, sheetY: 50 });
    assert.deepEqual(unprojectViewportPoint(300, 50, scrolled), { sheetX: 800, sheetY: 50 });
    assert.deepEqual(unprojectViewportPoint(100, 200, scrolled), { sheetX: 100, sheetY: 500 });
    assert.deepEqual(unprojectViewportPoint(300, 200, scrolled), { sheetX: 800, sheetY: 500 });
});

test("unprojecting with nothing frozen adds the scroll everywhere, even over the headers", () => {
    const opts = { scrollLeft: 500, scrollTop: 300 };
    assert.deepEqual(unprojectViewportPoint(20, 10, opts), { sheetX: 520, sheetY: 310 });
});

test("dropping a body item onto the frozen columns while scrolled lands in them, not further right", () => {
    // Was at sheet (900, 600): on screen at (400, 300). Dragged 250px left, 200px up
    // (to screen y 100, still below the frozen rows).
    const body = { rows: false, cols: false };
    assert.deepEqual(mediaDropPoint(900 - 250, 600 - 200, body, scrolled), { left: 150, top: 400 });
    // ...and onto the frozen corner.
    assert.deepEqual(mediaDropPoint(900 - 250, 600 - 250, body, scrolled), { left: 150, top: 50 });
});

test("dropping a corner item out into the body adds the scroll", () => {
    // At sheet (60, 40), which is where it shows. Dragged 300px right, 200px down.
    const corner = { rows: true, cols: true };
    assert.deepEqual(mediaDropPoint(360, 240, corner, scrolled), { left: 860, top: 540 });
    // A small move that stays inside the corner changes only by the move.
    assert.deepEqual(mediaDropPoint(70, 45, corner, scrolled), { left: 70, top: 45 });
});

test("frozen-rows and frozen-columns items scroll along one axis only", () => {
    // Frozen rows: shows at x - scrollLeft, y. Dragged within the pane.
    assert.deepEqual(mediaDropPoint(820, 40, { rows: true, cols: false }, scrolled), { left: 820, top: 40 });
    // Frozen columns: shows at x, y - scrollTop.
    assert.deepEqual(mediaDropPoint(100, 520, { rows: false, cols: true }, scrolled), { left: 100, top: 520 });
});

test("with nothing frozen a drop is the old arithmetic: position plus drag", () => {
    const opts = { scrollLeft: 500, scrollTop: 300 };
    assert.deepEqual(mediaDropPoint(530, 320, { rows: false, cols: false }, opts), { left: 530, top: 320 });
});
