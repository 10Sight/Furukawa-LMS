import { test } from "node:test";
import assert from "node:assert/strict";
import { stickyHScrollMetrics, mapScrollPosition } from "./gridViewport.js";

// A grid 1000px wide on screen at 100% zoom, with a 15px vertical scrollbar,
// whose columns are twice as wide as what it shows, half hidden behind the tabs.
const base = {
    isFullScreen: false,
    scrollWidth: 1970, clientWidth: 985, offsetWidth: 1000,
    gridLeft: 109, gridWidth: 1000, gridBottom: 900,
    tabBarLeft: 108, tabBarTop: 700,
};

test("shows while the grid's own scrollbar is behind the tabs", () => {
    const m = stickyHScrollMetrics(base);
    assert.equal(m.visible, true);
    assert.equal(m.left, 1);
    assert.equal(m.trackWidth, 985);
    assert.equal(m.spacerWidth, 1970);
});

test("hidden in full screen", () => {
    assert.equal(stickyHScrollMetrics({ ...base, isFullScreen: true }).visible, false);
});

test("hidden when the columns fit", () => {
    assert.equal(stickyHScrollMetrics({ ...base, scrollWidth: 985 }).visible, false);
    assert.equal(stickyHScrollMetrics({ ...base, scrollWidth: 986 }).visible, false);
    assert.equal(stickyHScrollMetrics({ ...base, scrollWidth: 987 }).visible, true);
});

test("hands over once the grid's bottom reaches the tabs", () => {
    assert.equal(stickyHScrollMetrics({ ...base, gridBottom: 702 }).visible, true);
    assert.equal(stickyHScrollMetrics({ ...base, gridBottom: 701 }).visible, false);
    assert.equal(stickyHScrollMetrics({ ...base, gridBottom: 650 }).visible, false);
});

test("hidden before anything is measured", () => {
    const m = stickyHScrollMetrics({ ...base, scrollWidth: 0, clientWidth: 0, offsetWidth: 0, gridWidth: 0 });
    assert.deepEqual([m.visible, m.trackWidth, m.spacerWidth], [false, 0, 0]);
});

test("keeps the grid's proportions at any zoom", () => {
    // 50%: the grid's own pixels are twice the screen's.
    const half = stickyHScrollMetrics({ ...base, scrollWidth: 3940, clientWidth: 1970, offsetWidth: 2000 });
    assert.equal(half.trackWidth, 985);
    assert.equal(half.spacerWidth, 1970);
    // 200%: half the screen's.
    const double = stickyHScrollMetrics({ ...base, scrollWidth: 985, clientWidth: 492.5, offsetWidth: 500 });
    assert.equal(double.trackWidth, 985);
    assert.equal(double.spacerWidth, 1970);
});

test("follows a narrower grid (PivotTable Fields panel open)", () => {
    const m = stickyHScrollMetrics({ ...base, gridWidth: 700, scrollWidth: 2000, clientWidth: 685, offsetWidth: 700 });
    assert.equal(m.trackWidth, 685);
    assert.equal(m.spacerWidth, 2000);
});

test("mapScrollPosition carries the position by how far along it is", () => {
    assert.equal(mapScrollPosition(0, 1000, 500), 0);
    assert.equal(mapScrollPosition(500, 1000, 500), 250);
    assert.equal(mapScrollPosition(1000, 1000, 500), 500);
});

test("mapScrollPosition stays within the target", () => {
    assert.equal(mapScrollPosition(1200, 1000, 500), 500);
    assert.equal(mapScrollPosition(-10, 1000, 500), 0);
    assert.equal(mapScrollPosition(300, 0, 500), 0);
    assert.equal(mapScrollPosition(300, -5, 500), 0);
    assert.equal(mapScrollPosition(300, 1000, 0), 0);
});
