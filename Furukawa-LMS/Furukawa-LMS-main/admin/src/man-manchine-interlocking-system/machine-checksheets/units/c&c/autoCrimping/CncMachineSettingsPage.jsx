import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Check, Save, Settings, RefreshCw } from 'lucide-react';
import { getMachineModel } from '../../../../utils/machineModels';
import {
  extractMachineNumber,
  fetchMachineSettings,
  getCurrentProductionDate,
  saveMachineSettings,
} from '../../../../services/machineStatusService';

const EXCLUDED_MACHINES = new Set([13, 20, 21, 22]);
const CONNECTED_MODELS = new Set(['Alpha_355', 'TRD_301', 'TRD_411F', 'G_448', 'G_253']);

const DEFAULT_SETTINGS = {
  targetJph: 1350,
  workingHoursA: 7.67,
  workingHoursB: 7.67,
  workingHoursC: 6.5,
};

function buildInitialRows() {
  return Array.from({ length: 32 }, (_, i) => i + 1)
    .filter((num) => !EXCLUDED_MACHINES.has(num))
    .map((num) => {
      const model = getMachineModel(num);
      return {
        num,
        machineId: `C&C ${String(num).padStart(2, '0')}`,
        model,
        isConnected: CONNECTED_MODELS.has(model),
        ...DEFAULT_SETTINGS,
        effectiveFrom: null,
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
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [savingAll, setSavingAll] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');
  const [onlyConnected, setOnlyConnected] = useState(true);

  const loadSettings = useCallback(async (dateStr) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMachineSettings(dateStr);
      const defaults = data?.defaults || DEFAULT_SETTINGS;
      const byNum = new Map();
      for (const item of data?.settings || []) {
        const num = extractMachineNumber(item?.machineId);
        if (num !== null) byNum.set(num, item);
      }

      setRows(
        buildInitialRows().map((base) => {
          const found = byNum.get(base.num);
          return {
            ...base,
            targetJph: found?.targetJph ?? defaults.targetJph ?? DEFAULT_SETTINGS.targetJph,
            workingHoursA: found?.workingHoursA ?? defaults.workingHoursA ?? DEFAULT_SETTINGS.workingHoursA,
            workingHoursB: found?.workingHoursB ?? defaults.workingHoursB ?? DEFAULT_SETTINGS.workingHoursB,
            workingHoursC: found?.workingHoursC ?? defaults.workingHoursC ?? DEFAULT_SETTINGS.workingHoursC,
            effectiveFrom: found?.effectiveFrom || null,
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

  const handleFieldChange = (num, field, value) => {
    setSavedNotice('');
    setRows((prev) =>
      prev.map((row) => (row.num === num ? { ...row, [field]: value, dirty: true } : row))
    );
  };

  const handleSaveRow = async (row) => {
    setSavingId(row.num);
    setError('');
    setSavedNotice('');
    try {
      await saveMachineSettings({
        machineId: row.machineId,
        effectiveFrom: effectiveDate,
        targetJph: Number.parseFloat(row.targetJph) || DEFAULT_SETTINGS.targetJph,
        workingHoursA: Number.parseFloat(row.workingHoursA) || DEFAULT_SETTINGS.workingHoursA,
        workingHoursB: Number.parseFloat(row.workingHoursB) || DEFAULT_SETTINGS.workingHoursB,
        workingHoursC: Number.parseFloat(row.workingHoursC) || DEFAULT_SETTINGS.workingHoursC,
      });
      setRows((prev) =>
        prev.map((r) =>
          r.num === row.num ? { ...r, effectiveFrom: effectiveDate, dirty: false } : r
        )
      );
      setSavedNotice(`Saved ${row.machineId} settings effective from ${effectiveDate} (carries forward until edited again).`);
    } catch (err) {
      setError(err?.message || `Failed to save ${row.machineId}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveAll = async () => {
    const dirtyRows = rows.filter((r) => r.dirty);
    const targetRows = dirtyRows.length > 0 ? dirtyRows : visibleRows;
    if (targetRows.length === 0) return;

    setSavingAll(true);
    setError('');
    setSavedNotice('');
    try {
      await saveMachineSettings({
        effectiveFrom: effectiveDate,
        items: targetRows.map((row) => ({
          machineId: row.machineId,
          targetJph: Number.parseFloat(row.targetJph) || DEFAULT_SETTINGS.targetJph,
          workingHoursA: Number.parseFloat(row.workingHoursA) || DEFAULT_SETTINGS.workingHoursA,
          workingHoursB: Number.parseFloat(row.workingHoursB) || DEFAULT_SETTINGS.workingHoursB,
          workingHoursC: Number.parseFloat(row.workingHoursC) || DEFAULT_SETTINGS.workingHoursC,
        })),
      });
      const savedNums = new Set(targetRows.map((r) => r.num));
      setRows((prev) =>
        prev.map((r) =>
          savedNums.has(r.num) ? { ...r, effectiveFrom: effectiveDate, dirty: false } : r
        )
      );
      setSavedNotice(
        `Saved ${targetRows.length} machine(s) effective from ${effectiveDate} across all shifts (carries forward until edited again).`
      );
    } catch (err) {
      setError(err?.message || 'Failed to save machine settings');
    } finally {
      setSavingAll(false);
    }
  };

  const visibleRows = useMemo(
    () => (onlyConnected ? rows.filter((r) => r.isConnected) : rows),
    [rows, onlyConnected]
  );

  const dirtyCount = rows.filter((r) => r.dirty).length;

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate(`/cms/man-machine-interlink/${selectedUnit}/${selectedSection}`)}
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
              Setting Target JPH &amp; Working Hours for a date automatically applies to all 3 shifts (A, B, C) and carries forward to future days until updated.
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
            onClick={handleSaveAll}
            disabled={savingAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer transition-colors disabled:opacity-50"
          >
            <Save size={13} />
            <span>{savingAll ? 'Saving...' : dirtyCount > 0 ? `Save Changes (${dirtyCount})` : 'Save All'}</span>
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

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[11px] tracking-wider">
                <th className="p-3 whitespace-nowrap">Machine</th>
                <th className="p-3 whitespace-nowrap">Model</th>
                <th className="p-3 whitespace-nowrap">Target JPH (All Shifts)</th>
                <th className="p-3 whitespace-nowrap">Shift A Hrs</th>
                <th className="p-3 whitespace-nowrap">Shift B Hrs</th>
                <th className="p-3 whitespace-nowrap">Shift C Hrs</th>
                <th className="p-3 whitespace-nowrap">Daily Target</th>
                <th className="p-3 whitespace-nowrap">Active Since</th>
                <th className="p-3 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((row) => {
                const jph = Number.parseFloat(row.targetJph) || 0;
                const wA = Number.parseFloat(row.workingHoursA) || 0;
                const wB = Number.parseFloat(row.workingHoursB) || 0;
                const wC = Number.parseFloat(row.workingHoursC) || 0;
                const dailyTarget = Math.round(jph * (wA + wB + wC));
                const inputCls =
                  'w-24 bg-slate-50 border border-slate-200 rounded-lg py-1.5 px-2.5 text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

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
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={row.targetJph}
                        onChange={(e) => handleFieldChange(row.num, 'targetJph', e.target.value)}
                        className={inputCls}
                      />
                    </td>
                    <td className="p-3">
                      <input
                        type="number"
                        min="0"
                        max="24"
                        step="0.01"
                        value={row.workingHoursA}
                        onChange={(e) => handleFieldChange(row.num, 'workingHoursA', e.target.value)}
                        className={inputCls}
                      />
                    </td>
                    <td className="p-3">
                      <input
                        type="number"
                        min="0"
                        max="24"
                        step="0.01"
                        value={row.workingHoursB}
                        onChange={(e) => handleFieldChange(row.num, 'workingHoursB', e.target.value)}
                        className={inputCls}
                      />
                    </td>
                    <td className="p-3">
                      <input
                        type="number"
                        min="0"
                        max="24"
                        step="0.01"
                        value={row.workingHoursC}
                        onChange={(e) => handleFieldChange(row.num, 'workingHoursC', e.target.value)}
                        className={inputCls}
                      />
                    </td>
                    <td className="p-3 font-extrabold text-emerald-700 whitespace-nowrap">
                      {dailyTarget.toLocaleString()} pcs
                    </td>
                    <td className="p-3 text-slate-500 font-medium whitespace-nowrap">
                      {row.effectiveFrom || 'Default'}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSaveRow(row)}
                        disabled={savingId === row.num}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer transition-colors disabled:opacity-50 ${
                          row.dirty
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Save size={12} />
                        <span>{savingId === row.num ? 'Saving...' : 'Save'}</span>
                      </button>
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
