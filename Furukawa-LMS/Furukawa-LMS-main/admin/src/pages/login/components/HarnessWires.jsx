import { useLayoutEffect, useState } from "react";
import { PORTALS } from "@/components/gateway/constants.js";
import { Sleeve, Wire } from "@/components/gateway/harness.jsx";
import observeLayout, { sameOr } from "@/components/gateway/observeLayout.js";

const MIN_SPAN = 240; // below this gap the wires would look cramped; hide them

/**
 * Colour-coded wires from each portal tag to the pins of the login card's
 * connector, gathered under a corrugated sleeve. Positions are measured
 * from the DOM, so the drawing follows any layout, language or screen size.
 * Decorative only (aria-hidden); hidden below lg.
 *
 * `signal` (idle | focus | typing | sending | success) runs a current pulse
 * along the wires; each new `faultKey` flickers them red once; `active` (a
 * portal index) traces one wire and dims the rest. Motion lives in
 * login.css under prefers-reduced-motion: no-preference.
 *
 * `stage` is the positioned container element itself (from a callback ref
 * in state, not a ref object): a parent's ref is attached only after its
 * children's layout effects run, so a ref object would still be null here.
 */
export default function HarnessWires({ stage, sourceRefs, pinRefs, watch, signal = "idle", faultKey = 0, active = null }) {
  const [geo, setGeo] = useState(null);

  useLayoutEffect(() => {
    if (!stage) return undefined;
    let active = true;

    // Synchronous on purpose: this component renders after the tags and the
    // card, so their refs are attached when the layout effect runs.
    const measure = () => {
      if (!active) return;
      const s = stage.getBoundingClientRect();
      const sources = sourceRefs.current.map((el) => el?.getBoundingClientRect());
      const pins = pinRefs.current.map((el) => el?.getBoundingClientRect());
      const ready =
        sources.length === PORTALS.length &&
        pins.length === PORTALS.length &&
        [...sources, ...pins].every((r) => r && r.width > 0);
      if (!ready) {
        setGeo(null);
        return;
      }
      const wires = sources.map((r, i) => ({
        x0: r.right - s.left,
        y0: r.top + r.height / 2 - s.top,
        x1: pins[i].left - s.left,
        y1: pins[i].top + pins[i].height / 2 - s.top,
      }));
      const span = Math.min(...wires.map((w) => w.x1)) - Math.max(...wires.map((w) => w.x0));
      setGeo(sameOr(span < MIN_SPAN ? null : { width: s.width, height: s.height, wires, span }));
    };

    const stop = observeLayout(stage, [...sourceRefs.current, ...pinRefs.current], measure);
    return () => {
      active = false;
      stop();
    };
  }, [stage, sourceRefs, pinRefs, watch]);

  if (!geo) return null;

  const { wires, span, width, height } = geo;
  const x0 = Math.max(...wires.map((w) => w.x0));
  const x1 = Math.min(...wires.map((w) => w.x1));
  const sleeveW = Math.min(150, span * 0.24);
  const sleeveEnd = x1 - 34;
  const sleeveStart = sleeveEnd - sleeveW;
  const ys = wires.map((w) => w.y1);
  const top = Math.min(...ys) - 14;
  const bottom = Math.max(...ys) + 14;

  const pathFor = (w, i) => {
    const bendStart = x0 + span * 0.16 + i * 16;
    const bendEnd = Math.min(bendStart + Math.max(90, span * 0.22), sleeveStart - 24);
    const mid = (bendStart + bendEnd) / 2;
    return `M${w.x0} ${w.y0} H${bendStart} C${mid} ${w.y0} ${mid} ${w.y1} ${bendEnd} ${w.y1} H${w.x1}`;
  };

  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      data-signal={signal}
      className="auth-harness pointer-events-none absolute inset-0 hidden lg:block"
    >
      <g fill="none" strokeLinecap="round">
        {wires.map((w, i) => (
          <g
            key={PORTALS[i].code}
            data-active={active === i || undefined}
            className="transition-opacity duration-200"
            style={{ "--i": i, opacity: active === null || active === i ? 1 : 0.28 }}
          >
            <Wire d={pathFor(w, i)} color={PORTALS[i].wire} faultKey={faultKey} />
          </g>
        ))}
      </g>

      <Sleeve x={sleeveStart} top={top} width={sleeveW} height={bottom - top} patternId="auth-login-ribs" />
    </svg>
  );
}
