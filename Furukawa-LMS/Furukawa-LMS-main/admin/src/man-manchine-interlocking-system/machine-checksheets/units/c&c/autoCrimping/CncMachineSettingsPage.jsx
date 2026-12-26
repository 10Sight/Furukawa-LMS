import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Check, Clock, Save, Settings, RefreshCw } from 'lucide-react';
import { getMachineModel } from '../../../../utils/machineModels';
import {
  extractMachineNumber,
  fetchMachineSettings,
  getCurrentProductionDate,
  saveMachineSettings,
} from '../../../../services/machineStatusService';

const EXCLUDED_MACHINES = new Set([13, 21]);
const CONNECTED_MODELS = new Set(['Alpha_355', 'TRD_301', 'TRD_411F', 'G_448', 'G_253', 'JAM']);
const INCLUDED_MANUAL_MACHINES = new Set([20, 22]);

const DEFAULT_SHIFT_BREAKUP = {
  A: ['06:00 - 07:00', '07:00 - 08:00', '08:00 - 09:00', '09:00 - 10:00', '10:00 - 11:00', '11:00 - 12:00', '12:00 - 13:00', '13:00 - 14:30'],
  B: ['14:30 - 15:30', '15:30 - 16:30', '16:30 - 17:30', '17:30 - 18:30', '18:30 - 19:30', '19:30 - 20:30', '20:30 - 21:30', '21:30 - 23:00'],
  C: ['23:00 - 00:00', '00:00 - 01:00', '01:00 - 02:00', '02:00 - 03:00', '03:00 - 04:00', '04:00 - 05:00', '05:00 - 06:00', ''],
};

const HOUR_LABELS = ['1st Hr', '2nd Hr', '3rd Hr', '4th Hr', '5th Hr', '6th Hr', '7th Hr', '8th Hr'];

const SHIFT_META = [
  { id: 'A', label: 'Shift A', field: 'workingHoursA', defaultHrs: 7.67 },
  { id: 'B', label: 'Shift B', field: 'workingHoursB', defaultHrs: 7.67 },
  { id: 'C', label: 'Shift C', field: 'workingHoursC', defaultHrs: 6.5 },
];

const DEFAULT_TARGET_JPH = 1350;

function splitHoursToHm(decimalHours) {
  const totalMin = Math.round(Math.max(0, Number(decimalHours || 0)) * 60);
  return {
    hours: Math.floor(totalMin / 60),
    minutes: totalMin % 60,
  };
}

function formatHoursAsHm(decimalHours) {
  const { hours, minutes } = splitHoursToHm(decimalHours);
  return `${hours} hr ${minutes} min`;
}

function parseTimeRange(rangeStr) {
  const parts = String(rangeStr || '').split('-').map((p) => p.trim());
  const start = /^\d{2}:\d{2}$/.test(parts[0] || '') ? parts[0] : '';
  const end = /^\d{2}:\d{2}$/.test(parts[1] || '') ? parts[1] : '';
  return { start, end };
}

function formatTimeRange(start, end) {
  if (!start && !end) return '';
  return `${start || ''} - ${end || ''}`.trim();
}

function buildInitialRows() {
  return Array.from({ length: 32 }, (_, i) => i + 1)
    .filter((num) => !EXCLUDED_MACHINES.has(num))
    .map((num) => {
      const model = getMachineModel(num);
      return {
        num,
        machineId: `C&C ${String(num).padStart(2, '0')}`,
        model,
        isConnected: CONNECTED_MODELS.has(model) || INCLUDED_MANUAL_MACHINES.has(num),
        targetJphA: DEFAULT_TARGET_JPH,
        targetJphB: DEFAULT_TARGET_JPH,
        targetJphC: DEFAULT_TARGET_JPH,
        dirty: false,
      };
    });
}

export default function CncMachineSettingsPage() {
  const { unit, operationalUnit } = useParams();
  const navigate = useNavigate();
  const selectedUnit = unit || 'Bawal';
  const selectedSection = operationalUnit || 'CNC';
  const currentProdDate = getCurrentProductionDate();

  const [effectiveDate, setEffectiveDate] = useState(currentProdDate);
  const [rows, setRows] = useState(buildInitialRows);
  const [globalShiftConfig, setGlobalShiftConfig] = useState({
    workingHoursA: 7.67,
    workingHoursB: 7.67,
    workingHoursC: 6.5,
    shiftBreakup: DEFAULT_SHIFT_BREAKUP,
  });
  const [activeShiftTab, setActiveShiftTab] = useState('A');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');
  const [onlyConnected, setOnlyConnected] = useState(true);

  const loadSettings = useCallback(async (dateStr) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMachineSettings(dateStr);
      const defaults = data?.defaults || {};
      const g = data?.globalShiftConfig || {};

      setGlobalShiftConfig({
        workingHoursA: g.workingHoursA ?? defaults.workingHoursA ?? 7.67,
        workingHoursB: g.workingHoursB ?? defaults.workingHoursB ?? 7.67,
        workingHoursC: g.workingHoursC ?? defaults.workingHoursC ?? 6.5,
        shiftBreakup: {
          A: Array.isArray(g.shiftBreakup?.A) && g.shiftBreakup.A.length === 8 ? g.shiftBreakup.A : [...DEFAULT_SHIFT_BREAKUP.A],
          B: Array.isArray(g.shiftBreakup?.B) && g.shiftBreakup.B.length === 8 ? g.shiftBreakup.B : [...DEFAULT_SHIFT_BREAKUP.B],
          C: Array.isArray(g.shiftBreakup?.C) && g.shiftBreakup.C.length === 8 ? g.shiftBreakup.C : [...DEFAULT_SHIFT_BREAKUP.C],
        },
      });

      const byNum = new Map();
      for (const item of data?.settings || []) {
        const num = extractMachineNumber(item?.machineId);
        if (num !== null) byNum.set(num, item);
      }

      setRows(
        buildInitialRows().map((base) => {
          const found = byNum.get(base.num);
          const fallbackJph = found?.targetJph ?? defaults.targetJph ?? DEFAULT_TARGET_JPH;
          return {
            ...base,
            targetJphA: found?.targetJphA ?? fallbackJph,
            targetJphB: found?.targetJphB ?? fallbackJph,
            targetJphC: found?.targetJphC ?? fallbackJph,
            dirty: false,
          };
        })
      );
    } catch (err) {
      setError(err?.message || 'Failed to load machine settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings(effectiveDate);
  }, [effectiveDate, loadSettings]);

  const handleGlobalWorkingHoursChange = (field, value) => {
    setSavedNotice('');
    setGlobalShiftConfig((prev) => ({ ...prev, [field]: value }));
  };

  const handleBreakupChange = (shiftId, hourIdx, value) => {
    setSavedNotice('');
    setGlobalShiftConfig((prev) => {
      const nextSlots = [...(prev.shiftBreakup[shiftId] || DEFAULT_SHIFT_BREAKUP[shiftId])];
      nextSlots[hourIdx] = value;
      return {
        ...prev,
        shiftBreakup: {
          ...prev.shiftBreakup,
          [shiftId]: nextSlots,
        },
      };
    });
  };

  const handleTargetJphChange = (num, field, value) => {
    setSavedNotice('');
    setRows((prev) =>
      prev.map((row) => (row.num === num ? { ...row, [field]: value, dirty: true } : row))
    );
  };

  const visibleRows = useMemo(
    () => (onlyConnected ? rows.filter((r) => r.isConnected) : rows),
    [rows, onlyConnected]
  );

  const handleSaveSettings = async () => {
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      const saveRes = await saveMachineSettings({
        effectiveFrom: effectiveDate,
        globalShiftConfig: {
          workingHoursA: Number.parseFloat(globalShiftConfig.workingHoursA) || 7.67,
          workingHoursB: Number.parseFloat(globalShiftConfig.workingHoursB) || 7.67,
          workingHoursC: Number.parseFloat(globalShiftConfig.workingHoursC) || 6.5,
          shiftBreakup: globalShiftConfig.shiftBreakup,
        },
        items: visibleRows.map((row) => {
          const parseNonNeg = (val, fallback) => {
            const n = Number.parseFloat(val);
            return Number.isFinite(n) && n >= 0 ? n : fallback;
          };
          const jphA = parseNonNeg(row.targetJphA, DEFAULT_TARGET_JPH);
          const jphB = parseNonNeg(row.targetJphB, DEFAULT_TARGET_JPH);
          const jphC = parseNonNeg(row.targetJphC, DEFAULT_TARGET_JPH);
          return {
            machineId: row.machineId,
            targetJph: jphA,
            targetJphA: jphA,
            targetJphB: jphB,
            targetJphC: jphC,
          };
        }),
      });
      const savedByNum = new Map();
      for (const item of saveRes?.settings || []) {
        const num = extractMachineNumber(item?.machineId);
        if (num !== null) savedByNum.set(num, item);
      }
      setRows((prev) =>
        prev.map((r) => {
          const saved = savedByNum.get(r.num);
          if (!saved) return { ...r, dirty: false };
          const fb = saved.targetJph ?? r.targetJphA;
          return {
            ...r,
            targetJphA: saved.targetJphA ?? fb,
            targetJphB: saved.targetJphB ?? fb,
            targetJphC: saved.targetJphC ?? fb,
            dirty: false,
          };
        })
      );
      setSavedNotice(
        `Saved global shift working hours, 8-hour breakup, and ${visibleRows.length} machine Target JPH settings effective from ${effectiveDate} (carries forward until edited again).`
      );
    } catch (err) {
      setError(err?.message || 'Failed to save machine settings');
    } finally {
      setSaving(false);
    }
  };

  const totalWorkingHours =
    (Number.parseFloat(globalShiftConfig.workingHoursA) || 0) +
    (Number.parseFloat(globalShiftConfig.workingHoursB) || 0) +
    (Number.parseFloat(globalShiftConfig.workingHoursC) || 0);

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate(`/mmi/${selectedUnit}/${selectedSection}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer transition-colors shrink-0"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Settings size={18} className="text-blue-600" />
              <h2 className="text-base font-black text-slate-900 m-0">
                CNC Machine Settings — Target JPH &amp; Shift Working Hours
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 mb-0">
              Shift working hours &amp; 8-hour breakup apply to all machines; Target JPH carries forward from the selected date until edited again.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyConnected((p) => !p)}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl border cursor-pointer transition-colors ${
              onlyConnected
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            {onlyConnected
              ? `Connected Only (${rows.filter((r) => r.isConnected).length})`
              : `All Machines (${rows.length})`}
          </button>

          <div className="relative flex items-center">
            <Calendar size={14} className="absolute left-2.5 text-slate-400 pointer-events-none" />
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value || currentProdDate)}
              className="pl-8 pr-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-blue-500"
              title="Effective From Date"
            />
          </div>

          <button
            type="button"
            onClick={() => loadSettings(effectiveDate)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer disabled:opacity-50"
            title="Reload"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors disabled:opacity-50 shadow-sm"
          >
            <Save size={13} />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
          <Check size={14} />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Global Shift Working Hours & 8-Hour Breakup */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-blue-600" />
            <h3 className="text-sm font-extrabold text-slate-900 m-0">
              Shift Working Hours &amp; 8-Hour Breakup (Applies to All Machines)
            </h3>
          </div>
          <div className="text-xs font-bold text-slate-600">
            Total Daily Working Hours:{' '}
            <span className="text-blue-700 font-extrabold">{formatHoursAsHm(totalWorkingHours)}</span>
          </div>
        </div>

        {/* Shift Working Hours Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SHIFT_META.map((s) => {
            const { hours: wh, minutes: wm } = splitHoursToHm(globalShiftConfig[s.field]);
            return (
              <div
                key={s.id}
                onClick={() => setActiveShiftTab(s.id)}
                className={`rounded-xl border p-3.5 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                  activeShiftTab === s.id
                    ? 'border-blue-400 bg-blue-50/50 shadow-sm'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="text-xs font-extrabold text-slate-900">{s.label}</div>
                  <div className="text-[11px] text-slate-500 font-medium">
                    {wh} hr {wm} min
                  </div>
                </div>
                <div
                  className="inline-flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <select
                    value={wh}
                    onChange={(e) => {
                      const nextH = Number(e.target.value);
                      const dec = Number((nextH + wm / 60).toFixed(2));
                      handleGlobalWorkingHoursChange(s.field, dec);
                    }}
                    className="bg-white border border-slate-300 rounded-lg py-1.5 px-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    {Array.from({ length: 13 }, (_, h) => (
                      <option key={h} value={h}>
                        {h} hr
                      </option>
                    ))}
                  </select>
                  <select
                    value={wm}
                    onChange={(e) => {
                      const nextM = Number(e.target.value);
                      const dec = Number((wh + nextM / 60).toFixed(2));
                      handleGlobalWorkingHoursChange(s.field, dec);
                    }}
                    className="bg-white border border-slate-300 rounded-lg py-1.5 px-2 text-xs font-bold text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    {Array.from({ length: 60 }, (_, m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* 8-Hour Breakup for Selected Shift */}
        <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-extrabold text-slate-800">
              {SHIFT_META.find((s) => s.id === activeShiftTab)?.label} — 8-Hour Slot Timings
            </span>
            <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
              {SHIFT_META.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveShiftTab(s.id)}
                  className={`px-3 py-1 text-xs font-bold rounded-md cursor-pointer transition-colors ${
                    activeShiftTab === s.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {HOUR_LABELS.map((lbl, idx) => {
              const rawRange = globalShiftConfig.shiftBreakup[activeShiftTab]?.[idx] ?? '';
              const { start, end } = parseTimeRange(rawRange);
              return (
                <div
                  key={lbl}
                  className="bg-white border border-slate-200 rounded-xl p-2.5 flex flex-col gap-1.5"
                >
                  <label className="text-[11px] font-bold text-slate-600">{lbl}</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={start}
                      onChange={(e) =>
                        handleBreakupChange(activeShiftTab, idx, formatTimeRange(e.target.value, end))
                      }
                      className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg py-1 px-1.5 text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:border-blue-500"
                    />
                    <span className="text-[11px] font-bold text-slate-400">to</span>
                    <input
                      type="time"
                      value={end}
                      onChange={(e) =>
                        handleBreakupChange(activeShiftTab, idx, formatTimeRange(start, e.target.value))
                      }
                      className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg py-1 px-1.5 text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:border-blue-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Machine-wise Target JPH Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px] tracking-wider">
                <th className="p-3 whitespace-nowrap">Machine</th>
                <th className="p-3 whitespace-nowrap">Model</th>
                <th className="p-3 whitespace-nowrap">Shift A Target JPH</th>
                <th className="p-3 whitespace-nowrap">Shift B Target JPH</th>
                <th className="p-3 whitespace-nowrap">Shift C Target JPH</th>
                <th className="p-3 whitespace-nowrap">Daily Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((row) => {
                const jphA = Number.parseFloat(row.targetJphA) || 0;
                const jphB = Number.parseFloat(row.targetJphB) || 0;
                const jphC = Number.parseFloat(row.targetJphC) || 0;
                const whA = Number.parseFloat(globalShiftConfig.workingHoursA) || 0;
                const whB = Number.parseFloat(globalShiftConfig.workingHoursB) || 0;
                const whC = Number.parseFloat(globalShiftConfig.workingHoursC) || 0;
                const targetA = Math.round(jphA * whA);
                const targetB = Math.round(jphB * whB);
                const targetC = Math.round(jphC * whC);
                const dailyTarget = targetA + targetB + targetC;

                return (
                  <tr key={row.num} className={row.dirty ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'}>
                    <td className="p-3 font-extrabold text-slate-900 whitespace-nowrap">
                      {row.machineId}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[11px]">
                        {row.model}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={row.targetJphA}
                          onChange={(e) => handleTargetJphChange(row.num, 'targetJphA', e.target.value)}
                          className="w-24 bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                        <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                          {targetA.toLocaleString()} pcs
                        </span>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={row.targetJphB}
                          onChange={(e) => handleTargetJphChange(row.num, 'targetJphB', e.target.value)}
                          className="w-24 bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                        <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                          {targetB.toLocaleString()} pcs
                        </span>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={row.targetJphC}
                          onChange={(e) => handleTargetJphChange(row.num, 'targetJphC', e.target.value)}
                          className="w-24 bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                        <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                          {targetC.toLocaleString()} pcs
                        </span>
                      </div>
                    </td>
                    <td className="p-3 font-extrabold text-emerald-700 whitespace-nowrap">
                      {dailyTarget.toLocaleString()} pcs
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
