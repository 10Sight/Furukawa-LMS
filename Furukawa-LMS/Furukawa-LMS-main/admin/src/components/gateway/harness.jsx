/**
 * SVG building blocks for the harness drawings. Render inside an <svg>
 * with class "auth-harness" (and a data-signal) so the pulse styles in
 * gateway.css apply. Each SVG on a page needs a unique `patternId`.
 */

/**
 * One wire: dark outline, colour core and a highlight, drawn in on mount.
 * Optional layers: a red flicker per new `faultKey`, and a current pulse
 * (shown for the harness signal, or while the wire's group is active).
 */
export function Wire({ d, color, faultKey = 0, pulse = true }) {
  return (
    <>
      <path className="auth-wire" pathLength="1" d={d} strokeWidth="11" style={{ stroke: "var(--auth-wire-outline)" }} />
      <path className="auth-wire" pathLength="1" d={d} strokeWidth="8" style={{ stroke: color }} />
      <path
        className="auth-wire"
        pathLength="1"
        d={d}
        strokeWidth="1.5"
        transform="translate(0,-2)"
        style={{ stroke: "#fff", strokeOpacity: 0.35 }}
      />
      {faultKey > 0 && (
        <path key={faultKey} className="auth-fault" d={d} strokeWidth="8" style={{ stroke: "var(--auth-danger)" }} />
      )}
      {pulse && (
        <g className="auth-pulses">
          <path className="auth-pulse" pathLength="1" d={d} strokeWidth="3.5" style={{ stroke: "#fff" }} />
        </g>
      )}
    </>
  );
}

/** Ribbed sleeve with a clip at each end and an "FME·DG" label, over horizontal wires. */
export function Sleeve({ x, top, width, height, patternId }) {
  const labelX = x + width / 2;
  const labelY = top + height / 2;

  return (
    <g className="auth-sleeve">
      <defs>
        <pattern id={patternId} width="8" height="10" patternUnits="userSpaceOnUse">
          <rect width="8" height="10" style={{ fill: "var(--auth-sleeve)" }} />
          <rect width="3" height="10" style={{ fill: "var(--auth-sleeve-rib)" }} />
        </pattern>
      </defs>
      <rect x={x - 14} y={top + 3} width="7" height={height - 6} style={{ fill: "var(--auth-wire-outline)" }} />
      <rect x={x + width + 7} y={top + 3} width="7" height={height - 6} style={{ fill: "var(--auth-wire-outline)" }} />
      <rect
        x={x}
        y={top}
        width={width}
        height={height}
        rx="4"
        style={{ fill: `url(#${patternId})`, stroke: "var(--auth-wire-outline)", strokeWidth: 1.5 }}
      />
      <rect
        x={labelX - 33}
        y={labelY - 13}
        width="66"
        height="26"
        style={{ fill: "var(--auth-card)", stroke: "var(--auth-ink)", strokeWidth: 1.5 }}
      />
      <text
        x={labelX}
        y={labelY + 4}
        textAnchor="middle"
        className="font-plex-mono"
        style={{ fill: "var(--auth-fg)", fontSize: 11, fontWeight: 600 }}
      >
        FME·DG
      </text>
    </g>
  );
}
