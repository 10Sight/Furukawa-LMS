import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Users, Clock, AlertOctagon, Boxes, Calendar, X } from 'lucide-react';
import ChecksheetHeaderNav from './ChecksheetHeaderNav';
import {
  fetchMachineSummary,
  getCurrentProductionDate,
  getCurrentShiftId,
  saveMachineShiftSummary,
  subscribeMachineStatusStream,
} from '../../services/machineStatusService';

const CONNECTED_MODELS = new Set(['TRD_411F', 'G_448', 'G_253']);
const DEFAULT_TARGET_JPH = 1350;

const DEFAULT_SHIFTS = [
  { id: 'A', label: 'Shift A (06:00 - 14:30)', defaultWorkingHours: 7.67 },
  { id: 'B', label: 'Shift B (14:30 - 23:00)', defaultWorkingHours: 7.67 },
  { id: 'C', label: 'Shift C (23:00 - 06:00)', defaultWorkingHours: 6.5 },
];

function formatHrMin(totalSeconds) {
  const totalMin = Math.floor(Math.max(0, Number(totalSeconds || 0)) / 60);
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return `${hrs} hr ${mins} min`;
}

function splitHoursToHm(decimalHours) {
  const totalMin = Math.round(Math.max(0, Number(decimalHours || 0)) * 60);
  return {
    hours: Math.floor(totalMin / 60),
    minutes: totalMin % 60,
  };
}

function formatHoursAsHm(decimalHours) {
  const { hours, minutes } = splitHoursToHm(decimalHours);
  return `${hours} hr ${minutes} m`;
}

function getEfficiencyBadgeClass(eff) {
  if (eff >= 90) return 'bg-emerald-100 text-emerald-800';
  if (eff >= 75) return 'bg-amber-100 text-amber-800';
  return 'bg-rose-100 text-rose-800';
}

function buildEmptyShifts(defaultWorkingMap = {}) {
  return DEFAULT_SHIFTS.map((def) => ({
    shiftId: def.id,
    label: def.label,
    operatorName: '',
    inspectorName: '',
    cfmErrorR: 0,
    cfmErrorF: 0,
    cfmErrorTotal: 0,
    totalRuntimeSec: 0,
    totalRuntimeHrs: 0,
    totalProduction: 0,
    breakdownMin: 0,
    workingHours: defaultWorkingMap[def.id] ?? def.defaultWorkingHours,
    targetJph: DEFAULT_TARGET_JPH,
    actualJph: 0,
    efficiency: 0,
  }));
}

export default function OperatorMachineSummary({
  machine = { name: 'C&C 01', model: 'Alpha_355' },
  activeTab = 'Auto Crimping',
  activeSession,
  onClose,
}) {
  const isConnectedModel = CONNECTED_MODELS.has(machine?.model);
  const currentProdDate = useMemo(() => getCurrentProductionDate(), []);
  const currentShiftId = useMemo(() => getCurrentShiftId(), []);

  const [selectedDate, setSelectedDate] = useState(currentProdDate);
  const [shiftRows, setShiftRows] = useState(() => buildEmptyShifts());
  const [editingWorkingShiftId, setEditingWorkingShiftId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [savingShiftId, setSavingShiftId] = useState(null);
  const saveTimersRef = useRef({});
  const dirtyFieldsRef = useRef({});
  const loadSeqRef = useRef(0);
  const savingShiftRef = useRef(null);

  const loadSummary = useCallback(
    async (silent = false) => {
      if (!isConnectedModel || !machine?.name) {
        setShiftRows(buildEmptyShifts());
        return;
      }
      const seq = ++loadSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const data = await fetchMachineSummary(machine.name, selectedDate);
        if (seq !== loadSeqRef.current) return;
        const incoming = Array.isArray(data?.shifts) ? data.shifts : buildEmptyShifts();
        setShiftRows((prev) =>
          incoming.map((row) => {
            const isCurrent = selectedDate === currentProdDate && row.shiftId === currentShiftId;
            const prevRow = prev.find((p) => p.shiftId === row.shiftId);
            const isDirty = Boolean(dirtyFieldsRef.current[row.shiftId]) || savingShiftRef.current === row.shiftId;

            return {
              ...row,
              operatorName: isDirty && prevRow
                ? prevRow.operatorName
                : row.operatorName || (isCurrent && activeSession?.operatorCardNo ? activeSession.operatorCardNo : ''),
              inspectorName: isDirty && prevRow
                ? prevRow.inspectorName
                : row.inspectorName || (isCurrent && activeSession?.inspectorCardNo ? activeSession.inspectorCardNo : ''),
              breakdownMin: isDirty && prevRow ? prevRow.breakdownMin : row.breakdownMin,
              workingHours: isDirty && prevRow ? prevRow.workingHours : row.workingHours,
              targetJph: isDirty && prevRow
                ? prevRow.targetJph
                : (Number(row.targetJph) > 0 ? row.targetJph : DEFAULT_TARGET_JPH),
            };
          })
        );
      } catch (err) {
        console.error('Failed to load machine summary:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isConnectedModel, machine?.name, selectedDate, currentProdDate, currentShiftId, activeSession]
  );

  useEffect(() => {
    dirtyFieldsRef.current = {};
    loadSummary(false);
  }, [loadSummary]);

  // Keep today's summary synced in real time via SSE + periodic fallback
  useEffect(() => {
    if (!isConnectedModel || selectedDate !== currentProdDate) return undefined;

    let active = true;
    const unsubscribe = subscribeMachineStatusStream({
      onData: () => {
        if (active) loadSummary(true);
      },
    });
    const timer = setInterval(() => {
      if (active) loadSummary(true);
    }, 4000);

    return () => {
      active = false;
      clearInterval(timer);
      unsubscribe();
    };
  }, [isConnectedModel, selectedDate, currentProdDate, loadSummary]);

  const persistShiftRow = useCallback(
    async (row) => {
      if (!isConnectedModel || !machine?.name) return;
      const parsedJph = Number.parseFloat(row.targetJph);
      if (row.targetJph === '' || !Number.isFinite(parsedJph) || parsedJph <= 0) {
        return;
      }
      savingShiftRef.current = row.shiftId;
      setSavingShiftId(row.shiftId);
      ++loadSeqRef.current;
      try {
        await saveMachineShiftSummary({
          machineId: machine.name,
          prodDate: selectedDate,
          shiftId: row.shiftId,
          operatorName: row.operatorName ?? '',
          inspectorName: row.inspectorName ?? '',
          breakdownMin: Number.parseFloat(row.breakdownMin) || 0,
          workingHours: Number.parseFloat(row.workingHours) || 0,
          targetJph: parsedJph,
        });
        dirtyFieldsRef.current[row.shiftId] = false;
      } catch (err) {
        console.error('Failed to save machine summary:', err);
      } finally {
        savingShiftRef.current = null;
        setSavingShiftId(null);
      }
    },
    [isConnectedModel, machine?.name, selectedDate]
  );

  const handleFieldChange = (shiftId, field, value) => {
    dirtyFieldsRef.current[shiftId] = true;
    setShiftRows((prev) => {
      const updated = prev.map((r) => {
        if (r.shiftId !== shiftId) return r;
        const nextRow = { ...r, [field]: value };
        if (saveTimersRef.current[shiftId]) {
          clearTimeout(saveTimersRef.current[shiftId]);
        }
        saveTimersRef.current[shiftId] = setTimeout(() => {
          persistShiftRow(nextRow);
        }, 450);
        return nextRow;
      });
      return updated;
    });
  };

  const computedRows = useMemo(() => {
    return shiftRows.map((row) => {
      const runtimeHrs = Number(row.totalRuntimeHrs || 0);
      const production = Number(row.totalProduction || 0);
      const workingHoursNum = Number.parseFloat(row.workingHours);
      const targetJphNum = Number.parseFloat(row.targetJph);
      const breakdownNum = Number.parseFloat(row.breakdownMin) || 0;

      const denomHours =
        Number.isFinite(workingHoursNum) && workingHoursNum > 0
          ? workingHoursNum
          : runtimeHrs;
      const actualJph = denomHours > 0 ? Math.round(production / denomHours) : 0;
      const targetTotal =
        Number.isFinite(targetJphNum) &&
        targetJphNum > 0 &&
        Number.isFinite(workingHoursNum) &&
        workingHoursNum > 0
          ? targetJphNum * workingHoursNum
          : 0;
      const efficiency =
        targetTotal > 0
          ? Number(((production / targetTotal) * 100).toFixed(1))
          : 0;

      return {
        ...row,
        isCurrentShift: selectedDate === currentProdDate && row.shiftId === currentShiftId,
        runtimeHrs,
        production,
        breakdownNum,
        actualJph,
        efficiency,
      };
    });
  }, [shiftRows, selectedDate, currentProdDate, currentShiftId]);

  const totals = useMemo(() => {
    const totalRuntimeSec = computedRows.reduce((sum, r) => sum + Number(r.totalRuntimeSec || 0), 0);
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
    const totalR = computedRows.reduce((sum, r) => sum + Number(r.cfmErrorR || 0), 0);
    const totalF = computedRows.reduce((sum, r) => sum + Number(r.cfmErrorF || 0), 0);

    return {
      totalRuntimeSec,
      totalRuntimeFormatted: formatHrMin(totalRuntimeSec),
      totalBreakdownHrs: (totalBreakdownMin / 60).toFixed(1),
      totalBreakdownMin,
      totalProduction,
      totalWorkingHrs: totalWorkingHrs.toFixed(2),
      avgActualJph,
      avgEfficiency,
      totalR,
      totalF,
    };
  }, [computedRows]);

  const inputClass =
    'w-full min-w-[110px] bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all disabled:bg-slate-100 disabled:text-slate-400';
  const numInputClass =
    'w-20 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all text-right disabled:bg-slate-100 disabled:text-slate-400';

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
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-100 py-1.5 px-3 rounded-lg border border-slate-200">
              <Calendar size={14} className="text-blue-600" />
              <span>Date:</span>
              <input
                type="date"
                value={selectedDate}
                max={currentProdDate}
                onChange={(e) => setSelectedDate(e.target.value || currentProdDate)}
                className="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer"
              />
            </label>
          </div>
        }
      />

      {!isConnectedModel && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
          Live machine telemetry is currently connected for <strong>TRD_411F</strong>, <strong>G_448</strong>, and <strong>G_253</strong> machines. This machine ({machine?.model || 'Unknown'}) is not connected to the agent yet.
        </div>
      )}

      {/* Overall Machine Telemetry KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl p-4 flex flex-col justify-between border border-blue-100 bg-gradient-to-br from-blue-50 to-blue-100/50 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-blue-700">
            <span>TOTAL MACHINE RUNTIME</span>
            <Clock size={18} />
          </div>
          <div className="flex items-baseline gap-1 my-2">
            <span className="text-2xl font-black text-slate-900">{totals.totalRuntimeFormatted}</span>
          </div>
          <span className="text-[11px] text-slate-500">Active runtime (06:00 – 06:00)</span>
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
            <span className="text-3xl font-black text-slate-900">{DEFAULT_SHIFTS.length}</span>
            <span className="text-xs font-bold text-slate-500">shifts</span>
          </div>
          <span className="text-[11px] text-slate-500">
            {loading ? 'Loading...' : savingShiftId ? `Saving Shift ${savingShiftId}...` : `Production Date: ${selectedDate}`}
          </span>
        </div>
      </div>

      {/* Detailed Operator & Shift Performance Table */}
      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h4 className="text-sm font-bold text-slate-900 m-0">Operator Login &amp; Performance Log</h4>
          <span className="text-xs text-slate-500">
            Shift-wise runtime, CFM errors, breakdown, JPH and efficiency ({selectedDate} 06:00 → next day 06:00)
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
                const cfmR = Number(row.cfmErrorR || 0);
                const cfmF = Number(row.cfmErrorF || 0);
                const cfmTotal = cfmR + cfmF;
                return (
                  <tr
                    key={row.shiftId}
                    className={row.isCurrentShift ? 'bg-blue-50/40' : 'hover:bg-slate-50'}
                  >
                    <td className="p-2.5">
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Enter operator name"
                        disabled={!isConnectedModel}
                        value={row.operatorName}
                        onChange={(e) => handleFieldChange(row.shiftId, 'operatorName', e.target.value)}
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Enter inspector name"
                        disabled={!isConnectedModel}
                        value={row.inspectorName}
                        onChange={(e) => handleFieldChange(row.shiftId, 'inspectorName', e.target.value)}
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
                      {cfmR}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-amber-800">
                      {cfmF}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-slate-800 border-r border-slate-100">
                      {cfmTotal}
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      {editingWorkingShiftId === row.shiftId && isConnectedModel ? (
                        (() => {
                          const { hours: wh, minutes: wm } = splitHoursToHm(row.workingHours);
                          return (
                            <div className="inline-flex items-center gap-1 bg-white border border-blue-400 rounded-lg px-1.5 py-1 shadow-sm">
                              <select
                                className="bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-xs font-bold text-slate-800 outline-none"
                                value={wh}
                                onChange={(e) => {
                                  const nextH = Number(e.target.value);
                                  const dec = Number((nextH + wm / 60).toFixed(2));
                                  handleFieldChange(row.shiftId, 'workingHours', dec);
                                }}
                              >
                                {Array.from({ length: 13 }, (_, h) => (
                                  <option key={h} value={h}>
                                    {h} hr
                                  </option>
                                ))}
                              </select>
                              <select
                                className="bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-xs font-bold text-slate-800 outline-none"
                                value={wm}
                                onChange={(e) => {
                                  const nextM = Number(e.target.value);
                                  const dec = Number((wh + nextM / 60).toFixed(2));
                                  handleFieldChange(row.shiftId, 'workingHours', dec);
                                }}
                              >
                                {Array.from({ length: 60 }, (_, m) => (
                                  <option key={m} value={m}>
                                    {m} m
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingWorkingShiftId(null)}
                                title="Close"
                                className="p-0.5 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer border-none bg-transparent"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          );
                        })()
                      ) : (
                        <button
                          type="button"
                          disabled={!isConnectedModel}
                          onClick={() => setEditingWorkingShiftId(row.shiftId)}
                          title={isConnectedModel ? 'Click to select hours & minutes' : ''}
                          className="bg-white border border-slate-200 hover:border-blue-400 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                        >
                          {formatHoursAsHm(row.workingHours)}
                        </button>
                      )}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        min="0"
                        className={numInputClass}
                        disabled={!isConnectedModel}
                        value={row.targetJph}
                        onChange={(e) => handleFieldChange(row.shiftId, 'targetJph', e.target.value)}
                      />
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-bold text-slate-800">
                      {row.actualJph}
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-bold text-blue-600">
                      {formatHrMin(row.totalRuntimeSec)}
                    </td>
                    <td className="p-2.5 whitespace-nowrap font-bold text-emerald-600">
                      {row.production.toLocaleString()}
                    </td>
                    <td className="p-2.5">
                      <input
                        type="number"
                        min="0"
                        className={numInputClass}
                        disabled={!isConnectedModel}
                        value={row.breakdownMin}
                        onChange={(e) => handleFieldChange(row.shiftId, 'breakdownMin', e.target.value)}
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
                <td className="p-3 font-bold text-slate-700">{formatHoursAsHm(totals.totalWorkingHrs)}</td>
                <td className="p-3 text-slate-400">—</td>
                <td className="p-3 font-bold text-slate-800">{totals.avgActualJph}</td>
                <td className="p-3 font-bold text-blue-600">{totals.totalRuntimeFormatted}</td>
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
