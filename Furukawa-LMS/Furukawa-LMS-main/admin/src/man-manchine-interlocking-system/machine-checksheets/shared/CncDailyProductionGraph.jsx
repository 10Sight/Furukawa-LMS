import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Calendar, RefreshCw, Activity, Cpu, Award } from 'lucide-react';
import { MACHINE_MODEL_MAP } from '../../utils/machineModels';
import {
  buildMachineStatusMap,
  extractMachineNumber,
  fetchCncDailyProduction,
  fetchMachinesSnapshot,
  getCurrentProductionDate,
  subscribeMachineStatusStream,
} from '../../services/machineStatusService';

const CONNECTED_MODELS = new Set(['TRD_411F', 'G_448', 'G_253']);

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

function CustomTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-xs min-w-[180px]">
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
          <span>Total:</span>
          <span>{row.total.toLocaleString()} pcs</span>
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
  const [liveRecords, setLiveRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isToday = selectedDate === currentProdDate;

  const loadDailyProduction = useCallback(async (dateStr) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchCncDailyProduction(dateStr);
      setDbMachines(Array.isArray(data?.machines) ? data.machines : []);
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

      return {
        ...m,
        shiftA,
        shiftB,
        shiftC,
        total,
        activeValue,
        online: Boolean(live && live.status && live.status !== 'OFFLINE'),
      };
    }).filter((item) => item.activeValue > 0);
  }, [dbMachines, liveRecords, isToday, selectedShift, onlyG448]);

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
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col gap-4 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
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
              : `Bawal Unit • Connected Models: TRD_411F, G_448, G_253 (${stats.totalConnected} Machines)`}
          </p>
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
          <div style={{ minWidth: `${Math.max(520, chartData.length * 72)}px`, height: 360 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                  interval={0}
                  angle={0}
                  textAnchor="middle"
                  height={32}
                  axisLine={{ stroke: '#cbd5e1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v)}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f1f5f9' }} />
                {selectedShift === 'ALL' ? (
                  <>
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar dataKey="shiftA" name="Shift A" stackId="prod" fill="#2563eb" radius={[0, 0, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="shiftB" name="Shift B" stackId="prod" fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="shiftC" name="Shift C" stackId="prod" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  </>
                ) : (
                  <Bar
                    dataKey="activeValue"
                    name={`Shift ${selectedShift}`}
                    fill={selectedShift === 'A' ? '#2563eb' : selectedShift === 'B' ? '#10b981' : '#f59e0b'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
