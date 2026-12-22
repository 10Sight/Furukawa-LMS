import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ComposedChart,
  BarChart,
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
  fetchCcProcessSummary,
  fetchCncDailyProduction,
  fetchMachineSettings,
  fetchMachinesSnapshot,
  getCurrentProductionDate,
  subscribeMachineStatusStream,
} from '../../services/machineStatusService';

const CONNECTED_MODELS = new Set(['Alpha_355', 'TRD_301', 'TRD_411F', 'G_448', 'G_253', 'JAM']);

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

const DEFAULT_SHIFT_BREAKUP = {
  A: ['06:00 - 07:00', '07:00 - 08:00', '08:00 - 09:00', '09:00 - 10:00', '10:00 - 11:00', '11:00 - 12:00', '12:00 - 13:00', '13:00 - 14:30'],
  B: ['14:30 - 15:30', '15:30 - 16:30', '16:30 - 17:30', '17:30 - 18:30', '18:30 - 19:30', '19:30 - 20:30', '20:30 - 21:30', '21:30 - 23:00'],
  C: ['23:00 - 00:00', '00:00 - 01:00', '01:00 - 02:00', '02:00 - 03:00', '03:00 - 04:00', '04:00 - 05:00', '05:00 - 06:00', ''],
};

function getSlotDurationHours(slotStr) {
  if (!slotStr || typeof slotStr !== 'string') return 0;
  const parts = slotStr.split('-').map((p) => p.trim());
  if (parts.length !== 2) return 1;
  const parseMin = (hm) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hm);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  };
  const s = parseMin(parts[0]);
  const e = parseMin(parts[1]);
  if (s === null || e === null) return 1;
  const diff = e >= s ? e - s : (24 * 60 - s) + e;
  return diff > 0 ? diff / 60 : 1;
}

function MachineAxisTick({ x, y, payload, modelByLabel }) {
  const label = payload?.value || '';
  const rawModel = modelByLabel?.get(label) || '';
  const displayModel = rawModel ? `(${rawModel.replace(/_/g, ' ')})` : '';
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={12} textAnchor="middle" fill="#1e293b" fontSize={12.5} fontWeight={700}>
        {label}
      </text>
      {displayModel && (
        <text x={0} y={0} dy={26} textAnchor="middle" fill="#64748b" fontSize={10} fontWeight={600}>
          {displayModel}
        </text>
      )}
    </g>
  );
}

function HourlyAxisTick({ x, y, payload, slotByHour }) {
  const shortHour = payload?.value || '';
  const slotTime = slotByHour?.get(shortHour) || '';
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={0} dy={12} textAnchor="middle" fill="#1e293b" fontSize={12.5} fontWeight={700}>
        {shortHour}
      </text>
      {slotTime && (
        <text x={0} y={0} dy={26} textAnchor="middle" fill="#64748b" fontSize={10} fontWeight={600}>
          ({slotTime})
        </text>
      )}
    </g>
  );
}

function TargetMarkerDot(props) {
  const { cx, cy, payload } = props;
  if (cx === undefined || cy === undefined || !payload) return null;
  const targetVal = Number(payload.activeTarget || 0);
  if (targetVal <= 0) return null;

  return (
    <g style={{ pointerEvents: 'none' }}>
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

function CfmTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[190px]">
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100">
        <span className="font-bold text-slate-900">{row.label}</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
          {row.model}
        </span>
      </div>
      <div className="flex flex-col gap-1 text-slate-600">
        <div className="flex justify-between">
          <span className="text-amber-600 font-semibold">CFM Error (R):</span>
          <span className="font-bold text-slate-800">{row.cfmR.toLocaleString()}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-rose-600 font-semibold">CFM Error (F):</span>
          <span className="font-bold text-slate-800">{row.cfmF.toLocaleString()}</span>
        </div>
        <div className="flex justify-between pt-1 mt-1 border-t border-slate-100 font-bold text-slate-900">
          <span>Total CFM Errors:</span>
          <span>{row.cfmTotal.toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}

export default function CncDailyProductionGraph({
  externalFullScreen,
  onExternalFullScreenChange,
} = {}) {
  const currentProdDate = getCurrentProductionDate();
  const [selectedDate, setSelectedDate] = useState(currentProdDate);
  const [selectedShift, setSelectedShift] = useState('ALL');
  const [onlyG448, setOnlyG448] = useState(false);
  const [dbMachines, setDbMachines] = useState([]);
  const [defaultTargets, setDefaultTargets] = useState(FALLBACK_DEFAULT_TARGETS);
  const [liveRecords, setLiveRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [internalFullScreen, setInternalFullScreen] = useState(false);
  const [selectedMachineNum, setSelectedMachineNum] = useState(null);
  const [selectedHourlyShift, setSelectedHourlyShift] = useState(null);
  const [hourlySummary, setHourlySummary] = useState(null);
  const [hourlyBreakupSlots, setHourlyBreakupSlots] = useState(null);
  const [hourlyLoading, setHourlyLoading] = useState(false);
  const hoveredMachineRef = useRef(null);
  const hoveredShiftRef = useRef(null);

  const openHourlyBreakup = useCallback(
    (sid, machineLabel) => {
      if (!sid || !machineLabel) return;
      setSelectedHourlyShift(sid);
      setHourlyLoading(true);
      Promise.all([
        fetchCcProcessSummary(machineLabel, selectedDate, sid),
        fetchMachineSettings(selectedDate).catch(() => null),
      ])
        .then(([sumRes, setRes]) => {
          setHourlySummary(sumRes);
          setHourlyBreakupSlots(setRes?.globalShiftConfig?.shiftBreakup?.[sid] || null);
        })
        .catch(() => {
          setHourlySummary(null);
        })
        .finally(() => setHourlyLoading(false));
    },
    [selectedDate]
  );

  const isFullScreen = externalFullScreen ?? internalFullScreen;
  const setIsFullScreen = useCallback(
    (next) => {
      setInternalFullScreen(next);
      if (onExternalFullScreenChange) onExternalFullScreenChange(next);
    },
    [onExternalFullScreenChange]
  );

  useEffect(() => {
    if (!isFullScreen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (selectedHourlyShift) {
          setSelectedHourlyShift(null);
        } else if (selectedMachineNum !== null) {
          setSelectedMachineNum(null);
        } else {
          setIsFullScreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreen, selectedHourlyShift, selectedMachineNum, setIsFullScreen]);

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

  const cfmChartData = useMemo(() => {
    const dbByNum = new Map();
    for (const row of dbMachines) {
      const num = extractMachineNumber(row?.machineId);
      if (num !== null) dbByNum.set(num, row);
    }
    const liveByNum = buildMachineStatusMap(liveRecords);

    const allMachines = Object.entries(MACHINE_MODEL_MAP)
      .map(([numStr, model]) => ({
        num: Number(numStr),
        label: `C&C ${String(Number(numStr)).padStart(2, '0')}`,
        model,
      }))
      .filter((m) => (onlyG448 ? m.model === 'G_448' : true))
      .sort((a, b) => a.num - b.num);

    return allMachines
      .map((m) => {
        const db = dbByNum.get(m.num);
        const live = liveByNum.get(m.num);

        const cfmRA = Math.max(
          Number(db?.cfmRA || 0),
          isToday ? Number(live?.shifts?.A?.cfm_error_r || 0) : 0
        );
        const cfmFA = Math.max(
          Number(db?.cfmFA || 0),
          isToday ? Number(live?.shifts?.A?.cfm_error_f || 0) : 0
        );
        const cfmRB = Math.max(
          Number(db?.cfmRB || 0),
          isToday ? Number(live?.shifts?.B?.cfm_error_r || 0) : 0
        );
        const cfmFB = Math.max(
          Number(db?.cfmFB || 0),
          isToday ? Number(live?.shifts?.B?.cfm_error_f || 0) : 0
        );
        const cfmRC = Math.max(
          Number(db?.cfmRC || 0),
          isToday ? Number(live?.shifts?.C?.cfm_error_r || 0) : 0
        );
        const cfmFC = Math.max(
          Number(db?.cfmFC || 0),
          isToday ? Number(live?.shifts?.C?.cfm_error_f || 0) : 0
        );

        let cfmR =
          selectedShift === 'A'
            ? cfmRA
            : selectedShift === 'B'
              ? cfmRB
              : selectedShift === 'C'
                ? cfmRC
                : cfmRA + cfmRB + cfmRC;
        let cfmF =
          selectedShift === 'A'
            ? cfmFA
            : selectedShift === 'B'
              ? cfmFB
              : selectedShift === 'C'
                ? cfmFC
                : cfmFA + cfmFB + cfmFC;

        if (selectedShift === 'ALL' && isToday) {
          cfmR = Math.max(cfmR, Number(live?.cfm_r?.error_count || 0));
          cfmF = Math.max(cfmF, Number(live?.cfm_f?.error_count || 0));
        }

        const cfmTotal = cfmR + cfmF;
        const activeProd =
          selectedShift === 'A'
            ? Math.max(Number(db?.shiftA || 0), isToday ? Number(live?.shifts?.A?.production_count || 0) : 0)
            : selectedShift === 'B'
              ? Math.max(Number(db?.shiftB || 0), isToday ? Number(live?.shifts?.B?.production_count || 0) : 0)
              : selectedShift === 'C'
                ? Math.max(Number(db?.shiftC || 0), isToday ? Number(live?.shifts?.C?.production_count || 0) : 0)
                : Math.max(Number(db?.totalProduction || 0), isToday ? Number(live?.production_count_today || 0) : 0);

        return {
          ...m,
          cfmR,
          cfmF,
          cfmTotal,
          activeProd,
        };
      })
      .filter((item) => item.cfmTotal > 0 || item.activeProd > 0);
  }, [dbMachines, liveRecords, isToday, onlyG448, selectedShift]);

  const cfmStats = useMemo(() => {
    let totalR = 0;
    let totalF = 0;
    for (const item of cfmChartData) {
      totalR += item.cfmR;
      totalF += item.cfmF;
    }
    return {
      totalR,
      totalF,
      totalCfm: totalR + totalF,
    };
  }, [cfmChartData]);

  const modelByLabel = useMemo(() => {
    const map = new Map();
    for (const item of chartData) {
      map.set(item.label, item.model);
    }
    for (const item of cfmChartData) {
      map.set(item.label, item.model);
    }
    return map;
  }, [chartData, cfmChartData]);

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
                C&amp;C Connected Machines — Daily Production Count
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
                : `Bawal Unit • Connected Models: Alpha_355, TRD_301, TRD_411F, G_448, G_253, JAM (${stats.totalConnected} Machines)`}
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
          <style>{`
            .cnc-chart-area, .cnc-chart-area *,
            .recharts-wrapper, .recharts-wrapper *,
            .recharts-surface, .recharts-surface * {
              outline: none !important;
              -webkit-tap-highlight-color: transparent;
            }
            .cnc-target-line, .cnc-target-line * { pointer-events: none !important; }
            .recharts-label-list, .recharts-label-list * { pointer-events: none !important; }
          `}</style>
          <div
            className="cnc-chart-area"
            style={{
              minWidth: `${Math.max(480, chartData.length * 66)}px`,
              height: isFullScreen ? 330 : 320,
              cursor: 'pointer',
            }}
            onClick={() => {
              const num = hoveredMachineRef.current;
              if (num != null) {
                setSelectedHourlyShift(null);
                setSelectedMachineNum(num);
              }
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                barCategoryGap="12%"
                margin={{ top: 32, right: 16, left: 6, bottom: 8 }}
                onMouseMove={(chartState) => {
                  const rawIdx = chartState?.activeTooltipIndex;
                  const idx = rawIdx !== undefined && rawIdx !== null ? Number(rawIdx) : -1;
                  const fromIdx = Number.isInteger(idx) && idx >= 0 ? chartData[idx]?.num : null;
                  const fromPayload = chartState?.activePayload?.[0]?.payload?.num ?? null;
                  hoveredMachineRef.current = fromPayload ?? fromIdx ?? null;
                }}
                onMouseLeave={() => {
                  hoveredMachineRef.current = null;
                }}
                onClick={(chartState) => {
                  const rawIdx = chartState?.activeTooltipIndex;
                  const idx = rawIdx !== undefined && rawIdx !== null ? Number(rawIdx) : -1;
                  const fromIdx = Number.isInteger(idx) && idx >= 0 ? chartData[idx]?.num : null;
                  const fromPayload = chartState?.activePayload?.[0]?.payload?.num ?? null;
                  const num = fromPayload ?? fromIdx ?? hoveredMachineRef.current;
                  if (num != null) {
                    setSelectedHourlyShift(null);
                    setSelectedMachineNum(num);
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={<MachineAxisTick modelByLabel={modelByLabel} />}
                  interval={0}
                  angle={0}
                  height={46}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                />
                <Tooltip
                  content={<CustomTooltip />}
                  cursor={{ fill: '#f1f5f9' }}
                  wrapperStyle={{ pointerEvents: 'none', zIndex: 50 }}
                />
                <Bar
                  dataKey="activeValue"
                  name={selectedShift === 'ALL' ? 'Total Production' : `Shift ${selectedShift}`}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                  cursor="pointer"
                  onClick={(barData, index) => {
                    const num =
                      barData?.payload?.num ??
                      barData?.num ??
                      chartData[index]?.num ??
                      hoveredMachineRef.current;
                    if (num != null) {
                      setSelectedHourlyShift(null);
                      setSelectedMachineNum(num);
                    }
                  }}
                >
                  {chartData.map((entry) => {
                    const met = entry.activeValue >= entry.activeTarget;
                    const isSelected = selectedMachineNum === entry.num;
                    return (
                      <Cell
                        key={entry.label}
                        cursor="pointer"
                        fill={met ? '#059669' : '#e11d48'}
                        stroke={isSelected ? '#0f172a' : 'none'}
                        strokeWidth={isSelected ? 2 : 0}
                        onClick={() => {
                          setSelectedHourlyShift(null);
                          setSelectedMachineNum(entry.num);
                        }}
                      />
                    );
                  })}
                  <LabelList
                    dataKey="activeValue"
                    position="center"
                    formatter={(v) => Number(v || 0).toLocaleString()}
                    style={{ fontSize: '13px', fontWeight: 800, fill: '#ffffff', pointerEvents: 'none' }}
                  />
                </Bar>
                <Line
                  className="cnc-target-line"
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

      {/* CFA Graph: All Machines CFM Errors */}
      <div className="pt-4 mt-1 border-t border-slate-200 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900 m-0">
              CFA Graph — Machine-wise CFM Errors
            </h4>
            <p className="text-xs text-slate-500 mt-0.5 mb-0">
              CFM R &amp; F error counts across machines ({selectedDate} • {SHIFT_OPTIONS.find((s) => s.id === selectedShift)?.label || 'All Shifts'})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
              R: {cfmStats.totalR.toLocaleString()}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200">
              F: {cfmStats.totalF.toLocaleString()}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200">
              Total: {cfmStats.totalCfm.toLocaleString()}
            </span>
          </div>
        </div>

        {cfmChartData.length === 0 ? (
          <div className="w-full h-[200px] flex items-center justify-center text-xs font-medium text-slate-500 bg-slate-50/70 border border-dashed border-slate-200 rounded-xl">
            No CFM error data available for the selected filter.
          </div>
        ) : (
          <div className="w-full overflow-x-auto pb-1">
            <div
              className="cnc-chart-area"
              style={{
                minWidth: `${Math.max(480, cfmChartData.length * 66)}px`,
                height: isFullScreen ? 250 : 240,
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cfmChartData}
                  barCategoryGap="12%"
                  margin={{ top: 24, right: 16, left: 6, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={<MachineAxisTick modelByLabel={modelByLabel} />}
                    interval={0}
                    angle={0}
                    height={46}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    content={<CfmTooltip />}
                    cursor={{ fill: '#f1f5f9' }}
                    wrapperStyle={{ pointerEvents: 'none', zIndex: 50 }}
                  />
                  <Bar
                    dataKey="cfmR"
                    name="CFM Error (R)"
                    stackId="cfm"
                    fill="#f59e0b"
                    maxBarSize={48}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="cfmF"
                    name="CFM Error (F)"
                    stackId="cfm"
                    fill="#e11d48"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="cfmTotal"
                      position="top"
                      formatter={(v) => (Number(v) > 0 ? Number(v).toLocaleString() : '0')}
                      style={{ fontSize: '12px', fontWeight: 800, fill: '#0f172a', pointerEvents: 'none' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" />
                CFM Error (R)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-rose-600 inline-block" />
                CFM Error (F)
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Modal 1: Shift-wise 3-Bar Graph for Clicked Machine */}
      {selectedMachine && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            setSelectedHourlyShift(null);
            setSelectedMachineNum(null);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedMachine.label} — Shift-Wise Production
                  </h4>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {selectedMachine.model}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 mb-0">
                  Date: {selectedDate} • Click any shift bar to view 8-hour production breakup
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedHourlyShift(null);
                  setSelectedMachineNum(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div
              className="w-full h-[300px] cnc-chart-area"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                const sid = hoveredShiftRef.current;
                if (sid) openHourlyBreakup(sid, selectedMachine.label);
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={[
                    {
                      shiftId: 'A',
                      label: 'Shift A (06:00 - 14:30)',
                      activeValue: selectedMachine.shiftA,
                      activeTarget: selectedMachine.targetA,
                    },
                    {
                      shiftId: 'B',
                      label: 'Shift B (14:30 - 23:00)',
                      activeValue: selectedMachine.shiftB,
                      activeTarget: selectedMachine.targetB,
                    },
                    {
                      shiftId: 'C',
                      label: 'Shift C (23:00 - 06:00)',
                      activeValue: selectedMachine.shiftC,
                      activeTarget: selectedMachine.targetC,
                    },
                  ]}
                  margin={{ top: 32, right: 24, left: 8, bottom: 8 }}
                  onMouseMove={(chartState) => {
                    const shiftIds = ['A', 'B', 'C'];
                    const rawIdx = chartState?.activeTooltipIndex;
                    const idx = rawIdx !== undefined && rawIdx !== null ? Number(rawIdx) : -1;
                    const fromIdx = Number.isInteger(idx) && idx >= 0 && idx < 3 ? shiftIds[idx] : null;
                    const fromPayload = chartState?.activePayload?.[0]?.payload?.shiftId ?? null;
                    hoveredShiftRef.current = fromPayload ?? fromIdx ?? null;
                  }}
                  onMouseLeave={() => {
                    hoveredShiftRef.current = null;
                  }}
                  onClick={(chartState) => {
                    const shiftIds = ['A', 'B', 'C'];
                    const rawIdx = chartState?.activeTooltipIndex;
                    const idx = rawIdx !== undefined && rawIdx !== null ? Number(rawIdx) : -1;
                    const fromIdx = Number.isInteger(idx) && idx >= 0 && idx < 3 ? shiftIds[idx] : null;
                    const fromPayload = chartState?.activePayload?.[0]?.payload?.shiftId ?? null;
                    const sid = fromPayload ?? fromIdx ?? hoveredShiftRef.current;
                    if (sid) openHourlyBreakup(sid, selectedMachine.label);
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#1e293b', fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                  />
                  <Tooltip
                    formatter={(val, name) => [Number(val || 0).toLocaleString(), name]}
                    cursor={{ fill: '#f1f5f9' }}
                    wrapperStyle={{ pointerEvents: 'none', zIndex: 50 }}
                  />
                  <Bar
                    dataKey="activeValue"
                    name="Production"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={68}
                    isAnimationActive={false}
                    cursor="pointer"
                    className="cursor-pointer"
                    onClick={(barData, index) => {
                      const shiftIds = ['A', 'B', 'C'];
                      const sid =
                        barData?.payload?.shiftId ??
                        barData?.shiftId ??
                        shiftIds[index] ??
                        hoveredShiftRef.current;
                      if (sid) openHourlyBreakup(sid, selectedMachine.label);
                    }}
                  >
                    {[
                      { val: selectedMachine.shiftA, tgt: selectedMachine.targetA, key: 'A' },
                      { val: selectedMachine.shiftB, tgt: selectedMachine.targetB, key: 'B' },
                      { val: selectedMachine.shiftC, tgt: selectedMachine.targetC, key: 'C' },
                    ].map((s) => (
                      <Cell
                        key={s.key}
                        cursor="pointer"
                        fill={s.val >= s.tgt ? '#059669' : '#e11d48'}
                        onClick={() => openHourlyBreakup(s.key, selectedMachine.label)}
                      />
                    ))}
                    <LabelList
                      dataKey="activeValue"
                      position="center"
                      formatter={(v) => Number(v || 0).toLocaleString()}
                      style={{ fontSize: '13px', fontWeight: 800, fill: '#ffffff', pointerEvents: 'none' }}
                    />
                  </Bar>
                  <Line
                    className="cnc-target-line"
                    type="monotone"
                    dataKey="activeTarget"
                    name="Target"
                    stroke="none"
                    dot={(dotProps) => <TargetMarkerDot key={`shift-dot-${dotProps.index}`} {...dotProps} />}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Bigger Hourly-Wise Breakup Graph Modal */}
      {selectedMachine && selectedHourlyShift && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSelectedHourlyShift(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-[95vw] max-w-5xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedHourlyShift(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back</span>
                </button>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900 m-0">
                    {selectedMachine.label} — Shift {selectedHourlyShift} Hourly Production Breakup
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5 mb-0">
                    Date: {selectedDate} • Plan: {Number(hourlySummary?.plan || 0).toLocaleString()} pcs • Total Shift Output:{' '}
                    {Number(hourlySummary?.shiftTotalProduction || 0).toLocaleString()} pcs
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHourlyShift(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {hourlyLoading ? (
              <div className="w-full h-[360px] flex items-center justify-center text-sm font-semibold text-slate-500">
                Loading hourly production breakup...
              </div>
            ) : (() => {
              const shiftSlots = hourlyBreakupSlots || DEFAULT_SHIFT_BREAKUP[selectedHourlyShift] || [];
              const targetJph = Number(hourlySummary?.targetJph || 1350);
              const hourlyRows = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8'].map((hk, idx) => {
                const slot = (shiftSlots[idx] ?? '').trim();
                const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][idx];
                return {
                  hour: slot ? `${ord} Hr (${slot})` : `${ord} Hr`,
                  shortHour: `${ord} Hr`,
                  slotTime: slot,
                  production: Number(hourlySummary?.hours?.[hk] || 0),
                  activeTarget: slot ? Math.round(targetJph) : 0,
                };
              });
              const slotByHour = new Map(hourlyRows.map((r) => [r.shortHour, r.slotTime]));

              return (
                <>
                  <div className="w-full h-[360px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={hourlyRows}
                        barCategoryGap="16%"
                        margin={{ top: 32, right: 20, left: 8, bottom: 12 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="shortHour"
                          tick={<HourlyAxisTick slotByHour={slotByHour} />}
                          interval={0}
                          height={46}
                          axisLine={{ stroke: '#cbd5e1' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                        />
                        <Tooltip
                          labelFormatter={(_, items) => items?.[0]?.payload?.hour || ''}
                          formatter={(val, name) => [`${Number(val || 0).toLocaleString()} pcs`, name]}
                          cursor={{ fill: '#f1f5f9' }}
                          wrapperStyle={{ pointerEvents: 'none', zIndex: 50 }}
                        />
                        <Bar
                          dataKey="production"
                          name="Production"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={56}
                          isAnimationActive={false}
                        >
                          {hourlyRows.map((hr) => (
                            <Cell
                              key={hr.shortHour}
                              fill={hr.production >= hr.activeTarget ? '#059669' : '#e11d48'}
                            />
                          ))}
                          <LabelList
                            dataKey="production"
                            position="center"
                            formatter={(v) => Number(v || 0).toLocaleString()}
                            style={{ fontSize: '12px', fontWeight: 800, fill: '#ffffff', pointerEvents: 'none' }}
                          />
                        </Bar>
                        <Line
                          className="cnc-target-line"
                          type="monotone"
                          dataKey="activeTarget"
                          name="Target"
                          stroke="none"
                          dot={(dotProps) => <TargetMarkerDot key={`hr-dot-${dotProps.index}`} {...dotProps} />}
                          activeDot={false}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-6 pt-1 text-xs font-semibold text-slate-600">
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
                      Hourly Target ({targetJph.toLocaleString()} JPH / hr)
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
