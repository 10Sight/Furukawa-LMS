import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Plus } from 'lucide-react';
import ChecksheetHeaderNav from './ChecksheetHeaderNav';
import {
  fetchCcProcessSummary,
  getCurrentProductionDate,
  getCurrentShiftId,
  subscribeMachineStatusStream,
} from '../../services/machineStatusService';

const SHIFTS = [
  { id: 'A', label: 'Shift A', timeRange: '06:00 - 14:30' },
  { id: 'B', label: 'Shift B', timeRange: '14:30 - 23:00' },
  { id: 'C', label: 'Shift C', timeRange: '23:00 - 06:00' },
];

const HOUR_KEYS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'h7', 'h8'];
const HOUR_LABELS = ['1st Hr', '2nd Hr', '3rd Hr', '4th Hr', '5th Hr', '6th Hr', '7th Hr', '8th Hr'];

const DOWNTIME_REASONS = [
  { id: 'dt1', reason: 'Wire Short from Store (Min)' },
  { id: 'dt2', reason: 'Terminal short from Store (Min)' },
  { id: 'dt3', reason: 'Seal Short from Store (Min)' },
  { id: 'dt4', reason: 'Wire entangle (Min)' },
  { id: 'dt5', reason: 'Applicator Waiting (Min)' },
  { id: 'dt6', reason: 'Quality Problem (Min)' },
  { id: 'dt7', reason: 'Quality Waiting (Min)' },
  { id: 'dt8', reason: 'Breakdown (Min)' },
];

const CHANGEOVER_ITEMS = [
  { id: 'co1', label: 'Wire changeover' },
  { id: 'co2', label: 'Seal Changeover' },
  { id: 'co3', label: 'Terminal Changeover' },
  { id: 'co4', label: 'Applicator Changeover' },
  { id: 'co5', label: 'Terminal + Applicator Changeover' },
  { id: 'co6', label: 'Wire+Terminal+Applicator Changeover' },
];

function createEmptyHourFields() {
  return { h1: '', h2: '', h3: '', h4: '', h5: '', h6: '', h7: '', h8: '' };
}

function sumHourFields(row) {
  let hasValue = false;
  let sum = 0;
  for (const key of HOUR_KEYS) {
    const raw = String(row?.[key] ?? '').trim();
    if (raw !== '') {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        hasValue = true;
        sum += num;
      }
    }
  }
  return hasValue ? String(Number(sum.toFixed(2))) : '';
}

function sumColumn(rows, key) {
  let hasValue = false;
  let sum = 0;
  for (const row of rows) {
    const raw = String(row?.[key] ?? '').trim();
    if (raw !== '') {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        hasValue = true;
        sum += num;
      }
    }
  }
  return hasValue ? String(Number(sum.toFixed(2))) : '';
}

function createInitialSheet(shiftId, activeSession) {
  return {
    date: getCurrentProductionDate(),
    shift: `Shift ${shiftId}`,
    operatorName: activeSession?.operatorCardNo || '',
    inspectorName: activeSession?.inspectorCardNo || '',
    workingTime: '',
    hourlyRows: [
      {
        id: 1,
        machineProcess: '',
        plan: '',
        startTime: '',
        finishTime: '',
        hourMeter: '',
        ...createEmptyHourFields(),
      },
    ],
    downtimeRows: DOWNTIME_REASONS.map((item) => ({
      ...item,
      ...createEmptyHourFields(),
    })),
    changeoverRows: CHANGEOVER_ITEMS.map((item) => ({
      ...item,
      minute: createEmptyHourFields(),
      nos: createEmptyHourFields(),
      noOfChanges: '',
    })),
    scrapPRS: '',
    scrapQRS: '',
    scrapCFM: '',
    filledBy: activeSession?.operatorCardNo || '',
    checkedBy: activeSession?.inspectorCardNo || '',
  };
}

export default function CcProcessProductionSummary({
  machine = { name: 'C&C 01' },
  activeSession,
  onClose,
}) {
  const [activeShift, setActiveShift] = useState(() => getCurrentShiftId() || 'A');
  const [sheetsByShift, setSheetsByShift] = useState(() => ({
    A: createInitialSheet('A', activeSession),
    B: createInitialSheet('B', activeSession),
    C: createInitialSheet('C', activeSession),
  }));

  const ccSheetData = sheetsByShift[activeShift];
  const currentProdDate = getCurrentProductionDate();

  const loadCcSummary = useCallback(async () => {
    if (!machine?.name) return;
    try {
      const data = await fetchCcProcessSummary(machine.name, ccSheetData.date, activeShift);
      const hours = data?.hours || {};
      setSheetsByShift((prev) => {
        const currentSheet = prev[activeShift];
        const nextRows = [...currentSheet.hourlyRows];
        const firstRow = nextRows[0] || {
          id: 1,
          machineProcess: '',
          plan: '',
          startTime: '',
          finishTime: '',
          hourMeter: '',
          ...createEmptyHourFields(),
        };
        nextRows[0] = {
          ...firstRow,
          machineProcess: machine.name,
          plan: data?.plan != null ? String(data.plan) : firstRow.plan,
          startTime: data?.startTime || firstRow.startTime,
          finishTime: data?.finishTime || firstRow.finishTime,
          hourMeter: data?.hourMeter != null ? String(data.hourMeter) : firstRow.hourMeter,
          h1: Number(hours.h1 || 0) > 0 ? String(hours.h1) : '',
          h2: Number(hours.h2 || 0) > 0 ? String(hours.h2) : '',
          h3: Number(hours.h3 || 0) > 0 ? String(hours.h3) : '',
          h4: Number(hours.h4 || 0) > 0 ? String(hours.h4) : '',
          h5: Number(hours.h5 || 0) > 0 ? String(hours.h5) : '',
          h6: Number(hours.h6 || 0) > 0 ? String(hours.h6) : '',
          h7: Number(hours.h7 || 0) > 0 ? String(hours.h7) : '',
          h8: Number(hours.h8 || 0) > 0 ? String(hours.h8) : '',
        };
        return {
          ...prev,
          [activeShift]: {
            ...currentSheet,
            workingTime: data?.workingHours != null ? `${data.workingHours} hr` : currentSheet.workingTime,
            operatorName: currentSheet.operatorName || data?.operatorName || '',
            inspectorName: currentSheet.inspectorName || data?.inspectorName || '',
            hourlyRows: nextRows,
          },
        };
      });
    } catch (err) {
      console.error('Failed to load C&C process summary:', err);
    }
  }, [machine?.name, ccSheetData.date, activeShift]);

  useEffect(() => {
    loadCcSummary();
  }, [loadCcSummary]);

  useEffect(() => {
    if (!machine?.name || ccSheetData.date !== currentProdDate) return undefined;
    let active = true;
    const unsubscribe = subscribeMachineStatusStream({
      onData: () => {
        if (active) loadCcSummary();
      },
    });
    const timer = setInterval(() => {
      if (active) loadCcSummary();
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
      unsubscribe();
    };
  }, [machine?.name, ccSheetData.date, currentProdDate, loadCcSummary]);

  const updateActiveSheet = (updater) => {
    setSheetsByShift((prev) => ({
      ...prev,
      [activeShift]: updater(prev[activeShift]),
    }));
  };

  const handleMetaChange = (field, val) => {
    updateActiveSheet((sheet) => ({ ...sheet, [field]: val }));
  };

  const handleHourlyCellChange = (rowIdx, field, val) => {
    updateActiveSheet((sheet) => {
      const hourlyRows = [...sheet.hourlyRows];
      hourlyRows[rowIdx] = { ...hourlyRows[rowIdx], [field]: val };
      return { ...sheet, hourlyRows };
    });
  };

  const handleAddHourlyRow = () => {
    updateActiveSheet((sheet) => ({
      ...sheet,
      hourlyRows: [
        ...sheet.hourlyRows,
        {
          id: sheet.hourlyRows.length + 1,
          machineProcess: '',
          plan: '',
          startTime: '',
          finishTime: '',
          hourMeter: '',
          ...createEmptyHourFields(),
        },
      ],
    }));
  };

  const handleDowntimeCellChange = (rowIdx, field, val) => {
    updateActiveSheet((sheet) => {
      const downtimeRows = [...sheet.downtimeRows];
      downtimeRows[rowIdx] = { ...downtimeRows[rowIdx], [field]: val };
      return { ...sheet, downtimeRows };
    });
  };

  const handleChangeoverCellChange = (rowIdx, subType, field, val) => {
    updateActiveSheet((sheet) => {
      const changeoverRows = [...sheet.changeoverRows];
      const current = changeoverRows[rowIdx];
      if (subType === 'noOfChanges') {
        changeoverRows[rowIdx] = { ...current, noOfChanges: val };
      } else {
        changeoverRows[rowIdx] = {
          ...current,
          [subType]: { ...current[subType], [field]: val },
        };
      }
      return { ...sheet, changeoverRows };
    });
  };

  const hourlyTotals = useMemo(() => {
    const byHour = {};
    for (const k of HOUR_KEYS) {
      byHour[k] = sumColumn(ccSheetData.hourlyRows, k);
    }
    const rowTotals = ccSheetData.hourlyRows.map((r) => sumHourFields(r));
    let grandTotalNum = 0;
    let hasGrand = false;
    for (const t of rowTotals) {
      if (t !== '') {
        hasGrand = true;
        grandTotalNum += Number(t);
      }
    }
    return {
      plan: sumColumn(ccSheetData.hourlyRows, 'plan'),
      hourMeter: sumColumn(ccSheetData.hourlyRows, 'hourMeter'),
      byHour,
      rowTotals,
      grandTotal: hasGrand ? String(Number(grandTotalNum.toFixed(2))) : '',
    };
  }, [ccSheetData.hourlyRows]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-5 shadow-sm">
      <ChecksheetHeaderNav
        title="C&C PROCESS PRODUCTION STATUS SUMMARY"
        subtitle={
          <>
            Format: <strong className="text-slate-800">FRM-PR-201 (Rev. No. 03)</strong> • Machine:{' '}
            <strong className="text-slate-800">{machine?.name || 'Machine'}</strong>
          </>
        }
        icon={BarChart3}
        iconBgClass="bg-teal-100 text-teal-700"
        onClose={onClose}
        onSave={() => alert(`C&C Production Status (Shift ${activeShift}) saved for ${machine?.name}!`)}
        showReset={false}
      />

      {/* Shift Toggle Bar (A, B, C) */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wide mr-1">
            Select Shift Sheet:
          </span>
          <div className="inline-flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            {SHIFTS.map((s) => {
              const isActive = activeShift === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveShift(s.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900 hover:bg-white/70'
                  }`}
                >
                  {s.label} <span className={`font-medium ${isActive ? 'text-teal-100' : 'text-slate-400'}`}>({s.timeRange})</span>
                </button>
              );
            })}
          </div>
        </div>
        <span className="text-xs font-semibold text-slate-500">
          Viewing: <strong className="text-teal-700">Shift {activeShift}</strong> Sheet
        </span>
      </div>

      {/* Excel Sheet Outer Container */}
      <div className="bg-white border-[1.5px] border-black p-3 font-sans shadow-sm">
        {/* Title & Logo Bar */}
        <div className="flex items-center justify-between border-b-[1.5px] border-black pb-2 mb-2 gap-3">
          <h2 className="text-lg font-black tracking-tight text-black m-0">
            C&amp;C Process Production Status Summary
          </h2>
          <img
            src="/fme-procedure-logo.png"
            alt="FME"
            className="h-7 w-auto object-contain"
          />
        </div>

        {/* Meta Info Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-1 pb-2 text-xs font-bold text-black">
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap">Date :</span>
            <input
              type="date"
              className="flex-1 min-w-0 border-b border-slate-300 focus:border-black outline-none text-xs font-semibold text-slate-900 bg-transparent py-0.5"
              value={ccSheetData.date}
              onChange={(e) => handleMetaChange('date', e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap">Shift :</span>
            <input
              type="text"
              placeholder="Enter Shift"
              className="flex-1 min-w-0 border-b border-slate-300 focus:border-black outline-none text-xs font-semibold text-slate-900 bg-transparent py-0.5"
              value={ccSheetData.shift}
              onChange={(e) => handleMetaChange('shift', e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap">Operator Name:</span>
            <input
              type="text"
              placeholder="Enter Operator Name"
              className="flex-1 min-w-0 border-b border-slate-300 focus:border-black outline-none text-xs font-semibold text-slate-900 bg-transparent py-0.5"
              value={ccSheetData.operatorName}
              onChange={(e) => handleMetaChange('operatorName', e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap">Inspector Name:</span>
            <input
              type="text"
              placeholder="Enter Inspector Name"
              className="flex-1 min-w-0 border-b border-slate-300 focus:border-black outline-none text-xs font-semibold text-slate-900 bg-transparent py-0.5"
              value={ccSheetData.inspectorName}
              onChange={(e) => handleMetaChange('inspectorName', e.target.value)}
            />
          </div>
        </div>

        {/* Table 1: Hourly Production & Machine Process */}
        <div className="overflow-x-auto border border-black mb-3">
          <table className="w-full border-collapse text-xs text-left min-w-[1050px]">
            <thead>
              <tr className="bg-slate-50 text-black font-bold border-b border-black text-center text-[11px]">
                <th className="border-r border-black p-1.5 w-[46px]">S.No</th>
                <th className="border-r border-black p-1.5 min-w-[160px]">Machine/Process</th>
                <th className="border-r border-black p-1.5 w-[68px]">PLAN</th>
                <th className="border-r border-black p-1.5 w-[72px]">Start Time</th>
                <th className="border-r border-black p-1.5 w-[72px]">Finish Time</th>
                <th className="border-r border-black p-1.5 w-[90px]">Hour Meter (hr./shift)</th>
                {HOUR_LABELS.map((lbl) => (
                  <th key={lbl} className="border-r border-black p-1.5 w-[60px]">
                    {lbl}
                  </th>
                ))}
                <th className="border-r border-black p-1.5 w-[72px]">Total</th>
                <th className="p-1.5 w-[105px]">Working Time (D/Shift)</th>
              </tr>
            </thead>
            <tbody>
              {ccSheetData.hourlyRows.map((row, rIdx) => (
                <tr key={row.id} className="border-b border-black">
                  <td className="border-r border-black p-1 text-center font-bold bg-white">
                    {row.id}
                  </td>
                  <td className="border-r border-black p-0.5">
                    <input
                      className="w-full border-none outline-none bg-transparent p-1 text-xs"
                      type="text"
                      value={row.machineProcess}
                      onChange={(e) => handleHourlyCellChange(rIdx, 'machineProcess', e.target.value)}
                    />
                  </td>
                  <td className="border-r border-black p-0.5">
                    <input
                      className="w-full border-none outline-none bg-transparent p-1 text-xs text-center font-semibold"
                      type="text"
                      value={row.plan}
                      onChange={(e) => handleHourlyCellChange(rIdx, 'plan', e.target.value)}
                    />
                  </td>
                  <td className="border-r border-black p-0.5">
                    <input
                      className="w-full border-none outline-none bg-transparent p-1 text-xs text-center"
                      type="text"
                      value={row.startTime}
                      onChange={(e) => handleHourlyCellChange(rIdx, 'startTime', e.target.value)}
                    />
                  </td>
                  <td className="border-r border-black p-0.5">
                    <input
                      className="w-full border-none outline-none bg-transparent p-1 text-xs text-center"
                      type="text"
                      value={row.finishTime}
                      onChange={(e) => handleHourlyCellChange(rIdx, 'finishTime', e.target.value)}
                    />
                  </td>
                  <td className="border-r border-black p-0.5">
                    <input
                      className="w-full border-none outline-none bg-transparent p-1 text-xs text-center font-semibold"
                      type="text"
                      value={row.hourMeter}
                      onChange={(e) => handleHourlyCellChange(rIdx, 'hourMeter', e.target.value)}
                    />
                  </td>
                  {HOUR_KEYS.map((hk) => (
                    <td key={hk} className="border-r border-black p-0.5">
                      <input
                        className="w-full border-none outline-none bg-transparent p-1 text-xs text-center"
                        type="text"
                        value={row[hk]}
                        onChange={(e) => handleHourlyCellChange(rIdx, hk, e.target.value)}
                      />
                    </td>
                  ))}
                  <td className="border-r border-black p-1 text-center font-bold text-slate-900 bg-slate-50/60">
                    {hourlyTotals.rowTotals[rIdx]}
                  </td>
                  {rIdx === 0 && (
                    <td
                      rowSpan={ccSheetData.hourlyRows.length + 1}
                      className="p-1 text-center bg-white font-bold align-middle"
                    >
                      <input
                        className="w-full border-none outline-none bg-transparent text-center font-bold text-xs"
                        type="text"
                        value={ccSheetData.workingTime}
                        onChange={(e) => handleMetaChange('workingTime', e.target.value)}
                      />
                    </td>
                  )}
                </tr>
              ))}
              {/* Total Row */}
              <tr className="bg-slate-50 font-bold">
                <td className="border-r border-black p-1 text-center">
                  <button
                    type="button"
                    onClick={handleAddHourlyRow}
                    title="Add Row"
                    className="inline-flex items-center justify-center w-5 h-5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                  >
                    <Plus size={12} />
                  </button>
                </td>
                <td className="border-r border-black p-1 text-left font-bold">Total</td>
                <td className="border-r border-black p-1 text-center">{hourlyTotals.plan}</td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black"></td>
                <td className="border-r border-black p-1 text-center">{hourlyTotals.hourMeter}</td>
                {HOUR_KEYS.map((hk) => (
                  <td key={hk} className="border-r border-black p-1 text-center">
                    {hourlyTotals.byHour[hk]}
                  </td>
                ))}
                <td className="border-r border-black p-1 text-center text-blue-700">
                  {hourlyTotals.grandTotal}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Table 2A: Down Time in Minutes (Store / Entangle / Waiting / Quality / Breakdown) */}
        <div className="overflow-x-auto border border-black mb-3 max-w-[96%]">
          <table className="w-full border-collapse text-xs text-left min-w-[920px]">
            <thead>
              <tr className="bg-slate-50 text-black font-bold border-b border-black text-center text-[11px]">
                <th className="border-r border-black p-1.5 text-left min-w-[260px]">
                  Down Time in Minutes
                </th>
                {HOUR_LABELS.map((lbl) => (
                  <th key={lbl} className="border-r border-black p-1.5 w-[64px]">
                    {lbl}
                  </th>
                ))}
                <th className="p-1.5 w-[76px]">Total</th>
              </tr>
            </thead>
            <tbody>
              {ccSheetData.downtimeRows.map((dt, dIdx) => (
                <tr key={dt.id} className="border-b last:border-b-0 border-black">
                  <td className="border-r border-black p-1 px-2 font-bold text-slate-900 text-[11px]">
                    {dt.reason}
                  </td>
                  {HOUR_KEYS.map((hk) => (
                    <td key={hk} className="border-r border-black p-0.5">
                      <input
                        className="w-full border-none outline-none bg-transparent p-1 text-xs text-center"
                        type="text"
                        value={dt[hk]}
                        onChange={(e) => handleDowntimeCellChange(dIdx, hk, e.target.value)}
                      />
                    </td>
                  ))}
                  <td className="p-1 text-center font-bold text-slate-900 bg-slate-50/60">
                    {sumHourFields(dt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Table 2B: Down Time in Minutes (Changeovers - Minute & Nos.) */}
        <div className="overflow-x-auto border border-black mb-4">
          <table className="w-full border-collapse text-xs text-left min-w-[980px]">
            <thead>
              <tr className="bg-slate-50 text-black font-bold border-b border-black text-center text-[11px]">
                <th className="border-r border-black p-1.5 text-left min-w-[260px]" colSpan={2}>
                  Down Time in Minutes
                </th>
                {HOUR_LABELS.map((lbl) => (
                  <th key={lbl} className="border-r border-black p-1.5 w-[64px]">
                    {lbl}
                  </th>
                ))}
                <th className="border-r border-black p-1.5 w-[76px]">Total</th>
                <th className="p-1.5 w-[96px]">No of Changes</th>
              </tr>
            </thead>
            <tbody>
              {ccSheetData.changeoverRows.map((co, cIdx) => (
                <React.Fragment key={co.id}>
                  <tr className="border-b border-slate-300">
                    <td
                      rowSpan={2}
                      className="border-r border-b border-black p-1.5 px-2 font-bold text-slate-900 text-[11px] align-middle min-w-[200px]"
                    >
                      {co.label}
                    </td>
                    <td className="border-r border-black p-1 px-2 font-bold text-slate-800 text-[11px] w-[72px]">
                      Minute
                    </td>
                    {HOUR_KEYS.map((hk) => (
                      <td key={hk} className="border-r border-black p-0.5">
                        <input
                          className="w-full border-none outline-none bg-transparent p-1 text-xs text-center"
                          type="text"
                          value={co.minute[hk]}
                          onChange={(e) =>
                            handleChangeoverCellChange(cIdx, 'minute', hk, e.target.value)
                          }
                        />
                      </td>
                    ))}
                    <td className="border-r border-black p-1 text-center font-bold text-slate-900 bg-slate-50/60">
                      {sumHourFields(co.minute)}
                    </td>
                    <td
                      rowSpan={2}
                      className="border-b border-black p-1 align-middle text-center"
                    >
                      <input
                        className="w-full border-none outline-none bg-transparent p-1 text-xs text-center font-bold text-slate-900"
                        type="text"
                        value={co.noOfChanges}
                        onChange={(e) =>
                          handleChangeoverCellChange(cIdx, 'noOfChanges', null, e.target.value)
                        }
                      />
                    </td>
                  </tr>
                  <tr className="border-b border-black">
                    <td className="border-r border-black p-1 px-2 font-bold text-slate-800 text-[11px]">
                      Nos.
                    </td>
                    {HOUR_KEYS.map((hk) => (
                      <td key={hk} className="border-r border-black p-0.5">
                        <input
                          className="w-full border-none outline-none bg-transparent p-1 text-xs text-center"
                          type="text"
                          value={co.nos[hk]}
                          onChange={(e) =>
                            handleChangeoverCellChange(cIdx, 'nos', hk, e.target.value)
                          }
                        />
                      </td>
                    ))}
                    <td className="border-r border-black p-1 text-center font-bold text-slate-900 bg-slate-50/60">
                      {sumHourFields(co.nos)}
                    </td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {/* Scrap Boxes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 px-2 mb-3">
          <div className="flex border border-black text-xs">
            <span className="px-2 py-1 font-semibold text-slate-800 border-r border-black bg-slate-50 whitespace-nowrap">
              Scrap (PRS) in gms
            </span>
            <input
              type="text"
              className="flex-1 min-w-0 border-none outline-none px-2 py-1 text-xs font-bold text-slate-900 bg-white"
              value={ccSheetData.scrapPRS}
              onChange={(e) => handleMetaChange('scrapPRS', e.target.value)}
            />
          </div>
          <div className="flex border border-black text-xs">
            <span className="px-2 py-1 font-semibold text-slate-800 border-r border-black bg-slate-50 whitespace-nowrap">
              Scrap (QRS) in gms
            </span>
            <input
              type="text"
              className="flex-1 min-w-0 border-none outline-none px-2 py-1 text-xs font-bold text-slate-900 bg-white"
              value={ccSheetData.scrapQRS}
              onChange={(e) => handleMetaChange('scrapQRS', e.target.value)}
            />
          </div>
          <div className="flex border border-black text-xs">
            <span className="px-2 py-1 font-semibold text-slate-800 border-r border-black bg-slate-50 whitespace-nowrap">
              Scrap (CFM) in gms
            </span>
            <input
              type="text"
              className="flex-1 min-w-0 border-none outline-none px-2 py-1 text-xs font-bold text-slate-900 bg-white"
              value={ccSheetData.scrapCFM}
              onChange={(e) => handleMetaChange('scrapCFM', e.target.value)}
            />
          </div>
        </div>

        {/* Signatures Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 px-2 mb-3">
          <div className="flex border border-black text-xs max-w-sm">
            <span className="px-2.5 py-1.5 font-semibold text-slate-900 border-r border-black bg-slate-50 whitespace-nowrap">
              Filled By (Operator)
            </span>
            <input
              type="text"
              className="flex-1 min-w-0 border-none outline-none px-2 py-1 text-xs font-bold text-slate-900 bg-white"
              value={ccSheetData.filledBy}
              onChange={(e) => handleMetaChange('filledBy', e.target.value)}
            />
          </div>
          <div className="flex border border-black text-xs max-w-sm md:ml-auto w-full">
            <span className="px-2.5 py-1.5 font-semibold text-slate-900 border-r border-black bg-slate-50 whitespace-nowrap">
              Checked By (Shift Incharge)
            </span>
            <input
              type="text"
              className="flex-1 min-w-0 border-none outline-none px-2 py-1 text-xs font-bold text-slate-900 bg-white"
              value={ccSheetData.checkedBy}
              onChange={(e) => handleMetaChange('checkedBy', e.target.value)}
            />
          </div>
        </div>

        {/* Bottom Sheet Metadata Bar */}
        <div className="flex flex-wrap items-center justify-between text-[11px] text-black font-semibold px-2 pt-1">
          <span>FRM-PR-201</span>
          <span>
            Rev. No. &nbsp;&nbsp;&nbsp; <strong>03</strong>
          </span>
          <span>12-07-2025</span>
        </div>
      </div>
    </div>
  );
}
