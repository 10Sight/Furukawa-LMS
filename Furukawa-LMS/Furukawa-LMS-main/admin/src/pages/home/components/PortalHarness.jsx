import { useLayoutEffect, useState } from "react";
import { Sleeve, Wire } from "@/components/gateway/harness.jsx";
import observeLayout, { sameOr } from "@/components/gateway/observeLayout.js";

const RADIUS = 28; // bend radius where a wire turns down into its card
const SLEEVE_MAX = 110;
const SLEEVE_MIN = 80; // narrower than this and the label won't fit: draw no sleeve

/**
 * Wires from the CN-01 plug to the connector on top of each portal card.
 * Lanes are stacked so the leftmost card takes the bottom lane and no wire
 * crosses another. Positions are measured from the DOM, so it follows the
 * number of portals, language and screen size. Decorative (aria-hidden);
 * hidden below lg. `active` (a card index) traces one wire, dims the rest.
 *
 * `stage` is the positioned container element itself (from a callback ref
 * in state): a parent's ref object would still be null in this layout effect.
 */
export default function PortalHarness({ stage, pinRefs, connectorRefs, portals, active, watch }) {
  const [geo, setGeo] = useState(null);
  const count = portals.length;

  useLayoutEffect(() => {
    if (!stage || count === 0) return undefined;
    let alive = true;

    const measure = () => {
      if (!alive) return;
      const s = stage.getBoundingClientRect();
      const pins = pinRefs.current.slice(0, count).map((el) => el?.getBoundingClientRect());
      const conns = connectorRefs.current.slice(0, count).map((el) => el?.getBoundingClientRect());
      if (![...pins, ...conns].every((r) => r && r.width > 0)) {
        setGeo(null);
        return;
      }
      // Pins run top to bottom; card k uses pin (count - 1 - k).
      const wires = conns.map((c, k) => {
        const pin = pins[count - 1 - k];
        return {
          x0: pin.right - s.left,
          y: pin.top + pin.height / 2 - s.top,
          cx: c.left + c.width / 2 - s.left,
          cy: c.top - s.top,
        };
      });
      const x0 = wires[0].x0;
      const ys = wires.map((w) => w.y);
      const sleeveX = x0 + 22;
      const room = Math.min(...wires.map((w) => w.cx)) - RADIUS - 22 - sleeveX - 14;
      const sleeveW = Math.min(SLEEVE_MAX, room);
      const fits = wires.every((w) => w.cx - RADIUS > x0 + 12 && w.cy - w.y >= RADIUS);
      setGeo(sameOr(
        fits
          ? {
              width: s.width,
              height: s.height,
              wires,
              sleeve: sleeveW >= SLEEVE_MIN ? { x: sleeveX, w: sleeveW, top: Math.min(...ys) - 14, bottom: Math.max(...ys) + 14 } : null,
            }
          : null,
      ));
    };

    const stop = observeLayout(stage, [...pinRefs.current, ...connectorRefs.current], measure);
    return () => {
      alive = false;
      stop();
    };
  }, [stage, pinRefs, connectorRefs, count, watch]);

  if (!geo) return null;

  const { wires, sleeve, width, height } = geo;

  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      data-signal="idle"
      className="auth-harness pointer-events-none absolute inset-0 hidden lg:block"
    >
      <g fill="none" strokeLinecap="round">
        {wires.map((w, k) => (
          <g
            key={portals[k].code}
            data-active={active === k || undefined}
            className="transition-opacity duration-200"
            style={{ "--i": k, opacity: active === null || active === k ? 1 : 0.28 }}
          >
            <Wire
              d={`M${w.x0} ${w.y} H${w.cx - RADIUS} Q${w.cx} ${w.y} ${w.cx} ${w.y + RADIUS} V${w.cy}`}
              color={portals[k].wire}
            />
          </g>
        ))}
      </g>

      {sleeve && (
        <Sleeve
          x={sleeve.x}
          top={sleeve.top}
          width={sleeve.w}
          height={sleeve.bottom - sleeve.top}
          patternId="auth-landing-ribs"
        />
      )}
    </svg>
  );
}
