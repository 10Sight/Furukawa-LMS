import React, { useEffect, useMemo, useState } from 'react';
import { Users, Clock, AlertOctagon, Boxes } from 'lucide-react';
import ChecksheetHeaderNav from './ChecksheetHeaderNav';

const SHIFTS = [
  {
    id: 'A',
    label: 'Shift A (06:00 - 14:30)',
    defaultRuntimeHrs: 6.8,
    defaultProduction: 1420,
    defaultCfmErrors: { r: 2, f: 1 },
    defaultWorkingHours: '8.5',
    defaultBreakdown: '15',
    defaultTargetJph: '175',
  },
  {
    id: 'B',
    label: 'Shift B (14:30 - 23:00)',
    defaultRuntimeHrs: 7.4,
    defaultProduction: 1580,
    defaultCfmErrors: { r: 1, f: 3 },
    defaultWorkingHours: '8.5',
    defaultBreakdown: '20',
    defaultTargetJph: '195',
  },
  {
    id: 'C',
    label: 'Shift C (23:00 - 06:00)',
    defaultRuntimeHrs: 4.2,
    defaultProduction: 840,
    defaultCfmErrors: { r: 0, f: 2 },
    defaultWorkingHours: '7.0',
    defaultBreakdown: '13',
    defaultTargetJph: '130',
  },
];

function getCurrentShiftId(date = new Date()) {
  const totalMinutes = date.getHours() * 60 + date.getMinutes();
  if (totalMinutes >= 360 && totalMinutes < 870) return 'A'; // 06:00 - 14:30
  if (totalMinutes >= 870 && totalMinutes < 1380) return 'B'; // 14:30 - 23:00
  return 'C'; // 23:00 - 06:00
}

function getEfficiencyBadgeClass(eff) {
  if (eff >= 90) return 'bg-emerald-100 text-emerald-800';
  if (eff >= 75) return 'bg-amber-100 text-amber-800';
  return 'bg-rose-100 text-rose-800';
}

export default function OperatorMachineSummary({
  machine = { name: 'C&C 01', model: 'Alpha_355' },
  activeTab = 'Auto Crimping',
  activeSession,
  onClose,
}) {
  const currentShiftId = useMemo(() => getCurrentShiftId(), []);
  const todayKey = new Date().toISOString().slice(0, 10);
  const storageKey = `mmi_op_summary_${machine?.name || 'machine'}_${todayKey}`;

  const [rows, setRows] = useState(() => {
    const initial = {};
    for (const s of SHIFTS) {
      const isCurrent = s.id === currentShiftId;
      initial[s.id] = {
        operatorName: isCurrent && activeSession?.operatorCardNo ? activeSession.operatorCardNo : '',
        inspectorName: isCurrent && activeSession?.inspectorCardNo ? activeSession.inspectorCardNo : '',
        breakdown: s.defaultBreakdown,
        workingHours: s.defaultWorkingHours,
        targetJph: s.defaultTargetJph,
      };
    }
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        for (const s of SHIFTS) {
          if (parsed[s.id]) {
            initial[s.id] = { ...initial[s.id], ...parsed[s.id] };
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    return initial;
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rows));
    } catch {
      // ignore storage errors
    }
  }, [rows, storageKey]);

  const handleFieldChange = (shiftId, field, value) => {
    setRows((prev) => ({
      ...prev,
      [shiftId]: {
        ...prev[shiftId],
        [field]: value,
      },
    }));
  };

  const computedRows = useMemo(() => {
    return SHIFTS.map((shift) => {
      const input = rows[shift.id] || {};
      const runtimeHrs = shift.defaultRuntimeHrs;
      const production = shift.defaultProduction;
      const workingHoursNum = Number.parseFloat(input.workingHours);
      const targetJphNum = Number.parseFloat(input.targetJph);
      const breakdownNum = Number.parseFloat(input.breakdown) || 0;

      const denomHours =
        Number.isFinite(workingHoursNum) && workingHoursNum > 0
          ? workingHoursNum
          : runtimeHrs;
      const actualJph = denomHours > 0 ? Math.round(production / denomHours) : 0;
      const efficiency =
        Number.isFinite(targetJphNum) && targetJphNum > 0
          ? Number(((actualJph / targetJphNum) * 100).toFixed(1))
          : 0;

      return {
        ...shift,
        isCurrentShift: shift.id === currentShiftId,
        operatorName: input.operatorName ?? '',
        inspectorName: input.inspectorName ?? '',
        breakdown: input.breakdown ?? '',
        breakdownNum,
        workingHours: input.workingHours ?? '',
        targetJph: input.targetJph ?? '',
        runtimeHrs,
        production,
        actualJph,
        efficiency,
      };
    });
  }, [rows, currentShiftId]);

  const totals = useMemo(() => {
    const totalRuntime = computedRows.reduce((sum, r) => sum + r.runtimeHrs, 0);
    const totalBreakdownMin = computedRows.reduce((sum, r) => sum + r.breakdownNum, 0);
    const totalProduction = computedRows.reduce((sum, r) => sum + r.production, 0);
    const totalWorkingHrs = computedRows.reduce(
      (sum, r) => sum + (Number.parseFloat(r.workingHours) || 0),
      0
    );
    const avgActualJph = totalWorkingHrs > 0 ? Math.round(totalProduction / totalWorkingHrs) : 0;
    const avgEfficiency =
      computedRows.length > 0
        ? Number(
            (
              computedRows.reduce((sum, r) => sum + r.efficiency, 0) /
              computedRows.length
            ).toFixed(1)
          )
        : 0;
    const totalR = computedRows.reduce((sum, r) => sum + r.defaultCfmErrors.r, 0);
    const totalF = computedRows.reduce((sum, r) => sum + r.defaultCfmErrors.f, 0);

    return {
      totalRuntime: totalRuntime.toFixed(1),
      totalBreakdownHrs: (totalBreakdownMin / 60).toFixed(1),
      totalBreakdownMin,
      totalProduction,
      totalWorkingHrs: totalWorkingHrs.toFixed(1),
      avgActualJph,
      avgEfficiency,
      totalR,
      totalF,
    };
  }, [computedRows]);

  const inputClass =
    'w-full min-w-[110px] bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all';
  const numInputClass =
    'w-20 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all text-right';

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-5 shadow-sm">
      <ChecksheetHeaderNav
        title="OPERATOR & MACHINE SUMMARY"
        subtitle={
          <>
            Consolidated telemetry and operator shift login audit for{' '}
            <strong className="text-slate-800">{machine?.name || 'Machine'}</strong> ({activeTab})
          </>
        }
        icon={Users}
        iconBgClass="bg-emerald-100 text-emerald-700"
        onClose={onClose}
        showSave={false}
        showReset={false}
        extraActions={
          <span className="text-xs font-bold text-slate-600 bg-slate-100 py-2 px-3 rounded-lg border border-slate-200">
            Today: {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
          </span>
        }
      />

      {/* Overall Machine Telemetry KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-4 flex flex-col justify-between border border-blue-100 bg-gradient-to-br from-blue-50 to-blue-100/50 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-blue-700">
            <span>TOTAL MACHINE RUNTIME</span>
            <Clock size={18} />
          </div>
          <div className="flex items-baseline gap-1 my-2">
            <span className="text-3xl font-black text-slate-900">{totals.totalRuntime}</span>
            <span className="text-xs font-bold text-slate-500">hrs</span>
          </div>
          <span className="text-[11px] text-slate-500">Active runtime across all shifts</span>
        </div>

        <div className="rounded-2xl p-4 flex flex-col justify-between border border-rose-100 bg-gradient-to-br from-rose-50 to-rose-100/50 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700">
            <span>TOTAL BREAKDOWN TIME</span>
            <AlertOctagon size={18} />
          </div>
          <div className="flex items-baseline gap-1 my-2">
            <span className="text-3xl font-black text-slate-900">{totals.totalBreakdownHrs}</span>
            <span className="text-xs font-bold text-slate-500">hrs ({totals.totalBreakdownMin} min)</span>
          </div>
          <span className="text-[11px] text-slate-500">Tooling change &amp; pneumatic downtime</span>
        </div>

        <div className="rounded-2xl p-4 flex flex-col justify-between border border-emerald-100 bg-gradient-to-br from-emerald-50 to-emerald-100/50 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>TOTAL PRODUCTION OUTPUT</span>
            <Boxes size={18} />
          </div>
          <div className="flex items-baseline gap-1 my-2">
            <span className="text-3xl font-black text-slate-900">
              {totals.totalProduction.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-slate-500">units</span>
          </div>
          <span className="text-[11px] text-slate-500">Good parts produced on {machine?.name || 'Machine'}</span>
        </div>

        <div className="rounded-2xl p-4 flex flex-col justify-between border border-purple-100 bg-gradient-to-br from-purple-50 to-purple-100/50 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-purple-700">
            <span>OPERATOR SESSIONS</span>
            <Users size={18} />
          </div>
          <div className="flex items-baseline gap-1 my-2">
            <span className="text-3xl font-black text-slate-900">{SHIFTS.length}</span>
            <span className="text-xs font-bold text-slate-500">shifts</span>
          </div>
          <span className="text-[11px] text-slate-500">Shift A, Shift B &amp; Shift C summary</span>
        </div>
      </div>

      {/* Detailed Operator & Shift Performance Table */}
      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h4 className="text-sm font-bold text-slate-900 m-0">Operator Login &amp; Performance Log</h4>
          <span className="text-xs text-slate-500">
            Shift-wise runtime, CFM errors, breakdown, JPH and efficiency
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs text-left">
            <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200 whitespace-nowrap">
              <tr>
                <th rowSpan={2} className="p-3 align-middle">Operator Name</th>
                <th rowSpan={2} className="p-3 align-middle">Inspector Name</th>
                <th rowSpan={2} className="p-3 align-middle">Shift</th>
                <th colSpan={3} className="px-3 pt-2 pb-1 text-center border-b border-l border-r border-slate-200">
                  CFM Errors
                </th>
                <th rowSpan={2} className="p-3 align-middle">Working Hours</th>
                <th rowSpan={2} className="p-3 align-middle">Target JPH</th>
                <th rowSpan={2} className="p-3 align-middle">Actual JPH</th>
                <th rowSpan={2} className="p-3 align-middle">Total Runtime</th>
                <th rowSpan={2} className="p-3 align-middle">Total Production</th>
                <th rowSpan={2} className="p-3 align-middle">Breakdown (min)</th>
                <th rowSpan={2} className="p-3 align-middle">Efficiency</th>
              </tr>
              <tr className="bg-slate-100/80 text-[11px] text-slate-500">
                <th className="px-3 py-1.5 text-center border-l border-slate-200">R</th>
                <th className="px-3 py-1.5 text-center">F</th>
                <th className="px-3 py-1.5 text-center border-r border-slate-200">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {computedRows.map((row) => {
                const cfmTotal = row.defaultCfmErrors.r + row.defaultCfmErrors.f;
                return (
                  <tr
                    key={row.id}
                    className={row.isCurrentShift ? 'bg-blue-50/40' : 'hover:bg-slate-50'}
                  >
                    <td className="p-2.5">
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Enter operator name"
                        value={row.operatorName}
                        onChange={(e) => handleFieldChange(row.id, 'operatorName', e.target.value)}
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Enter inspector name"
                        value={row.inspectorName}
                        onChange={(e) => handleFieldChange(row.id, 'inspectorName', e.target.value)}
                      />
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      <span
                        className={`py-1 px-2.5 rounded-full font-bold text-[11px] inline-flex items-center gap-1.5 ${
                          row.isCurrentShift
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {row.isCurrentShift && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        )}
                        {row.label}
                      </span>
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-amber-800 border-l border-slate-100">
                      {row.defaultCfmErrors.r}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-amber-800">
                      {row.defaultCfmErrors.f}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-slate-800 border-r border-slate-100">
                      {cfmTotal}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        className={numInputClass}
                        value={row.workingHours}
                        onChange={(e) => handleFieldChange(row.id, 'workingHours', e.target.value)}
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        min="0"
                        className={numInputClass}
                        value={row.targetJph}
                        onChange={(e) => handleFieldChange(row.id, 'targetJph', e.target.value)}
                      />
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-bold text-slate-800">
                      {row.actualJph}
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-bold text-blue-600">
                      {row.runtimeHrs.toFixed(1)} hrs
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-bold text-emerald-600">
                      {row.production.toLocaleString()}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        min="0"
                        className={numInputClass}
                        value={row.breakdown}
                        onChange={(e) => handleFieldChange(row.id, 'breakdown', e.target.value)}
                      />
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      <span
                        className={`py-0.5 px-2 rounded-md font-bold text-[11px] ${getEfficiencyBadgeClass(
                          row.efficiency
                        )}`}
                      >
                        {row.efficiency.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-100 font-bold text-slate-800 border-t border-slate-200 whitespace-nowrap">
              <tr>
                <td colSpan={3} className="p-3 font-bold">
                  Total Summary for {machine?.name || 'Machine'}
                </td>
                <td className="p-3 text-center font-mono text-amber-800 border-l border-slate-200">
                  {totals.totalR}
                </td>
                <td className="p-3 text-center font-mono text-amber-800">
                  {totals.totalF}
                </td>
                <td className="p-3 text-center font-mono text-slate-900 border-r border-slate-200">
                  {totals.totalR + totals.totalF}
                </td>
                <td className="p-3 font-bold text-slate-700">{totals.totalWorkingHrs} hrs</td>
                <td className="p-3 text-slate-400">—</td>
                <td className="p-3 font-bold text-slate-800">{totals.avgActualJph}</td>
                <td className="p-3 font-bold text-blue-600">{totals.totalRuntime} hrs</td>
                <td className="p-3 font-bold text-emerald-600">
                  {totals.totalProduction.toLocaleString()} units
                </td>
                <td className="p-3 font-bold text-rose-600">{totals.totalBreakdownMin} min</td>
                <td className="p-3">
                  <span className="bg-emerald-200 text-emerald-900 py-0.5 px-2 rounded-md text-[11px] font-bold">
                    {totals.avgEfficiency.toFixed(1)}% Avg
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
