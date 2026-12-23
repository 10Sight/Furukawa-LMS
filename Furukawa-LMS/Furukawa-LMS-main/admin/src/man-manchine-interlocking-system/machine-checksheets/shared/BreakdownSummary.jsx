import React, { useState } from 'react';
import { Plus, Trash2, Wrench } from 'lucide-react';
import ChecksheetHeaderNav from './ChecksheetHeaderNav';
import {
  Cnc5MHeaderRows,
  Cnc5MChangeTypeTable,
  DEFAULT_CRIMPING_CONFIG,
} from './Cnc5MSheetParts';

const PROBLEM_OPTIONS = [
  'Associate on planned leave',
  'Absent without information (During start of shift)',
  'New associates',
  'Job Rotation',
  'Multi-skill',
  'Associate work after Long vacation (1 month)',
  'Planned Gate pass',
  'Other',
];

const SKILL_LEVEL_OPTIONS = ['L1', 'L2', 'L3', 'L4'];

const PARAMS = ['C/H', 'I/H', 'Strength', 'Length', 'Visual'];

function CellInput({ value, onChange, placeholder = '', className = '', type = 'text', min, max }) {
  return (
    <input
      type={type}
      min={min}
      max={max}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full bg-transparent outline-none px-1 py-0.5 text-center text-[13px] ${className}`}
    />
  );
}

function CellTextarea({ value, onChange, placeholder = '', className = '' }) {
  return (
    <textarea
      rows={1}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full bg-transparent outline-none resize-none px-1 py-0.5 text-center text-[13px] leading-tight overflow-hidden ${className}`}
    />
  );
}

function ProblemSelectCell({ value, onChange }) {
  const isPredefined = PROBLEM_OPTIONS.slice(0, -1).includes(value);
  const showOtherInput = value === 'Other' || (value && !isPredefined);

  return (
    <div className="relative w-full h-full min-h-[36px] flex flex-col items-center justify-center p-1 min-w-[120px]">
      {!showOtherInput ? (
        <>
          <div className="text-center leading-tight text-[13px] font-semibold text-blue-800 break-words whitespace-normal pointer-events-none select-none w-full">
            {value ? value : <span className="text-slate-400 font-normal text-xs">Select Problem</span>}
          </div>
          <select
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            value={isPredefined ? value : ''}
            onChange={(e) => onChange(e.target.value)}
          >
            <option value="">Select Problem</option>
            {PROBLEM_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </>
      ) : (
        <div className="flex flex-col gap-1 w-full">
          <CellTextarea
            value={value === 'Other' ? '' : value}
            onChange={(v) => onChange(v || 'Other')}
            placeholder="Specify problem..."
            className="text-blue-800 font-semibold"
          />
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[10px] text-slate-500 hover:text-slate-800 underline cursor-pointer"
          >
            Change
          </button>
        </div>
      )}
    </div>
  );
}

function CrimpingRecordRows({
  recIndex,
  formData,
  onInputChange,
  onDeleteRow,
  canDelete,
  machineName,
}) {
  const getVal = (field) => formData[`rec_${recIndex}_${field}`];
  const setVal = (field, val) => onInputChange(recIndex, field, val);

  return (
    <>
      {/* Row 1 of 5 */}
      <tr className="hover:bg-slate-50">
        <td rowSpan="5" className="border border-black py-0.5 px-1 text-center w-10 min-w-[36px] max-w-[48px] font-bold">
          <div className="flex flex-col items-center justify-center gap-1">
            <span>{recIndex + 1}</span>
            {canDelete && (
              <button
                type="button"
                onClick={() => onDeleteRow(recIndex)}
                className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer"
                title="Remove row"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0">
          <input
            type="date"
            className="w-full text-center bg-transparent h-7 text-[13px] outline-none"
            value={getVal('Date') || ''}
            onChange={(e) => setVal('Date', e.target.value)}
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 text-center align-middle min-w-[80px]">
          <CellTextarea
            value={getVal('SubSection') !== undefined ? getVal('SubSection') : 'C&C'}
            onChange={(v) => setVal('SubSection', v)}
            placeholder="Line / Area"
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[44px]">
          <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[13px]"
            value={getVal('Shift') || ''}
            onChange={(e) => setVal('Shift', e.target.value)}
          >
            <option value="">-</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="G">G</option>
            <option value="C">C</option>
          </select>
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[88px]">
          <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[13px]"
            value={getVal('Type') || ''}
            onChange={(e) => setVal('Type', e.target.value)}
          >
            <option value="">Select Type</option>
            <option value="Planned">Planned</option>
            <option value="Un-Planned">Un-Planned</option>
          </select>
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0">
          <ProblemSelectCell
            value={getVal('Problem') || ''}
            onChange={(v) => setVal('Problem', v)}
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[86px]">
          <CellTextarea
            value={getVal('StationMC') !== undefined ? getVal('StationMC') : machineName}
            onChange={(v) => setVal('StationMC', v)}
            placeholder="M/C No."
            className="font-semibold"
          />
        </td>

        {/* Auth Person */}
        <td rowSpan="5" className="border border-black p-0.5 min-w-[100px]">
          <CellTextarea
            value={getVal('OperatorName') || ''}
            onChange={(v) => setVal('OperatorName', v)}
            placeholder="Operator..."
          />
        </td>
        <td rowSpan="5" className="border border-black p-0.5 text-center font-mono min-w-[70px]">
          <CellInput
            value={getVal('OperatorId') || ''}
            onChange={(v) => setVal('OperatorId', v)}
            placeholder="ID"
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 text-center min-w-[54px]">
          <CellTextarea
            placeholder="CSL"
            value={getVal('CSL') || ''}
            onChange={(v) => setVal('CSL', v)}
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 text-center min-w-[54px]">
          <CellInput
            placeholder="Req"
            value={getVal('ReqSkill') || ''}
            onChange={(v) => setVal('ReqSkill', v)}
          />
        </td>

        {/* Deputed Person */}
        <td rowSpan="5" className="border border-black p-0.5 min-w-[100px]">
          <CellTextarea
            placeholder="Deputed Person"
            value={getVal('DeputedPerson') || ''}
            onChange={(v) => setVal('DeputedPerson', v)}
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 text-center min-w-[66px]">
          <CellTextarea
            placeholder="Emp Code"
            value={getVal('EmpCode') || ''}
            onChange={(v) => setVal('EmpCode', v)}
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[82px]">
          <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[13px]"
            value={getVal('ActSkill') || ''}
            onChange={(e) => setVal('ActSkill', e.target.value)}
          >
            <option value="">Act Skill</option>
            <option value="Under Monitoring">Under Monitoring</option>
            {SKILL_LEVEL_OPTIONS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[90px]">
          <CellTextarea
            placeholder="Deputed From"
            value={getVal('From') || ''}
            onChange={(v) => setVal('From', v)}
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[82px]">
          <CellInput
            type="date"
            value={getVal('DeputedOnPlan') || ''}
            onChange={(v) => setVal('DeputedOnPlan', v)}
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[60px]">
          <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[13px]"
            value={getVal('OJT') || ''}
            onChange={(e) => setVal('OJT', e.target.value)}
          >
            <option value="">Select</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </td>

        {/* Retro Parameters (First of 5: C/H) */}
        <td className="border border-black p-0.5 text-center font-bold bg-gray-50 min-w-[66px]">
          <CellTextarea
            className="font-bold"
            value={getVal(`Param_${PARAMS[0]}`) !== undefined ? getVal(`Param_${PARAMS[0]}`) : PARAMS[0]}
            onChange={(v) => setVal(`Param_${PARAMS[0]}`, v)}
          />
        </td>
        <td className="border border-black py-0.5 px-0 min-w-[44px]">
          <CellTextarea value={getVal(`Retro_${PARAMS[0]}_F`) || ''} onChange={(v) => setVal(`Retro_${PARAMS[0]}_F`, v)} />
        </td>
        <td className="border border-black py-0.5 px-0 min-w-[44px]">
          <CellTextarea value={getVal(`Retro_${PARAMS[0]}_R`) || ''} onChange={(v) => setVal(`Retro_${PARAMS[0]}_R`, v)} />
        </td>
        <td className="border border-black py-0.5 px-0 min-w-[44px]">
          <CellTextarea value={getVal(`Result_${PARAMS[0]}_F`) || ''} onChange={(v) => setVal(`Result_${PARAMS[0]}_F`, v)} />
        </td>
        <td className="border border-black py-0.5 px-0 min-w-[44px]">
          <CellTextarea value={getVal(`Result_${PARAMS[0]}_R`) || ''} onChange={(v) => setVal(`Result_${PARAMS[0]}_R`, v)} />
        </td>
        <td rowSpan="2" className="border border-black p-0.5 text-center align-middle min-w-[68px]">
          <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[13px]"
            value={getVal('Retro_Status_Top') !== undefined ? getVal('Retro_Status_Top') : 'OK'}
            onChange={(e) => setVal('Retro_Status_Top', e.target.value)}
          >
            <option value="OK">OK</option>
            <option value="Rework">Rework</option>
            <option value="Scrap">Scrap</option>
          </select>
        </td>

        {/* Setup Part Info */}
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[80px]">
          <CellTextarea value={getVal('InspectorName') || ''} onChange={(v) => setVal('InspectorName', v)} placeholder="Inspector" />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 w-16 min-w-[60px] max-w-[110px]">
          <CellTextarea value={getVal('PartNo') || ''} onChange={(v) => setVal('PartNo', v)} placeholder="Part No" />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 w-14 min-w-[50px] max-w-[95px]">
          <CellTextarea value={getVal('LotNo') || ''} onChange={(v) => setVal('LotNo', v)} placeholder="Lot No" />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 w-16 min-w-[60px] max-w-[100px]">
          <CellTextarea value={getVal('CircuitNo') || ''} onChange={(v) => setVal('CircuitNo', v)} placeholder="Circuit" />
        </td>

        {/* Setup Verification sub-row 1 */}
        <td className="border border-black p-0.5 text-center font-bold bg-gray-50 min-w-[66px]">
          <div className="flex flex-col items-center leading-tight">
            <span>{PARAMS[0]}</span>
            <span className="text-[11px] text-gray-500 font-normal">W/H</span>
          </div>
        </td>
        <td className="border border-black py-0.5 px-0 min-w-[44px]">
          <CellTextarea value={getVal(`Setup_${PARAMS[0]}_F`) || ''} onChange={(v) => setVal(`Setup_${PARAMS[0]}_F`, v)} />
        </td>
        <td className="border border-black py-0.5 px-0 min-w-[44px]">
          <CellTextarea value={getVal(`Setup_${PARAMS[0]}_R`) || ''} onChange={(v) => setVal(`Setup_${PARAMS[0]}_R`, v)} />
        </td>

        <td rowSpan="5" className="border border-black p-0.5 min-w-[84px]">
          <CellTextarea value={getVal('QA_Incharge') || ''} onChange={(v) => setVal('QA_Incharge', v)} placeholder="QA Shift IC" />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[64px]">
          <CellTextarea value={getVal('Result_Status') || ''} onChange={(v) => setVal('Result_Status', v)} placeholder="NG Detail" />
        </td>

        {/* Containment */}
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[92px]">
          <CellTextarea value={getVal('Cont_SupportPerson') || ''} onChange={(v) => setVal('Cont_SupportPerson', v)} placeholder="Support Person" />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 w-12 min-w-[46px] max-w-[65px]">
          <CellTextarea value={getVal('Cont_ProdQty') || ''} onChange={(v) => setVal('Cont_ProdQty', v)} placeholder="Qty" />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 w-12 min-w-[46px] max-w-[65px]">
          <CellTextarea value={getVal('Cont_NGQty') || ''} onChange={(v) => setVal('Cont_NGQty', v)} placeholder="NG" />
        </td>

        {/* Dimension Check 1st, 2nd, 3rd (C/H) */}
        {[1, 2, 3].map((chk) => (
          <td key={`ch-${chk}`} rowSpan="2" className="border border-black p-0.5 align-top min-w-[78px]">
            <div className="flex flex-col text-[12px] p-0.5 h-full">
              <div className="font-semibold mb-1">C/H:</div>
              <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5">
                <span className="mr-0.5">Std.-</span>
                <input
                  className="flex-1 bg-transparent outline-none min-w-0"
                  value={getVal(`Cont_CH_Std${chk}`) || ''}
                  onChange={(e) => setVal(`Cont_CH_Std${chk}`, e.target.value)}
                />
              </label>
              <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full">
                <span className="mr-0.5">Obs.-</span>
                <input
                  className="flex-1 bg-transparent outline-none min-w-0"
                  value={getVal(`Cont_CH_Obs${chk}`) || ''}
                  onChange={(e) => setVal(`Cont_CH_Obs${chk}`, e.target.value)}
                />
              </label>
            </div>
          </td>
        ))}

        <td rowSpan="5" className="border border-black py-0.5 px-0 w-20 min-w-[70px] max-w-[130px]">
          <CellTextarea placeholder="Remarks" value={getVal('Remarks') || ''} onChange={(v) => setVal('Remarks', v)} />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[76px]">
          <CellTextarea
            className="font-bold text-blue-700"
            value={getVal('Process_Owner') || ''}
            onChange={(v) => setVal('Process_Owner', v)}
            placeholder="Owner"
          />
        </td>
        <td rowSpan="5" className="border border-black py-0.5 px-0 min-w-[76px]">
          <CellTextarea
            className="font-bold text-blue-700"
            value={getVal('Approved_By') || ''}
            onChange={(v) => setVal('Approved_By', v)}
            placeholder="Approver"
          />
        </td>
        <td rowSpan="5" className="border border-black p-0.5 align-middle text-center bg-slate-50/20 w-24">
          <select
            className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[12px] font-bold"
            value={getVal('RowStatus') || ''}
            onChange={(e) => setVal('RowStatus', e.target.value)}
          >
            <option value="">Pending</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </td>
      </tr>

      {/* Remaining 4 parameter sub-rows: I/H, Strength, Length, Visual */}
      {PARAMS.slice(1).map((p) => (
        <tr key={p} className="hover:bg-slate-50">
          <td className="border border-black p-0.5 text-center font-bold bg-gray-50">
            <CellTextarea
              className="font-bold"
              value={getVal(`Param_${p}`) !== undefined ? getVal(`Param_${p}`) : p}
              onChange={(v) => setVal(`Param_${p}`, v)}
            />
          </td>

          {p === 'Visual' ? (
            <>
              <td className="border border-black p-0.5 text-center text-[12px] bg-gray-50 font-bold">Total Qty</td>
              <td className="border border-black py-0.5 px-0">
                <CellInput value={getVal(`Retro_${p}_TQ`) || ''} onChange={(v) => setVal(`Retro_${p}_TQ`, v)} />
              </td>
              <td className="border border-black p-0.5 text-center text-[12px] bg-gray-50 font-bold">NG Qty</td>
              <td className="border border-black py-0.5 px-0">
                <CellInput value={getVal(`Retro_${p}_NG`) || ''} onChange={(v) => setVal(`Retro_${p}_NG`, v)} />
              </td>
            </>
          ) : p === 'Length' ? (
            <>
              <td colSpan="2" className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Retro_${p}_F`) || ''} onChange={(v) => setVal(`Retro_${p}_F`, v)} />
              </td>
              <td colSpan="2" className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Result_${p}_F`) || ''} onChange={(v) => setVal(`Result_${p}_F`, v)} />
              </td>
            </>
          ) : (
            <>
              <td className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Retro_${p}_F`) || ''} onChange={(v) => setVal(`Retro_${p}_F`, v)} />
              </td>
              <td className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Retro_${p}_R`) || ''} onChange={(v) => setVal(`Retro_${p}_R`, v)} />
              </td>
              <td className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Result_${p}_F`) || ''} onChange={(v) => setVal(`Result_${p}_F`, v)} />
              </td>
              <td className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Result_${p}_R`) || ''} onChange={(v) => setVal(`Result_${p}_R`, v)} />
              </td>
            </>
          )}

          {p === 'I/H' ? null : (
            <td className="border border-black p-0.5 text-center align-middle">
              <select
                className="w-full text-center bg-transparent outline-none cursor-pointer h-7 text-[13px]"
                value={getVal(`Retro_Status_${p}`) || 'OK'}
                onChange={(e) => setVal(`Retro_Status_${p}`, e.target.value)}
              >
                <option value="OK">OK</option>
                <option value="Rework">Rework</option>
                <option value="Scrap">Scrap</option>
              </select>
            </td>
          )}

          <td className="border border-black p-0.5 text-center font-bold bg-gray-50">
            <div className="flex flex-col items-center leading-tight">
              <span>{p}</span>
              {p === 'I/H' && <span className="text-[11px] text-gray-500 font-normal">W/W</span>}
            </div>
          </td>

          {p === 'Visual' ? (
            <td colSpan="2" className="border border-black py-0.5 px-0">
              <select
                className="w-full text-center bg-transparent h-7 text-[13px]"
                value={getVal(`Setup_${p}_OK`) || ''}
                onChange={(e) => setVal(`Setup_${p}_OK`, e.target.value)}
              >
                <option value="">-</option>
                <option value="OK">OK</option>
                <option value="N/A">N/A</option>
              </select>
            </td>
          ) : (
            <>
              <td className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Setup_${p}_F`) || ''} onChange={(v) => setVal(`Setup_${p}_F`, v)} />
              </td>
              <td className="border border-black py-0.5 px-0">
                <CellTextarea value={getVal(`Setup_${p}_R`) || ''} onChange={(v) => setVal(`Setup_${p}_R`, v)} />
              </td>
            </>
          )}

          {p === 'Strength' && (
            <>
              {[1, 2, 3].map((chk) => (
                <td key={`len-${chk}`} rowSpan="2" className="border border-black p-0.5 align-top">
                  <div className="flex flex-col text-[12px] p-0.5 h-full">
                    <div className="font-semibold mb-1">Length:</div>
                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full mb-0.5">
                      <span className="mr-0.5">Std.-</span>
                      <input
                        className="flex-1 bg-transparent outline-none min-w-0"
                        value={getVal(`Cont_Len_Std${chk}`) || ''}
                        onChange={(e) => setVal(`Cont_Len_Std${chk}`, e.target.value)}
                      />
                    </label>
                    <label className="flex items-center whitespace-nowrap cursor-text text-blue-600 w-full">
                      <span className="mr-0.5">Obs.-</span>
                      <input
                        className="flex-1 bg-transparent outline-none min-w-0"
                        value={getVal(`Cont_Len_Obs${chk}`) || ''}
                        onChange={(e) => setVal(`Cont_Len_Obs${chk}`, e.target.value)}
                      />
                    </label>
                  </div>
                </td>
              ))}
            </>
          )}

          {p === 'Visual' && (
            <td colSpan="3" className="border border-black p-0.5 align-top">
              <div className="flex items-center text-[12px] p-0.5 w-full">
                <span className="whitespace-nowrap mr-1">Detail if NG:</span>
                <input
                  className="w-full min-w-0 bg-transparent outline-none text-black"
                  value={getVal('Cont_NGDetail') || ''}
                  onChange={(e) => setVal('Cont_NGDetail', e.target.value)}
                />
              </div>
            </td>
          )}
        </tr>
      ))}
    </>
  );
}

export default function BreakdownSummary({ machine, onClose }) {
  const machineName = machine?.name || 'C&C 01';
  const [rowCount, setRowCount] = useState(1);
  const [formData, setFormData] = useState({});

  const activeConfig = DEFAULT_CRIMPING_CONFIG;

  const handleInputChange = (recIndex, field, value) => {
    setFormData((prev) => ({
      ...prev,
      [`rec_${recIndex}_${field}`]: value,
    }));
  };

  const handleAddRow = () => {
    setRowCount((prev) => Math.min(20, prev + 1));
  };

  const handleDeleteRow = (targetIdx) => {
    if (rowCount <= 1) return;
    setFormData((prev) => {
      const next = {};
      for (const [k, v] of Object.entries(prev)) {
        const m = /^rec_(\d+)_(.+)$/.exec(k);
        if (!m) continue;
        const idx = Number(m[1]);
        const field = m[2];
        if (idx < targetIdx) {
          next[k] = v;
        } else if (idx > targetIdx) {
          next[`rec_${idx - 1}_${field}`] = v;
        }
      }
      return next;
    });
    setRowCount((prev) => Math.max(1, prev - 1));
  };

  const handleReset = () => {
    if (window.confirm('Reset all 5M sheet values to blank?')) {
      setFormData({});
      setRowCount(1);
    }
  };

  return (
    <div className="w-full bg-white text-black font-sans text-xs p-2">
      {/* Top Floating Control Bar */}
      <div className="mb-3">
        <ChecksheetHeaderNav
          title="DAILY 5M CHANGE RECORDING SHEET (CRIMPING)"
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
          resetTitle="Reset 5M sheet"
          extraActions={
            <button
              type="button"
              onClick={handleAddRow}
              disabled={rowCount >= 20}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Plus size={14} />
              <span>Add Row</span>
            </button>
          }
        />
      </div>

      {/* Main 5M Sheet Table */}
      <div className="w-full bg-white p-2 overflow-x-auto">
        <div className="border-2 border-black block min-w-full">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead>
              <Cnc5MHeaderRows headers={activeConfig.headers} />
            </thead>
            <tbody>
              {Array.from({ length: rowCount }, (_, recIndex) => (
                <CrimpingRecordRows
                  key={`rec-${recIndex}`}
                  recIndex={recIndex}
                  formData={formData}
                  onInputChange={handleInputChange}
                  onDeleteRow={handleDeleteRow}
                  canDelete={rowCount > 1}
                  machineName={machineName}
                />
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Table: 5M Change Type */}
        <Cnc5MChangeTypeTable />

        {/* Revision Info Footer */}
        <div className="mt-4 flex justify-between items-center px-1 pt-1 border-t border-black font-bold text-xs italic">
          <span>Doc. No: FRM-WH-QA-241</span>
          <span>Rev. No: 02</span>
          <span>5M Change Record (Crimping)</span>
        </div>
        <div className="h-[3px] bg-blue-700 w-full mt-0.5" />

        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={handleAddRow}
            disabled={rowCount >= 20}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold border-2 border-dashed border-slate-300 hover:border-slate-500 text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <Plus size={14} />
            <span>{rowCount >= 20 ? 'Row limit reached (20)' : 'Add New Row'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
