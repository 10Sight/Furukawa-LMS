import { test } from "node:test";
import assert from "node:assert/strict";
import {
    buildMediaClipboardPayload, buildClipboardPayload, isOwnClip, cloneMediaSnapshot, mediaWithin,
    removeMediaByIds, pasteRangeMedia, placeStandaloneMedia, MEDIA_PASTE_NUDGE,
} from "./clipboardInterop.js";

let n = 0;
const newId = () => `new-${++n}`;
const picture = (id, row, col, extra = {}) => ({ id, type: "image", src: "data:image/png;base64,AAA", row, col, offsetX: 4, offsetY: 6, width: 100, height: 80, ...extra });

test("cloneMediaSnapshot drops the id and shares nothing with the original", () => {
    const item = Object.freeze(picture("a", 1, 2, { rotation: 30, crop: { x: 0.1, y: 0, w: 0.5, h: 1 }, textStyle: { bold: true } }));
    const copy = cloneMediaSnapshot(item);
    assert.equal(copy.id, undefined);
    assert.deepEqual(copy.crop, item.crop);
    assert.notEqual(copy.crop, item.crop);
    assert.notEqual(copy.textStyle, item.textStyle);
    copy.crop.x = 0.9;
    assert.equal(item.crop.x, 0.1);
    assert.equal(copy.rotation, 30);
});

test("mediaWithin takes the items whose top-left cell is in the block", () => {
    const media = [picture("a", 2, 1), picture("b", 2, 3), picture("c", 5, 1), picture("d", 0, 0)];
    assert.deepEqual(mediaWithin(media, { minRow: 2, maxRow: 2, minCol: 1, maxCol: 1 }).map((m) => m.sourceId), ["a"]);
    const range = mediaWithin(media, { minRow: 1, maxRow: 4, minCol: 1, maxCol: 3 });
    assert.deepEqual(range.map((m) => [m.sourceId, m.relRow, m.relCol]), [["a", 1, 0], ["b", 1, 2]]);
    assert.equal(range[0].item.id, undefined);
    // A whole row, and a whole column.
    assert.deepEqual(mediaWithin(media, { minRow: 2, maxRow: 2, minCol: 0, maxCol: 16383 }).map((m) => m.sourceId), ["a", "b"]);
    assert.deepEqual(mediaWithin(media, { minRow: 0, maxRow: 1048575, minCol: 1, maxCol: 1 }).map((m) => m.sourceId), ["a", "c"]);
    assert.deepEqual(mediaWithin([], { minRow: 0, maxRow: 9, minCol: 0, maxCol: 9 }), []);
    assert.deepEqual(mediaWithin(undefined, { minRow: 0, maxRow: 9, minCol: 0, maxCol: 9 }), []);
});

test("removeMediaByIds keeps the same list when nothing goes", () => {
    const media = [picture("a", 0, 0), picture("b", 1, 1)];
    assert.equal(removeMediaByIds(media, new Set(["z"])), media);
    assert.equal(removeMediaByIds(media, []), media);
    assert.deepEqual(removeMediaByIds(media, ["a"]).map((m) => m.id), ["b"]);
});

test("pasteRangeMedia puts copies where the cells land, with ids of their own", () => {
    const existing = [picture("x", 9, 9)];
    const copied = mediaWithin([picture("a", 2, 1), picture("b", 3, 2)], { minRow: 2, maxRow: 3, minCol: 1, maxCol: 2 });
    const result = pasteRangeMedia(existing, copied, { row: 10, col: 5, maxRow: 99, maxCol: 99, newId });
    assert.equal(result.length, 3);
    assert.equal(result[0], existing[0]);
    assert.deepEqual(result.slice(1).map((m) => [m.row, m.col, m.offsetX, m.offsetY]), [[10, 5, 4, 6], [11, 6, 4, 6]]);
    assert.ok(result[1].id.startsWith("new-") && result[1].id !== result[2].id);
    assert.equal(pasteRangeMedia(existing, [], { row: 0, col: 0, maxRow: 9, maxCol: 9, newId }), existing);
});

test("a cut that lands partly on itself loses nothing", () => {
    // Cut A1:D5, paste at B2: the originals go first, then the moved copies are added.
    const media = [picture("a", 0, 0), picture("b", 4, 3), picture("other", 20, 20)];
    const copied = mediaWithin(media, { minRow: 0, maxRow: 4, minCol: 0, maxCol: 3 });
    const without = removeMediaByIds(media, copied.map((m) => m.sourceId));
    const result = pasteRangeMedia(without, copied, { row: 1, col: 1, maxRow: 99, maxCol: 99, newId });
    assert.deepEqual(result.map((m) => [m.row, m.col]), [[20, 20], [1, 1], [5, 4]]);
});

test("pasteRangeMedia keeps the copies on the sheet", () => {
    const copied = mediaWithin([picture("a", 0, 0), picture("b", 3, 3)], { minRow: 0, maxRow: 3, minCol: 0, maxCol: 3 });
    const result = pasteRangeMedia([], copied, { row: 98, col: 97, maxRow: 99, maxCol: 99, newId });
    assert.deepEqual(result.map((m) => [m.row, m.col]), [[98, 97], [99, 99]]);
});

test("placeStandaloneMedia on a cell keeps how far into its cell the original was", () => {
    const placed = placeStandaloneMedia(cloneMediaSnapshot(picture("a", 2, 2)), { row: 7, col: 3, maxRow: 99, maxCol: 99, newId });
    assert.deepEqual([placed.row, placed.col, placed.offsetX, placed.offsetY], [7, 3, 4, 6]);
    assert.ok(placed.id.startsWith("new-"));
});

test("placeStandaloneMedia beside a selected item fans repeated pastes out", () => {
    const snapshot = cloneMediaSnapshot(picture("a", 2, 2));
    const first = placeStandaloneMedia(snapshot, { row: 0, col: 0, beside: picture("a", 2, 2), maxRow: 99, maxCol: 99, newId });
    assert.deepEqual([first.row, first.col, first.offsetX, first.offsetY], [2, 2, 4 + MEDIA_PASTE_NUDGE, 6 + MEDIA_PASTE_NUDGE]);
    const second = placeStandaloneMedia(snapshot, { row: 0, col: 0, beside: first, maxRow: 99, maxCol: 99, newId });
    assert.deepEqual([second.offsetX, second.offsetY], [4 + 2 * MEDIA_PASTE_NUDGE, 6 + 2 * MEDIA_PASTE_NUDGE]);
    // A cut pasted back onto its own original: no nudge.
    const back = placeStandaloneMedia(snapshot, { row: 0, col: 0, beside: picture("a", 2, 2), nudge: 0, maxRow: 99, maxCol: 99, newId });
    assert.deepEqual([back.row, back.col, back.offsetX, back.offsetY], [2, 2, 4, 6]);
});

test("a copied picture is recognised on paste; a screenshot taken since is not", () => {
    const payload = buildMediaClipboardPayload();
    const own = { id: payload.id, text: payload.text, written: true };
    assert.equal(isOwnClip(own, { text: "", html: payload.html }), true);
    assert.equal(isOwnClip(own, { text: "", html: `<html><body><!--StartFragment-->${payload.html}<!--EndFragment--></body></html>` }), true);
    assert.equal(isOwnClip(own, { text: "", html: "" }), false);
    assert.equal(isOwnClip(own, { text: "something else", html: "<p>x</p>" }), false);
});

test("a copy too big for an HTML table is still recognised by its text", () => {
    const rows = Array.from({ length: 300 }, () => new Array(100).fill(""));
    const payload = buildClipboardPayload(rows);
    assert.equal(payload.html, null);
    assert.notEqual(payload.text, "");
    assert.equal(isOwnClip({ id: payload.id, text: payload.text, written: true }, { text: payload.text, html: "" }), true);
});
