import React, { useMemo } from 'react';

export function StarIcon({ color, size = 36, className = '' }) {
  const styles = {
    yellow: { fill: '#FFE600', stroke: '#374151' },
    green: { fill: '#4ADE80', stroke: '#15803D' },
    blue: { fill: '#4A7BB0', stroke: '#111827' },
  };
  const config = styles[color] || styles.yellow;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={`inline-block select-none ${className}`}
      style={{ verticalAlign: 'middle', overflow: 'visible' }}
    >
      <polygon
        points="12,1.8 15.15,8.8 22.8,9.5 17.1,14.6 18.8,22.2 12,18.2 5.2,22.2 6.9,14.6 1.2,9.5 8.85,8.8"
        fill={config.fill}
        stroke={config.stroke}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function AuditerPlanArrows({ width, height, form, values }) {
  const arrowId = 'auditer-plan-arrow';

  const colLefts = useMemo(() => {
    let acc = 0;
    return form.columnWidths.map((w) => {
      const left = acc;
      acc += w;
      return left;
    });
  }, [form.columnWidths]);

  const rowTops = useMemo(() => {
    let acc = 0;
    return form.rowHeights.map((h) => {
      const top = acc;
      acc += h;
      return top;
    });
  }, [form.rowHeights]);

  const monthColumns = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'];

  const arrows = useMemo(() => {
    const list = [];
    for (let r = 4; r <= 49; r++) {
      const rowIndex = r - 1;
      const rowTop = rowTops[rowIndex];
      const rowHeight = form.rowHeights[rowIndex];
      const centerY = rowTop + rowHeight / 2;

      const stars = [];
      monthColumns.forEach((colLetter, idx) => {
        const address = `${colLetter}${r}`;
        const val = values[address];
        if (['yellow', 'green', 'blue'].includes(val)) {
          const colIndex = 6 + idx;
          const colLeft = colLefts[colIndex];
          const colWidth = form.columnWidths[colIndex];
          const centerX = colLeft + colWidth / 2;
          stars.push({ colLetter, colIndex, centerX, color: val, address });
        }
      });

      if (stars.length >= 2) {
        const pairs = [];
        const used = new Set();

        // 1. Primary rule (as in standard audit matrices & screenshot):
        // Connect blue (delayed / rescheduled) star to the green (actual conducted) star in the same row
        for (let i = 0; i < stars.length; i++) {
          if (used.has(i)) continue;
          if (stars[i].color === 'blue') {
            for (let j = i + 1; j < stars.length; j++) {
              if (!used.has(j) && stars[j].color === 'green') {
                pairs.push([stars[i], stars[j]]);
                used.add(i);
                used.add(j);
                break;
              }
            }
          }
        }

        // 2. If exactly 2 stars in the row (e.g., in Plan row or general range), connect them directly
        if (pairs.length === 0 && stars.length === 2) {
          pairs.push([stars[0], stars[1]]);
          used.add(0);
          used.add(1);
        } else {
          // 3. Check any remaining stars not already paired
          const remaining = stars
            .map((s, idx) => ({ s, idx }))
            .filter((item) => !used.has(item.idx));

          if (remaining.length === 2) {
            pairs.push([remaining[0].s, remaining[1].s]);
          } else if (remaining.length >= 2 && remaining.length % 2 === 0) {
            for (let k = 0; k < remaining.length; k += 2) {
              pairs.push([remaining[k].s, remaining[k + 1].s]);
            }
          }
        }

        pairs.forEach(([first, second]) => {
          const startX = first.centerX + 15;
          const endX = second.centerX - 15;
          if (endX > startX + 6) {
            list.push({
              id: `arrow-row-${r}-${first.colLetter}-${second.colLetter}`,
              x1: startX,
              y1: centerY,
              x2: endX,
              y2: centerY,
            });
          }
        });
      }
    }
    return list;
  }, [values, colLefts, rowTops, form.columnWidths, form.rowHeights]);

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: `${width}px`,
        height: `${height}px`,
        zIndex: 25,
        pointerEvents: 'none',
        overflow: 'visible',
      }}
      viewBox={`0 0 ${width} ${height}`}
    >
      <defs>
        <marker
          id={arrowId}
          markerWidth="10"
          markerHeight="10"
          refX="9"
          refY="5"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#000000" />
        </marker>
      </defs>
      {arrows.map((arr) => (
        <line
          key={arr.id}
          x1={arr.x1}
          y1={arr.y1}
          x2={arr.x2}
          y2={arr.y2}
          stroke="#000000"
          strokeWidth="2"
          strokeLinecap="round"
          markerEnd={`url(#${arrowId})`}
        />
      ))}
    </svg>
  );
}
