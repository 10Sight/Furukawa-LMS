import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Users, Clock, AlertOctagon, Boxes, Calendar, Settings, Save } from 'lucide-react';
import { canAccessMmiSettings } from '@/constants/navigation/pageRegistry';
import ChecksheetHeaderNav from './ChecksheetHeaderNav';
import {
  extractMachineNumber,
  fetchMachineSummary,
  getCurrentProductionDate,
  getCurrentShiftId,
  saveMachineShiftSummary,
  subscribeMachineStatusStream,
} from '../../services/machineStatusService';

const CONNECTED_MODELS = new Set(['Alpha_355', 'TRD_301', 'TRD_411F', 'G_448', 'G_253', 'JAM']);
const MANUAL_ENTRY_MACHINES = new Set([20, 22]);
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

function formatHoursAsHm(decimalHours) {
  const totalMin = Math.round(Math.max(0, Number(decimalHours || 0)) * 60);
  const hours = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;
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
  const authUser = useSelector((state) => state.auth?.user);
  const canSeeSettings = canAccessMmiSettings(authUser);
  const isConnectedModel = CONNECTED_MODELS.has(machine?.model);
  const machineNumber =
    extractMachineNumber(machine?.name) ??
    (Number.isFinite(Number(machine?.id)) ? Number(machine.id) : null);
  const isManualEntryMachine = MANUAL_ENTRY_MACHINES.has(machineNumber);
  const currentProdDate = useMemo(() => getCurrentProductionDate(), []);
  const currentShiftId = useMemo(() => getCurrentShiftId(), []);

  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState(currentProdDate);
  const [shiftRows, setShiftRows] = useState(() => buildEmptyShifts());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState(null);
  const loadSeqRef = useRef(0);
  const autoSaveTimersRef = useRef({});

  const loadSummary = useCallback(
    async (silent = false) => {
      if ((!isConnectedModel && !isManualEntryMachine) || !machine?.name) {
        setShiftRows(buildEmptyShifts());
        return;
      }
      const seq = ++loadSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const data = await fetchMachineSummary(machine.name, selectedDate);
        if (seq !== loadSeqRef.current) return;
        const incoming = Array.isArray(data?.shifts) ? data.shifts : buildEmptyShifts();
        setShiftRows(
          incoming.map((row) => {
            const isCurrent = selectedDate === currentProdDate && row.shiftId === currentShiftId;
            return {
              ...row,
              operatorName:
                row.operatorName || (isCurrent && activeSession?.operatorCardNo ? activeSession.operatorCardNo : ''),
              inspectorName:
                row.inspectorName || (isCurrent && activeSession?.inspectorCardNo ? activeSession.inspectorCardNo : ''),
              breakdownMin: row.breakdownMin ?? 0,
              workingHours: row.workingHours,
              targetJph: Number(row.targetJph) > 0 ? row.targetJph : DEFAULT_TARGET_JPH,
            };
          })
        );
      } catch (err) {
        console.error('Failed to load machine summary:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isConnectedModel, isManualEntryMachine, machine?.name, selectedDate, currentProdDate, currentShiftId, activeSession]
  );

  const persistShiftRow = useCallback(
    async (row) => {
      if (!isManualEntryMachine || !machine?.name || !row?.shiftId) return;
      try {
        await saveMachineShiftSummary({
          machineId: machine.name,
          prodDate: selectedDate,
          shiftId: row.shiftId,
          operatorName: row.operatorName || '',
          inspectorName: row.inspectorName || '',
          breakdownMin: Number(row.breakdownMin || 0),
          workingHours: Number(row.workingHours || 0),
          targetJph: Number(row.targetJph || DEFAULT_TARGET_JPH),
          cfmErrorR: Number(row.cfmErrorR || 0),
          cfmErrorF: Number(row.cfmErrorF || 0),
          totalProduction: Number(row.totalProduction || 0),
          totalRuntimeSec: Number(row.totalRuntimeSec || 0),
        });
        setSaveNotice({ type: 'success', text: 'Saved' });
        setTimeout(() => setSaveNotice(null), 2000);
      } catch (err) {
        console.error('Failed to auto-save manual machine summary:', err);
        setSaveNotice({ type: 'error', text: 'Save failed' });
      }
    },
    [isManualEntryMachine, machine?.name, selectedDate]
  );

  const scheduleAutoSave = useCallback(
    (updatedRow) => {
      if (!isManualEntryMachine || !updatedRow?.shiftId) return;
      const key = updatedRow.shiftId;
      if (autoSaveTimersRef.current[key]) {
        clearTimeout(autoSaveTimersRef.current[key]);
      }
      autoSaveTimersRef.current[key] = setTimeout(() => {
        persistShiftRow(updatedRow);
      }, 500);
    },
    [isManualEntryMachine, persistShiftRow]
  );

  useEffect(() => {
    return () => {
      Object.values(autoSaveTimersRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const handleManualFieldChange = useCallback(
    (shiftId, field, rawValue) => {
      const parsed = rawValue === '' ? 0 : Math.max(0, Number.parseInt(rawValue, 10) || 0);
      setShiftRows((prev) =>
        prev.map((row) => {
          if (row.shiftId !== shiftId) return row;
          const updated = { ...row, [field]: parsed };
          scheduleAutoSave(updated);
          return updated;
        })
      );
    },
    [scheduleAutoSave]
  );

  const handleTextFieldChange = useCallback(
    (shiftId, field, value) => {
      setShiftRows((prev) =>
        prev.map((row) => {
          if (row.shiftId !== shiftId) return row;
          const updated = { ...row, [field]: value };
          scheduleAutoSave(updated);
          return updated;
        })
      );
    },
    [scheduleAutoSave]
  );

  const handleRuntimeChange = useCallback(
    (shiftId, part, rawValue) => {
      const parsed = rawValue === '' ? 0 : Math.max(0, Number.parseInt(rawValue, 10) || 0);
      setShiftRows((prev) =>
        prev.map((row) => {
          if (row.shiftId !== shiftId) return row;
          const currentSec = Math.max(0, Number(row.totalRuntimeSec || 0));
          const currentHr = Math.floor(currentSec / 3600);
          const currentMin = Math.floor((currentSec % 3600) / 60);
          const nextHr = part === 'hr' ? parsed : currentHr;
          const nextMin = part === 'min' ? Math.min(59, parsed) : currentMin;
          const nextSec = nextHr * 3600 + nextMin * 60;
          const updated = {
            ...row,
            totalRuntimeSec: nextSec,
            totalRuntimeHrs: Number((nextSec / 3600).toFixed(2)),
          };
          scheduleAutoSave(updated);
          return updated;
        })
      );
    },
    [scheduleAutoSave]
  );

  const handleSaveManualSummary = useCallback(async () => {
    if (!isManualEntryMachine || !machine?.name || saving) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      await Promise.all(
        shiftRows.map((row) =>
          saveMachineShiftSummary({
            machineId: machine.name,
            prodDate: selectedDate,
            shiftId: row.shiftId,
            operatorName: row.operatorName || '',
            inspectorName: row.inspectorName || '',
            breakdownMin: Number(row.breakdownMin || 0),
            workingHours: Number(row.workingHours || 0),
            targetJph: Number(row.targetJph || DEFAULT_TARGET_JPH),
            cfmErrorR: Number(row.cfmErrorR || 0),
            cfmErrorF: Number(row.cfmErrorF || 0),
            totalProduction: Number(row.totalProduction || 0),
            totalRuntimeSec: Number(row.totalRuntimeSec || 0),
          })
        )
      );
      await loadSummary(true);
      setSaveNotice({ type: 'success', text: 'Saved' });
      setTimeout(() => setSaveNotice(null), 3000);
    } catch (err) {
      console.error('Failed to save manual machine summary:', err);
      setSaveNotice({ type: 'error', text: 'Save failed' });
    } finally {
      setSaving(false);
    }
  }, [isManualEntryMachine, machine?.name, saving, shiftRows, selectedDate, loadSummary]);

  useEffect(() => {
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
            {isManualEntryMachine && (
              <>
                {saveNotice && (
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                      saveNotice.type === 'success'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {saveNotice.text}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSaveManualSummary}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 py-1.5 px-3 rounded-lg shadow-sm cursor-pointer transition-colors"
                  title="Save manual shift data"
                >
                  <Save size={14} />
                  <span>{saving ? 'Saving...' : 'Save'}</span>
                </button>
              </>
            )}
            {canSeeSettings && (
              <button
                type="button"
                onClick={() => navigate('/mmi/Bawal/CNC/settings')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 py-1.5 px-3 rounded-lg border border-slate-200 cursor-pointer transition-colors"
                title="Configure Target JPH & Shift Working Hours"
              >
                <Settings size={14} className="text-blue-600" />
                <span>Settings</span>
              </button>
            )}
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
          {isManualEntryMachine ? (
            <>
              This machine (<strong>{machine?.name}</strong> — {machine?.model || 'G_252'}) is not connected to the agent. Enter <strong>R</strong>, <strong>F</strong> CFM errors, <strong>Total Runtime</strong>, and <strong>Total Production</strong> manually and click <strong>Save</strong>.
            </>
          ) : (
            <>
              Live machine telemetry is currently connected for <strong>TRD_411F</strong>, <strong>G_448</strong>, and <strong>G_253</strong> machines. This machine ({machine?.model || 'Unknown'}) is not connected to the agent yet.
            </>
          )}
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
            {loading ? 'Loading...' : `Production Date: ${selectedDate}`}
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
                    <td className="p-2.5 font-semibold text-slate-800 whitespace-nowrap">
                      {isManualEntryMachine ? (
                        <input
                          type="text"
                          value={row.operatorName || ''}
                          onChange={(e) => handleTextFieldChange(row.shiftId, 'operatorName', e.target.value)}
                          onBlur={() => persistShiftRow(row)}
                          placeholder="Operator name"
                          className="w-36 px-2 py-1 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                          aria-label={`${row.label} Operator Name`}
                        />
                      ) : (
                        row.operatorName || <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="p-2.5 font-semibold text-slate-800 whitespace-nowrap">
                      {isManualEntryMachine ? (
                        <input
                          type="text"
                          value={row.inspectorName || ''}
                          onChange={(e) => handleTextFieldChange(row.shiftId, 'inspectorName', e.target.value)}
                          onBlur={() => persistShiftRow(row)}
                          placeholder="Inspector name"
                          className="w-36 px-2 py-1 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                          aria-label={`${row.label} Inspector Name`}
                        />
                      ) : (
                        row.inspectorName || <span className="text-slate-400">—</span>
                      )}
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
                      {isManualEntryMachine ? (
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={cfmR}
                          onChange={(e) => handleManualFieldChange(row.shiftId, 'cfmErrorR', e.target.value)}
                          className="w-16 px-1.5 py-1 text-center font-mono font-bold text-amber-800 bg-white border border-amber-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                          aria-label={`${row.label} CFM Error R`}
                        />
                      ) : (
                        cfmR
                      )}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-amber-800">
                      {isManualEntryMachine ? (
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={cfmF}
                          onChange={(e) => handleManualFieldChange(row.shiftId, 'cfmErrorF', e.target.value)}
                          className="w-16 px-1.5 py-1 text-center font-mono font-bold text-amber-800 bg-white border border-amber-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                          aria-label={`${row.label} CFM Error F`}
                        />
                      ) : (
                        cfmF
                      )}
                    </td>
                    <td className="p-2.5 text-center font-mono font-bold text-slate-800 border-r border-slate-100">
                      {cfmTotal}
                    </td>
                    <td className="p-3 whitespace-nowrap font-semibold text-slate-800">
                      {formatHoursAsHm(row.workingHours)}
                    </td>
                    <td className="p-3 whitespace-nowrap font-bold text-slate-800">
                      {row.targetJph}
                    </td>
                    <td className="p-3 whitespace-nowrap font-bold text-slate-800">
                      {row.actualJph}
                    </td>
                    <td className="p-3 whitespace-nowrap font-bold text-blue-600">
                      {isManualEntryMachine ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={Math.floor(Math.max(0, Number(row.totalRuntimeSec || 0)) / 3600)}
                            onChange={(e) => handleRuntimeChange(row.shiftId, 'hr', e.target.value)}
                            className="w-12 px-1.5 py-1 text-center font-bold text-blue-700 bg-white border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                            aria-label={`${row.label} runtime hours`}
                          />
                          <span className="text-[11px] font-semibold text-slate-500">hr</span>
                          <input
                            type="number"
                            min={0}
                            max={59}
                            step={1}
                            value={Math.floor((Math.max(0, Number(row.totalRuntimeSec || 0)) % 3600) / 60)}
                            onChange={(e) => handleRuntimeChange(row.shiftId, 'min', e.target.value)}
                            className="w-12 px-1.5 py-1 text-center font-bold text-blue-700 bg-white border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                            aria-label={`${row.label} runtime minutes`}
                          />
                          <span className="text-[11px] font-semibold text-slate-500">min</span>
                        </div>
                      ) : (
                        formatHrMin(row.totalRuntimeSec)
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap font-bold text-emerald-600">
                      {isManualEntryMachine ? (
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={row.production}
                          onChange={(e) => handleManualFieldChange(row.shiftId, 'totalProduction', e.target.value)}
                          className="w-24 px-2 py-1 text-center font-bold text-emerald-700 bg-white border border-emerald-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                          aria-label={`${row.label} total production`}
                        />
                      ) : (
                        row.production.toLocaleString()
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap font-semibold text-rose-600">
                      {row.breakdownNum} min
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
