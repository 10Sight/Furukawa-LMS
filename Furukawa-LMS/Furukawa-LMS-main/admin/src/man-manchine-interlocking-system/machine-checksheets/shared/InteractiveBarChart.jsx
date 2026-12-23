import React, { useMemo, useState } from 'react';

function computeNiceMax(rawMax) {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let niceNorm = 10;
  if (normalized <= 1) niceNorm = 1;
  else if (normalized <= 1.2) niceNorm = 1.2;
  else if (normalized <= 1.5) niceNorm = 1.5;
  else if (normalized <= 2) niceNorm = 2;
  else if (normalized <= 2.5) niceNorm = 2.5;
  else if (normalized <= 3) niceNorm = 3;
  else if (normalized <= 4) niceNorm = 4;
  else if (normalized <= 5) niceNorm = 5;
  else if (normalized <= 6) niceNorm = 6;
  else if (normalized <= 8) niceNorm = 8;
  return Math.ceil(niceNorm * magnitude);
}

function formatAxisTick(val, integerOnly = false) {
  if (val === 0) return '0';
  if (val >= 1000) {
    const k = val / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return integerOnly ? String(Math.round(val)) : String(val);
}

/**
 * Native HTML/CSS Bar Chart where every bar column is a real <button>.
 * Immune to SVG DOM-replacement click drops during live SSE updates or remote desktop (UltraViewer).
 */
export function NativeBarChart({
  data = [],
  valueKey = 'activeValue',
  targetKey = null,
  labelKey = 'label',
  subLabelKey = 'subLabel',
  getBarColor = () => '#2563eb',
  onBarClick = null,
  renderTooltip = null,
  height = 380,
  barMinWidth = 76,
  barWidthPx = 44,
  valuePosition = 'center',
  integerYAxis = false,
  emptyText = 'No data available for the selected filter.',
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const { maxVal, ticks } = useMemo(() => {
    let rawMax = 0;
    for (const item of data) {
      const v = Number(item?.[valueKey] || 0);
      const t = targetKey ? Number(item?.[targetKey] || 0) : 0;
      if (v > rawMax) rawMax = v;
      if (t > rawMax) rawMax = t;
    }
    const nice = computeNiceMax(rawMax * 1.12);
    return {
      maxVal: nice,
      ticks: [nice, Math.round(nice * 0.75), Math.round(nice * 0.5), Math.round(nice * 0.25), 0],
    };
  }, [data, valueKey, targetKey]);

  if (!data || data.length === 0) {
    return (
      <div className="w-full h-[240px] flex items-center justify-center text-xs font-medium text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-xl">
        {emptyText}
      </div>
    );
  }

  const plotHeight = Math.max(180, height - 74);

  return (
    <div className="w-full overflow-x-auto overflow-y-visible pb-2 select-none">
      <div
        className="flex items-stretch"
        style={{ minWidth: `${Math.max(520, data.length * barMinWidth + 56)}px` }}
      >
        {/* Y-Axis */}
        <div
          className="w-12 shrink-0 flex flex-col justify-between items-end pr-2 text-xs font-semibold text-slate-500"
          style={{ height: `${plotHeight}px`, marginTop: '24px' }}
        >
          {ticks.map((t, i) => (
            <span key={i} className="leading-none -translate-y-1/2">
              {formatAxisTick(t, integerYAxis)}
            </span>
          ))}
        </div>

        {/* Plot + X-Axis */}
        <div className="flex-1 flex flex-col relative">
          {/* Plot area */}
          <div className="relative flex items-end border-b border-slate-300" style={{ height: `${plotHeight}px`, marginTop: '24px' }}>
            {/* Horizontal gridlines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
              {ticks.map((_, i) => (
                <div key={i} className="w-full border-t border-dashed border-slate-200/90" />
              ))}
            </div>

            {/* Interactive Bar Columns */}
            <div className="relative z-10 flex items-end w-full h-full">
              {data.map((item, idx) => {
                const val = Math.max(0, Number(item?.[valueKey] || 0));
                const tgt = targetKey ? Math.max(0, Number(item?.[targetKey] || 0)) : 0;
                const barPct = maxVal > 0 ? Math.min(100, (val / maxVal) * 100) : 0;
                const tgtPct = maxVal > 0 ? Math.min(100, (tgt / maxVal) * 100) : 0;
                const color = getBarColor(item, idx);
                const isHovered = hoveredIdx === idx;
                const clickable = typeof onBarClick === 'function';

                return (
                  <button
                    key={item?.[labelKey] || idx}
                    type="button"
                    onClick={clickable ? () => onBarClick(item, idx) : undefined}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                    className={`relative flex-1 h-full flex flex-col items-center justify-end p-0 border-0 bg-transparent outline-none transition-colors ${
                      clickable ? 'cursor-pointer' : 'cursor-default'
                    } ${isHovered ? 'bg-slate-100/75 rounded-t-lg' : ''}`}
                    style={{ minWidth: `${barMinWidth}px`, touchAction: 'manipulation' }}
                  >
                    {/* Floating Tooltip on Hover */}
                    {isHovered && renderTooltip && (
                      <div
                        className={`absolute top-1 z-40 pointer-events-none ${
                          idx >= data.length - 2 ? 'right-1' : idx <= 1 ? 'left-1' : 'left-1/2 -translate-x-1/2'
                        }`}
                      >
                        {renderTooltip(item)}
                      </div>
                    )}

                    {/* Target Marker Line & Label */}
                    {targetKey && tgt > 0 && (
                      <div
                        className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none z-20"
                        style={{ bottom: `${tgtPct}%` }}
                      >
                        <span className="text-[11px] font-extrabold text-slate-900 bg-white/90 px-1 rounded leading-tight mb-0.5 shadow-[0_0_2px_#fff]">
                          {tgt.toLocaleString()}
                        </span>
                        <div className="w-11 h-[3.5px] rounded-full bg-slate-900" />
                      </div>
                    )}

                    {/* Top Value Label (when valuePosition === 'top' or bar is very short) */}
                    {(valuePosition === 'top' || barPct < 14) && (
                      <span
                        className="text-xs font-extrabold text-slate-900 mb-1 pointer-events-none z-10"
                      >
                        {val.toLocaleString()}
                      </span>
                    )}

                    {/* Bar */}
                    <div
                      className={`rounded-t-md flex items-center justify-center transition-opacity pointer-events-none ${
                        isHovered ? 'opacity-90 ring-2 ring-slate-900/20' : ''
                      }`}
                      style={{
                        width: `${barWidthPx}px`,
                        height: val > 0 ? `${Math.max(4, barPct)}%` : '0%',
                        backgroundColor: color,
                      }}
                    >
                      {valuePosition === 'center' && barPct >= 14 && (
                        <span className="text-[12px] font-extrabold text-white pointer-events-none px-0.5">
                          {val.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* X-Axis Labels */}
          <div className="flex items-start w-full pt-2">
            {data.map((item, idx) => {
              const clickable = typeof onBarClick === 'function';
              return (
                <button
                  key={item?.[labelKey] || idx}
                  type="button"
                  onClick={clickable ? () => onBarClick(item, idx) : undefined}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                  className={`flex-1 flex flex-col items-center text-center p-0 border-0 bg-transparent outline-none ${
                    clickable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  style={{ minWidth: `${barMinWidth}px`, touchAction: 'manipulation' }}
                >
                  <span className="text-[13px] font-extrabold text-slate-800 leading-tight">
                    {item?.[labelKey]}
                  </span>
                  {subLabelKey && item?.[subLabelKey] && (
                    <span className="text-[11px] font-semibold text-slate-500 leading-tight mt-0.5">
                      {item[subLabelKey]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Native HTML/CSS Grouped Bar Chart (used for All-Shifts Hourly view: 3 shift bars per hour).
 */
export function NativeGroupedBarChart({
  data = [],
  groups = [],
  labelKey = 'shortHour',
  subLabelKey = 'slotLabel',
  onGroupBarClick = null,
  renderTooltip = null,
  height = 360,
  slotMinWidth = 136,
  emptyText = 'No hourly data available.',
}) {
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState(null);

  const { maxVal, ticks } = useMemo(() => {
    let rawMax = 0;
    for (const item of data) {
      for (const g of groups) {
        const v = Number(item?.[g.key] || 0);
        const t = g.targetKey ? Number(item?.[g.targetKey] || 0) : 0;
        if (v > rawMax) rawMax = v;
        if (t > rawMax) rawMax = t;
      }
    }
    const nice = computeNiceMax(rawMax * 1.15);
    return {
      maxVal: nice,
      ticks: [nice, Math.round(nice * 0.75), Math.round(nice * 0.5), Math.round(nice * 0.25), 0],
    };
  }, [data, groups]);

  if (!data || data.length === 0) {
    return (
      <div className="w-full h-[240px] flex items-center justify-center text-xs font-medium text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-xl">
        {emptyText}
      </div>
    );
  }

  const plotHeight = Math.max(180, height - 74);

  return (
    <div className="w-full overflow-x-auto overflow-y-visible pb-2 select-none">
      <div
        className="flex items-stretch"
        style={{ minWidth: `${Math.max(580, data.length * slotMinWidth + 56)}px` }}
      >
        {/* Y-Axis */}
        <div
          className="w-12 shrink-0 flex flex-col justify-between items-end pr-2 text-xs font-semibold text-slate-500"
          style={{ height: `${plotHeight}px`, marginTop: '24px' }}
        >
          {ticks.map((t, i) => (
            <span key={i} className="leading-none -translate-y-1/2">
              {formatAxisTick(t, true)}
            </span>
          ))}
        </div>

        {/* Plot + X-Axis */}
        <div className="flex-1 flex flex-col relative">
          <div className="relative flex items-end border-b border-slate-300" style={{ height: `${plotHeight}px`, marginTop: '24px' }}>
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
              {ticks.map((_, i) => (
                <div key={i} className="w-full border-t border-dashed border-slate-200/90" />
              ))}
            </div>

            <div className="relative z-10 flex items-end w-full h-full">
              {data.map((item, idx) => {
                const isHovered = hoveredSlotIdx === idx;
                return (
                  <div
                    key={item?.[labelKey] || idx}
                    onMouseEnter={() => setHoveredSlotIdx(idx)}
                    onMouseLeave={() => setHoveredSlotIdx((prev) => (prev === idx ? null : prev))}
                    className={`relative flex-1 h-full flex items-end justify-center gap-2 px-2 transition-colors ${
                      isHovered ? 'bg-slate-100/70 rounded-t-lg' : ''
                    }`}
                    style={{ minWidth: `${slotMinWidth}px` }}
                  >
                    {isHovered && renderTooltip && (
                      <div
                        className={`absolute top-1 z-40 pointer-events-none ${
                          idx >= data.length - 2 ? 'right-1' : idx <= 1 ? 'left-1' : 'left-1/2 -translate-x-1/2'
                        }`}
                      >
                        {renderTooltip(item)}
                      </div>
                    )}

                    {groups.map((g) => {
                      const val = Math.max(0, Number(item?.[g.key] || 0));
                      const tgt = g.targetKey ? Math.max(0, Number(item?.[g.targetKey] || 0)) : 0;
                      const barPct = maxVal > 0 ? Math.min(100, (val / maxVal) * 100) : 0;
                      const tgtPct = maxVal > 0 ? Math.min(100, (tgt / maxVal) * 100) : 0;
                      const met = tgt > 0 && val >= tgt;
                      const barColor = tgt > 0 ? (met ? '#059669' : '#e11d48') : (g.color || '#2563eb');
                      const clickable = typeof onGroupBarClick === 'function';
                      return (
                        <button
                          key={g.key}
                          type="button"
                          onClick={clickable ? () => onGroupBarClick(item, g) : undefined}
                          title={`${item?.[labelKey]} • ${g.label}: ${val.toLocaleString()} pcs${tgt > 0 ? ` (Target: ${tgt.toLocaleString()})` : ''}`}
                          className={`relative h-full flex flex-col items-center justify-end p-0 border-0 bg-transparent outline-none group ${
                            clickable ? 'cursor-pointer' : 'cursor-default'
                          }`}
                          style={{ width: '34px', touchAction: 'manipulation' }}
                        >
                          {/* Target Line & Label */}
                          {g.targetKey && tgt > 0 && (
                            <div
                              className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none z-20"
                              style={{ bottom: `${tgtPct}%` }}
                            >
                              <span className="text-[9px] font-extrabold text-slate-900 bg-white/95 px-0.5 rounded leading-none mb-0.5">
                                {formatAxisTick(tgt, true)}
                              </span>
                              <div className="w-8 h-[3px] rounded-full bg-slate-900" />
                            </div>
                          )}

                          {val > 0 && barPct < 22 && (
                            <span className="text-[10px] font-extrabold text-slate-900 mb-0.5 pointer-events-none z-10">
                              {formatAxisTick(val, true)}
                            </span>
                          )}
                          {val === 0 && (
                            <span className="text-[10px] font-extrabold text-slate-400 mb-0.5 pointer-events-none z-10">
                              0
                            </span>
                          )}
                          <div
                            className="w-full rounded-t-sm flex flex-col items-center justify-center gap-0.5 transition-transform group-hover:scale-x-105 group-hover:brightness-110 pointer-events-none px-0.5"
                            style={{
                              height: val > 0 ? `${Math.max(10, barPct)}%` : '2px',
                              backgroundColor: val > 0 ? barColor : '#cbd5e1',
                            }}
                          >
                            {val > 0 && (
                              <>
                                <span className="text-[11px] font-black text-white leading-none pointer-events-none">
                                  {g.shortLabel || g.shiftId}
                                </span>
                                {barPct >= 22 && (
                                  <span className="text-[9px] font-bold text-white/95 leading-none pointer-events-none">
                                    {formatAxisTick(val, true)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* X-Axis Labels */}
          <div className="flex items-start w-full pt-2">
            {data.map((item, idx) => (
              <div
                key={item?.[labelKey] || idx}
                className="flex-1 flex flex-col items-center text-center px-1"
                style={{ minWidth: `${slotMinWidth}px` }}
              >
                <span className="text-[13px] font-extrabold text-slate-800 leading-tight">
                  {item?.[labelKey]}
                </span>
                {subLabelKey && item?.[subLabelKey] && (
                  <span className="text-[11px] font-semibold text-slate-500 leading-tight mt-0.5">
                    {item[subLabelKey]}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
