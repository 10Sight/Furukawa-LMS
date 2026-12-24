import { test } from "node:test";
import assert from "node:assert/strict";
import { lockAspect, withViewSizes } from "./mediaGeometry.js";

test("lockAspect keeps the proportions, following the side pulled further", () => {
    assert.deepEqual(lockAspect(200, 100, { dw: 100, dh: 10 }), { dw: 100, dh: 50 });
    assert.deepEqual(lockAspect(200, 100, { dw: 10, dh: 100 }), { dw: 200, dh: 100 });
    assert.deepEqual(lockAspect(200, 100, { dw: -100, dh: 0 }), { dw: -100, dh: -50 });
    assert.deepEqual(lockAspect(200, 100, { dw: 0, dh: 0 }), { dw: 0, dh: 0 });
});

test("lockAspect stops at the smallest size without losing the proportions", () => {
    assert.deepEqual(lockAspect(200, 100, { dw: -500, dh: -500 }, 50), { dw: -100, dh: -50 });
});

test("withViewSizes changes only what is drawn, never the saved items", () => {
    const saved = Object.freeze([
        Object.freeze({ id: "a", type: "image", row: 1, col: 1, width: 100, height: 50 }),
        Object.freeze({ id: "b", type: "image", row: 2, col: 2, width: 30, height: 30 }),
    ]);
    const shown = withViewSizes(saved, { a: { width: 400, height: 200, row: 0 }, gone: { width: 1, height: 1 } });
    assert.deepEqual(shown[0], { id: "a", type: "image", row: 0, col: 1, width: 400, height: 200 });
    assert.equal(shown[1], saved[1]);
    assert.equal(shown.length, 2);
    assert.equal(saved[0].width, 100);
});

test("withViewSizes returns the same list when nothing in it is resized", () => {
    const saved = [{ id: "a", width: 1, height: 1 }];
    assert.equal(withViewSizes(saved, undefined), saved);
    assert.equal(withViewSizes(saved, {}), saved);
    assert.equal(withViewSizes(saved, { gone: { width: 9, height: 9 } }), saved);
});
