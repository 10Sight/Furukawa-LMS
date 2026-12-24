import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock, Plus, Users, X } from 'lucide-react';
import procedureFlowchart from '../../../pages/process-audit/procedureFlowchart.json';
import ControlPlanSheet from '../control-plan/ControlPlanSheet';
import StdDurationWatchModal from '../../ptm/PTM/StdDurationWatchModal';
import FlowchartDrawing from './FlowchartDrawing';
import ProcedureRichTextCell from './ProcedureRichTextCell';
import AuditorListCell from '../auditor-list/AuditorListCell';
import AuditorNameSearchCell, { computeExperienceYears } from '../auditor-list/AuditorNameSearchCell';
import AuditerPlanArrows, { StarIcon } from '../auditor-plan/AuditerPlanArrows';
import {
  FORM_ASSETS,
  cellPosition,
  cssBorder,
  getCurrentAuditUser,
  getNaturalTextWidth,
  loadPeControlPlanModels,
  mergeRange,
} from '../shared/processAuditHelpers';
import processAuditApi from '../shared/processAuditApi';

function OverlayRichText({ html, readOnly, onMouseDown, onChange, style }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || document.activeElement === el) return;
    const nextHtml = html || '';
    if (el.innerHTML !== nextHtml) {
      el.innerHTML = nextHtml;
    }
  }, [html]);

  return (
    <div
      ref={ref}
      contentEditable={!readOnly}
      suppressContentEditableWarning
      onMouseDown={onMouseDown}
      onInput={(e) => onChange(e.currentTarget.innerHTML)}
      onBlur={(e) => onChange(e.currentTarget.innerHTML)}
      className="relative z-10 w-full h-full p-1.5 text-[12px] text-slate-900 outline-none overflow-hidden break-words"
      style={style}
    />
  );
}

export default function EditableSheet({
  name,
  form,
  values,
  onCellChange,
  documentId,
  readOnly = false,
  editMode = null,
  isRevisionSnapshot = false,
  canApprovePendingRevision = false,
  onApproveProcedure,
  onRejectProcedure,
  hodOptions = [],
  approvedDynamicRevisions = [],
  pendingRevisionRow = null,
  onPendingRevisionChange,
  onExtraRowsChange,
  procDrawTool = null,
  onClearProcDrawTool,
  procInsertShape = null,
  procRowAction = null,
  onOpenMonthlyPlanFromStar = null,
  isWeeklyDatePickerEnabled = false,
  employees = [],
  initialExtraRows = null,
  initialOverlays = null,
}) {
  const rowKey = `process_audit_extra_auditors_${documentId}`;
  const [rejectModal, setRejectModal] = useState({ isOpen: false, stepAddress: null, reason: '' });
  const [removeStarConfirm, setRemoveStarConfirm] = useState({ isOpen: false, address: '' });
  const [weekDatePicker, setWeekDatePicker] = useState({ isOpen: false, address: '', weekLabel: '', date: '' });
  const [cpPicker, setCpPicker] = useState({ isOpen: false, address: '', selectedModelId: '', anchorEl: null });
  const [cpCoords, setCpCoords] = useState({ top: 0, left: 0, width: 340, openUp: false });
  const cpDropdownRef = useRef(null);
  const [cpViewerDoc, setCpViewerDoc] = useState(null);
  const [cpRemoveConfirm, setCpRemoveConfirm] = useState({ isOpen: false, address: '' });
  const [durationWatch, setDurationWatch] = useState({ isOpen: false, address: '', initialValue: '' });
  const [planActuals, setPlanActuals] = useState([]);

  useEffect(() => {
    if (name !== 'Auditer Plan') return;
    let active = true;
    processAuditApi.getAuditorPlanActuals()
      .then((rows) => {
        if (active && Array.isArray(rows)) setPlanActuals(rows);
      })
      .catch(() => { });
    return () => { active = false; };
  }, [name]);
  const [auditorPicker, setAuditorPicker] = useState({
    isOpen: false,
    address: '',
    search: '',
    showCustomInput: false,
    customName: '',
    anchorEl: null,
  });
  const [auditorCoords, setAuditorCoords] = useState({ top: 0, left: 0, width: 320, openUp: false });
  const auditorDropdownRef = useRef(null);

  useEffect(() => {
    if (!cpPicker.isOpen || !cpPicker.anchorEl) return;
    const updatePos = () => {
      const rect = cpPicker.anchorEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < 280 && rect.top > 280;
      const w = Math.min(380, Math.max(280, rect.width));
      setCpCoords({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - w - 8)),
        width: w,
        openUp,
      });
    };
    updatePos();
    const onMouseDown = (e) => {
      if (cpPicker.anchorEl?.contains(e.target) || cpDropdownRef.current?.contains(e.target)) return;
      setCpPicker({ isOpen: false, address: '', selectedModelId: '', anchorEl: null });
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setCpPicker({ isOpen: false, address: '', selectedModelId: '', anchorEl: null });
    };
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('resize', updatePos);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [cpPicker.isOpen, cpPicker.anchorEl]);

  useEffect(() => {
    if (!auditorPicker.isOpen || typeof auditorPicker.anchorEl?.getBoundingClientRect !== 'function') return;
    const updatePos = () => {
      if (typeof auditorPicker.anchorEl?.getBoundingClientRect !== 'function') return;
      const rect = auditorPicker.anchorEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < 280 && rect.top > 280;
      const w = Math.min(360, Math.max(280, rect.width));
      setAuditorCoords({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - w - 8)),
        width: w,
        openUp,
      });
    };
    updatePos();
    const onMouseDown = (e) => {
      if (auditorPicker.anchorEl?.contains(e.target) || auditorDropdownRef.current?.contains(e.target)) return;
      setAuditorPicker({ isOpen: false, address: '', search: '', showCustomInput: false, customName: '', anchorEl: null });
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setAuditorPicker({ isOpen: false, address: '', search: '', showCustomInput: false, customName: '', anchorEl: null });
    };
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('resize', updatePos);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [auditorPicker.isOpen, auditorPicker.anchorEl]);

  const parseSelectedAuditors = (rawVal) =>
    String(rawVal ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const peControlPlanModels = useMemo(() => {
    if (name !== 'Auditer Plan' || !cpPicker.isOpen) return [];
    return loadPeControlPlanModels();
  }, [name, cpPicker.isOpen]);

  const parseAuditorHourValue = (rawVal) => {
    const s = String(rawVal ?? '').trim();
    const personMatch = s.match(/(\d+)\s*Person/i);
    const auditorNum = personMatch ? Math.min(10, Math.max(1, parseInt(personMatch[1], 10))) : '';
    const hhmmMatch = s.match(/(\d{1,2}:\d{2})/);
    let timeStr = '';
    if (hhmmMatch) {
      const [h, m] = hhmmMatch[1].split(':');
      timeStr = `${String(parseInt(h, 10) || 0).padStart(2, '0')}:${String(parseInt(m, 10) || 0).padStart(2, '0')}`;
    } else {
      const hrMatch = s.match(/(\d+)\s*hour/i);
      if (hrMatch) {
        timeStr = `${String(parseInt(hrMatch[1], 10) || 0).padStart(2, '0')}:00`;
      }
    }
    return { auditorNum, timeStr };
  };

  const formatAuditorHourValue = (auditorNum, timeStr) => {
    const parts = [];
    if (auditorNum) parts.push(`${auditorNum} Person`);
    if (timeStr) parts.push(`${timeStr} hrs`);
    return parts.join(' / ');
  };
  const isStepApproved = (val) => String(val ?? '').startsWith('Approved | ');
  const isStepStamped = (val) => {
    const s = String(val ?? '');
    return s.startsWith('Approved | ') || s.startsWith('Rejected | ');
  };
  const stripRolePrefix = (val, prefix) =>
    String(val ?? '')
      .replace(new RegExp(`^${prefix}\\s*`, 'i'), '')
      .trim();
  const surfaceRef = useRef(null);
  const overlayStorageKey = `process_audit_proc_overlays_${documentId}`;
  const canEditProcOverlays = name === 'Procedure' && !readOnly && !isRevisionSnapshot;
  const [procOverlays, setProcOverlays] = useState(() => {
    if (name !== 'Procedure') return [];
    if (Array.isArray(initialOverlays)) return initialOverlays;
    if (values?.__procOverlays !== undefined) {
      try {
        const parsed = typeof values.__procOverlays === 'string'
          ? JSON.parse(values.__procOverlays)
          : values.__procOverlays;
        if (Array.isArray(parsed)) return parsed;
      } catch { }
    }
    return [];
  });
  const procOverlaysRef = useRef(procOverlays);
  procOverlaysRef.current = procOverlays;
  const [selectedOverlayId, setSelectedOverlayId] = useState(null);
  const [procRowTops, setProcRowTops] = useState({});
  const [drawDraft, setDrawDraft] = useState(null);
  const drawStartRef = useRef(null);
  const dragStateRef = useRef(null);
  const [extraRows, setExtraRows] = useState(() => initialExtraRows || { active: [], left: [] });
  useEffect(() => {
    if (initialExtraRows && typeof initialExtraRows === 'object') {
      setExtraRows(initialExtraRows);
    } else {
      setExtraRows({ active: [], left: [] });
    }
  }, [documentId, initialExtraRows]);
  const saveExtraRows = (next) => {
    setExtraRows(next);
    onExtraRowsChange?.(next);
  };
  const getNextAuditorSrNo = (section) => {
    const startRow = section === 'left' ? 16 : 7;
    const endRow = section === 'left' ? 33 : 14;
    const removedSet = new Set(
      section === 'left' ? (extraRows.removedLeftRows || []) : (extraRows.removedActiveRows || [])
    );
    const cellMap = new Map((form?.cells || []).map((c) => [c[0], c[1]]));
    let baseCount = 0;
    for (let rIdx = startRow; rIdx <= endRow; rIdx += 1) {
      if (removedSet.has(rIdx)) continue;
      const hasData = Array.from({ length: 19 }, (_, colIdx) => {
        const colAddr = `${String.fromCharCode(65 + colIdx)}${rIdx + 1}`;
        return String(values[colAddr] ?? cellMap.get(colAddr) ?? '').trim();
      }).some(Boolean);
      if (hasData) baseCount += 1;
    }
    return baseCount + (extraRows[section]?.length || 0) + 1;
  };

  const buildNewAuditorRow = (section) => {
    const nextRow = Array(19).fill('');
    nextRow[0] = String(getNextAuditorSrNo(section));
    const loginUser = getCurrentAuditUser();
    const loginEmpId = String(loginUser?.employeeId || '').trim().toLowerCase();
    const loginName = String(loginUser?.name || '').trim();
    const loginNameLower = loginName.toLowerCase();
    const matchedEmp = (Array.isArray(employees) ? employees : []).find((emp) => {
      const eCode = String(emp?.code || '').trim().toLowerCase();
      const eName = String(emp?.name || '').trim().toLowerCase();
      return (loginEmpId && eCode && eCode === loginEmpId) || (loginNameLower && eName && eName === loginNameLower);
    });
    if (matchedEmp) {
      nextRow[1] = matchedEmp.name;
      nextRow[2] = matchedEmp.plant || '';
      nextRow[4] = computeExperienceYears(matchedEmp.joiningDate);
    } else if (loginName && loginName !== 'User') {
      nextRow[1] = loginName;
    }
    return nextRow;
  };

  const extraSection = (section) => <>
    {extraRows[section].map((row, index) => {
      const hasExtraRowData = row.slice(0, 19).some((v) => String(v ?? '').trim() !== '');
      if (readOnly && !hasExtraRowData) return null;
      return (
        <tr key={`${section}-${index}`} style={{ height: 32 }}>
          {row.slice(0, 19).map((value, column) => {
            const address = `${String.fromCharCode(65 + column)}${section === 'left' ? 17 : 8}`;
            const sourceCell = form.cells.find(cell => cell[0] === address);
            const sourceStyle = form.styles[sourceCell?.[2]] || {};
            const cellTextStyle = {
              fontFamily: sourceStyle.fontName || 'Calibri',
              fontSize: `${Math.max(sourceStyle.fontSize || 11, 14)}pt`,
              textAlign: sourceStyle.horizontal || 'left',
              paddingLeft: 3,
              paddingRight: 3,
              background: 'transparent',
            };
            return <td key={column} style={{ border: '1px solid #000', padding: 0, verticalAlign: sourceStyle.vertical || 'middle' }}>
              {column === 1 ? (
                <AuditorNameSearchCell
                  aria-label={`${section === 'left' ? 'Left auditors' : 'Process auditors'} row ${index + 1}, Name`}
                  value={value}
                  readOnly={readOnly}
                  employees={employees}
                  style={cellTextStyle}
                  onChange={(nextName) => saveExtraRows({
                    ...extraRows,
                    [section]: extraRows[section].map((r, i) => i === index ? r.map((v, c) => c === 1 ? nextName : v) : r),
                  })}
                  onSelectEmployee={(emp) => {
                    const expYrs = computeExperienceYears(emp.joiningDate);
                    saveExtraRows({
                      ...extraRows,
                      [section]: extraRows[section].map((r, i) => i === index
                        ? r.map((v, c) => (c === 1 ? emp.name : c === 2 ? (emp.plant || '') : c === 4 ? expYrs : v))
                        : r),
                    });
                  }}
                />
              ) : (
                <AuditorListCell aria-label={`${section === 'left' ? 'Left auditors' : 'Process auditors'} row ${index + 1}, column ${column + 1}`} value={value} readOnly={readOnly}
                  style={cellTextStyle}
                  onChange={event => saveExtraRows({ ...extraRows, [section]: extraRows[section].map((r, i) => i === index ? r.map((v, c) => c === column ? event.target.value : v) : r) })} />
              )}
            </td>;
          })}
          <td style={{ border: '1px solid #000', padding: '2px 4px', textAlign: 'center', verticalAlign: 'middle' }}>
            {section === 'active' && !readOnly ? (
              <button
                type="button"
                className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                onClick={() => saveExtraRows({
                  ...extraRows,
                  active: extraRows.active.filter((_, i) => i !== index),
                  left: hasExtraRowData ? [...extraRows.left, row.slice(0, 19)] : extraRows.left,
                })}
              >
                Remove
              </button>
            ) : section === 'left' && !readOnly ? (
              hasExtraRowData ? (
                <button
                  type="button"
                  className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  onClick={() => saveExtraRows({
                    ...extraRows,
                    left: extraRows.left.filter((_, i) => i !== index),
                    active: [...extraRows.active, row.slice(0, 19)],
                  })}
                >
                  Revert
                </button>
              ) : (
                <button
                  type="button"
                  className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  onClick={() => saveExtraRows({
                    ...extraRows,
                    left: extraRows.left.filter((_, i) => i !== index),
                  })}
                >
                  Remove
                </button>
              )
            ) : null}
          </td>
        </tr>
      );
    })}
    {!readOnly && (
      <tr><td colSpan={form.columns} style={{ padding: 4, textAlign: 'right' }}>
        <button type="button" className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700 hover:bg-blue-100" onClick={() => saveExtraRows({ ...extraRows, [section]: [...extraRows[section], buildNewAuditorRow(section)] })}>+ Add Row — {section === 'left' ? 'Left Auditors' : 'Process Auditor List'}</button>
      </td></tr>
    )}
  </>;
  if (name === 'Auditer List') form = {
    ...form,
    columns: form.columns + 1,
    columnWidths: [...form.columnWidths, 95],
    rowHeights: form.rowHeights.map(h => Math.min(h, 36)),
    // Revision history and full-width banners span through the Actions column (T).
    merges: [
      ...form.merges.map(range =>
        range
          .replace(/:M(4[0-9]|50)$/, ':T$1')
          .replace(/:S(2|3|4|5|16|39|4[0-9]|50)$/, ':T$1')
      ),
      'T6:T7',
    ],
  };
  const renderApprovalCell = ({
    address,
    rawValue,
    rowSpan = 1,
    colSpan = 1,
    style,
    prefixLabel = '',
    stepActive = true,
    hodSelect = null,
  }) => {
    const raw = String(rawValue ?? '');
    if (raw.startsWith('Approved | ')) {
      const [, personName = '', actionDateTime = ''] = raw.split(' | ');
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, verticalAlign: 'middle' }}>
          <div className="flex flex-col items-start justify-center gap-0.5 px-2.5 py-1.5 text-[11px] bg-emerald-50/80 w-full h-full">
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">Approved</span>
            <span className="text-slate-600 font-medium leading-tight">{actionDateTime}</span>
            <span className="text-slate-900 font-bold leading-tight">{personName}</span>
          </div>
        </td>
      );
    }
    if (raw.startsWith('Rejected | ')) {
      const [firstLine = '', ...restLines] = raw.split('\n');
      const [, personName = '', actionDateTime = ''] = firstLine.split(' | ');
      const reason = restLines.join(' ').replace(/^reason\s*(?:of rejection)?\s*:\s*/i, '');
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, verticalAlign: 'middle' }}>
          <div className="flex flex-col items-start justify-center gap-0.5 px-2.5 py-1.5 text-[11px] bg-rose-50/80 w-full h-full">
            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">Rejected</span>
            <span className="text-slate-600 font-medium leading-tight">{actionDateTime}</span>
            <span className="text-slate-900 font-bold leading-tight">{personName}</span>
            <span className="text-[10.5px] text-rose-800 whitespace-pre-wrap break-words leading-tight">
              <span className="font-semibold">Reason:</span> {reason}
            </span>
          </div>
        </td>
      );
    }
    const isHorizontalPlanApproval = name === 'Auditer Plan';
    if (canApprovePendingRevision && stepActive) {
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, textAlign: isHorizontalPlanApproval ? 'left' : 'center', verticalAlign: 'middle', overflow: 'hidden', padding: 0 }}>
          {isHorizontalPlanApproval ? (
            <div className="flex flex-row items-center justify-between gap-4 px-5 py-2.5 w-full h-full box-border">
              <div className="flex items-center gap-2 min-w-0">
                {prefixLabel && (
                  <span className="text-[24px] font-bold text-slate-800 whitespace-nowrap">{prefixLabel}</span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onApproveProcedure?.(address)}
                  className="px-7 py-3 rounded-xl text-[20px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shadow-xs transition active:scale-95"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setRejectModal({ isOpen: true, stepAddress: address, reason: '' })}
                  className="px-7 py-3 rounded-xl text-[20px] font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-xs transition active:scale-95"
                >
                  Reject
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1 px-1.5 py-1.5 w-full h-full box-border text-center">
              {prefixLabel && (
                <span className="text-[11px] font-bold text-slate-800 max-w-full truncate text-center">{prefixLabel}</span>
              )}
              {hodSelect}
              <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => onApproveProcedure?.(address)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer shadow-2xs transition active:scale-95"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => setRejectModal({ isOpen: true, stepAddress: address, reason: '' })}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-2xs transition active:scale-95"
                >
                  Reject
                </button>
              </div>
            </div>
          )}
        </td>
      );
    }
    if (canApprovePendingRevision && !stepActive) {
      return (
        <td key={address} rowSpan={rowSpan} colSpan={colSpan} style={{ ...style, textAlign: isHorizontalPlanApproval ? 'left' : 'center', verticalAlign: 'middle', overflow: 'hidden', padding: 0 }}>
          {isHorizontalPlanApproval ? (
            <div className="flex flex-row items-center justify-between gap-4 px-5 py-2.5 text-xs text-slate-500 bg-slate-50/80 w-full h-full box-border">
              <div className="flex items-center gap-2 min-w-0">
                {prefixLabel && (
                  <span className="text-[24px] font-bold text-slate-700 whitespace-nowrap">{prefixLabel}</span>
                )}
              </div>
              <div className="flex flex-col items-end justify-center gap-1.5 shrink-0">
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled
                    className="px-7 py-3 rounded-xl text-[20px] font-bold bg-emerald-600/35 text-white cursor-not-allowed"
                    title="Awaiting previous stage approval"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled
                    className="px-7 py-3 rounded-xl text-[20px] font-bold bg-rose-600/35 text-white cursor-not-allowed"
                    title="Awaiting previous stage approval"
                  >
                    Reject
                  </button>
                </div>
                <span className="px-3 py-1 rounded-md bg-slate-200/80 text-slate-600 text-[14px] font-semibold text-center">
                  Pending previous step
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-1 px-1.5 py-1.5 text-[11px] text-slate-500 bg-slate-50/80 w-full h-full box-border text-center">
              {prefixLabel && (
                <span className="font-semibold text-slate-600 max-w-full truncate text-center">{prefixLabel}</span>
              )}
              <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
                <button
                  type="button"
                  disabled
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-600/35 text-white cursor-not-allowed"
                  title="Awaiting previous stage approval"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-600/35 text-white cursor-not-allowed"
                  title="Awaiting previous stage approval"
                >
                  Reject
                </button>
              </div>
              <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-600 text-[10px] font-semibold text-center">
                Pending previous step
              </span>
            </div>
          )}
        </td>
      );
    }
    return null;
  };
  const auditorLayoutCell = (address, colSpan, options = {}) => {
    const source = form.cells.find(cell => cell[0] === address);
    const sourceStyle = form.styles[source?.[2]] || {};
    const defaultPrefix =
      address === 'C50' ? 'Checked By:' : address === 'E50' ? 'Reviewed By:' : address === 'G50' ? 'Approved By:' : '';
    const rawVal = values[address] ?? (address === 'E50' ? 'Reviewed By:' : address === 'C50' ? 'Checked By:' : source?.[1] ?? '');

    if (['C50', 'E50', 'G50'].includes(address) && isRevisionSnapshot) {
      const c50Approved = isStepApproved(values.C50);
      const e50Approved = isStepApproved(values.E50);
      const stepActive =
        address === 'C50'
          ? !isStepStamped(rawVal)
          : address === 'E50'
            ? c50Approved && !isStepStamped(rawVal)
            : c50Approved && e50Approved && !isStepStamped(rawVal);
      const rendered = renderApprovalCell({
        address,
        rawValue: rawVal,
        colSpan,
        style: { padding: 4, border: options.border ? '1px solid #000' : undefined },
        prefixLabel: defaultPrefix,
        stepActive,
      });
      if (rendered) return rendered;
    }

    const cleanVal = ['C50', 'E50', 'G50'].includes(address)
      ? isStepStamped(rawVal)
        ? rawVal
        : defaultPrefix
      : rawVal;

    return <td key={address} colSpan={colSpan}
      style={{ verticalAlign: 'middle', padding: 4, border: options.border ? '1px solid #000' : undefined }}>
      <AuditorListCell aria-label={`${name} ${address}`}
        value={cleanVal}
        readOnly={readOnly || (name === 'Auditer List' && editMode === 'user') || ['A50', 'C50', 'E50', 'G50'].includes(address)}
        onChange={event => onCellChange(address, event.target.value)}
        style={{ fontFamily: sourceStyle.fontName || 'Calibri', fontSize: '14pt', fontWeight: options.bold ? 'bold' : 'normal', textAlign: options.align || 'left', whiteSpace: 'pre-wrap' }} />
    </td>;
  };
  const auditorLayoutRow = (row) => {
    if (row === 1) return <tr key="company-header">
      <td colSpan={2} style={{ padding: 12, verticalAlign: 'middle' }}>
        <img src={FORM_ASSETS['auditer-list-logo.jpeg']} alt="FME" style={{ width: 135, height: 48, objectFit: 'contain', maxWidth: '100%' }} />
      </td>
      {auditorLayoutCell('S1', 18, { bold: true, align: 'right' })}
    </tr>;
    if (row >= 36 && row <= 38) return <tr key={`auditor-note-${row}`}>
      <td />{auditorLayoutCell(`B${row}`, 19, { bold: true })}
    </tr>;
    if (row === 50) return <tr key="signatures" style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
      {auditorLayoutCell('A50', 2, { bold: true })}
      {auditorLayoutCell('C50', 2, { bold: true })}
      {auditorLayoutCell('E50', 2, { bold: true })}
      {auditorLayoutCell('G50', 14, { bold: true })}
    </tr>;
    if (row === 51) return <tr key="document-footer">
      {auditorLayoutCell('A51', 2)}
      {auditorLayoutCell('C51', 2)}
      {auditorLayoutCell('E51', 2)}
      {auditorLayoutCell('G51', 14)}
    </tr>;
    return null;
  };
  const viewportRef = useRef(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const sheet = useMemo(() => {
    const cells = Array.from({ length: form.rows }, () => Array(form.columns).fill(null));
    const merges = new Map();
    const covered = new Set();

    form.merges.forEach((range) => {
      const merge = mergeRange(range);
      merges.set(merge.first, merge);
      for (let row = merge.start.row; row < merge.start.row + merge.rows; row += 1) {
        for (let column = merge.start.column; column < merge.start.column + merge.columns; column += 1) {
          if (row !== merge.start.row || column !== merge.start.column) covered.add(`${row}:${column}`);
        }
      }
    });
    form.cells.forEach(([address, value, styleId, cellType]) => {
      const { row, column } = cellPosition(address);
      cells[row - 1][column - 1] = { address, value, cellType, style: form.styles[styleId] || {} };
    });

    return { cells, merges, covered };
  }, [form]);

  const hiddenColumns = new Set(form.hiddenColumns || []);
  const baseProcColWidths = useMemo(() => {
    if (name !== 'Procedure') return form.columnWidths;
    try {
      const parsed = values?.__procColWidths ? JSON.parse(values.__procColWidths) : null;
      if (Array.isArray(parsed) && parsed.length === form.columnWidths.length) return parsed;
    } catch { }
    return form.columnWidths;
  }, [name, form.columnWidths, values?.__procColWidths]);

  const baseProcRowHeights = useMemo(() => {
    if (name !== 'Procedure') return form.rowHeights;
    try {
      const parsed = values?.__procRowHeights ? JSON.parse(values.__procRowHeights) : null;
      if (Array.isArray(parsed) && parsed.length === form.rowHeights.length) return parsed;
    } catch { }
    return form.rowHeights;
  }, [name, form.rowHeights, values?.__procRowHeights]);

  const procExtraRows = useMemo(() => {
    if (name !== 'Procedure') return [];
    try {
      const parsed = values?.__procExtraRows ? JSON.parse(values.__procExtraRows) : null;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [name, values?.__procExtraRows]);

  const procHiddenRows = useMemo(() => {
    if (name !== 'Procedure') return new Set();
    try {
      const parsed = values?.__procHiddenRows ? JSON.parse(values.__procHiddenRows) : null;
      return Array.isArray(parsed) ? new Set(parsed) : new Set();
    } catch {
      return new Set();
    }
  }, [name, values?.__procHiddenRows]);

  const [liveColWidths, setLiveColWidths] = useState(null);
  const [liveRowHeights, setLiveRowHeights] = useState(null);
  const [liveExtraRowHeights, setLiveExtraRowHeights] = useState({});
  const [resizeGuide, setResizeGuide] = useState(null);
  const [hoveredBorder, setHoveredBorder] = useState(null);
  const [activeProcRow, setActiveProcRow] = useState({ type: 'base', rowIndex: 20 });
  const [hoveredProcRow, setHoveredProcRow] = useState(null);
  const borderDragRef = useRef(null);

  const effectiveColWidths = name === 'Procedure' ? (liveColWidths || baseProcColWidths) : form.columnWidths;
  const effectiveRowHeights = name === 'Procedure' ? (liveRowHeights || baseProcRowHeights) : form.rowHeights;

  const extraRowsHeightSum = name === 'Procedure'
    ? procExtraRows.reduce((sum, r) => sum + (liveExtraRowHeights[r.id] ?? r.height ?? 32), 0)
    : 0;
  const hiddenProcRowsHeightSum = name === 'Procedure'
    ? Array.from(procHiddenRows).reduce((sum, rIdx) => sum + (effectiveRowHeights[rIdx] || 0), 0)
    : 0;

  const sheetWidth = effectiveColWidths.reduce(
    (total, width, index) => total + (hiddenColumns.has(index + 1) ? 0 : width),
    0,
  );
  const sheetHeight = Math.max(
    100,
    effectiveRowHeights.reduce((total, height) => total + height, 0) + extraRowsHeightSum - hiddenProcRowsHeightSum,
  );
  const drawing = name === 'Procedure' ? procedureFlowchart : null;
  // The worksheet cell grid defines the form's bounds. Do not let stray
  // off-sheet drawing anchors create an oversized canvas or blank tail.
  const viewWidth = sheetWidth;
  const viewHeight = sheetHeight;
  const fittedZoom = viewportWidth > 0 ? Math.min(1, viewportWidth / viewWidth) : 1;
  const formZoom = name === 'Auditer Plan'
    ? Math.max(fittedZoom * 1.5, 0.6)
    : (name === 'Auditer List' ? Math.max(fittedZoom, 0.75) : fittedZoom);
  const hiddenRows = new Set(form.hiddenRows || []);
  const imagePositions = form.images.map((image, index) => ({
    ...image,
    key: `${image.asset}-${index}`,
    left: form.columnWidths.slice(0, image.col - 1).reduce((total, width) => total + width, 0) + image.x,
    top: form.rowHeights.slice(0, image.row - 1).reduce((total, height) => total + height, 0) + image.y,
  }));

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    const measureAvailableWidth = () => {
      setViewportWidth(viewport.clientWidth);
    };
    const resizeObserver = new ResizeObserver(measureAvailableWidth);
    resizeObserver.observe(viewport);
    window.addEventListener('resize', measureAvailableWidth);
    measureAvailableWidth();
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', measureAvailableWidth);
    };
  }, []);

  useEffect(() => {
    if (viewportRef.current) viewportRef.current.scrollLeft = 0;
  }, [viewportWidth, formZoom]);

  useEffect(() => {
    if (name !== 'Procedure' || dragStateRef.current) return;
    if (values?.__procOverlays !== undefined) {
      try {
        const parsed = typeof values.__procOverlays === 'string'
          ? JSON.parse(values.__procOverlays)
          : values.__procOverlays;
        if (Array.isArray(parsed)) {
          setProcOverlays(parsed);
          return;
        }
      } catch { }
    }
    if (isRevisionSnapshot) {
      setProcOverlays([]);
    }
  }, [name, isRevisionSnapshot, values?.__procOverlays]);

  useEffect(() => {
    if (!canEditProcOverlays && selectedOverlayId) {
      setSelectedOverlayId(null);
    }
  }, [canEditProcOverlays, selectedOverlayId]);

  const measureProcRowTops = () => {
    const surface = surfaceRef.current;
    if (!surface || name !== 'Procedure') return {};
    const surfaceRect = surface.getBoundingClientRect();
    const scale = surfaceRect.width > 0 ? surfaceRect.width / viewWidth : 1;
    const rows = surface.querySelectorAll('tr[data-proc-row]');
    const map = {};
    rows.forEach((tr) => {
      const key = tr.getAttribute('data-proc-row');
      if (!key) return;
      const trRect = tr.getBoundingClientRect();
      map[key] = (trRect.top - surfaceRect.top) / scale;
    });
    return map;
  };

  useLayoutEffect(() => {
    if (name !== 'Procedure') return undefined;
    const update = () => {
      const next = measureProcRowTops();
      setProcRowTops((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(next);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => Math.abs((prev[k] ?? 0) - next[k]) < 0.25)
        ) {
          return prev;
        }
        return next;
      });
    };
    update();
    const tableEl = surfaceRef.current?.querySelector('table');
    if (!tableEl || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(tableEl);
    return () => ro.disconnect();
  }, [name, isRevisionSnapshot, readOnly, viewportWidth, formZoom, values, procExtraRows.length, procHiddenRows.size, approvedDynamicRevisions?.length, Boolean(pendingRevisionRow)]);

  const attachOverlayRowAnchors = (list) => {
    if (name !== 'Procedure') return list;
    const tops = measureProcRowTops();
    const entries = Object.entries(tops).sort((a, b) => a[1] - b[1]);
    if (entries.length === 0) return list;
    return list.map((ov) => {
      let bestKey = entries[0][0];
      let bestTop = entries[0][1];
      for (let i = 0; i < entries.length; i += 1) {
        if (entries[i][1] <= ov.y + 2) {
          bestKey = entries[i][0];
          bestTop = entries[i][1];
        } else {
          break;
        }
      }
      return {
        ...ov,
        anchorRowKey: bestKey,
        anchorOffsetY: Math.round((ov.y - bestTop) * 100) / 100,
      };
    });
  };

  const commitProcOverlays = (nextOrUpdater) => {
    const rawNext = typeof nextOrUpdater === 'function' ? nextOrUpdater(procOverlaysRef.current) : nextOrUpdater;
    const next = attachOverlayRowAnchors(rawNext);
    procOverlaysRef.current = next;
    setProcOverlays(next);
    if (name === 'Procedure') {
      // Do not auto-save unapproved overlays to localStorage; keep in docValues until Approved
      onCellChange('__procOverlays', JSON.stringify(next));
    }
  };

  const getEffectiveZoom = () => {
    const surface = surfaceRef.current;
    if (!surface) return 1;
    const rect = surface.getBoundingClientRect();
    return rect.width > 0 ? rect.width / viewWidth : 1;
  };

  const getSurfacePoint = (clientX, clientY) => {
    const surface = surfaceRef.current;
    if (!surface) return { x: 0, y: 0 };
    const rect = surface.getBoundingClientRect();
    const scale = rect.width > 0 ? rect.width / viewWidth : 1;
    return {
      x: Math.max(0, Math.min(viewWidth, (clientX - rect.left) / scale)),
      y: Math.max(0, Math.min(viewHeight, (clientY - rect.top) / scale)),
    };
  };

  const createDefaultSize = (type) => {
    if (type === 'square' || type === 'diamond' || type === 'circle') return { width: 96, height: 96 };
    if (type === 'arrow-right') return { width: 120, height: 28 };
    if (type === 'arrow-down') return { width: 28, height: 96 };
    if (type === 'line') return { width: 120, height: 20 };
    if (type === 'textbox') return { width: 180, height: 64 };
    return { width: 160, height: 60 };
  };

  useEffect(() => {
    if (name !== 'Procedure' || !procInsertShape?.type) return;
    const { width, height } = createDefaultSize(procInsertShape.type);
    const scrollTop = viewportRef.current?.scrollTop || 0;
    const scale = surfaceRef.current ? (surfaceRef.current.getBoundingClientRect().width / viewWidth) : 1;
    const yPos = Math.max(80, Math.round(scrollTop / (scale || 1)) + 140);
    const xPos = Math.round((viewWidth - width) / 2);
    const newId = `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    commitProcOverlays((prev) => [
      ...prev,
      {
        id: newId,
        type: procInsertShape.type,
        x: xPos,
        y: yPos,
        width,
        height,
        html: procInsertShape.type === 'textbox' ? 'Type text...' : '',
      },
    ]);
    setSelectedOverlayId(newId);
  }, [procInsertShape?.nonce]);

  useEffect(() => {
    const handleWindowMove = (e) => {
      if (dragStateRef.current) {
        const { id, mode, startX, startY, origX, origY, origW, origH } = dragStateRef.current;
        const pt = getSurfacePoint(e.clientX, e.clientY);
        const dx = pt.x - startX;
        const dy = pt.y - startY;
        setProcOverlays((prev) => prev.map((ov) => {
          if (ov.id !== id) return ov;
          if (mode === 'move') {
            const { anchorRowKey, anchorOffsetY, ...rest } = ov;
            return { ...rest, x: Math.max(0, Math.round(origX + dx)), y: Math.max(0, Math.round(origY + dy)) };
          }
          return {
            ...ov,
            width: Math.max(24, Math.round(origW + dx)),
            height: Math.max(20, Math.round(origH + dy)),
          };
        }));
      } else if (drawStartRef.current) {
        const pt = getSurfacePoint(e.clientX, e.clientY);
        const sx = drawStartRef.current.x;
        const sy = drawStartRef.current.y;
        setDrawDraft({
          x: Math.min(sx, pt.x),
          y: Math.min(sy, pt.y),
          width: Math.abs(pt.x - sx),
          height: Math.abs(pt.y - sy),
        });
      }
    };
    const handleWindowUp = () => {
      if (dragStateRef.current) {
        dragStateRef.current = null;
        commitProcOverlays(procOverlaysRef.current);
      }
      if (drawStartRef.current) {
        const draft = drawDraft;
        const startPt = drawStartRef.current;
        drawStartRef.current = null;
        setDrawDraft(null);
        const toolType = procDrawTool || 'textbox';
        const def = createDefaultSize(toolType);
        const hasDrag = draft && draft.width >= 18 && draft.height >= 14;
        const newId = `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        commitProcOverlays((prev) => [
          ...prev,
          {
            id: newId,
            type: toolType,
            x: Math.round(hasDrag ? draft.x : startPt.x),
            y: Math.round(hasDrag ? draft.y : startPt.y),
            width: Math.round(hasDrag ? draft.width : def.width),
            height: Math.round(hasDrag ? draft.height : def.height),
            html: toolType === 'textbox' ? 'Type text...' : '',
          },
        ]);
        setSelectedOverlayId(newId);
        onClearProcDrawTool?.();
      }
    };
    window.addEventListener('mousemove', handleWindowMove);
    window.addEventListener('mouseup', handleWindowUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMove);
      window.removeEventListener('mouseup', handleWindowUp);
    };
  }, [drawDraft, procDrawTool, viewWidth, viewHeight]);

  const insertProcRow = (anchorRowIndex, position = 'below') => {
    if (name !== 'Procedure' || readOnly) return;
    const templateRow = sheet.cells[anchorRowIndex] || [];
    const clonedCells = [];
    templateRow.forEach((cell, colIdx) => {
      if (sheet.covered.has(`${anchorRowIndex + 1}:${colIdx + 1}`)) return;
      const addr = cell?.address || `${String.fromCharCode(65 + colIdx)}${anchorRowIndex + 1}`;
      const merge = sheet.merges.get(addr);
      clonedCells.push({
        colSpan: merge?.columns || 1,
        style: cell?.style || {},
        value: '',
      });
    });
    if (clonedCells.length === 0) {
      clonedCells.push({ colSpan: effectiveColWidths.length, style: {}, value: '' });
    }
    const newRow = {
      id: `prow_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      anchorRowIndex,
      position,
      height: Math.max(28, effectiveRowHeights[anchorRowIndex] || 32),
      cells: clonedCells,
    };
    const next = [...procExtraRows, newRow];
    onCellChange('__procExtraRows', JSON.stringify(next));
    setActiveProcRow({ type: 'extra', id: newRow.id });
  };

  const deleteProcRow = (target) => {
    if (name !== 'Procedure' || readOnly || !target) return;
    if (target.type === 'extra') {
      const next = procExtraRows.filter((r) => r.id !== target.id);
      onCellChange('__procExtraRows', JSON.stringify(next));
      setActiveProcRow({ type: 'base', rowIndex: 20 });
    } else if (target.type === 'base') {
      const idx = target.rowIndex;
      if (idx < 10 || idx >= 100) return;
      const nextSet = new Set(procHiddenRows);
      nextSet.add(idx);
      onCellChange('__procHiddenRows', JSON.stringify(Array.from(nextSet)));
    }
  };

  useEffect(() => {
    if (name !== 'Procedure' || !procRowAction?.nonce || readOnly) return;
    if (procRowAction.type === 'insert-above' || procRowAction.type === 'insert-below') {
      const pos = procRowAction.type === 'insert-above' ? 'above' : 'below';
      let anchor = 20;
      if (activeProcRow?.type === 'base') {
        anchor = activeProcRow.rowIndex;
      } else if (activeProcRow?.type === 'extra') {
        const found = procExtraRows.find((r) => r.id === activeProcRow.id);
        if (found) anchor = found.anchorRowIndex;
      }
      insertProcRow(anchor, pos);
    } else if (procRowAction.type === 'delete') {
      deleteProcRow(activeProcRow);
    }
  }, [procRowAction?.nonce]);

  useEffect(() => {
    if (name !== 'Procedure') return undefined;
    const handleBorderMove = (e) => {
      const drag = borderDragRef.current;
      if (!drag) return;
      const zoomScale = getEffectiveZoom();
      if (drag.type === 'col') {
        const delta = (e.clientX - drag.startClient) / zoomScale;
        const nextWidth = Math.max(24, Math.round(drag.initialSize + delta));
        const nextWidths = drag.baseWidths.map((w, idx) => (idx === drag.colIndex ? nextWidth : w));
        setLiveColWidths(nextWidths);
        const guideX = nextWidths.slice(0, drag.colIndex + 1).reduce((acc, w, idx) => acc + (hiddenColumns.has(idx + 1) ? 0 : w), 0);
        setResizeGuide({ type: 'col', offsetPx: guideX });
      } else if (drag.type === 'row') {
        const delta = (e.clientY - drag.startClient) / zoomScale;
        const nextHeight = Math.max(20, Math.round(drag.initialSize + delta));
        if (drag.extraRowId) {
          setLiveExtraRowHeights((prev) => ({ ...prev, [drag.extraRowId]: nextHeight }));
        } else {
          const nextHeights = drag.baseHeights.map((h, idx) => (idx === drag.rowIndex ? nextHeight : h));
          setLiveRowHeights(nextHeights);
        }
        const rect = surfaceRef.current?.getBoundingClientRect();
        if (rect) {
          setResizeGuide({ type: 'row', offsetPx: (e.clientY - rect.top) / zoomScale });
        }
      }
    };
    const handleBorderUp = () => {
      const drag = borderDragRef.current;
      if (!drag) return;
      borderDragRef.current = null;
      setResizeGuide(null);
      if (drag.type === 'col') {
        setLiveColWidths((current) => {
          if (current) onCellChange('__procColWidths', JSON.stringify(current));
          return null;
        });
      } else if (drag.type === 'row') {
        if (drag.extraRowId) {
          setLiveExtraRowHeights((current) => {
            const finalH = current[drag.extraRowId];
            if (finalH) {
              const nextRows = drag.baseExtraRows.map((r) => (r.id === drag.extraRowId ? { ...r, height: finalH } : r));
              onCellChange('__procExtraRows', JSON.stringify(nextRows));
            }
            const copy = { ...current };
            delete copy[drag.extraRowId];
            return copy;
          });
        } else {
          setLiveRowHeights((current) => {
            if (current) onCellChange('__procRowHeights', JSON.stringify(current));
            return null;
          });
        }
      }
    };
    window.addEventListener('mousemove', handleBorderMove);
    window.addEventListener('mouseup', handleBorderUp);
    return () => {
      window.removeEventListener('mousemove', handleBorderMove);
      window.removeEventListener('mouseup', handleBorderUp);
    };
  }, [name]);

  const getProcBorderHit = (e, colSpanEndIdx, rowIndex, extraRowId = null, rowH = 24) => {
    if (name !== 'Procedure' || readOnly || procDrawTool || borderDragRef.current) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    const surfaceRect = surfaceRef.current?.getBoundingClientRect();
    const scale = getEffectiveZoom() || 1;
    const nearRight = rect.right - e.clientX <= 7 && e.clientX <= rect.right + 3;
    const nearBottom = rect.bottom - e.clientY <= 7 && e.clientY <= rect.bottom + 3;
    if (nearRight && colSpanEndIdx >= 0 && surfaceRect) {
      return {
        type: 'col',
        colIndex: colSpanEndIdx,
        initialSize: effectiveColWidths[colSpanEndIdx] || 60,
        left: (rect.right - surfaceRect.left) / scale - 7,
        top: (rect.top - surfaceRect.top) / scale,
        width: 8,
        height: rect.height / scale,
      };
    }
    if (nearBottom && surfaceRect) {
      return {
        type: 'row',
        rowIndex,
        extraRowId,
        initialSize: extraRowId ? rowH : (effectiveRowHeights[rowIndex] || 24),
        left: (rect.left - surfaceRect.left) / scale,
        top: (rect.bottom - surfaceRect.top) / scale - 7,
        width: rect.width / scale,
        height: 8,
      };
    }
    return null;
  };

  const renderProcExtraRow = (extraRow) => {
    const rowH = liveExtraRowHeights[extraRow.id] ?? extraRow.height ?? 32;
    let colCursor = 0;
    return (
      <tr
        key={extraRow.id}
        data-proc-row={`extra-${extraRow.id}`}
        style={{ height: rowH, minHeight: rowH }}
        className="group/procrow"
      >
        {extraRow.cells.map((c, cIdx) => {
          const span = c.colSpan || 1;
          const colEndIdx = colCursor + span - 1;
          colCursor += span;
          const st = c.style || {};
          const cellStyle = {
            position: 'relative',
            borderTop: cssBorder(st.borderTop) || '1px solid #000',
            borderRight: cssBorder(st.borderRight) || '1px solid #000',
            borderBottom: cssBorder(st.borderBottom) || '1px solid #000',
            borderLeft: cssBorder(st.borderLeft) || '1px solid #000',
            backgroundColor: st.fill || 'transparent',
            verticalAlign: st.vertical || 'middle',
            padding: 0,
          };
          const textStyle = {
            fontFamily: st.fontName || 'Calibri',
            fontSize: `${st.fontSize || 11}pt`,
            fontWeight: st.bold ? 'bold' : 'normal',
            fontStyle: st.italic ? 'italic' : 'normal',
            color: st.color || '#000',
            textAlign: st.horizontal || 'left',
            padding: '2px 4px',
          };
          return (
            <td
              key={`${extraRow.id}-${cIdx}`}
              colSpan={span}
              style={cellStyle}
              onMouseMove={(e) => {
                const hit = getProcBorderHit(e, colEndIdx, null, extraRow.id, rowH);
                setHoveredBorder(hit);
              }}
              onMouseDown={(e) => {
                const hit = getProcBorderHit(e, colEndIdx, null, extraRow.id, rowH);
                if (!hit) return;
                e.preventDefault();
                e.stopPropagation();
                setHoveredBorder(null);
                borderDragRef.current = {
                  ...hit,
                  startClient: hit.type === 'col' ? e.clientX : e.clientY,
                  baseWidths: [...effectiveColWidths],
                  baseHeights: [...effectiveRowHeights],
                  baseExtraRows: procExtraRows,
                };
              }}
            >
              <ProcedureRichTextCell
                aria-label={`Procedure extra row cell ${cIdx + 1}`}
                value={c.value}
                readOnly={readOnly}
                onFocusCell={() => setActiveProcRow({ type: 'extra', id: extraRow.id })}
                onChange={(html) => {
                  const next = procExtraRows.map((r) =>
                    r.id === extraRow.id
                      ? { ...r, cells: r.cells.map((cellItem, i) => (i === cIdx ? { ...cellItem, value: html } : cellItem)) }
                      : r
                  );
                  onCellChange('__procExtraRows', JSON.stringify(next));
                }}
                style={textStyle}
              />
            </td>
          );
        })}
      </tr>
    );
  };

  return (
    <div
      ref={viewportRef}
      className={`flex min-h-0 w-full min-w-0 flex-1 overflow-x-auto overflow-y-auto rounded-xl border border-slate-300 bg-white justify-start`}
      aria-label={`${name} Excel form`}
    >
      <div
        ref={surfaceRef}
        onMouseLeave={() => {
          if (name === 'Procedure' && !borderDragRef.current) setHoveredBorder(null);
        }}
        onMouseDown={(e) => {
          if (name === 'Procedure' && procDrawTool) {
            e.preventDefault();
            const pt = getSurfacePoint(e.clientX, e.clientY);
            drawStartRef.current = pt;
            setDrawDraft({ x: pt.x, y: pt.y, width: 0, height: 0 });
          } else if (e.target === surfaceRef.current) {
            setSelectedOverlayId(null);
          }
        }}
        className="relative shrink-0 form-zoom-surface"
        style={{
          width: viewWidth,
          height: name === 'Auditer List' ? 'auto' : viewHeight,
          zoom: `calc(${formZoom} * var(--form-zoom, 1))`,
          cursor: name === 'Procedure' && procDrawTool ? 'crosshair' : undefined,
        }}
      >
        <table
          className={`process-audit-excel-table ${name === 'Auditer List' ? 'auditor-list-table' : ''} ${name === 'Procedure' ? 'procedure-word-sheet' : ''}`}
          role="table"
          aria-label={`${name} source worksheet`}
          style={{
            width: sheetWidth,
            height: name === 'Auditer List' || name === 'Procedure' ? 'auto' : sheetHeight,
            tableLayout: 'fixed',
            borderCollapse: 'collapse',
            pointerEvents: name === 'Procedure' && procDrawTool ? 'none' : undefined,
          }}
        >
          <colgroup>
            {effectiveColWidths.map((width, index) => (
              <col key={index} style={{ width: `${width}px`, minWidth: `${width}px`, display: hiddenColumns.has(index + 1) ? 'none' : undefined }} />
            ))}
          </colgroup>
          <tbody>
            {sheet.cells.map((rowCells, rowIndex) => name === 'Auditer List' && [1, 36, 37, 38, 50, 51].includes(rowIndex + 1) ? auditorLayoutRow(rowIndex + 1) : (
              <React.Fragment key={rowIndex}>
                {name === 'Auditer List' && rowIndex === 15 && extraSection('active')}
                {name === 'Auditer List' && rowIndex === 34 && extraSection('left')}
                {name === 'Procedure' && procExtraRows.filter((r) => r.anchorRowIndex === rowIndex && r.position === 'above').map(renderProcExtraRow)}
                <tr
                  key={rowIndex}
                  data-proc-row={name === 'Procedure' ? `base-${rowIndex}` : undefined}
                  onMouseEnter={() => { if (name === 'Procedure' && !readOnly) setHoveredProcRow(rowIndex); }}
                  onMouseLeave={() => { if (name === 'Procedure' && hoveredProcRow === rowIndex) setHoveredProcRow(null); }}
                  style={{
                    height:
                      name === 'Auditer Plan' && rowIndex === (form?.isWeeklyPlanSheet ? 57 : 56)
                        ? Math.max(effectiveRowHeights[rowIndex] || 0, 110)
                        : effectiveRowHeights[rowIndex],
                    display:
                      hiddenRows.has(rowIndex + 1) ||
                        (name === 'Procedure' && procHiddenRows.has(rowIndex)) ||
                        (name === 'Auditer List' &&
                          ((extraRows.removedActiveRows || []).includes(rowIndex) ||
                            (extraRows.removedLeftRows || []).includes(rowIndex) ||
                            (((rowIndex >= 7 && rowIndex <= 14) || (rowIndex >= 16 && rowIndex <= 33)) &&
                              !Array.from({ length: 19 }, (_, colIdx) => {
                                const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                                return String(values[colAddr] ?? rowCells[colIdx]?.value ?? '').trim();
                              }).some(Boolean))))
                        ? 'none'
                        : undefined,
                  }}
                >
                  {rowCells.map((cell, columnIndex) => {
                    if (sheet.covered.has(`${rowIndex + 1}:${columnIndex + 1}`)) return null;
                    const currentCell = cell || {
                      address: `${String.fromCharCode(65 + columnIndex)}${rowIndex + 1}`,
                      value: '',
                      cellType: 'text',
                      style: {},
                    };
                    const { address, style } = currentCell;
                    const merge = sheet.merges.get(address);
                    if (name === 'Auditer List' && columnIndex === 19) {
                      if (address === 'T6') {
                        return (
                          <td
                            key={address}
                            rowSpan={2}
                            colSpan={1}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: '14pt',
                              fontWeight: 'bold',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                            }}
                          >
                            Actions
                          </td>
                        );
                      }
                      const isActiveAuditorRow = rowIndex >= 7 && rowIndex <= 14;
                      const isLeftAuditorRow = rowIndex >= 16 && rowIndex <= 33;
                      if (!isActiveAuditorRow && !isLeftAuditorRow) {
                        return (
                          <td
                            key={address}
                            rowSpan={merge?.rows || 1}
                            colSpan={merge?.columns || 1}
                            style={{ border: 'none', padding: 0 }}
                          />
                        );
                      }
                      const rowData = Array.from({ length: 19 }, (_, colIdx) => {
                        const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                        return String(values[colAddr] ?? rowCells[colIdx]?.value ?? '');
                      });
                      const hasRowData = rowData.some((v) => v.trim() !== '');
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{
                            border: '1px solid #000',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            padding: '2px 4px',
                          }}
                        >
                          {isActiveAuditorRow && !readOnly && hasRowData ? (
                            <button
                              type="button"
                              className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                              onClick={() => {
                                const prevRemoved = Array.isArray(extraRows.removedActiveRows) ? extraRows.removedActiveRows : [];
                                saveExtraRows({
                                  ...extraRows,
                                  left: [...extraRows.left, rowData],
                                  removedActiveRows: prevRemoved.includes(rowIndex) ? prevRemoved : [...prevRemoved, rowIndex],
                                });
                                for (let colIdx = 0; colIdx < 19; colIdx += 1) {
                                  const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                                  onCellChange(colAddr, '');
                                }
                              }}
                            >
                              Remove
                            </button>
                          ) : isLeftAuditorRow && !readOnly && hasRowData ? (
                            <button
                              type="button"
                              className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                              onClick={() => {
                                const prevRemovedLeft = Array.isArray(extraRows.removedLeftRows) ? extraRows.removedLeftRows : [];
                                saveExtraRows({
                                  ...extraRows,
                                  active: [...extraRows.active, rowData],
                                  removedLeftRows: prevRemovedLeft.includes(rowIndex) ? prevRemovedLeft : [...prevRemovedLeft, rowIndex],
                                });
                                for (let colIdx = 0; colIdx < 19; colIdx += 1) {
                                  const colAddr = `${String.fromCharCode(65 + colIdx)}${rowIndex + 1}`;
                                  onCellChange(colAddr, '');
                                }
                              }}
                            >
                              Revert
                            </button>
                          ) : null}
                        </td>
                      );
                    }
                    const isSuppressedProcedureLink = name === 'Procedure' && ['J29', 'J59'].includes(address);
                    const isProcedureApprovedByHeader = name === 'Procedure' && address === 'G7';
                    const value = isSuppressedProcedureLink ? '' : values[address] ?? currentCell.value;
                    const horizontal = style.horizontal && style.horizontal !== 'general'
                      ? style.horizontal
                      : currentCell.cellType === 'number' ? 'right' : 'left';
                    let overflowWidth = form.columnWidths[columnIndex];
                    const expandsLeft = horizontal === 'right';
                    const canOverflow = name !== 'Auditer List' && !merge?.columns && !style.wrap && horizontal === 'left' && !String(value).includes('\n');
                    const canOverflowLeft = name !== 'Auditer List' && !merge?.columns && !style.wrap && horizontal === 'right' && !String(value).includes('\n');
                    if (canOverflow || canOverflowLeft) {
                      const step = expandsLeft ? -1 : 1;
                      for (let nextColumn = columnIndex + step;
                        nextColumn >= 0 && nextColumn < rowCells.length;
                        nextColumn += step) {
                        const nextCell = rowCells[nextColumn];
                        const nextValue = nextCell && (values[nextCell.address] ?? nextCell.value);
                        if (String(nextValue ?? '').length > 0) break;
                        overflowWidth += form.columnWidths[nextColumn];
                      }
                      overflowWidth = Math.min(
                        overflowWidth,
                        Math.max(form.columnWidths[columnIndex], getNaturalTextWidth(value, style.fontSize, style.bold) + 8)
                      );
                    }
                    const isOverflowing = overflowWidth > form.columnWidths[columnIndex];
                    const effectiveFontColor = (style.fontColor === '#FFFFFF' && (!style.fill || style.fill === '#FFFFFF'))
                      ? '#000000'
                      : (style.fontColor || '#000000');
                    const cellStyle = {
                      position: 'relative',
                      backgroundColor: style.fill || 'transparent',
                      color: effectiveFontColor,
                      fontFamily: style.fontName || 'Calibri',
                      fontSize: `${name === 'Auditer List' ? Math.max(style.fontSize || 11, 14) : style.fontSize || 11}pt`,
                      fontWeight: style.bold ? 'bold' : 'normal',
                      fontStyle: style.italic ? 'italic' : 'normal',
                      textAlign: horizontal,
                      verticalAlign: style.vertical || (name === 'Auditer List' ? 'middle' : 'bottom'),
                      whiteSpace: name === 'Auditer List' || style.wrap ? 'pre-wrap' : 'pre',
                      padding: 0,
                      overflow: isOverflowing ? 'visible' : 'hidden',
                      ...Object.fromEntries(
                        ['Left', 'Right', 'Top', 'Bottom']
                          .filter((edge) => style[`border${edge}`])
                          .map((edge) => [`border${edge}`, cssBorder(style[`border${edge}`])])
                      ),
                    };
                    const textStyle = {
                      fontFamily: cellStyle.fontFamily,
                      fontSize: cellStyle.fontSize,
                      fontWeight: cellStyle.fontWeight,
                      fontStyle: cellStyle.fontStyle,
                      color: cellStyle.color,
                      textAlign: cellStyle.textAlign,
                      textDecoration: style.strike ? 'line-through' : style.underline ? 'underline' : undefined,
                      paddingLeft: style.indent ? `${style.indent * 3}px` : '3px',
                      paddingRight: '3px',
                      paddingTop: '1px',
                      paddingBottom: '1px',
                      whiteSpace: style.wrap ? 'pre-wrap' : 'pre',
                      overflowWrap: style.wrap ? 'anywhere' : 'normal',
                      ...(isOverflowing ? {
                        zIndex: 1,
                        width: `${overflowWidth}px`,
                        ...(expandsLeft ? { left: 'auto', right: 0 } : {}),
                      } : {}),
                    };

                    const isWeeklyLayout = Boolean(form?.isWeeklyPlanSheet);
                    const isMonthlyCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^[G-N]([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^[G-R]([4-9]|[1-4][0-9])$/.test(address));
                    const isInSheetLegendPlan =
                      name === 'Auditer Plan' && address === (isWeeklyLayout ? 'C51' : 'C50');
                    const isInSheetLegendActual =
                      name === 'Auditer Plan' && address === (isWeeklyLayout ? 'C52' : 'C51');
                    const isInSheetLegendDelay =
                      name === 'Auditer Plan' && address === (isWeeklyLayout ? 'C53' : 'C52');

                    if (isMonthlyCell) {
                      const planVsActualAddr = `F${rowIndex + 1}`;
                      const rowSectionLabel = String(
                        values[planVsActualAddr] ?? rowCells[5]?.value ?? ''
                      )
                        .trim()
                        .toLowerCase();
                      const isPlanRow = rowSectionLabel === 'plan' || (!rowSectionLabel && (isWeeklyLayout ? rowIndex % 2 === 0 : rowIndex % 2 === 1));
                      const isActualRow = rowSectionLabel === 'actual' || (!rowSectionLabel && (isWeeklyLayout ? rowIndex % 2 === 1 : rowIndex % 2 === 0));
                      const cellDateValue = values[`${address}__date`] || '';
                      const formatShortDate = (iso) => {
                        if (!iso) return '';
                        const d = new Date(`${iso}T00:00:00`);
                        if (Number.isNaN(d.getTime())) return iso;
                        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                      };
                      const colLetter = address.replace(/\d+$/, '');
                      // Auto-match Actual row from submitted Process Audit Check Sheets
                      // (matching Auditor Name + Control Plan + Manufacturing Process / Models)
                      let effectiveStarValue = value;
                      let effectiveDateValue = cellDateValue;
                      let isAutoDelayed = false;
                      if (isActualRow && planActuals.length > 0) {
                        const normStr = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
                        const stripCpSuffix = (v, cp) => {
                          const s = normStr(v);
                          if (!cp) return s;
                          const suffix = ` (${normStr(cp)})`;
                          return s.endsWith(suffix) ? s.slice(0, -suffix.length).trim() : s;
                        };
                        const getBaseCellVal = (addr) => {
                          const found = Array.isArray(form?.cells) ? form.cells.find((c) => c?.[0] === addr) : null;
                          return found ? found[1] : '';
                        };
                        const planRowNum = rowIndex; // Plan row is directly above Actual row (1-indexed = rowIndex)
                        const rowMfgModel = normStr(values[`B${planRowNum}`] ?? getBaseCellVal(`B${planRowNum}`));
                        const rowCp = normStr(values[`C${planRowNum}`] ?? getBaseCellVal(`C${planRowNum}`));
                        const rowAuditor = normStr(values[`E${planRowNum}`] ?? getBaseCellVal(`E${planRowNum}`));
                        const matched = planActuals.find((act) => {
                          const actCp = normStr(act.controlPlan);
                          const actModel = stripCpSuffix(act.manufacturingProcessModel, actCp);
                          const actAuditor = normStr(act.auditorName);
                          if (!actModel || !actCp || !actAuditor) return false;
                          const modelMatch = rowMfgModel && (actModel === rowMfgModel || actModel.includes(rowMfgModel) || rowMfgModel.includes(actModel));
                          const cpMatch = rowCp && (actCp === rowCp || actCp.includes(rowCp) || rowCp.includes(actCp));
                          const audMatch = rowAuditor && (actAuditor === rowAuditor || actAuditor.includes(rowAuditor) || rowAuditor.includes(actAuditor));
                          return modelMatch && cpMatch && audMatch;
                        });
                        if (matched && matched.submittedAt) {
                          const subDate = new Date(matched.submittedAt);
                          if (!Number.isNaN(subDate.getTime())) {
                            const subMonthIdx = subDate.getMonth();
                            const monthCols = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'];
                            const colMonthIdx = monthCols.indexOf(colLetter);
                            if (!isWeeklyLayout && colMonthIdx === subMonthIdx) {
                              const plannedHere = String(values[`${colLetter}${planRowNum}`] || '').trim() === 'yellow';
                              effectiveStarValue = plannedHere ? 'green' : 'blue';
                              effectiveDateValue = subDate.toISOString().slice(0, 10);
                            } else if (isWeeklyLayout) {
                              const weekOfMonth = Math.min(3, Math.floor((subDate.getDate() - 1) / 7));
                              const weekCols = ['G', 'I', 'K', 'M'];
                              if (colLetter === weekCols[weekOfMonth]) {
                                const plannedHere = String(values[`${colLetter}${planRowNum}`] || '').trim() === 'yellow';
                                effectiveStarValue = plannedHere ? 'green' : 'blue';
                                effectiveDateValue = subDate.toISOString().slice(0, 10);
                              }
                            }
                          }
                        }
                      }
                      if (isActualRow && effectiveStarValue !== 'green' && effectiveStarValue !== 'blue') {
                        const planRowNum = rowIndex;
                        const plannedHere = String(values[`${colLetter}${planRowNum}`] || '').trim() === 'yellow';
                        const plannedDateStr = String(values[`${colLetter}${planRowNum}__date`] || '').trim();
                        const nowLocal = new Date();
                        const todayIso = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
                        if (plannedHere && plannedDateStr && plannedDateStr < todayIso) {
                          effectiveStarValue = 'blue';
                          isAutoDelayed = true;
                        }
                      }
                      const getWeekLabel = (col) => {
                        if (['G', 'H'].includes(col)) return 'Week-1';
                        if (['I', 'J'].includes(col)) return 'Week-2';
                        if (['K', 'L'].includes(col)) return 'Week-3';
                        if (['M', 'N'].includes(col)) return 'Week-4';
                        return 'Week';
                      };

                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, backgroundColor: '#ffffff' }}
                        >
                          <button
                            type="button"
                            disabled={readOnly || isActualRow}
                            aria-label={`${name} ${address}`}
                            title={isActualRow ? 'Actual is auto-fetched from submitted Process Audit Check Sheet' : undefined}
                            onClick={() => {
                              if (isActualRow) return;
                              if (isWeeklyLayout && isPlanRow && isWeeklyDatePickerEnabled) {
                                setWeekDatePicker({
                                  isOpen: true,
                                  address,
                                  weekLabel: getWeekLabel(colLetter),
                                  date: cellDateValue || '',
                                });
                                return;
                              }
                              if (!isWeeklyLayout && isPlanRow && onOpenMonthlyPlanFromStar) {
                                if (value === 'yellow') {
                                  setRemoveStarConfirm({ isOpen: true, address });
                                } else {
                                  onCellChange(address, 'yellow');
                                }
                                return;
                              }
                              let nextState = '';
                              if (isPlanRow) {
                                nextState = value === 'yellow' ? '' : 'yellow';
                              } else {
                                nextState =
                                  value === 'yellow' ? 'green' :
                                    value === 'green' ? 'blue' :
                                      value === 'blue' ? '' : 'yellow';
                              }
                              onCellChange(address, nextState);
                            }}
                            className={`process-audit-star-cell flex-col gap-0.5 ${isActualRow ? 'cursor-default' : ''}`}
                            style={textStyle}
                          >
                            {['yellow', 'green', 'blue'].includes(effectiveStarValue) && (
                              <span
                                onClick={(e) => {
                                  if (!isWeeklyLayout && isPlanRow && effectiveStarValue === 'yellow' && onOpenMonthlyPlanFromStar) {
                                    e.stopPropagation();
                                    const monthIdx = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'].indexOf(colLetter);
                                    if (monthIdx >= 0) {
                                      onOpenMonthlyPlanFromStar(monthIdx, address);
                                    }
                                  }
                                }}
                                title={
                                  !isWeeklyLayout && isPlanRow && effectiveStarValue === 'yellow' && onOpenMonthlyPlanFromStar
                                    ? 'Click star to open Monthly Sheet'
                                    : isAutoDelayed
                                      ? `Delayed (Planned date ${values[`${colLetter}${rowIndex}__date`] || ''} passed)`
                                      : isActualRow
                                        ? `Submitted on ${effectiveDateValue || ''}`
                                        : undefined
                                }
                                className="inline-flex items-center justify-center"
                              >
                                <StarIcon color={effectiveStarValue} size={32} />
                              </span>
                            )}
                            {(isWeeklyLayout || isActualRow) && effectiveDateValue && (
                              <span className="text-[10px] font-bold text-slate-700 leading-none">
                                {formatShortDate(effectiveDateValue)}
                              </span>
                            )}
                          </button>
                        </td>
                      );
                    }

                    if (isInSheetLegendPlan && !value) {
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={cellStyle}
                        >
                          <div
                            className="process-audit-star-cell pointer-events-none"
                            style={textStyle}
                          >
                            <StarIcon color="yellow" size={48} />
                          </div>
                        </td>
                      );
                    }

                    if (isInSheetLegendActual && !value) {
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={cellStyle}
                        >
                          <div
                            className="process-audit-star-cell pointer-events-none"
                            style={textStyle}
                          >
                            <StarIcon color="green" size={48} />
                          </div>
                        </td>
                      );
                    }

                    if (isInSheetLegendDelay && !value) {
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={cellStyle}
                        >
                          <div
                            className="process-audit-star-cell pointer-events-none"
                            style={textStyle}
                          >
                            <StarIcon color="blue" size={48} />
                          </div>
                        </td>
                      );
                    }

                    if (name === 'Procedure' && ['D9', 'E9', 'G9'].includes(address) && isRevisionSnapshot) {
                      const d9Approved = isStepApproved(values.D9);
                      const e9Approved = isStepApproved(values.E9);
                      const stepActive =
                        address === 'D9'
                          ? !isStepStamped(value)
                          : address === 'E9'
                            ? d9Approved && !isStepStamped(value)
                            : d9Approved && e9Approved && !isStepStamped(value);
                      const rendered = renderApprovalCell({
                        address,
                        rawValue: value,
                        rowSpan: merge?.rows || 1,
                        colSpan: merge?.columns || 1,
                        style: cellStyle,
                        stepActive,
                      });
                      if (rendered) return rendered;
                    }

                    const planCheckedAddr = isWeeklyLayout ? 'F58' : 'F57';
                    const planApprovedAddr = isWeeklyLayout ? 'L58' : 'P57';
                    const planPreparedAddr = isWeeklyLayout ? 'A58' : 'A57';

                    if (name === 'Auditer Plan' && [planCheckedAddr, planApprovedAddr].includes(address)) {
                      const rawPlanSig = String(value ?? '');
                      const hasStamp = isStepStamped(rawPlanSig);
                      const rolePrefix = address === planCheckedAddr ? 'Checked By:' : 'Approved By:';
                      const checkedApproved = isStepApproved(values[planCheckedAddr]);
                      const stepActive =
                        address === planCheckedAddr ? !hasStamp : checkedApproved && !hasStamp;

                      if (hasStamp || canApprovePendingRevision) {
                        const rendered = renderApprovalCell({
                          address,
                          rawValue: rawPlanSig,
                          rowSpan: merge?.rows || 1,
                          colSpan: merge?.columns || 1,
                          style: cellStyle,
                          prefixLabel: hasStamp ? '' : rolePrefix,
                          stepActive,
                        });
                        if (rendered) return rendered;
                      }
                    }

                    const cellDisplayValue =
                      name === 'Procedure' && address === 'A1' &&
                        (String(value ?? '').trim() === 'Standard Operating Procedure (PRC-WH-QA-009)' || String(value ?? '').trim() === 'CONFIDENTIAL')
                        ? ''
                        : name === 'Procedure' && ['D9', 'E9', 'G9'].includes(address)
                          ? isStepStamped(value)
                            ? value
                            : ''
                          : name === 'Auditer Plan' && [planCheckedAddr, planApprovedAddr].includes(address)
                            ? isStepStamped(value)
                              ? value
                              : address === planCheckedAddr
                                ? 'Checked By:'
                                : 'Approved By:'
                            : value;

                    const isSignatureLockedCell =
                      (name === 'Procedure' && ['D9', 'E9', 'G9'].includes(address)) ||
                      (name === 'Auditer Plan' && [planPreparedAddr, planCheckedAddr, planApprovedAddr].includes(address));

                    const isCreatePlanMode = name === 'Auditer Plan' && editMode === 'create-plan';
                    const isRemarksDataCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^O([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^S([4-9]|[1-4][0-9])$/.test(address));

                    const isControlPlanDataCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^C([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^C([4-9]|[1-4][0-9])$/.test(address));

                    const isAuditorHourDataCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^D([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^D([4-9]|[1-4][0-9])$/.test(address));

                    const isAuditorsNameDataCell =
                      name === 'Auditer Plan' &&
                      (isWeeklyLayout
                        ? /^E([5-9]|[1-4][0-9]|50)$/.test(address)
                        : /^E([4-9]|[1-4][0-9])$/.test(address));

                    const isCreatePlanEditableCell =
                      isControlPlanDataCell ||
                      isAuditorHourDataCell ||
                      isAuditorsNameDataCell ||
                      isRemarksDataCell ||
                      isMonthlyCell;

                    const isAuditerListUserLockedCell =
                      name === 'Auditer List' &&
                      editMode === 'user' &&
                      !((rowIndex >= 7 && rowIndex <= 14) || (rowIndex >= 16 && rowIndex <= 33));

                    const effectiveCellReadOnly =
                      readOnly ||
                      isAuditerListUserLockedCell ||
                      (isCreatePlanMode && !isCreatePlanEditableCell);

                    if (isControlPlanDataCell) {
                      let attachedSheet = null;
                      const rawLink = values[`${address}__cpLink`];
                      if (rawLink) {
                        try {
                          attachedSheet = typeof rawLink === 'string' ? JSON.parse(rawLink) : rawLink;
                        } catch {
                          attachedSheet = null;
                        }
                      }
                      const displayLabel = attachedSheet
                        ? attachedSheet.title || attachedSheet.partName || value || 'Control Plan Sheet'
                        : String(value ?? '').trim();

                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, verticalAlign: 'middle', padding: '4px 6px', whiteSpace: 'normal', overflow: 'hidden' }}
                        >
                          <div className="flex items-center justify-between gap-2 w-full h-full min-h-[40px]">
                            {attachedSheet ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setCpViewerDoc(attachedSheet)}
                                  className="text-left text-[15px] font-bold text-blue-600 hover:text-blue-800 underline underline-offset-2 whitespace-normal break-words leading-snug cursor-pointer flex-1 min-w-0"
                                  title={`Open ${displayLabel}${attachedSheet.line ? ` (${attachedSheet.line})` : ''}`}
                                >
                                  {displayLabel}
                                  {attachedSheet.line ? ` (${attachedSheet.line})` : ''}
                                </button>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={() => setCpRemoveConfirm({ isOpen: true, address })}
                                    className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer transition"
                                    title="Remove attached Control Plan sheet"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <span
                                  className="text-[15px] font-medium text-slate-500 whitespace-normal break-words leading-snug flex-1 min-w-0 text-left"
                                  title="Select Plan"
                                >
                                  Select Plan
                                </span>
                                {!readOnly && (
                                  <button
                                    type="button"
                                    onClick={(e) => setCpPicker({ isOpen: true, address, selectedModelId: '', anchorEl: e.currentTarget.closest('td') })}
                                    className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 px-3 py-2 text-sm font-bold text-slate-700 cursor-pointer shadow-2xs transition"
                                    title="Select Control Plan from PE-Documents"
                                  >
                                    <ChevronDown className="w-5 h-5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      );
                    }

                    if (isAuditorHourDataCell) {
                      const { auditorNum, timeStr } = parseAuditorHourValue(value);
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, verticalAlign: 'middle', padding: '4px 6px', whiteSpace: 'normal', overflow: 'hidden' }}
                        >
                          <div className="flex flex-row items-stretch gap-2 w-full">
                            <select
                              aria-label={`${name} ${address} Auditor`}
                              disabled={readOnly}
                              value={auditorNum ? String(auditorNum) : ''}
                              onChange={(e) => {
                                const nextNum = e.target.value;
                                onCellChange(address, formatAuditorHourValue(nextNum, timeStr));
                              }}
                              className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-[15px] font-bold text-slate-800 focus:border-blue-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 cursor-pointer shadow-2xs"
                            >
                              <option value="">Auditor (1-10)</option>
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                                <option key={num} value={String(num)}>
                                  {num} Person
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                setDurationWatch({
                                  isOpen: true,
                                  address,
                                  initialValue: timeStr || '01:00',
                                })
                              }
                              className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 px-2.5 py-2.5 text-[15px] font-bold text-blue-700 disabled:opacity-60 cursor-pointer shadow-2xs transition"
                              title="Select Hour Required"
                            >
                              <Clock className="w-4 h-4 shrink-0" />
                              <span className="whitespace-nowrap">{timeStr ? `${timeStr} hrs` : 'Set Time'}</span>
                            </button>
                          </div>
                        </td>
                      );
                    }

                    if (isAuditorsNameDataCell) {
                      const selectedList = parseSelectedAuditors(value);
                      const isThisOpen = auditorPicker.isOpen && auditorPicker.address === address;
                      return (
                        <td
                          key={address}
                          rowSpan={merge?.rows || 1}
                          colSpan={merge?.columns || 1}
                          style={{ ...cellStyle, verticalAlign: 'middle', padding: '4px 6px', whiteSpace: 'normal', overflow: 'hidden' }}
                        >
                          <div className="flex flex-col gap-1 w-full h-full min-h-[40px] justify-center">
                            {!readOnly ? (
                              <div className="flex items-center gap-1 w-full">
                                <input
                                  type="text"
                                  value={isThisOpen ? auditorPicker.search : selectedList.join(', ')}
                                  placeholder={selectedList.length > 0 ? selectedList.join(', ') : 'Search & select auditors...'}
                                  onFocus={(e) => {
                                    const anchorEl = e.currentTarget?.closest('td') || null;
                                    setAuditorPicker({
                                      isOpen: true,
                                      address,
                                      search: '',
                                      showCustomInput: false,
                                      customName: '',
                                      anchorEl,
                                    });
                                  }}
                                  onClick={(e) => {
                                    const anchorEl = e.currentTarget?.closest('td') || null;
                                    setAuditorPicker((prev) => ({
                                      isOpen: true,
                                      address,
                                      search: prev.isOpen && prev.address === address ? prev.search : '',
                                      showCustomInput: false,
                                      customName: '',
                                      anchorEl,
                                    }));
                                  }}
                                  onChange={(e) => {
                                    const anchorEl = e.currentTarget?.closest('td') || null;
                                    const nextSearch = e.target?.value ?? '';
                                    setAuditorPicker((prev) => ({
                                      ...prev,
                                      isOpen: true,
                                      address,
                                      search: nextSearch,
                                      anchorEl,
                                    }));
                                  }}
                                  className="flex-1 min-w-0 bg-transparent text-[14px] font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none px-1 py-0.5"
                                />
                                <button
                                  type="button"
                                  tabIndex={-1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const td = e.currentTarget.closest('td');
                                    setAuditorPicker((prev) =>
                                      prev.isOpen && prev.address === address
                                        ? { isOpen: false, address: '', search: '', showCustomInput: false, customName: '', anchorEl: null }
                                        : { isOpen: true, address, search: '', showCustomInput: false, customName: '', anchorEl: td }
                                    );
                                  }}
                                  className="shrink-0 p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                                  title="Select Auditors from Employee Database"
                                >
                                  <ChevronDown className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex-1 min-w-0 text-left">
                                {selectedList.length > 0 ? (
                                  <span className="text-[15px] font-semibold text-slate-800 whitespace-normal break-words leading-snug">
                                    {selectedList.join(', ')}
                                  </span>
                                ) : (
                                  <span className="text-[15px] text-slate-400">-</span>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={address}
                        rowSpan={merge?.rows || 1}
                        colSpan={merge?.columns || 1}
                        style={cellStyle}
                        onMouseMove={(e) => {
                          if (name !== 'Procedure') return;
                          const colEndIdx = columnIndex + (merge?.columns || 1) - 1;
                          const rowEndIdx = rowIndex + (merge?.rows || 1) - 1;
                          const hit = getProcBorderHit(e, colEndIdx, rowEndIdx);
                          setHoveredBorder(hit);
                        }}
                        onMouseDown={(e) => {
                          if (name !== 'Procedure') return;
                          const colEndIdx = columnIndex + (merge?.columns || 1) - 1;
                          const rowEndIdx = rowIndex + (merge?.rows || 1) - 1;
                          const hit = getProcBorderHit(e, colEndIdx, rowEndIdx);
                          if (!hit) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setHoveredBorder(null);
                          borderDragRef.current = {
                            ...hit,
                            startClient: hit.type === 'col' ? e.clientX : e.clientY,
                            baseWidths: [...effectiveColWidths],
                            baseHeights: [...effectiveRowHeights],
                            baseExtraRows: procExtraRows,
                          };
                        }}
                      >
                        {name === 'Procedure' && !readOnly && columnIndex === 0 && hoveredProcRow === rowIndex && rowIndex >= 10 && rowIndex < 100 && (
                          <button
                            type="button"
                            title="Insert row below"
                            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                            onClick={(e) => {
                              e.stopPropagation();
                              insertProcRow(rowIndex, 'below');
                            }}
                            className="absolute -left-2.5 bottom-0 translate-y-1/2 z-30 w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-md hover:bg-blue-700 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                        {name === 'Auditer List' ? (
                          columnIndex === 1 && ((rowIndex >= 7 && rowIndex <= 14) || (rowIndex >= 16 && rowIndex <= 33)) ? (
                            <AuditorNameSearchCell
                              aria-label={`${name} ${address}`}
                              value={cellDisplayValue}
                              readOnly={effectiveCellReadOnly}
                              employees={employees}
                              style={textStyle}
                              onChange={(nextName) => onCellChange(address, nextName)}
                              onSelectEmployee={(emp) => {
                                const rowNum = rowIndex + 1;
                                onCellChange(`B${rowNum}`, emp.name);
                                onCellChange(`C${rowNum}`, emp.plant || '');
                                onCellChange(`E${rowNum}`, computeExperienceYears(emp.joiningDate));
                              }}
                            />
                          ) : (
                            <AuditorListCell
                              aria-label={`${name} ${address}`}
                              value={cellDisplayValue}
                              readOnly={effectiveCellReadOnly}
                              onChange={(event) => onCellChange(address, event.target.value)}
                              style={textStyle}
                              spellCheck="false"
                            />
                          )
                        ) : name === 'Procedure' && !isSuppressedProcedureLink ? (
                          <ProcedureRichTextCell
                            aria-label={`${name} ${address}`}
                            value={cellDisplayValue}
                            readOnly={effectiveCellReadOnly || isSignatureLockedCell}
                            onFocusCell={() => setActiveProcRow({ type: 'base', rowIndex })}
                            onChange={(html) => onCellChange(address, html)}
                            style={textStyle}
                          />
                        ) : (
                          <textarea
                            aria-label={`${name} ${address}`}
                            value={cellDisplayValue}
                            readOnly={effectiveCellReadOnly || isSuppressedProcedureLink || isSignatureLockedCell}
                            onChange={(event) => onCellChange(address, event.target.value)}
                            className="process-audit-excel-cell"
                            style={
                              name === 'Auditer Plan' && [planCheckedAddr, planApprovedAddr].includes(address)
                                ? { ...textStyle, fontSize: 24, fontWeight: 700 }
                                : textStyle
                            }
                            spellCheck="false"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
                {name === 'Procedure' && procExtraRows.filter((r) => r.anchorRowIndex === rowIndex && r.position === 'below').map(renderProcExtraRow)}
                {((name === 'Procedure' && rowIndex === 102) || (name === 'Auditer List' && rowIndex === 48)) && (() => {
                  const [c1, c2, c3, c4] = name === 'Auditer List' ? [2, 2, 2, 14] : [3, 1, 2, 5];
                  const cellFontSize = name === 'Auditer List' ? '12pt' : '10pt';
                  return (
                    <>
                      {(approvedDynamicRevisions || []).map((revRow, revIdx) => (
                        <tr key={`${name}-dyn-rev-${revRow.revNo || revIdx}`} style={{ height: 28 }}>
                          <td
                            colSpan={c1}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                            }}
                          >
                            {revRow.revNo}
                          </td>
                          <td
                            colSpan={c2}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                            }}
                          >
                            {revRow.revDate}
                          </td>
                          <td
                            colSpan={c3}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'left',
                              verticalAlign: 'middle',
                              padding: '2px 6px',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {revRow.affectedSection}
                          </td>
                          <td
                            colSpan={c4}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              textAlign: 'left',
                              verticalAlign: 'middle',
                              padding: '2px 6px',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {revRow.changeDetails}
                          </td>
                        </tr>
                      ))}
                      {pendingRevisionRow && !readOnly && (
                        <tr key={`${name}-pending-rev-row`} style={{ height: 34, backgroundColor: '#FFFBEB' }}>
                          <td
                            colSpan={c1}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              fontWeight: 'bold',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                              backgroundColor: '#FEF3C7',
                            }}
                            title="Auto-filled Revision No."
                          >
                            {pendingRevisionRow.revNo}
                          </td>
                          <td
                            colSpan={c2}
                            style={{
                              border: '1px solid #000',
                              fontFamily: 'Calibri',
                              fontSize: cellFontSize,
                              fontWeight: 'bold',
                              textAlign: 'center',
                              verticalAlign: 'middle',
                              padding: '2px 4px',
                              backgroundColor: '#FEF3C7',
                            }}
                            title="Auto-filled Revision Date"
                          >
                            {pendingRevisionRow.revDate}
                          </td>
                          <td
                            colSpan={c3}
                            style={{
                              border: '1px solid #000',
                              padding: '2px 4px',
                              verticalAlign: 'middle',
                            }}
                          >
                            <input
                              type="text"
                              value={pendingRevisionRow.affectedSection || ''}
                              onChange={(e) => onPendingRevisionChange?.('affectedSection', e.target.value)}
                              placeholder="Affected Sr. No. / page *"
                              className={`w-full px-1.5 py-1 text-[11px] rounded border outline-none ${String(pendingRevisionRow.affectedSection || '').trim()
                                ? 'border-slate-300 bg-white text-slate-900'
                                : 'border-rose-400 bg-rose-50/70 text-slate-900'
                                }`}
                            />
                          </td>
                          <td
                            colSpan={c4}
                            style={{
                              border: '1px solid #000',
                              padding: '2px 4px',
                              verticalAlign: 'middle',
                            }}
                          >
                            <input
                              type="text"
                              value={pendingRevisionRow.changeDetails || ''}
                              onChange={(e) => onPendingRevisionChange?.('changeDetails', e.target.value)}
                              placeholder="Change Details (mandatory) *"
                              className={`w-full px-1.5 py-1 text-[11px] rounded border outline-none ${String(pendingRevisionRow.changeDetails || '').trim()
                                ? 'border-slate-300 bg-white text-slate-900'
                                : 'border-rose-400 bg-rose-50/70 text-slate-900'
                                }`}
                            />
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })()}
              </React.Fragment>
            ))}
          </tbody>
        </table>
        {name === 'Auditer Plan' && (
          <table
            style={{
              width: sheetWidth,
              borderCollapse: 'collapse',
              tableLayout: 'fixed',
              fontFamily: 'Calibri, sans-serif',
              backgroundColor: '#FFFFFF',
              marginTop: 12,
            }}
          >
            <tbody>
              <tr>
                <td
                  colSpan={4}
                  style={{
                    fontWeight: 'bold',
                    fontSize: '12pt',
                    padding: '6px 8px',
                    textAlign: 'left',
                    borderTop: '1px solid #000',
                    borderLeft: '1px solid #000',
                    borderRight: '1px solid #000',
                  }}
                >
                  Revision Records:
                </td>
              </tr>
              <tr style={{ backgroundColor: '#F8FAFC', fontWeight: 'bold', fontSize: '11pt', textAlign: 'center' }}>
                <td rowSpan={2} style={{ width: '12%', border: '1px solid #000', padding: '6px 4px', verticalAlign: 'middle' }}>
                  Revision No.
                </td>
                <td rowSpan={2} style={{ width: '16%', border: '1px solid #000', padding: '6px 4px', verticalAlign: 'middle' }}>
                  Revision Date
                </td>
                <td colSpan={2} style={{ width: '72%', border: '1px solid #000', padding: '5px 4px', verticalAlign: 'middle' }}>
                  Details of Change
                </td>
              </tr>
              <tr style={{ backgroundColor: '#F8FAFC', fontWeight: 'bold', fontSize: '11pt', textAlign: 'center' }}>
                <td style={{ width: '24%', border: '1px solid #000', padding: '5px 4px', verticalAlign: 'middle' }}>
                  Affected Sr. No. / page
                </td>
                <td style={{ width: '48%', border: '1px solid #000', padding: '5px 4px', verticalAlign: 'middle' }}>
                  Change details
                </td>
              </tr>
              {(approvedDynamicRevisions || []).length === 0 && !(pendingRevisionRow && !readOnly) && (
                <tr style={{ height: 30 }}>
                  <td style={{ border: '1px solid #000', textAlign: 'center', fontSize: '11pt', padding: '4px' }}>00</td>
                  <td style={{ border: '1px solid #000', textAlign: 'center', fontSize: '11pt', padding: '4px' }}>—</td>
                  <td style={{ border: '1px solid #000', textAlign: 'center', fontSize: '11pt', padding: '4px' }}>All</td>
                  <td style={{ border: '1px solid #000', textAlign: 'left', fontSize: '11pt', padding: '4px 8px' }}>Original issue</td>
                </tr>
              )}
              {(approvedDynamicRevisions || []).map((revRow, revIdx) => (
                <tr key={`ap-rev-${revRow.revNo || revIdx}`} style={{ height: 30 }}>
                  <td style={{ border: '1px solid #000', textAlign: 'center', fontSize: '11pt', padding: '4px' }}>{revRow.revNo}</td>
                  <td style={{ border: '1px solid #000', textAlign: 'center', fontSize: '11pt', padding: '4px' }}>{revRow.revDate}</td>
                  <td style={{ border: '1px solid #000', textAlign: 'left', fontSize: '11pt', padding: '4px 8px', whiteSpace: 'pre-wrap' }}>{revRow.affectedSection}</td>
                  <td style={{ border: '1px solid #000', textAlign: 'left', fontSize: '11pt', padding: '4px 8px', whiteSpace: 'pre-wrap' }}>{revRow.changeDetails}</td>
                </tr>
              ))}
              {pendingRevisionRow && !readOnly && (
                <tr style={{ height: 36, backgroundColor: '#FFFBEB' }}>
                  <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', fontSize: '11pt', padding: '4px', backgroundColor: '#FEF3C7' }}>
                    {pendingRevisionRow.revNo}
                  </td>
                  <td style={{ border: '1px solid #000', textAlign: 'center', fontWeight: 'bold', fontSize: '11pt', padding: '4px', backgroundColor: '#FEF3C7' }}>
                    {pendingRevisionRow.revDate}
                  </td>
                  <td style={{ border: '1px solid #000', padding: '4px' }}>
                    <input
                      type="text"
                      value={pendingRevisionRow.affectedSection || ''}
                      onChange={(e) => onPendingRevisionChange?.('affectedSection', e.target.value)}
                      placeholder="Affected Sr. No. / page *"
                      className={`w-full px-2 py-1 text-xs rounded border outline-none ${String(pendingRevisionRow.affectedSection || '').trim()
                        ? 'border-slate-300 bg-white text-slate-900'
                        : 'border-rose-400 bg-rose-50/70 text-slate-900'
                      }`}
                    />
                  </td>
                  <td style={{ border: '1px solid #000', padding: '4px' }}>
                    <input
                      type="text"
                      value={pendingRevisionRow.changeDetails || ''}
                      onChange={(e) => onPendingRevisionChange?.('changeDetails', e.target.value)}
                      placeholder="Change details (mandatory) *"
                      className={`w-full px-2 py-1 text-xs rounded border outline-none ${String(pendingRevisionRow.changeDetails || '').trim()
                        ? 'border-slate-300 bg-white text-slate-900'
                        : 'border-rose-400 bg-rose-50/70 text-slate-900'
                      }`}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
        {name === 'Procedure' && (
          <table
            style={{
              width: sheetWidth,
              borderCollapse: 'collapse',
              tableLayout: 'fixed',
              fontFamily: 'Calibri, sans-serif',
              backgroundColor: '#FFFFFF',
            }}
          >
            <tbody>
              <tr style={{ height: 32 }}>
                <td
                  style={{
                    width: '34%',
                    border: '1px solid #000',
                    borderTop: 'none',
                    padding: '4px 8px',
                    fontSize: '11pt',
                    textAlign: 'left',
                    verticalAlign: 'middle',
                    color: '#000',
                  }}
                >
                  <span style={{ fontWeight: 'bold' }}>Effected on (Approved Date): </span>
                  <span>{values?.__effectedOn || ''}</span>
                </td>
                <td
                  style={{
                    width: '33%',
                    border: '1px solid #000',
                    borderTop: 'none',
                    padding: '4px 8px',
                    fontSize: '11pt',
                    textAlign: 'left',
                    verticalAlign: 'middle',
                    color: '#000',
                  }}
                >
                  <span style={{ fontWeight: 'bold' }}>Effected from (Approved Time): </span>
                  <span>{values?.__effectedFrom || ''}</span>
                </td>
                <td
                  style={{
                    width: '33%',
                    border: '1px solid #000',
                    borderTop: 'none',
                    padding: '4px 8px',
                    fontSize: '11pt',
                    textAlign: 'left',
                    verticalAlign: 'middle',
                    color: '#000',
                  }}
                >
                  <span style={{ fontWeight: 'bold' }}>Effected by (Approved By): </span>
                  <span>{values?.__effectedBy || ''}</span>
                </td>
              </tr>
            </tbody>
          </table>
        )}
        {drawing && (
          <FlowchartDrawing
            width={sheetWidth}
            height={(() => {
              const keys = Object.keys(procRowTops);
              if (keys.length === 0) return sheetHeight;
              let maxTop = 0;
              let maxIdx = -1;
              for (const k of keys) {
                if (procRowTops[k] >= maxTop) {
                  maxTop = procRowTops[k];
                  const parsed = parseInt(k.replace('base-', ''), 10);
                  if (!Number.isNaN(parsed)) maxIdx = parsed;
                }
              }
              const lastRowH = maxIdx >= 0 ? (effectiveRowHeights[maxIdx] || 0) : 0;
              return Math.max(sheetHeight, Math.ceil(maxTop + lastRowH + 24));
            })()}
            baseRowHeights={form.rowHeights}
            procRowTops={procRowTops}
          />
        )}
        {rejectModal.isOpen && (
          <div
            className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setRejectModal({ isOpen: false, stepAddress: null, reason: '' });
              }
            }}
          >
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/40">
                <h3 className="text-sm font-bold text-slate-900">Confirm Rejection</h3>
                <button
                  type="button"
                  onClick={() => setRejectModal({ isOpen: false, stepAddress: null, reason: '' })}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = rejectModal.reason.trim();
                  if (!trimmed) return;
                  onRejectProcedure?.(trimmed, rejectModal.stepAddress);
                  setRejectModal({ isOpen: false, stepAddress: null, reason: '' });
                }}
                className="p-5 space-y-4"
              >
                <p className="text-xs text-slate-600">
                  Are you sure you want to reject this sheet? Rejection will immediately stop the approval workflow and forward the sheet to the Rejected page.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Rejection Reason <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={rejectModal.reason}
                    onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                    placeholder="Enter reason for rejection..."
                    autoFocus
                    required
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRejectModal({ isOpen: false, stepAddress: null, reason: '' })}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                  >
                    Confirm Reject
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {removeStarConfirm.isOpen && (
          <div
            className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setRemoveStarConfirm({ isOpen: false, address: '' });
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-amber-50/70">
                <h3 className="text-sm font-bold text-slate-900">Remove Star</h3>
                <p className="text-xs text-slate-600 mt-1">Are you sure you want to remove the star from this Plan cell?</p>
              </div>
              <div className="flex items-center justify-end gap-2 px-5 py-3.5 bg-white">
                <button
                  type="button"
                  onClick={() => setRemoveStarConfirm({ isOpen: false, address: '' })}
                  className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCellChange(removeStarConfirm.address, '');
                    setRemoveStarConfirm({ isOpen: false, address: '' });
                  }}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        )}
        {weekDatePicker.isOpen && (
          <div
            className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' });
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Select Audit Plan Date</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{weekDatePicker.weekLabel} ({weekDatePicker.address})</p>
                </div>
                <button
                  type="button"
                  onClick={() => setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' })}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onCellChange(weekDatePicker.address, 'yellow');
                  onCellChange(`${weekDatePicker.address}__date`, weekDatePicker.date);
                  setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' });
                }}
                className="p-5 space-y-4"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Date
                  </label>
                  <input
                    type="date"
                    required
                    value={weekDatePicker.date}
                    onChange={(e) => setWeekDatePicker((prev) => ({ ...prev, date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onCellChange(weekDatePicker.address, '');
                      onCellChange(`${weekDatePicker.address}__date`, '');
                      setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' });
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer"
                  >
                    Remove Star
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWeekDatePicker({ isOpen: false, address: '', weekLabel: '', date: '' })}
                      className="px-4 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
        {cpPicker.isOpen && createPortal(
          <div
            ref={cpDropdownRef}
            style={{
              position: 'fixed',
              top: cpCoords.openUp ? undefined : cpCoords.top,
              bottom: cpCoords.openUp ? window.innerHeight - cpCoords.top : undefined,
              left: cpCoords.left,
              width: cpCoords.width,
              zIndex: 9999,
            }}
            className="rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-slate-900 truncate">Attach Control Plan (PE-Documents)</h3>
              </div>
              <button
                type="button"
                onClick={() => setCpPicker({ isOpen: false, address: '', selectedModelId: '', anchorEl: null })}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-3 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Select Model</label>
                <select
                  value={cpPicker.selectedModelId}
                  onChange={(e) => setCpPicker((prev) => ({ ...prev, selectedModelId: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">-- Choose a Model --</option>
                  {peControlPlanModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.lines.length} {m.lines.length === 1 ? 'Line' : 'Lines'})
                    </option>
                  ))}
                </select>
                {peControlPlanModels.length === 0 && (
                  <p className="mt-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    No Models found under Control Plan YHB Floor in PE-Documents.
                  </p>
                )}
              </div>

              {cpPicker.selectedModelId && (() => {
                const chosenModel = peControlPlanModels.find((m) => m.id === cpPicker.selectedModelId);
                const modelSheets = chosenModel?.sheets || [];
                return (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-600">
                      Sheets across all Lines ({modelSheets.length})
                    </div>
                    {modelSheets.length === 0 ? (
                      <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-center">
                        No lines or sheets found for this Model.
                      </p>
                    ) : (
                      <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                        {modelSheets.map((sheet) => (
                          <div
                            key={sheet.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 hover:bg-blue-50/40 transition"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-800 truncate">{sheet.title}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                Line: <span className="font-semibold text-slate-700">{sheet.line || '—'}</span>
                                {sheet.controlPlanNo ? ` • ${sheet.controlPlanNo}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const label = sheet.line ? `${sheet.title} (${sheet.line})` : sheet.title;
                                onCellChange(`${cpPicker.address}__cpLink`, JSON.stringify(sheet));
                                onCellChange(cpPicker.address, label);
                                setCpPicker({ isOpen: false, address: '', selectedModelId: '', anchorEl: null });
                              }}
                              className="shrink-0 rounded-md bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 text-[11px] font-bold shadow-xs cursor-pointer transition"
                            >
                              Select
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>,
          document.body
        )}
        {cpRemoveConfirm.isOpen && (
          <div
            className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCpRemoveConfirm({ isOpen: false, address: '' });
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Remove Attached Control Plan?</h3>
                <button
                  type="button"
                  onClick={() => setCpRemoveConfirm({ isOpen: false, address: '' })}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to remove the attached Control Plan sheet link from this row?
                </p>
              </div>
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCpRemoveConfirm({ isOpen: false, address: '' })}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCellChange(`${cpRemoveConfirm.address}__cpLink`, '');
                    onCellChange(cpRemoveConfirm.address, '');
                    setCpRemoveConfirm({ isOpen: false, address: '' });
                  }}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  Remove Sheet
                </button>
              </div>
            </div>
          </div>
        )}
        {cpViewerDoc && (
          <div className="fixed inset-0 z-[330] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-3 sm:p-5">
            <div className="relative flex h-[92vh] w-[96vw] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-300 [&>main]:static [&>main]:h-full [&>main]:w-full">
              <ControlPlanSheet
                key={cpViewerDoc.id}
                doc={cpViewerDoc}
                readOnly={true}
                onBack={() => setCpViewerDoc(null)}
              />
            </div>
          </div>
        )}
        {durationWatch.isOpen && (
          <div className="fixed inset-0 z-[320]">
            <StdDurationWatchModal
              isOpen={durationWatch.isOpen}
              initialValue={durationWatch.initialValue}
              title="Std. Duration Watch"
              onClose={() => setDurationWatch({ isOpen: false, address: '', initialValue: '' })}
              onSave={(formattedTime) => {
                const { auditorNum } = parseAuditorHourValue(values[durationWatch.address]);
                onCellChange(durationWatch.address, formatAuditorHourValue(auditorNum, formattedTime));
              }}
            />
          </div>
        )}
        {auditorPicker.isOpen && (() => {
          const selectedNames = parseSelectedAuditors(values?.[auditorPicker.address]);
          const q = String(auditorPicker.search || '').trim().toLowerCase();
          const empList = Array.isArray(employees) ? employees : [];
          const filteredEmps = empList
            .map((emp) => {
              if (!emp || typeof emp !== 'object') return null;
              const empName = String(emp.name || emp.fullName || emp.username || '').trim();
              if (!empName) return null;
              return { ...emp, name: empName };
            })
            .filter((emp) => {
              if (!emp) return false;
              if (!q) return true;
              return [emp.name, emp.code, emp.department]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q));
            });
          const toggleAuditorName = (empName) => {
            const target = String(empName || '').trim().toLowerCase();
            if (!target) return;
            const exists = selectedNames.some((n) => String(n || '').toLowerCase() === target);
            const next = exists
              ? selectedNames.filter((n) => String(n || '').toLowerCase() !== target)
              : [...selectedNames, empName];
            onCellChange(auditorPicker.address, next.join(', '));
          };
          return createPortal(
            <div
              ref={auditorDropdownRef}
              style={{
                position: 'fixed',
                top: auditorCoords.openUp ? undefined : auditorCoords.top,
                bottom: auditorCoords.openUp ? window.innerHeight - auditorCoords.top : undefined,
                left: auditorCoords.left,
                width: auditorCoords.width,
                zIndex: 9999,
              }}
              className="rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            >
              <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  <h3 className="text-[11px] font-extrabold tracking-wide text-slate-800 uppercase">
                    Select Auditors Name
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAuditorPicker({ isOpen: false, address: '', search: '', showCustomInput: false, customName: '', anchorEl: null })}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-2.5 space-y-2">
                <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
                  {filteredEmps.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      No matching employees found.
                    </div>
                  ) : (
                    filteredEmps.map((emp, idx) => {
                      const isChecked = selectedNames.some(
                        (n) => n.toLowerCase() === emp.name.toLowerCase()
                      );
                      return (
                        <label
                          key={`${emp.id || emp.code || emp.name}-${idx}`}
                          onMouseDown={(e) => e.preventDefault()}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition border ${isChecked
                            ? 'bg-blue-50/80 border-blue-200'
                            : 'bg-white border-transparent hover:bg-slate-50'
                            }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleAuditorName(emp.name)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                          />
                          <span className="text-xs font-bold text-slate-800 uppercase truncate flex-1 min-w-0">
                            {emp.name}
                          </span>
                          {emp.code && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono font-semibold text-slate-600 shrink-0">
                              {emp.code}
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>

                {auditorPicker.showCustomInput ? (
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={auditorPicker.customName}
                      onChange={(e) => setAuditorPicker((p) => ({ ...p, customName: e.target.value }))}
                      placeholder="Enter custom auditor name..."
                      className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = auditorPicker.customName.trim();
                        if (trimmed && !selectedNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
                          onCellChange(auditorPicker.address, [...selectedNames, trimmed].join(', '));
                        }
                        setAuditorPicker((p) => ({ ...p, showCustomInput: false, customName: '' }));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuditorPicker((p) => ({ ...p, showCustomInput: true }))}
                    className="w-full pt-1.5 border-t border-slate-100 flex items-center justify-center gap-1 py-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Custom Staff</span>
                  </button>
                )}
              </div>
            </div>,
            document.body
          );
        })()}
        {name === 'Auditer Plan' && (
          <AuditerPlanArrows
            width={sheetWidth}
            height={sheetHeight}
            form={form}
            values={values}
          />
        )}
        {imagePositions.map((image) => {
          if (name === 'Auditer List' && image.asset === 'auditer-list-logo.jpeg') return null;
          let imgWidth = image.width;
          let imgHeight = image.height;
          let imgLeft = image.left;
          let imgTop = image.top;

          if (name === 'Procedure' && image.asset === 'procedure-logo.jpeg') {
            imgWidth = 130;
            imgHeight = 54;
          } else if (name === 'Auditer List' && image.asset === 'auditer-list-logo.jpeg') {
            // Decrease size to fit cell A2:B4 neatly without overflowing
            imgWidth = 135;
            imgHeight = 48;
            imgLeft = 50;
            imgTop = 34;
          }

          return (
            <img
              key={image.key}
              src={FORM_ASSETS[image.asset]}
              alt=""
              draggable="false"
              className="pointer-events-none absolute max-w-none object-contain"
              style={{
                left: imgLeft,
                top: imgTop,
                width: imgWidth,
                height: imgHeight,
              }}
            />
          );
        })}
        {name === 'Procedure' && drawDraft && (
          <div
            className="pointer-events-none absolute border-2 border-dashed border-blue-600 bg-blue-100/20"
            style={{
              left: drawDraft.x,
              top: drawDraft.y,
              width: drawDraft.width,
              height: drawDraft.height,
              zIndex: 60,
            }}
          />
        )}
        {name === 'Procedure' && procOverlays.map((ov) => {
          const isSelected = selectedOverlayId === ov.id;
          const isTextCapable = ['textbox', 'square', 'rectangle', 'rounded', 'circle', 'diamond'].includes(ov.type);
          const resolvedTop =
            ov.anchorRowKey && procRowTops[ov.anchorRowKey] !== undefined
              ? procRowTops[ov.anchorRowKey] + (ov.anchorOffsetY || 0)
              : ov.y;
          const renderShapeSvg = () => {
            if (ov.type === 'diamond') {
              return (
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                  <polygon points="50,2 98,50 50,98 2,50" fill="#ffffff" stroke="#1e293b" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                </svg>
              );
            }
            if (ov.type === 'arrow-right') {
              return (
                <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
                  <line x1="2" y1="12" x2="90" y2="12" stroke="#1e293b" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                  <polygon points="88,5 99,12 88,19" fill="#1e293b" />
                </svg>
              );
            }
            if (ov.type === 'arrow-down') {
              return (
                <svg viewBox="0 0 24 100" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
                  <line x1="12" y1="2" x2="12" y2="90" stroke="#1e293b" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                  <polygon points="5,88 12,99 19,88" fill="#1e293b" />
                </svg>
              );
            }
            if (ov.type === 'line') {
              return (
                <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="w-full h-full pointer-events-none">
                  <line x1="0" y1="5" x2="100" y2="5" stroke="#1e293b" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                </svg>
              );
            }
            return null;
          };

          return (
            <div
              key={ov.id}
              onMouseDown={(e) => {
                if (!canEditProcOverlays) return;
                e.stopPropagation();
                setSelectedOverlayId(ov.id);
              }}
              style={{
                position: 'absolute',
                left: ov.x,
                top: resolvedTop,
                width: ov.width,
                height: ov.height,
                zIndex: canEditProcOverlays && isSelected ? 55 : 40,
                backgroundColor:
                  ov.type === 'textbox' || ov.type === 'square' || ov.type === 'rectangle' || ov.type === 'rounded' || ov.type === 'circle'
                    ? 'rgba(255,255,255,0.92)'
                    : 'transparent',
                border:
                  ov.type === 'square' || ov.type === 'rectangle'
                    ? '1.5px solid #1e293b'
                    : ov.type === 'rounded'
                      ? '1.5px solid #1e293b'
                      : ov.type === 'circle'
                        ? '1.5px solid #1e293b'
                        : ov.type === 'textbox'
                          ? '1.5px solid #000000'
                          : undefined,
                borderRadius:
                  ov.type === 'rounded' ? '10px' : ov.type === 'circle' ? '9999px' : ov.type === 'textbox' ? '4px' : undefined,
                boxShadow: canEditProcOverlays && isSelected ? '0 0 0 2px #3b82f6' : undefined,
              }}
            >
              {/* Drag / Pick Handle (only in Edit mode) */}
              {canEditProcOverlays && (
                <div
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setSelectedOverlayId(ov.id);
                    const pt = getSurfacePoint(e.clientX, e.clientY);
                    dragStateRef.current = {
                      id: ov.id,
                      mode: 'move',
                      startX: pt.x,
                      startY: pt.y,
                      origX: ov.x,
                      origY: resolvedTop,
                      origW: ov.width,
                      origH: ov.height,
                    };
                  }}
                  title="Drag to move"
                  className="absolute -top-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold cursor-move select-none shadow-xs"
                  style={{ opacity: isSelected ? 1 : 0.7 }}
                >
                  ⋮⋮
                </div>
              )}

              {canEditProcOverlays && isSelected && (
                <>
                  <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      commitProcOverlays((prev) => prev.filter((item) => item.id !== ov.id));
                      setSelectedOverlayId(null);
                    }}
                    title="Delete"
                    className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center shadow cursor-pointer hover:bg-rose-700"
                  >
                    ×
                  </button>
                  <div
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      const pt = getSurfacePoint(e.clientX, e.clientY);
                      dragStateRef.current = {
                        id: ov.id,
                        mode: 'resize',
                        startX: pt.x,
                        startY: pt.y,
                        origX: ov.x,
                        origY: resolvedTop,
                        origW: ov.width,
                        origH: ov.height,
                      };
                    }}
                    title="Drag to resize"
                    className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-blue-600 border border-white cursor-nwse-resize shadow"
                  />
                </>
              )}

              {renderShapeSvg()}

              {isTextCapable && (
                <OverlayRichText
                  html={ov.html}
                  readOnly={!canEditProcOverlays}
                  onMouseDown={(e) => {
                    if (!canEditProcOverlays) return;
                    e.stopPropagation();
                    setSelectedOverlayId(ov.id);
                  }}
                  onChange={(nextHtml) => {
                    if (!canEditProcOverlays) return;
                    commitProcOverlays((prev) =>
                      prev.map((item) => (item.id === ov.id ? { ...item, html: nextHtml } : item))
                    );
                  }}
                  style={{
                    fontFamily: 'Calibri, sans-serif',
                    textAlign: ov.type === 'textbox' ? 'left' : 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: ov.type === 'textbox' ? 'flex-start' : 'center',
                  }}
                />
              )}
            </div>
          );
        })}
        {name === 'Procedure' && !readOnly && hoveredBorder && !resizeGuide && (
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const hit = hoveredBorder;
              setHoveredBorder(null);
              borderDragRef.current = {
                ...hit,
                startClient: hit.type === 'col' ? e.clientX : e.clientY,
                baseWidths: [...effectiveColWidths],
                baseHeights: [...effectiveRowHeights],
                baseExtraRows: procExtraRows,
              };
            }}
            title={hoveredBorder.type === 'col' ? 'Drag to adjust column width' : 'Drag to adjust row height'}
            className="absolute z-30 flex items-center justify-center bg-blue-100/80 transition-colors"
            style={{
              left: hoveredBorder.left,
              top: hoveredBorder.top,
              width: hoveredBorder.width,
              height: hoveredBorder.height,
              cursor: hoveredBorder.type === 'col' ? 'col-resize' : 'row-resize',
            }}
          >
            <div
              className={
                hoveredBorder.type === 'col'
                  ? 'w-[3px] h-5 max-h-[70%] rounded-full bg-slate-500/85'
                  : 'h-[3px] w-6 max-w-[70%] rounded-full bg-slate-500/85'
              }
            />
          </div>
        )}
        {name === 'Procedure' && resizeGuide && (
          <div
            className="pointer-events-none absolute z-50 bg-blue-500/80"
            style={
              resizeGuide.type === 'col'
                ? { left: resizeGuide.offsetPx, top: 0, bottom: 0, width: 2 }
                : { top: resizeGuide.offsetPx, left: 0, right: 0, height: 2 }
            }
          />
        )}
      </div>
    </div>
  );
}
