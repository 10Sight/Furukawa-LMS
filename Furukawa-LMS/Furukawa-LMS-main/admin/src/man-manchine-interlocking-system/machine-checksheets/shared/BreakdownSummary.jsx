import React, { useState } from 'react';
import { Plus, Trash2, Wrench } from 'lucide-react';
import ChecksheetHeaderNav from './ChecksheetHeaderNav';
import { CncMachine5MFooterTables } from './CncMachineBreakdownParts';

const RETRO_PARAMS = [
  { key: 'ch', label: 'C/H\nW/H', type: 'fr' },
  { key: 'ih', label: 'I/H\nW/W', type: 'fr' },
  { key: 'strength', label: 'Strength', type: 'fr' },
  { key: 'length', label: 'Length', type: 'single' },
  { key: 'visual', label: 'Visual\n(Last bunch)', type: 'visual' },
];

const PROCESS_PARAMS = [
  { key: 'cfm', label: 'CFM/CFA' },
  { key: 'airPressure', label: 'Main Air Pressure' },
  { key: 'pokaYoke', label: 'Poka Yoke' },
  { key: 'other', label: 'Other (if applicable)' },
  { key: 'blank', label: '' },
];

const SETUP_PARAMS = [
  { key: 'ch', label: 'C/H', type: 'fr' },
  { key: 'ih', label: 'I/H', type: 'fr' },
  { key: 'strength', label: 'Strength', type: 'fr' },
  { key: 'length', label: 'Length', type: 'single' },
  { key: 'visual', label: 'Visual', type: 'visual' },
];

const createEmptyRow = () => ({
  date: '',
  mcNo: '',
  shift: '',
  startTime: '',
  operatorName: '',
  problemDescription: '',
  breakdownAttendTime: '',
  duringSetupOrRunning: '',
  typeOfProblem: '',
  reason: '',
  actionTaken: '',
  sparePartUsed: '',
  closeTime: '',
  totalTime: '',
  maintSign: '',
  partNo: '',
  lotNo: '',
  circuitNo: '',
  retro: {
    ch: { stdF: '', stdR: '', resF: '', resR: '' },
    ih: { stdF: '', stdR: '', resF: '', resR: '' },
    strength: { stdF: '', stdR: '', resF: '', resR: '' },
    length: { std: '', res: '' },
    visual: { totalQty: '', ngQty: '' },
  },
  retroStatus: '',
  prodSuprSign: '',
  inspectorName: '',
  setupPartLotCircuit: '',
  processParam: {
    cfm: '',
    airPressure: '',
    pokaYoke: '',
    other: '',
    blank: '',
  },
  setup: {
    ch: { f: '', r: '' },
    ih: { f: '', r: '' },
    strength: { f: '', r: '' },
    length: '',
    visual: '',
  },
  qaShiftInchargeName: '',
  containmentVisualOk: '',
  containmentVisualNg: '',
  containmentVisualRemark: '',
  dim1Std: '',
  dim1Obs: '',
  dim2Std: '',
  dim2Obs: '',
  dim3Std: '',
  dim3Obs: '',
  verificationProcessOwner: '',
  approvedByQaIncharge: '',
});

function CellInput({ value, onChange, type = 'text', placeholder = '', className = '' }) {
  return (
    <input
      type={type}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full bg-transparent outline-none px-1 py-0.5 text-center text-[11px] ${className}`}
    />
  );
}

function CellTextarea({ value, onChange, placeholder = '', className = '' }) {
  return (
    <textarea
      rows={2}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full h-full bg-transparent outline-none resize-none px-1 py-0.5 text-center text-[11px] leading-tight ${className}`}
    />
  );
}

export default function BreakdownSummary({ machine, onClose }) {
  const machineName = machine?.name || 'C&C 01';
  const [rows, setRows] = useState(() => [createEmptyRow()]);

  const updateRow = (idx, field, val) => {
    setRows((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: val };
      return next;
    });
  };

  const updateNested = (idx, section, key, subKey, val) => {
    setRows((prev) => {
      const next = [...prev];
      const currSection = next[idx][section] || {};
      next[idx] = {
        ...next[idx],
        [section]: subKey
          ? { ...currSection, [key]: { ...(currSection[key] || {}), [subKey]: val } }
          : { ...currSection, [key]: val },
      };
      return next;
    });
  };

  const handleAddRow = () => {
    setRows((prev) => (prev.length >= 25 ? prev : [...prev, createEmptyRow()]));
  };

  const handleDeleteRow = (idx) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleReset = () => {
    if (window.confirm('Reset all entries in this sheet?')) {
      setRows([createEmptyRow()]);
    }
  };

  return (
    <div className="w-full bg-white text-black font-sans text-xs p-2">
      {/* Header Navigation */}
      <div className="mb-3">
        <ChecksheetHeaderNav
          title="DAILY MAINTENANCE LOG BOOK & 5M CHANGE RECORD (MACHINE) — CRIMPING SECTION"
          subtitle={
            <>
              Machine: <strong className="text-slate-800">{machineName}</strong>
            </>
          }
          icon={Wrench}
          iconBgClass="bg-amber-100 text-amber-700"
          onClose={onClose}
          showSave={false}
          onReset={handleReset}
          resetTitle="Reset sheet"
          extraActions={
            <button
              type="button"
              onClick={handleAddRow}
              disabled={rows.length >= 25}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus size={14} />
              <span>Add Row</span>
            </button>
          }
        />
      </div>

      {/* Main Sheet Table */}
      <div className="w-full bg-white overflow-x-auto pb-2">
        <div className="w-max min-w-full">
          <div className="border-2 border-black block w-full">
            <table className="w-full border-collapse text-[11px]">
            <thead>
              {/* Row 1: Main Title */}
              <tr>
                <th colSpan={37} className="border border-black bg-blue-50 py-1.5 px-2 text-center font-bold text-sm">
                  Daily Maintenance Log book &amp; 5M Change record (Machine) - Crimping Section
                </th>
              </tr>
              {/* Row 2: Notice */}
              <tr>
                <th colSpan={37} className="border border-black bg-yellow-50 py-1 px-2 text-left font-bold text-red-700 text-[11px]">
                  * If any part NG during retroactive and containment inspection then 100% parts to be check since last OK (Set up / In-process)
                </th>
              </tr>
              {/* Row 3: Section Groups */}
              <tr className="bg-gray-100 font-bold text-center">
                <th colSpan={7} className="border border-black py-1 px-1">
                  (To be filled by operator)
                </th>
                <th colSpan={9} className="border border-black py-1 px-1">
                  (To be filled by PE/Maint. IT)
                </th>
                <th colSpan={9} className="border border-black py-1 px-1">
                  Retroactive Inspection (To be filled by operator during breakdown time)
                </th>
                <th colSpan={8} className="border border-black py-1 px-1">
                  Set up Approval (To be filled by Quality dept., Pick 5 samples for judgement)
                </th>
                <th colSpan={2} className="border border-black py-1 px-1">
                  Containment Action
                  <br />
                  (Add Monitoring sheet if required)
                </th>
                <th rowSpan={3} className="border border-black py-1 px-1 w-20">
                  Verification By Process Owner
                </th>
                <th rowSpan={3} className="border border-black py-1 px-1 w-20">
                  Approved By (QA Incharge)
                </th>
              </tr>
              {/* Row 4: Column Titles */}
              <tr className="bg-slate-50 font-bold text-center">
                {/* Operator (7) */}
                <th rowSpan={2} className="border border-black p-1 w-10">Sr. No.</th>
                <th rowSpan={2} className="border border-black p-1 w-24">Date</th>
                <th rowSpan={2} className="border border-black p-1 w-16">M/C No.</th>
                <th rowSpan={2} className="border border-black p-1 w-12">Shift</th>
                <th rowSpan={2} className="border border-black p-1 w-16">Start time</th>
                <th rowSpan={2} className="border border-black p-1 w-24">Operator Name</th>
                <th rowSpan={2} className="border border-black p-1 w-36">
                  Problem Description (Breakdown/PM/Calibration/Abnormal Condition)
                </th>
                {/* PE/Maint. IT (9) */}
                <th rowSpan={2} className="border border-black p-1 w-20">Breakdown attend Time</th>
                <th rowSpan={2} className="border border-black p-1 w-20">During set up / Running</th>
                <th rowSpan={2} className="border border-black p-1 w-24">
                  Type of problem (Electrical/Mechanical/IT/Others)
                </th>
                <th rowSpan={2} className="border border-black p-1 w-32">Reason</th>
                <th rowSpan={2} className="border border-black p-1 w-32">Action taken</th>
                <th rowSpan={2} className="border border-black p-1 w-20">Spare part used</th>
                <th rowSpan={2} className="border border-black p-1 w-16">Close time</th>
                <th rowSpan={2} className="border border-black p-1 w-16">Total time</th>
                <th rowSpan={2} className="border border-black p-1 w-16">Sign</th>
                {/* Retroactive (9) */}
                <th rowSpan={2} className="border border-black p-1 w-20">Part No.</th>
                <th rowSpan={2} className="border border-black p-1 w-20">Lot No.</th>
                <th rowSpan={2} className="border border-black p-1 w-16">Circuit No.</th>
                <th rowSpan={2} className="border border-black p-1 w-24">
                  Last Produced Part Status (Parameters)
                </th>
                <th colSpan={2} className="border border-black p-1">Standard</th>
                <th colSpan={2} className="border border-black p-1">Result</th>
                <th rowSpan={2} className="border border-black p-0 w-20">
                  <div className="flex flex-col h-full min-h-[42px]">
                    <div className="flex-1 flex items-center justify-center border-b border-black px-1">Status</div>
                    <div className="flex-1 flex items-center justify-center px-1">Prod Supr Sign</div>
                  </div>
                </th>
                {/* Set up Approval (8) */}
                <th rowSpan={2} className="border border-black p-1 w-24">Inspector name</th>
                <th rowSpan={2} className="border border-black p-1 w-24">Part No./Lot No/ Circuit No</th>
                <th rowSpan={2} className="border border-black p-1 w-24">Process parameter</th>
                <th rowSpan={2} className="border border-black p-1 w-16">Result</th>
                <th rowSpan={2} className="border border-black p-1 w-24">
                  Set up Verification (Parameters)
                </th>
                <th colSpan={2} className="border border-black p-1">Result (After breakdown)</th>
                <th rowSpan={2} className="border border-black p-1 w-20">QA Shift In-charge name</th>
                {/* Containment (2) */}
                <th rowSpan={2} className="border border-black p-1 w-24">Visual Insp(100%)</th>
                <th rowSpan={2} className="border border-black p-1 w-28">Dimension (2 Hourly)</th>
              </tr>
              {/* Row 5: F / R Sub-headers */}
              <tr className="bg-slate-50 font-bold text-center">
                <th className="border border-black py-0.5 px-1 w-12">F</th>
                <th className="border border-black py-0.5 px-1 w-12">R</th>
                <th className="border border-black py-0.5 px-1 w-12">F</th>
                <th className="border border-black py-0.5 px-1 w-12">R</th>
                <th className="border border-black py-0.5 px-1 w-12">F</th>
                <th className="border border-black py-0.5 px-1 w-12">R</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((row, rIdx) => (
                <React.Fragment key={rIdx}>
                  {RETRO_PARAMS.map((rp, subIdx) => {
                    const pp = PROCESS_PARAMS[subIdx];
                    const sp = SETUP_PARAMS[subIdx];
                    return (
                      <tr key={`${rIdx}-${subIdx}`} className="hover:bg-slate-50/70">
                        {subIdx === 0 && (
                          <>
                            <td rowSpan={5} className="border border-black p-1 text-center font-bold align-middle">
                              <div className="flex flex-col items-center gap-1">
                                <span>{rIdx + 1}</span>
                                {rows.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRow(rIdx)}
                                    className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer"
                                    title="Remove row"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </div>
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellInput type="date" value={row.date} onChange={(v) => updateRow(rIdx, 'date', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellInput value={row.mcNo} onChange={(v) => updateRow(rIdx, 'mcNo', v)} className="font-semibold" />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <select
                                value={row.shift}
                                onChange={(e) => updateRow(rIdx, 'shift', e.target.value)}
                                className="w-full bg-transparent text-center outline-none cursor-pointer text-[11px]"
                              >
                                <option value="">-</option>
                                <option value="A">A</option>
                                <option value="B">B</option>
                                <option value="C">C</option>
                              </select>
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellInput type="time" value={row.startTime} onChange={(v) => updateRow(rIdx, 'startTime', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.operatorName} onChange={(v) => updateRow(rIdx, 'operatorName', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.problemDescription} onChange={(v) => updateRow(rIdx, 'problemDescription', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellInput type="time" value={row.breakdownAttendTime} onChange={(v) => updateRow(rIdx, 'breakdownAttendTime', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <select
                                value={row.duringSetupOrRunning}
                                onChange={(e) => updateRow(rIdx, 'duringSetupOrRunning', e.target.value)}
                                className="w-full bg-transparent text-center outline-none cursor-pointer text-[11px]"
                              >
                                <option value="">-</option>
                                <option value="Set up">Set up</option>
                                <option value="Running">Running</option>
                              </select>
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <select
                                value={row.typeOfProblem}
                                onChange={(e) => updateRow(rIdx, 'typeOfProblem', e.target.value)}
                                className="w-full bg-transparent text-center outline-none cursor-pointer text-[11px]"
                              >
                                <option value="">Select</option>
                                <option value="Electrical">Electrical</option>
                                <option value="Mechanical">Mechanical</option>
                                <option value="IT">IT</option>
                                <option value="Others">Others</option>
                              </select>
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.reason} onChange={(v) => updateRow(rIdx, 'reason', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.actionTaken} onChange={(v) => updateRow(rIdx, 'actionTaken', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.sparePartUsed} onChange={(v) => updateRow(rIdx, 'sparePartUsed', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellInput type="time" value={row.closeTime} onChange={(v) => updateRow(rIdx, 'closeTime', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellInput value={row.totalTime} onChange={(v) => updateRow(rIdx, 'totalTime', v)} placeholder="min" />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellInput value={row.maintSign} onChange={(v) => updateRow(rIdx, 'maintSign', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.partNo} onChange={(v) => updateRow(rIdx, 'partNo', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.lotNo} onChange={(v) => updateRow(rIdx, 'lotNo', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.circuitNo} onChange={(v) => updateRow(rIdx, 'circuitNo', v)} />
                            </td>
                          </>
                        )}

                        <td className="border border-black p-1 text-center font-semibold bg-gray-50 whitespace-pre-line">
                          {rp.label}
                        </td>
                        {rp.type === 'fr' && (
                          <>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.retro[rp.key]?.stdF} onChange={(v) => updateNested(rIdx, 'retro', rp.key, 'stdF', v)} />
                            </td>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.retro[rp.key]?.stdR} onChange={(v) => updateNested(rIdx, 'retro', rp.key, 'stdR', v)} />
                            </td>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.retro[rp.key]?.resF} onChange={(v) => updateNested(rIdx, 'retro', rp.key, 'resF', v)} />
                            </td>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.retro[rp.key]?.resR} onChange={(v) => updateNested(rIdx, 'retro', rp.key, 'resR', v)} />
                            </td>
                          </>
                        )}
                        {rp.type === 'single' && (
                          <>
                            <td colSpan={2} className="border border-black p-0.5">
                              <CellInput value={row.retro.length?.std} onChange={(v) => updateNested(rIdx, 'retro', 'length', 'std', v)} />
                            </td>
                            <td colSpan={2} className="border border-black p-0.5">
                              <CellInput value={row.retro.length?.res} onChange={(v) => updateNested(rIdx, 'retro', 'length', 'res', v)} />
                            </td>
                          </>
                        )}
                        {rp.type === 'visual' && (
                          <>
                            <td className="border border-black p-0.5 text-center font-semibold bg-gray-50">Total Qty</td>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.retro.visual?.totalQty} onChange={(v) => updateNested(rIdx, 'retro', 'visual', 'totalQty', v)} />
                            </td>
                            <td className="border border-black p-0.5 text-center font-semibold bg-gray-50">NG Qty</td>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.retro.visual?.ngQty} onChange={(v) => updateNested(rIdx, 'retro', 'visual', 'ngQty', v)} />
                            </td>
                          </>
                        )}

                        {subIdx === 0 && (
                          <>
                            <td rowSpan={5} className="border border-black p-0.5 align-middle">
                              <div className="flex flex-col items-center justify-between gap-2 h-full">
                                <span className="text-[10px] font-semibold text-center text-slate-600 leading-tight">
                                  If NG (Scrap / Rework)
                                </span>
                                <select
                                  value={row.retroStatus}
                                  onChange={(e) => updateRow(rIdx, 'retroStatus', e.target.value)}
                                  className="w-full bg-transparent text-center outline-none cursor-pointer text-[11px] font-semibold"
                                >
                                  <option value="">-</option>
                                  <option value="OK">OK</option>
                                  <option value="Scrap">Scrap</option>
                                  <option value="Rework">Rework</option>
                                </select>
                                <input
                                  type="text"
                                  value={row.prodSuprSign}
                                  onChange={(e) => updateRow(rIdx, 'prodSuprSign', e.target.value)}
                                  placeholder="Supr Sign"
                                  className="w-full border-t border-slate-300 pt-1 text-center text-[10px] bg-transparent outline-none"
                                />
                              </div>
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.inspectorName} onChange={(v) => updateRow(rIdx, 'inspectorName', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.setupPartLotCircuit} onChange={(v) => updateRow(rIdx, 'setupPartLotCircuit', v)} />
                            </td>
                          </>
                        )}

                        <td className="border border-black p-1 text-center bg-gray-50 font-medium">
                          {pp.label}
                        </td>
                        <td className="border border-black p-0.5">
                          <CellInput value={row.processParam[pp.key]} onChange={(v) => updateNested(rIdx, 'processParam', pp.key, null, v)} />
                        </td>

                        <td className="border border-black p-1 text-center font-semibold bg-gray-50">
                          {sp.label}
                        </td>
                        {sp.type === 'fr' && (
                          <>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.setup[sp.key]?.f} onChange={(v) => updateNested(rIdx, 'setup', sp.key, 'f', v)} />
                            </td>
                            <td className="border border-black p-0.5">
                              <CellInput value={row.setup[sp.key]?.r} onChange={(v) => updateNested(rIdx, 'setup', sp.key, 'r', v)} />
                            </td>
                          </>
                        )}
                        {sp.type === 'single' && (
                          <td colSpan={2} className="border border-black p-0.5">
                            <CellInput value={row.setup.length} onChange={(v) => updateNested(rIdx, 'setup', 'length', null, v)} />
                          </td>
                        )}
                        {sp.type === 'visual' && (
                          <td colSpan={2} className="border border-black p-0.5">
                            <select
                              value={row.setup.visual}
                              onChange={(e) => updateNested(rIdx, 'setup', 'visual', null, e.target.value)}
                              className="w-full bg-transparent text-center outline-none cursor-pointer text-[11px]"
                            >
                              <option value="">-</option>
                              <option value="OK">OK</option>
                              <option value="NG">NG</option>
                              <option value="N/A">N/A</option>
                            </select>
                          </td>
                        )}

                        {subIdx === 0 && (
                          <>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.qaShiftInchargeName} onChange={(v) => updateRow(rIdx, 'qaShiftInchargeName', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-1 align-top text-left">
                              <div className="flex flex-col gap-1 text-[10px]">
                                <label className="flex items-center gap-1">
                                  <span className="font-semibold w-10">OK:</span>
                                  <input
                                    type="text"
                                    value={row.containmentVisualOk}
                                    onChange={(e) => updateRow(rIdx, 'containmentVisualOk', e.target.value)}
                                    className="flex-1 min-w-0 border-b border-slate-300 bg-transparent outline-none"
                                  />
                                </label>
                                <label className="flex items-center gap-1">
                                  <span className="font-semibold w-10">NG:</span>
                                  <input
                                    type="text"
                                    value={row.containmentVisualNg}
                                    onChange={(e) => updateRow(rIdx, 'containmentVisualNg', e.target.value)}
                                    className="flex-1 min-w-0 border-b border-slate-300 bg-transparent outline-none"
                                  />
                                </label>
                                <label className="flex flex-col gap-0.5">
                                  <span className="font-semibold">Remark:</span>
                                  <input
                                    type="text"
                                    value={row.containmentVisualRemark}
                                    onChange={(e) => updateRow(rIdx, 'containmentVisualRemark', e.target.value)}
                                    className="w-full border-b border-slate-300 bg-transparent outline-none"
                                  />
                                </label>
                              </div>
                            </td>
                            <td rowSpan={5} className="border border-black p-1 align-top text-left">
                              <div className="flex flex-col gap-1 text-[10px]">
                                {[
                                  { n: '1st', std: 'dim1Std', obs: 'dim1Obs' },
                                  { n: '2nd', std: 'dim2Std', obs: 'dim2Obs' },
                                  { n: '3rd', std: 'dim3Std', obs: 'dim3Obs' },
                                ].map((d) => (
                                  <div key={d.n} className="border-b border-slate-200 pb-0.5 last:border-b-0">
                                    <div className="font-bold">{d.n}:</div>
                                    <label className="flex items-center gap-1">
                                      <span>Std.C/H:</span>
                                      <input
                                        type="text"
                                        value={row[d.std]}
                                        onChange={(e) => updateRow(rIdx, d.std, e.target.value)}
                                        className="flex-1 min-w-0 bg-transparent outline-none text-blue-700"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1">
                                      <span>Obs.:</span>
                                      <input
                                        type="text"
                                        value={row[d.obs]}
                                        onChange={(e) => updateRow(rIdx, d.obs, e.target.value)}
                                        className="flex-1 min-w-0 bg-transparent outline-none text-blue-700"
                                      />
                                    </label>
                                  </div>
                                ))}
                              </div>
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.verificationProcessOwner} onChange={(v) => updateRow(rIdx, 'verificationProcessOwner', v)} />
                            </td>
                            <td rowSpan={5} className="border border-black p-0.5">
                              <CellTextarea value={row.approvedByQaIncharge} onChange={(v) => updateRow(rIdx, 'approvedByQaIncharge', v)} />
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

          {/* Footer 5M Change Type & Recording Matrix Tables */}
          <CncMachine5MFooterTables />
        </div>
      </div>
    </div>
  );
}
