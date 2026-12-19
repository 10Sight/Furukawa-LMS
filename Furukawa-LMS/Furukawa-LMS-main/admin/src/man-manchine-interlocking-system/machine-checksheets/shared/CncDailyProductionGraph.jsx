import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
  ResponsiveContainer,
} from 'recharts';
import { Calendar, RefreshCw, Activity, Cpu, Award, ArrowLeft, Maximize2, X } from 'lucide-react';
import { MACHINE_MODEL_MAP } from '../../utils/machineModels';
import {
  buildMachineStatusMap,
  extractMachineNumber,
  fetchCncDailyProduction,
  fetchMachinesSnapshot,
  getCurrentProductionDate,
  subscribeMachineStatusStream,
} from '../../services/machineStatusService';

const CONNECTED_MODELS = new Set(['Alpha_355', 'TRD_301', 'TRD_411F', 'G_448', 'G_253']);

const CONNECTED_CNC_MACHINES = Object.entries(MACHINE_MODEL_MAP)
  .filter(([, model]) => CONNECTED_MODELS.has(model))
  .map(([numStr, model]) => {
    const num = Number(numStr);
    return {
      num,
      label: `C&C ${String(num).padStart(2, '0')}`,
      model,
    };
  })
  .sort((a, b) => a.num - b.num);

const SHIFT_OPTIONS = [
  { id: 'ALL', label: 'All Shifts' },
  { id: 'A', label: 'Shift A' },
  { id: 'B', label: 'Shift B' },
  { id: 'C', label: 'Shift C' },
];

const FALLBACK_DEFAULT_TARGETS = {
  A: Math.round(1350 * 7.67),
  B: Math.round(1350 * 7.67),
  C: Math.round(1350 * 6.5),
  total: Math.round(1350 * (7.67 + 7.67 + 6.5)),
};

function TargetMarkerDot(props) {
  const { cx, cy, payload } = props;
  if (cx === undefined || cy === undefined || !payload) return null;
  const targetVal = Number(payload.activeTarget || 0);
  if (targetVal <= 0) return null;

  return (
    <g>
      <text
        x={cx}
        y={cy - 8}
        textAnchor="middle"
        fill="#0f172a"
        stroke="#ffffff"
        strokeWidth={3}
        paintOrder="stroke"
        fontSize={12}
        fontWeight={800}
      >
        {targetVal.toLocaleString()}
      </text>
      <rect
        x={cx - 21}
        y={cy - 2}
        width={42}
        height={3.5}
        rx={1.75}
        fill="#0f172a"
      />
    </g>
  );
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const pct = row.activeTarget > 0 ? ((row.activeValue / row.activeTarget) * 100).toFixed(1) : '0.0';
  const met = row.activeValue >= row.activeTarget;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[200px]">
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100">
        <span className="font-bold text-slate-900">{row.label}</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
          {row.model}
        </span>
      </div>
      <div className="flex flex-col gap-1 text-slate-600">
        <div className="flex justify-between">
          <span className="text-blue-600 font-medium">Shift A:</span>
          <span className="font-bold text-slate-800">{row.shiftA.toLocaleString()} pcs</span>
        </div>
        <div className="flex justify-between">
          <span className="text-emerald-600 font-medium">Shift B:</span>
          <span className="font-bold text-slate-800">{row.shiftB.toLocaleString()} pcs</span>
        </div>
        <div className="flex justify-between">
          <span className="text-amber-600 font-medium">Shift C:</span>
          <span className="font-bold text-slate-800">{row.shiftC.toLocaleString()} pcs</span>
        </div>
        <div className="flex justify-between pt-1 mt-1 border-t border-slate-100 font-bold text-slate-900">
          <span>Production:</span>
          <span>{row.activeValue.toLocaleString()} pcs</span>
        </div>
        <div className="flex justify-between font-semibold text-slate-700">
          <span>Target:</span>
          <span>{row.activeTarget.toLocaleString()} pcs</span>
        </div>
        <div className={`flex justify-between font-bold ${met ? 'text-emerald-600' : 'text-rose-600'}`}>
          <span>Status:</span>
          <span>{met ? 'Meets target' : 'Below target'} ({pct}%)</span>
        </div>
      </div>
    </div>
  );
}

export default function CncDailyProductionGraph() {
  const currentProdDate = getCurrentProductionDate();
  const [selectedDate, setSelectedDate] = useState(currentProdDate);
  const [selectedShift, setSelectedShift] = useState('ALL');
  const [onlyG448, setOnlyG448] = useState(false);
  const [dbMachines, setDbMachines] = useState([]);
  const [defaultTargets, setDefaultTargets] = useState(FALLBACK_DEFAULT_TARGETS);
  const [liveRecords, setLiveRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [selectedMachineNum, setSelectedMachineNum] = useState(null);

  useEffect(() => {
    if (!isFullScreen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsFullScreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreen]);

  const isToday = selectedDate === currentProdDate;

  const loadDailyProduction = useCallback(async (dateStr) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchCncDailyProduction(dateStr);
      setDbMachines(Array.isArray(data?.machines) ? data.machines : []);
      if (data?.defaultTargets) {
        setDefaultTargets(data.defaultTargets);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load daily production');
      setDbMachines([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDailyProduction(selectedDate);
  }, [selectedDate, loadDailyProduction]);

  useEffect(() => {
    let active = true;
    fetchMachinesSnapshot()
      .then((records) => {
        if (active && Array.isArray(records)) setLiveRecords(records);
      })
      .catch(() => {});

    const unsubscribe = subscribeMachineStatusStream({
      onData: (records) => {
        if (active) setLiveRecords(records);
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const chartData = useMemo(() => {
    const dbByNum = new Map();
    for (const row of dbMachines) {
      const num = extractMachineNumber(row?.machineId);
      if (num !== null) dbByNum.set(num, row);
    }
    const liveByNum = buildMachineStatusMap(liveRecords);

    const sourceMachines = onlyG448
      ? CONNECTED_CNC_MACHINES.filter((m) => m.model === 'G_448')
      : CONNECTED_CNC_MACHINES;

    return sourceMachines.map((m) => {
      const db = dbByNum.get(m.num);
      const live = liveByNum.get(m.num);

      const liveShiftA = isToday ? Number(live?.shifts?.A?.production_count || 0) : 0;
      const liveShiftB = isToday ? Number(live?.shifts?.B?.production_count || 0) : 0;
      const liveShiftC = isToday ? Number(live?.shifts?.C?.production_count || 0) : 0;

      const shiftA = Math.max(Number(db?.shiftA || 0), liveShiftA);
      const shiftB = Math.max(Number(db?.shiftB || 0), liveShiftB);
      const shiftC = Math.max(Number(db?.shiftC || 0), liveShiftC);
      let total = shiftA + shiftB + shiftC;
      if (total === 0 && isToday && live?.production_count_today) {
        total = Number(live.production_count_today || 0);
      }

      const activeValue =
        selectedShift === 'A'
          ? shiftA
          : selectedShift === 'B'
            ? shiftB
            : selectedShift === 'C'
              ? shiftC
              : total;

      const targetA = Number(db?.targetA || defaultTargets.A);
      const targetB = Number(db?.targetB || defaultTargets.B);
      const targetC = Number(db?.targetC || defaultTargets.C);
      const targetTotal = Number(db?.targetTotal || (targetA + targetB + targetC));
      const activeTarget =
        selectedShift === 'A'
          ? targetA
          : selectedShift === 'B'
            ? targetB
            : selectedShift === 'C'
              ? targetC
              : targetTotal;

      return {
        ...m,
        shiftA,
        shiftB,
        shiftC,
        targetA,
        targetB,
        targetC,
        targetTotal,
        total,
        activeValue,
        activeTarget,
        online: Boolean(live && live.status && live.status !== 'OFFLINE'),
      };
    }).filter((item) => item.activeValue > 0);
  }, [dbMachines, defaultTargets, liveRecords, isToday, selectedShift, onlyG448]);

  const selectedMachine = useMemo(
    () => chartData.find((item) => item.num === selectedMachineNum) || null,
    [chartData, selectedMachineNum]
  );

  const stats = useMemo(() => {
    let totalProd = 0;
    let onlineCount = 0;
    let topMachine = null;

    for (const item of chartData) {
      totalProd += item.activeValue;
      if (item.online) onlineCount += 1;
      if (!topMachine || item.activeValue > topMachine.activeValue) {
        topMachine = item;
      }
    }

    return {
      totalProd,
      onlineCount,
      totalConnected: chartData.length,
      topMachine: topMachine && topMachine.activeValue > 0 ? topMachine : null,
    };
  }, [chartData]);

  return (
    <div
      className={
        isFullScreen
          ? 'fixed inset-0 z-50 bg-white p-6 overflow-y-auto flex flex-col gap-4'
          : 'bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col gap-4 w-full'
      }
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-3">
          {isFullScreen && (
            <button
              type="button"
              onClick={() => setIsFullScreen(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer transition-colors shrink-0"
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 m-0">
                CNC Connected Machines — Daily Production Count
              </h3>
              {isToday && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 mb-0">
              {onlyG448
                ? `Bawal Unit • Model: G_448 (${stats.totalConnected} Machines)`
                : `Bawal Unit • Connected Models: Alpha_355, TRD_301, TRD_411F, G_448, G_253 (${stats.totalConnected} Machines)`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* G448 Filter Toggle */}
          <button
            type="button"
            onClick={() => setOnlyG448((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
              onlyG448
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            G448
          </button>

          {/* Shift Toggle */}
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
            {SHIFT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedShift(opt.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  selectedShift === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Date Picker */}
          <div className="relative flex items-center">
            <Calendar size={14} className="absolute left-2.5 text-slate-400 pointer-events-none" />
            <input
              type="date"
              value={selectedDate}
              max={currentProdDate}
              onChange={(e) => setSelectedDate(e.target.value || currentProdDate)}
              className="pl-8 pr-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          {/* Refresh */}
          <button
            type="button"
            onClick={() => loadDailyProduction(selectedDate)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>

          {/* Full Screen Toggle */}
          {!isFullScreen && (
            <button
              type="button"
              onClick={() => setIsFullScreen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer"
              title="Open full screen"
            >
              <Maximize2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-blue-50/60 border border-blue-100 rounded-xl px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">
              Total Daily Production
            </div>
            <div className="text-xl font-extrabold text-slate-900 mt-0.5">
              {stats.totalProd.toLocaleString()} <span className="text-xs font-semibold text-slate-500">pcs</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
            <Activity size={18} />
          </div>
        </div>

        <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
              Connected Machines Online
            </div>
            <div className="text-xl font-extrabold text-slate-900 mt-0.5">
              {stats.onlineCount}{' '}
              <span className="text-xs font-semibold text-slate-500">/ {stats.totalConnected}</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
            <Cpu size={18} />
          </div>
        </div>

        <div className="bg-amber-50/60 border border-amber-100 rounded-xl px-4 py-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
              Top Producing Machine
            </div>
            <div className="text-base font-extrabold text-slate-900 mt-0.5">
              {stats.topMachine
                ? `${stats.topMachine.label} (${stats.topMachine.activeValue.toLocaleString()} pcs)`
                : 'No production yet'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
            <Award size={18} />
          </div>
        </div>
      </div>

      {error && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          {error}
        </div>
      )}

      {/* Bar Chart */}
      {chartData.length === 0 ? (
        <div className="w-full h-[300px] flex items-center justify-center text-xs font-medium text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-xl">
          No connected machines have production count &gt; 0 for the selected filter.
        </div>
      ) : (
        <div className="w-full overflow-x-auto pt-2 pb-1">
          <div
            style={{
              minWidth: `${Math.max(480, chartData.length * 58)}px`,
              height: isFullScreen ? 'calc(100vh - 300px)' : 390,
              minHeight: isFullScreen ? 420 : undefined,
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                barCategoryGap="12%"
                margin={{ top: 32, right: 16, left: 6, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 13, fill: '#1e293b', fontWeight: 700 }}
                  interval={0}
                  angle={0}
                  textAnchor="middle"
                  height={36}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                <Bar
                  dataKey="activeValue"
                  name={selectedShift === 'ALL' ? 'Total Production' : `Shift ${selectedShift}`}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={(barData) => {
                    const num = barData?.payload?.num ?? barData?.num;
                    if (num != null) {
                      setSelectedMachineNum((prev) => (prev === num ? null : num));
                    }
                  }}
                >
                  {chartData.map((entry) => {
                    const met = entry.activeValue >= entry.activeTarget;
                    const isSelected = selectedMachineNum === entry.num;
                    return (
                      <Cell
                        key={entry.label}
                        fill={met ? '#059669' : '#e11d48'}
                        stroke={isSelected ? '#0f172a' : 'none'}
                        strokeWidth={isSelected ? 2 : 0}
                      />
                    );
                  })}
                  <LabelList
                    dataKey="activeValue"
                    position="center"
                    formatter={(v) => Number(v || 0).toLocaleString()}
                    style={{ fontSize: '13px', fontWeight: 800, fill: '#ffffff' }}
                  />
                </Bar>
                <Line
                  key={`target-line-${selectedShift}-${selectedDate}-${onlyG448}`}
                  type="monotone"
                  dataKey="activeTarget"
                  stroke="none"
                  dot={(dotProps) => (
                    <TargetMarkerDot
                      key={`dot-${dotProps.index}-${selectedShift}`}
                      {...dotProps}
                    />
                  )}
                  activeDot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Clicked Bar Shift-Wise Breakup */}
          {selectedMachine && (
            <div className="mt-3 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-extrabold text-slate-900">
                    {selectedMachine.label} — Shift-wise Production Breakup
                  </span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                    {selectedMachine.model}
                  </span>
                  <span className="text-xs font-bold text-slate-600">
                    Total: {selectedMachine.total.toLocaleString()} / {selectedMachine.targetTotal.toLocaleString()} pcs
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMachineNum(null)}
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                  title="Close breakup"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'A', label: 'Shift A (06:00 - 14:30)', prod: selectedMachine.shiftA, target: selectedMachine.targetA, accent: 'border-blue-200 bg-blue-50/70 text-blue-800' },
                  { id: 'B', label: 'Shift B (14:30 - 23:00)', prod: selectedMachine.shiftB, target: selectedMachine.targetB, accent: 'border-emerald-200 bg-emerald-50/70 text-emerald-800' },
                  { id: 'C', label: 'Shift C (23:00 - 06:00)', prod: selectedMachine.shiftC, target: selectedMachine.targetC, accent: 'border-amber-200 bg-amber-50/70 text-amber-800' },
                ].map((s) => {
                  const pct = s.target > 0 ? ((s.prod / s.target) * 100).toFixed(1) : '0.0';
                  const met = s.prod >= s.target;
                  return (
                    <div key={s.id} className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between ${s.accent}`}>
                      <div>
                        <div className="text-xs font-bold">{s.label}</div>
                        <div className="text-lg font-black text-slate-900 mt-0.5">
                          {s.prod.toLocaleString()} <span className="text-xs font-semibold text-slate-500">pcs</span>
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600">
                          Target: {s.target.toLocaleString()} pcs
                        </div>
                      </div>
                      <span className={`text-xs font-extrabold px-2 py-1 rounded-lg ${met ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}`}>
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-center gap-6 pt-3 text-sm font-semibold text-slate-700">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
              Meets target (&ge; Target)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-rose-600 inline-block" />
              Below target (&lt; Target)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-5 h-[3.5px] rounded bg-slate-900 inline-block" />
              Target (JPH &times; Working Hrs)
            </span>
            <span className="text-xs font-medium text-slate-400">
              (Click any bar for shift breakup)
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
