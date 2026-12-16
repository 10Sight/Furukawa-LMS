/**
 * Calls `measure` now and whenever the harness drawing's anchors may have
 * moved: size changes (ResizeObserver), fonts loading, the window load
 * event, entry animations or transitions finishing inside `stage` (these
 * move elements without resizing anything), plus two late passes for
 * styles that arrive after the first paint. Returns a cleanup function.
 */
export default function observeLayout(stage, elements, measure) {
  measure();

  const observer = new ResizeObserver(measure);
  observer.observe(stage);
  elements.forEach((el) => el && observer.observe(el));

  // Ignore the drawing's own animations (draw-in, pulse, flicker).
  const onSettled = (event) => {
    if (!event.target.closest?.(".auth-harness")) measure();
  };
  stage.addEventListener("animationend", onSettled);
  stage.addEventListener("transitionend", onSettled);
  window.addEventListener("load", measure);
  document.fonts?.ready.then(measure);
  const timers = [300, 1000].map((ms) => setTimeout(measure, ms));

  return () => {
    observer.disconnect();
    stage.removeEventListener("animationend", onSettled);
    stage.removeEventListener("transitionend", onSettled);
    window.removeEventListener("load", measure);
    timers.forEach(clearTimeout);
  };
}

/** Keeps the previous geometry object when nothing changed, to skip re-renders. */
export const sameOr = (next) => (prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
