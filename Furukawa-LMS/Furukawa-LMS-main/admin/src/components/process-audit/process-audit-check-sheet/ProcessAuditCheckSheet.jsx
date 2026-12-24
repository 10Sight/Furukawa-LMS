import FormZoomControls from '../../shared/FormZoomControls';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Printer,
  Plus,
  Trash2,
  CheckCircle2,
  RotateCcw,
  ChevronDown,
  Search,
  Send,
  Loader2,
  X,
} from 'lucide-react';
import { employeeApi } from '../../../pages/ptm/services/api';
import {
  getCurrentAuditUser,
  loadPeControlPlanModels,
  loadPePfmeaModels,
} from '../shared/processAuditHelpers';
import ProcessAuditSendMailModal from '../shared/ProcessAuditSendMailModal';
import processAuditApi from '../shared/processAuditApi';
import ControlPlanSheet from '../control-plan/ControlPlanSheet';
import PfmeaSheet from '../pfmea/PfmeaSheet';

/**
 * Searchable multi-select checkbox dropdown for selecting employees from DB.
 */
function EmployeeMultiSelectDropdown({
  value = '',
  onChange,
  employees = [],
  loading = false,
  placeholder = 'Select employees...',
  ariaLabel = 'Select employees',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedNames = React.useMemo(() => {
    return String(value || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const filteredEmployees = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (emp) =>
        emp.name.toLowerCase().includes(q) ||
        emp.code.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q)
    );
  }, [employees, searchTerm]);

  const toggleEmployee = (empName) => {
    const exists = selectedNames.some((n) => n.toLowerCase() === empName.toLowerCase());
    const next = exists
      ? selectedNames.filter((n) => n.toLowerCase() !== empName.toLowerCase())
      : [...selectedNames, empName];
    onChange(next.join(', '));
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={ariaLabel}
        className="w-full flex items-center justify-between gap-2 text-left font-semibold bg-transparent px-1 py-0.5 focus:outline-none cursor-pointer min-h-[24px]"
      >
        <span className={`flex-1 min-w-0 whitespace-normal break-words ${selectedNames.length === 0 ? 'text-slate-400 font-normal' : 'text-slate-900'}`}>
          {selectedNames.length > 0 ? selectedNames.join(', ') : placeholder}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 print:hidden" />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1 z-[260] w-72 sm:w-80 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden print:hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search employee name or ID..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
            {loading ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">Loading employees...</div>
            ) : filteredEmployees.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500">No employees found</div>
            ) : (
              filteredEmployees.map((emp) => {
                const checked = selectedNames.some((n) => n.toLowerCase() === emp.name.toLowerCase());
                return (
                  <label
                    key={emp.id}
                    className={`flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-blue-50/60 transition ${
                      checked ? 'bg-blue-50/40 font-semibold text-blue-900' : 'text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEmployee(emp.name)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{emp.name}</div>
                      {(emp.code || emp.department) && (
                        <div className="text-[10px] text-slate-400 truncate">
                          {[emp.code, emp.department].filter(Boolean).join(' • ')}
                        </div>
                      )}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Attachment cell matching the Auditor Plan Control Plan attachment UI.
 */
function PlanAttachmentCell({
  attachedSheet,
  labelValue,
  placeholder,
  selectTitle,
  removeTitle,
  onOpenViewer,
  onOpenPicker,
  onRequestRemove,
}) {
  const displayLabel = attachedSheet
    ? attachedSheet.title || attachedSheet.partName || labelValue || placeholder
    : String(labelValue ?? '').trim();

  return (
    <div
      onClick={(e) => {
        if (!attachedSheet) onOpenPicker?.(e.currentTarget);
      }}
      title={!attachedSheet ? selectTitle : undefined}
      className={`flex items-center justify-between gap-2 w-full min-h-[26px] ${!attachedSheet ? 'cursor-pointer hover:bg-blue-50/40 rounded px-1 py-0.5 transition' : ''}`}
    >
      {attachedSheet ? (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenViewer(attachedSheet);
            }}
            className="text-left font-bold text-blue-600 hover:text-blue-800 underline underline-offset-2 whitespace-normal break-words leading-snug cursor-pointer flex-1 min-w-0"
            title={`Open ${displayLabel}${attachedSheet.line ? ` (${attachedSheet.line})` : ''}`}
          >
            {displayLabel}
            {attachedSheet.line ? ` (${attachedSheet.line})` : ''}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestRemove();
            }}
            className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer transition print:hidden"
            title={removeTitle}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </>
      ) : (
        <span
          className={`whitespace-normal break-words leading-snug flex-1 min-w-0 text-left ${
            displayLabel ? 'font-semibold text-slate-800' : 'text-slate-400 font-normal'
          }`}
          title={displayLabel || selectTitle}
        >
          {displayLabel || placeholder}
        </span>
      )}
    </div>
  );
}

/**
 * Shared PE-Documents Model & Sheet attachment cell-anchored dropdown.
 */
function PlanAttachmentPickerModal({
  isOpen,
  anchorEl,
  title,
  subtitle,
  models,
  emptyMessage,
  selectedModelId,
  onSelectModel,
  onAttach,
  onClose,
}) {
  const dropdownRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 340, openUp: false });

  useEffect(() => {
    if (!isOpen || !anchorEl) return;
    const updatePos = () => {
      const rect = anchorEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < 280 && rect.top > 280;
      const w = Math.min(380, Math.max(280, rect.width));
      setCoords({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - w - 8)),
        width: w,
        openUp,
      });
    };
    updatePos();
    const onMouseDown = (e) => {
      if (anchorEl?.contains(e.target) || dropdownRef.current?.contains(e.target)) return;
      onClose?.();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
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
  }, [isOpen, anchorEl, onClose]);

  if (!isOpen || !anchorEl) return null;

  const chosenModel = models.find((m) => m.id === selectedModelId);
  const modelSheets = chosenModel?.sheets || [];

  return createPortal(
    <div
      ref={dropdownRef}
      style={{
        position: 'fixed',
        top: coords.openUp ? undefined : coords.top,
        bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
        left: coords.left,
        width: coords.width,
        zIndex: 9999,
      }}
      className="rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden print:hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <div className="min-w-0">
          <h3 className="text-xs font-bold text-slate-900 truncate">{title}</h3>
          <p className="text-[10px] text-slate-500 truncate">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="p-3 space-y-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Select Model</label>
          <select
            value={selectedModelId}
            onChange={(e) => onSelectModel(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">-- Choose a Model --</option>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.lines.length} {m.lines.length === 1 ? 'Line' : 'Lines'})
              </option>
            ))}
          </select>
          {models.length === 0 && (
            <p className="mt-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              {emptyMessage}
            </p>
          )}
        </div>

        {selectedModelId && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>Sheets across all Lines ({modelSheets.length})</span>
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
                      onClick={() => onAttach(sheet)}
                      className="shrink-0 rounded-md bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 text-[11px] font-bold shadow-xs cursor-pointer transition"
                    >
                      Select
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

/**
 * Shared confirmation modal for removing an attached sheet.
 */
function PlanRemoveConfirmModal({ isOpen, title, message, onCancel, onConfirm }) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4 print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
          >
            Remove Sheet
          </button>
        </div>
      </div>
    </div>
  );
}

/**

 * AutoResizeTextarea
 * - Grows automatically whenever content overflows (or Shift+Enter is pressed)
 * - Shrinks only when Backspace is pressed (recalculates from scratch)
 * - All other props are passed directly to <textarea>
 */
function AutoResizeTextarea({ value, onChange, className = '', minRows = 2, ...rest }) {
  const ref = useRef(null);
  const isBackspace = useRef(false);

  // Measure natural scroll-height and apply it
  const resize = useCallback((shrinkAllowed) => {
    const el = ref.current;
    if (!el) return;
    // Temporarily collapse to measure real scrollHeight
    el.style.height = '0px';
    const needed = el.scrollHeight;
    const lineH = parseInt(getComputedStyle(el).lineHeight) || 18;
    const minH = lineH * minRows + 8; // 8px padding
    if (shrinkAllowed) {
      el.style.height = Math.max(minH, needed) + 'px';
    } else {
      // Never shrink – only grow
      const current = parseInt(el.dataset.lastH || '0');
      const next = Math.max(minH, needed, current);
      el.style.height = next + 'px';
      el.dataset.lastH = String(next);
    }
  }, [minRows]);

  // Run resize after every value change
  useEffect(() => {
    resize(isBackspace.current);
    isBackspace.current = false;
  }, [value, resize]);

  // Seed lastH on mount
  useEffect(() => {
    const el = ref.current;
    if (el) { el.dataset.lastH = '0'; resize(false); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleKeyDown = (e) => {
    if (e.key === 'Backspace') isBackspace.current = true;
    rest.onKeyDown?.(e);
  };

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={onChange}
      onKeyDown={handleKeyDown}
      rows={minRows}
      className={`resize-none overflow-hidden ${className}`}
      style={{ height: 'auto' }}
      {...rest}
    />
  );
}

export const INITIAL_CHECKPOINTS = [
  {
    id: 1,
    sNo: 1,
    checkPoint: 'Bar code scanning system',
    requirement: 'Scanning of parts barcode at receiving and issue stages.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 2,
    sNo: 2,
    checkPoint: 'Ensure first-in-first-out precisely with the parts tag or lot display etc.',
    requirement: 'FIFO racks & color code tags applied.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 3,
    sNo: 3,
    checkPoint: 'Part identification and traceability tags on all bins and storage racks',
    requirement: 'Each bin must display Part Number, Description, Supplier Code, and Lot Date.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 4,
    sNo: 4,
    checkPoint: 'Segregation and red tag identification for rejected or suspect parts',
    requirement: 'Designated locked quarantine area with red boundary markings and logbook.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 5,
    sNo: 5,
    checkPoint: 'Storage area environmental control (temperature, humidity, dust prevention)',
    requirement: 'Daily temperature and humidity logging for terminal & rubber components.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 6,
    sNo: 6,
    checkPoint: 'Electrostatic discharge (ESD) protection in handling electronic terminals & sensors',
    requirement: 'ESD mat grounding, wrist straps for operators, anti-static bins.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 7,
    sNo: 7,
    checkPoint: 'Calibration and validity of measuring instruments & weighing scales',
    requirement: 'Calibration sticker with due date displayed on all weighing equipment.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 8,
    sNo: 8,
    checkPoint: 'Standard Operating Procedure (SOP) and Work Instructions display at workstations',
    requirement: 'Latest revision SOP displayed at receiving inspection & kitting table.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 9,
    sNo: 9,
    checkPoint: 'Safety PPE compliance by all warehouse and material handling personnel',
    requirement: 'Safety shoes, high-visibility vest, cut-resistant gloves in use.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 10,
    sNo: 10,
    checkPoint: 'Material handling equipment safety check (battery pallet trucks, stackers, trolleys)',
    requirement: 'Pre-operational daily inspection checklist filled before operation.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 11,
    sNo: 11,
    checkPoint: 'Shelf life and expiry tracking for adhesive tapes, sealants & rubber grommets',
    requirement: 'First expiry first out (FEFO) followed with expiry matrix.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 12,
    sNo: 12,
    checkPoint: 'Stacking height limits and pallet arrangement according to packaging guidelines',
    requirement: 'Maximum 4 layers pallet stacking; no box overhanging pallet edge.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 13,
    sNo: 13,
    checkPoint: '5S condition of aisles, gangways, storage bays and trash bins',
    requirement: 'Yellow floor aisle markings clear; zero floor obstruction; clean bins.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 14,
    sNo: 14,
    checkPoint: 'Incoming delivery challan and invoice verification vs purchase order & actual qty',
    requirement: '100% box count & physical sample verification against vendor invoice.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 15,
    sNo: 15,
    checkPoint: 'Non-conforming material disposal and disposition authorization records',
    requirement: 'MRB (Material Review Board) sign-off for RTV (Return to Vendor) scrap.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 16,
    sNo: 16,
    checkPoint: 'Preservation and rust prevention coating on metal terminals, contacts & crimp parts',
    requirement: 'VCI packaging bags sealed; silica gel pouches placed inside bins.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 17,
    sNo: 17,
    checkPoint: 'Packaging integrity, moisture barrier bags & desiccant verification',
    requirement: 'Moisture barrier bags vacuum-sealed with humidity indicator card.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
  {
    id: 18,
    sNo: 18,
    checkPoint: 'Daily , weekly & monthly container schedule',
    requirement: 'Clean container rotation schedule followed.',
    evidence: '',
    observation: '',
    ncrStatus: '',
    remarks: '',
  },
];

export function getDefaultCheckSheetData(doc) {
  return {
    refCode: doc?.code || 'CHK-WH-QA-047',
    revNo: doc?.revNo || doc?.rev || 'Rev.No 06',
    revDate: doc?.revDate || '',
    department: doc?.department || '',
    date: '',
    processName: doc?.processName || '',
    shifts: { A: false, B: false, G: false },
    auditor: '',
    auditees: '',
    partModal: '',
    controlPlan: '',
    controlPlanLink: null,
    latestRevControl: '',
    pfmeaPlan: '',
    pfmeaPlanLink: null,
    latestRevPfmea: '',
    startTimeA: '',
    finishTimeA: '',
    startTimeB: '',
    finishTimeB: '',
    startTimeG: '',
    finishTimeG: '',
    checkPoints: Array.isArray(doc?.checkpoints) && doc.checkpoints.length > 0 ? doc.checkpoints : INITIAL_CHECKPOINTS,
    sustenanceCheck: '',
    customerComplainReview: '',
    qualityImprovementSuggestions: '',
    kaizenPokaYokeSuggestions: '',
    auditorSign: '',
    auditeeSign: '',
    qaManager: '',
    footerRefCode: 'FRM-WH-QA-061',
    footerRevNo: 'Rev.:07',
    footerRevDate: '30.07.2025',
    footerPage: 'Page: 1 of 1',
  };
}

export function getBlankCheckSheetData() {
  const blank = Object.fromEntries(Object.keys(getDefaultCheckSheetData()).map(key => [key, '']));
  blank.shifts = { A: false, B: false, G: false };
  blank.checkPoints = [{ id: 1, sNo: 1, checkPoint: '', requirement: '', evidence: '', observation: '', ncrStatus: '', remarks: '' }];
  return blank;
}

export default function ProcessAuditCheckSheet({
  doc,
  onBack,
  selectedUnit,
  showToast,
  onCheckSheetSubmitted,
}) {
  const [data, setData] = useState(() => {
    if (doc?.sheetData && Array.isArray(doc.sheetData.checkPoints)) {
      return doc.sheetData;
    }
    return doc?.blankCheckSheet ? getBlankCheckSheetData() : getDefaultCheckSheetData(doc);
  });

  const [dbEmployees, setDbEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [auditorPlanEntries, setAuditorPlanEntries] = useState([]);

  const [cpPicker, setCpPicker] = useState({ isOpen: false, selectedModelId: '', anchorEl: null });
  const [cpRemoveConfirmOpen, setCpRemoveConfirmOpen] = useState(false);
  const [cpViewerDoc, setCpViewerDoc] = useState(null);

  const [pfmeaPicker, setPfmeaPicker] = useState({ isOpen: false, selectedModelId: '', anchorEl: null });
  const [pfmeaRemoveConfirmOpen, setPfmeaRemoveConfirmOpen] = useState(false);
  const [pfmeaViewerDoc, setPfmeaViewerDoc] = useState(null);

  useEffect(() => {
    const unit = selectedUnit || doc?.unit || 'Bawal';
    let mounted = true;
    processAuditApi
      .getAuditorPlanEntries({ unit })
      .then((rows) => {
        if (mounted && Array.isArray(rows)) setAuditorPlanEntries(rows);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [selectedUnit, doc?.unit]);

  const departmentOptions = useMemo(() => {
    const set = new Set();
    dbEmployees.forEach((emp) => {
      if (emp.department) set.add(emp.department.trim());
    });
    if (data.department && String(data.department).trim()) {
      set.add(String(data.department).trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [dbEmployees, data.department]);

  const connectedPlanAuditors = useMemo(() => {
    const targetProcess = String(data.processName || doc?.processName || doc?.manufacturingProcessModel || '').trim().toLowerCase();
    const targetCp = String(data.controlPlanLink?.title || data.controlPlan || doc?.controlPlan || '').trim().toLowerCase();
    const matchedNames = new Set();

    const extractNamesFromSheetValues = (sheetValues) => {
      if (!sheetValues || typeof sheetValues !== 'object') return;
      for (let r = 4; r <= 50; r += 1) {
        const rowProcess = String(sheetValues[`B${r}`] || '').replace(/\s+/g, ' ').trim().toLowerCase();
        const rowCp = String(sheetValues[`C${r}`] || '').replace(/\s+/g, ' ').trim().toLowerCase();
        const rowAuditors = String(sheetValues[`E${r}`] || '').trim();
        if (!rowAuditors) continue;
        const processMatch = targetProcess && rowProcess && (rowProcess === targetProcess || targetProcess.includes(rowProcess) || rowProcess.includes(targetProcess));
        const cpMatch = targetCp && rowCp && (rowCp === targetCp || targetCp.includes(rowCp) || rowCp.includes(targetCp));
        if (processMatch || cpMatch) {
          rowAuditors.split(',').map((s) => s.trim()).filter(Boolean).forEach((n) => matchedNames.add(n));
        }
      }
    };

    auditorPlanEntries.forEach((entry) => {
      extractNamesFromSheetValues(entry?.sheet_values || entry?.sheetValues);
    });

    if (matchedNames.size === 0 && doc?.auditorName) {
      String(doc.auditorName).split(',').map((s) => s.trim()).filter(Boolean).forEach((n) => matchedNames.add(n));
    }

    return Array.from(matchedNames).map((name, idx) => {
      const empMatch = dbEmployees.find((e) => e.name.toLowerCase() === name.toLowerCase());
      return empMatch || { id: `plan-auditor-${idx}-${name}`, name, code: '', department: '' };
    });
  }, [auditorPlanEntries, dbEmployees, data.processName, data.controlPlan, data.controlPlanLink, doc?.processName, doc?.manufacturingProcessModel, doc?.controlPlan, doc?.auditorName]);

  useEffect(() => {
    let mounted = true;
    setEmployeesLoading(true);
    employeeApi
      .getAll()
      .then((emps) => {
        if (!mounted || !Array.isArray(emps)) return;
        const normalized = emps
          .map((emp, idx) => {
            const name = String(emp?.name || emp?.fullName || emp?.username || '').trim();
            if (!name) return null;
            const code = String(emp?.employeeId || emp?.empId || emp?.code || '').trim();
            const rawDept = emp?.department || emp?.dept || emp?.departmentName || emp?.section || '';
            const department =
              typeof rawDept === 'object' && rawDept !== null
                ? String(rawDept.name || rawDept.title || '').trim()
                : String(rawDept || '').trim();
            return { id: emp?.id || emp?._id || `${name}-${idx}`, name, code, department };
          })
          .filter(Boolean);
        setDbEmployees(normalized);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setEmployeesLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const peControlPlanModels = React.useMemo(() => {
    if (!cpPicker.isOpen) return [];
    return loadPeControlPlanModels();
  }, [cpPicker.isOpen]);

  const pePfmeaModels = React.useMemo(() => {
    if (!pfmeaPicker.isOpen) return [];
    return loadPePfmeaModels();
  }, [pfmeaPicker.isOpen]);

  useEffect(() => {
    if (doc?.sheetData && Array.isArray(doc.sheetData.checkPoints)) {
      setData(doc.sheetData);
    } else {
      setData(doc?.blankCheckSheet ? getBlankCheckSheetData() : getDefaultCheckSheetData(doc));
    }
  }, [doc?.id]);

  const updateField = (field, val) => {
    setData((prev) => ({ ...prev, [field]: val }));
  };

  const currentAuditUser = React.useMemo(() => getCurrentAuditUser(), []);
  const [sendMailModalState, setSendMailModalState] = useState({
    isOpen: false,
    sheetMeta: null,
    title: '',
  });
  const [isSubmittingMail, setIsSubmittingMail] = useState(false);
  const [rejectModal, setRejectModal] = useState({ isOpen: false, reason: '' });

  const getActorLabel = () => {
    const rawName = String(currentAuditUser?.name || 'Approver').trim();
    const empId = String(currentAuditUser?.employeeId || '').trim();
    return empId && !rawName.toLowerCase().includes(empId.toLowerCase())
      ? `${rawName} (${empId})`
      : rawName;
  };

  const getActionDateTime = () =>
    new Date().toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

  const handleOpenSubmitAndMail = async () => {
    if (isSubmittingMail) return;

    // Validate 4 mandatory points before submitting
    const requiredPoints = [
      { key: 'sustenanceCheck', label: '1. Sustenance Check Of Previous Audit NC / C/measures' },
      { key: 'customerComplainReview', label: '2. Review Of Previous Customer complain C/measures' },
      { key: 'qualityImprovementSuggestions', label: '3. Suggestion for Quality Improvement Points' },
      { key: 'kaizenPokaYokeSuggestions', label: '4. Suggestion for Kaizen / Poka Yoke (if any)' },
    ];
    const missingPoints = requiredPoints.filter((p) => !String(data[p.key] || '').trim());
    if (missingPoints.length > 0) {
      showToast?.(`Please fill all 4 mandatory points before submitting: ${missingPoints[0].label}`);
      return;
    }

    const actorLabel = getActorLabel();
    const resolvedTitle = doc?.isNewProcessWiseSheet
      ? String(data.processName || '').trim() || doc?.title || 'Process Audit Check Sheet'
      : doc?.title || data.processName || 'Process Audit Check Sheet';
    const mfgModel = doc?.manufacturingProcessModel || resolvedTitle || '';
    const cpTitle = data.controlPlanLink?.title || data.controlPlan || '';

    setIsSubmittingMail(true);
    try {
      await processAuditApi.updateCheckSheet(doc?.id || 'checksheet', {
        title: resolvedTitle,
        code: data.refCode || doc?.code || '',
        revNo: data.revNo || doc?.revNo || '',
        department: data.department || doc?.department || '',
        manufacturingProcessModel: mfgModel,
        controlPlan: cpTitle,
        auditorName: data.auditor || '',
        sheetData: data,
      }).catch((err) => {
        console.warn('Check sheet DB save warning:', err);
      });

      if (onCheckSheetSubmitted) {
        await onCheckSheetSubmitted({
          docId: doc?.id || 'checksheet',
          unit: selectedUnit || doc?.unit || 'Bawal',
          title: resolvedTitle,
          code: data.refCode || doc?.code || '',
          revNo: data.revNo || doc?.revNo || '',
          revDate: data.revDate || '',
          submittedBy: actorLabel,
          snapshotValues: data,
          snapshotMeta: {
            isNewProcessWiseSheet: Boolean(doc?.isNewProcessWiseSheet),
            manufacturingProcessModel: mfgModel,
            controlPlan: cpTitle,
            auditorName: data.auditor || '',
            submittedDate: new Date().toISOString().slice(0, 10),
            fourPoints: {
              sustenanceCheck: data.sustenanceCheck,
              customerComplainReview: data.customerComplainReview,
              qualityImprovementSuggestions: data.qualityImprovementSuggestions,
              kaizenPokaYokeSuggestions: data.kaizenPokaYokeSuggestions,
            },
          },
        });
      }
      showToast?.('✓ Check Sheet submitted to Revision -> Pending');
    } catch (err) {
      showToast?.(err?.message || 'Failed to submit Check Sheet');
      return;
    } finally {
      setIsSubmittingMail(false);
    }

    setSendMailModalState({
      isOpen: true,
      title: data.processName
        ? `${data.refCode || 'CHK'} - ${data.processName}`
        : doc?.title || 'Process Audit Check Sheet',
      sheetMeta: {
        id: doc?.id || 'checksheet',
        title: doc?.title || data.processName || 'Process Audit Check Sheet',
        code: data.refCode || doc?.code || '',
        unit: selectedUnit || doc?.unit || 'Bawal',
        formKey: 'Process Audit Check Sheet',
        submittedBy: actorLabel,
        status: 'Pending',
      },
    });
  };

  const handleApproveAuditee = () => {
    const actorLabel = getActorLabel();
    const actionDateTime = getActionDateTime();
    updateField('auditeeSign', `Approved | ${actorLabel} | ${actionDateTime}`);
    showToast?.(`✓ Check Sheet Approved by ${actorLabel}`);
  };

  const handleConfirmRejectAuditee = (e) => {
    e.preventDefault();
    const trimmed = rejectModal.reason.trim();
    if (!trimmed) return;
    const actorLabel = getActorLabel();
    const actionDateTime = getActionDateTime();
    updateField('auditeeSign', `Rejected | ${actorLabel} | ${actionDateTime}\nReason: ${trimmed}`);
    setRejectModal({ isOpen: false, reason: '' });
    showToast?.(`✗ Check Sheet Rejected by ${actorLabel}`);
  };

  const toggleShift = (shiftKey) => {
    setData((prev) => ({
      ...prev,
      shifts: {
        ...prev.shifts,
        [shiftKey]: !prev.shifts[shiftKey],
      },
    }));
  };

  const updateCheckPoint = (id, field, val) => {
    setData((prev) => ({
      ...prev,
      checkPoints: prev.checkPoints.map((cp) =>
        cp.id === id ? { ...cp, [field]: val } : cp
      ),
    }));
  };

  const forwardingSheetPromiseRef = useRef(null);

  const forwardCheckPointToNcList = useCallback(async (cp) => {
    const checkPointText = String(cp?.checkPoint || '').trim();
    if (!cp || !checkPointText) return;
    const unit = selectedUnit || doc?.unit || 'Bawal';
    const sheetUid = `nc_weekly_forwarded_${unit}`;
    const sourceCheckSheetId = String(doc?.id || 'default_check_sheet');
    const sourceCheckPointId = String(cp.id);
    const rowUid = `nc_fwd_${unit}_${sourceCheckSheetId}_${sourceCheckPointId}`;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    try {
      const ensureSheet = async () => {
        const existingSheets = await processAuditApi.getNcSheets({ unit }).catch(() => []);
        const foundSheet = Array.isArray(existingSheets)
          ? existingSheets.find(
              (s) =>
                (s.sheet_uid || s.id) === sheetUid ||
                s.title === 'Process Audit Check Sheet - Forwarded NCs'
            )
          : null;
        if (foundSheet) return foundSheet.sheet_uid || foundSheet.id;

        await processAuditApi.createNcSheet({
          sheetUid,
          unit,
          year: now.getFullYear(),
          monthIdx: now.getMonth(),
          title: 'Process Audit Check Sheet - Forwarded NCs',
          sheetDate: todayStr,
        });
        return sheetUid;
      };

      if (!forwardingSheetPromiseRef.current) {
        forwardingSheetPromiseRef.current = ensureSheet().finally(() => {
          forwardingSheetPromiseRef.current = null;
        });
      }
      const targetSheetUid = await forwardingSheetPromiseRef.current;

      const existingRows = await processAuditApi.getNcRows({ sheetUid: targetSheetUid, unit }).catch(() => []);
      const alreadyForwarded = Array.isArray(existingRows) && existingRows.some((r) => String(r.id) === rowUid);

      if (alreadyForwarded) return;

      await processAuditApi.createNcRow({
        sheetUid: targetSheetUid,
        unit,
        row: {
          id: rowUid,
          auditDate: todayStr,
          observations: checkPointText,
        },
      });

      showToast?.('✓ Observation forwarded to NC-List → Weekly');
    } catch (err) {
      console.warn('NC-List forwarding warning:', err);
    }
  }, [selectedUnit, doc?.unit, doc?.id, showToast]);

  const setNcrStatus = (id, status) => {
    const targetCp = data.checkPoints.find((cp) => cp.id === id);
    const nextStatus = targetCp && targetCp.ncrStatus === status ? '' : status;
    setData((prev) => ({
      ...prev,
      checkPoints: prev.checkPoints.map((cp) =>
        cp.id === id ? { ...cp, ncrStatus: nextStatus } : cp
      ),
    }));
    if (targetCp && ['Major', 'Minor', 'Improvement'].includes(nextStatus)) {
      forwardCheckPointToNcList(targetCp);
    }
  };

  const handleAddCheckPoint = () => {
    const nextSNo = data.checkPoints.length + 1;
    const newItem = {
      id: Date.now(),
      sNo: nextSNo,
      checkPoint: '',
      requirement: '',
      evidence: '',
      observation: '',
      ncrStatus: '',
      remarks: '',
    };
    setData((prev) => ({
      ...prev,
      checkPoints: [...prev.checkPoints, newItem],
    }));
    showToast?.('Added new check item');
  };

  const handleDeleteCheckPoint = (id) => {
    if (data.checkPoints.length <= 1) {
      showToast?.('At least one checkpoint must remain');
      return;
    }
    setData((prev) => {
      const filtered = prev.checkPoints.filter((cp) => cp.id !== id);
      return {
        ...prev,
        checkPoints: filtered.map((cp, idx) => ({ ...cp, sNo: idx + 1 })),
      };
    });
    showToast?.('Removed check item');
  };

  const handleResetToStandard = () => {
    if (window.confirm('Reset this check sheet to standard template values?')) {
      const reset = doc?.blankCheckSheet ? getBlankCheckSheetData() : getDefaultCheckSheetData(doc);
      setData(reset);
      showToast?.('Reset to standard template');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <main className="fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-200/90">
      {/* Top Controls Bar */}
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-300 bg-white px-3 md:px-5 shadow-xs z-30 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 hover:text-slate-900 transition active:scale-95 cursor-pointer shadow-xs border border-slate-200"
            title="Back to Process Audit List"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          </div>

        <div className="flex items-center gap-2">
          <div className="hidden lg:flex items-center gap-1 text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
            <CheckCircle2 className="h-3 w-3" />
            <span>Auto-saved</span>
          </div>

          <button
            type="button"
            onClick={handleAddCheckPoint}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition cursor-pointer"
            title="Add Check Item"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Add Item</span>
          </button>

          {Boolean(doc?.isRevisionSnapshot || doc?.isOldProcedure || doc?.readOnly) ? (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              View Only
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={handleResetToStandard}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                title="Reset to standard defaults"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>

              <button
                type="button"
                onClick={handleOpenSubmitAndMail}
                disabled={isSubmittingMail}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
                title="Submit Check Sheet & Send Mail"
              >
                {isSubmittingMail ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{isSubmittingMail ? 'Submitting...' : 'Submit & Mail'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
            title="Print or Save PDF"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      <FormZoomControls /></header>

      {/* Main Viewport: Block container that allows natural vertical flow without clipping child height */}
      <div className="w-full flex-1 overflow-x-auto overflow-y-auto p-2 sm:p-3 pb-6">
        {/* Table wrapper centered horizontally */}
        <div
          className={`mx-auto w-full min-w-[900px] shadow-lg bg-white mb-4 ${
            Boolean(doc?.isRevisionSnapshot || doc?.isOldProcedure || doc?.readOnly)
              ? 'pointer-events-none'
              : ''
          }`}
        >
          
          {/* Entire form is ONE single table with borderCollapse and outer border on all 4 sides */}
          <table
            className="w-full border-collapse bg-white text-black text-[13px] leading-tight select-text"
            style={{
              borderCollapse: 'collapse',
              border: '2.5px solid #000000',
              tableLayout: 'fixed',
              width: '100%',
            }}
          >
            <colgroup>
              <col style={{ width: '4.9107%' }} />
              <col style={{ width: '23.2143%' }} />
              <col style={{ width: '33.9286%' }} />
              <col style={{ width: '5.3571%' }} />
              <col style={{ width: '5.3571%' }} />
              <col style={{ width: '5.3571%' }} />
              <col style={{ width: '8.0357%' }} />
              <col style={{ width: '13.8393%' }} />
            </colgroup>
            <tbody>
              {/* Selected Manufacturing Process / Models Top Banner */}
              {(doc?.manufacturingProcessModel || doc?.title || data.processName) && (
                <tr>
                  <td colSpan={8} className="border border-black bg-emerald-50/70 px-3 py-1.5 text-left text-[12px] font-bold text-slate-900">
                    <span className="text-emerald-800 uppercase tracking-wide mr-2">Manufacturing Process / Models:</span>
                    <span>{doc?.manufacturingProcessModel || doc?.title || data.processName}</span>
                  </td>
                </tr>
              )}

              {/* 1. TOP DOC CODE ROW */}
              <tr>
                <td colSpan={3} className="border border-black p-2 pl-3 font-bold text-[12px]">
                  <input
                    type="text"
                    value={data.refCode}
                    onChange={(e) => updateField('refCode', e.target.value)}
                    className="font-bold focus:outline-none w-44 uppercase bg-transparent"
                    aria-label="Document Code"
                  />
                </td>
                <td colSpan={3} className="border border-black p-2 text-center font-bold text-[12px]">
                  <span className="font-bold mr-1">Rev.No</span>
                  <input
                    type="text"
                    value={data.revNo}
                    onChange={(e) => updateField('revNo', e.target.value)}
                    className="font-bold focus:outline-none w-24 text-center bg-transparent"
                    aria-label="Revision Number"
                  />
                </td>
                <td colSpan={2} className="border border-black p-2 pr-3 text-right font-bold text-[12px]">
                  <span className="font-bold mr-1">Rev. date:</span>
                  <input
                    type="text"
                    value={data.revDate}
                    onChange={(e) => updateField('revDate', e.target.value)}
                    className="font-bold focus:outline-none w-24 text-right bg-transparent"
                    aria-label="Revision Date"
                  />
                </td>
              </tr>

              {/* 2. MAIN TITLE BANNER */}
              <tr className="bg-slate-50/60">
                <td colSpan={8} className="border-t-2 border-b-2 border-black py-2.5 text-center">
                  <h1 className="text-[18px] sm:text-[20px] font-black tracking-wider text-black uppercase m-0">
                    PROCESS AUDIT CHECK SHEET
                  </h1>
                </td>
              </tr>

              {/* 3. HEADER ROW 1: Department & Date */}
              <tr>
                <td colSpan={2} className="border border-black p-2 pl-3 font-bold bg-slate-50/50">
                  Department:
                </td>
                <td className="border border-black p-1.5">
                  <select
                    value={data.department}
                    onChange={(e) => updateField('department', e.target.value)}
                    className="w-full font-semibold focus:outline-none bg-transparent px-1 uppercase cursor-pointer"
                    aria-label="Department"
                  >
                    <option value="">-- Select Department --</option>
                    {departmentOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </td>
                <td colSpan={2} className="border border-black p-2 text-center font-bold bg-slate-50/50">
                  Date:
                </td>
                <td colSpan={3} className="border border-black p-1.5 pr-2">
                  <input
                    type="date"
                    value={data.date}
                    onChange={(e) => updateField('date', e.target.value)}
                    className="font-semibold focus:outline-none bg-transparent px-1 w-full"
                    aria-label="Audit Date"
                  />
                </td>
              </tr>

              {/* 4. HEADER ROW 2: Process Name & Shift Checkboxes */}
              <tr>
                <td colSpan={2} className="border border-black p-2 pl-3 font-bold bg-slate-50/50">
                  Process Name :
                </td>
                <td className="border border-black p-1.5">
                  <input
                    type="text"
                    value={data.processName}
                    onChange={(e) => updateField('processName', e.target.value)}
                    className="w-full font-bold focus:outline-none bg-transparent px-1 uppercase"
                    placeholder="STORE"
                    aria-label="Process Name"
                  />
                </td>
                <td colSpan={2} className="border border-black p-2 text-center font-bold bg-slate-50/50">
                  Shift
                </td>
                <td className="border border-black p-1 text-center font-bold hover:bg-slate-50">
                  <label className="flex items-center justify-center gap-1.5 cursor-pointer">
                    <span>A</span>
                    <input
                      type="checkbox"
                      checked={data.shifts.A}
                      onChange={() => toggleShift('A')}
                      className="h-3.5 w-3.5 border-black rounded-none cursor-pointer"
                      aria-label="Shift A"
                    />
                  </label>
                </td>
                <td className="border border-black p-1 text-center font-bold hover:bg-slate-50">
                  <label className="flex items-center justify-center gap-1.5 cursor-pointer">
                    <span>B</span>
                    <input
                      type="checkbox"
                      checked={data.shifts.B}
                      onChange={() => toggleShift('B')}
                      className="h-3.5 w-3.5 border-black rounded-none cursor-pointer"
                      aria-label="Shift B"
                    />
                  </label>
                </td>
                <td className="border border-black p-1 text-center font-bold hover:bg-slate-50">
                  <label className="flex items-center justify-center gap-1.5 cursor-pointer">
                    <span>G</span>
                    <input
                      type="checkbox"
                      checked={data.shifts.G}
                      onChange={() => toggleShift('G')}
                      className="h-3.5 w-3.5 border-black rounded-none cursor-pointer"
                      aria-label="Shift G"
                    />
                  </label>
                </td>
              </tr>

              {/* 5. HEADER ROW 3: Auditor & Start Times */}
              <tr>
                <td colSpan={2} className="border border-black p-2 pl-3 font-bold bg-slate-50/50">
                  Auditor:
                </td>
                <td className="border border-black p-1.5">
                  <EmployeeMultiSelectDropdown
                    value={data.auditor}
                    onChange={(val) => updateField('auditor', val)}
                    employees={connectedPlanAuditors}
                    loading={employeesLoading}
                    placeholder={connectedPlanAuditors.length > 0 ? 'Select Auditor(s)...' : 'No auditors assigned in Auditor Plan row'}
                    ariaLabel="Auditor Name"
                  />
                </td>
                <td colSpan={2} className="border border-black p-1.5 font-bold text-center bg-slate-50/50 text-[10.5px]">
                  Start Time (A)
                </td>
                <td className="border border-black p-1">
                  <input
                    type="text"
                    value={data.startTimeA}
                    onChange={(e) => updateField('startTimeA', e.target.value)}
                    className="w-full text-center focus:outline-none bg-transparent"
                    aria-label="Start Time A"
                  />
                </td>
                <td className="border border-black p-1.5 font-bold text-center bg-slate-50/50 text-[10.5px]">
                  Start Time (B)
                </td>
                <td className="border border-black p-1">
                  <input
                    type="text"
                    value={data.startTimeB}
                    onChange={(e) => updateField('startTimeB', e.target.value)}
                    className="w-full text-center focus:outline-none bg-transparent"
                    aria-label="Start Time B"
                  />
                </td>
              </tr>

              {/* 6. HEADER ROW 4: Auditees & Finish Times */}
              <tr>
                <td colSpan={2} className="border border-black p-2 pl-3 font-bold bg-slate-50/50">
                  Auditees:
                </td>
                <td className="border border-black p-1.5">
                  <EmployeeMultiSelectDropdown
                    value={data.auditees}
                    onChange={(val) => updateField('auditees', val)}
                    employees={dbEmployees}
                    loading={employeesLoading}
                    placeholder="Select Auditee(s)..."
                    ariaLabel="Auditees"
                  />
                </td>
                <td colSpan={2} className="border border-black p-1.5 font-bold text-center bg-slate-50/50 text-[10.5px]">
                  Finish Time (A)
                </td>
                <td className="border border-black p-1">
                  <input
                    type="text"
                    value={data.finishTimeA}
                    onChange={(e) => updateField('finishTimeA', e.target.value)}
                    className="w-full text-center focus:outline-none bg-transparent"
                    aria-label="Finish Time A"
                  />
                </td>
                <td className="border border-black p-1.5 font-bold text-center bg-slate-50/50 text-[10.5px]">
                  Finish Time (B)
                </td>
                <td className="border border-black p-1">
                  <input
                    type="text"
                    value={data.finishTimeB}
                    onChange={(e) => updateField('finishTimeB', e.target.value)}
                    className="w-full text-center focus:outline-none bg-transparent"
                    aria-label="Finish Time B"
                  />
                </td>
              </tr>

              {/* 7. HEADER ROW 5: Part Modal & PFMEA Plan */}
              <tr>
                <td colSpan={2} className="border border-black p-2 pl-3 font-bold bg-slate-50/50">
                  Part Modal:
                </td>
                <td className="border border-black p-1.5">
                  <input
                    type="text"
                    value={data.partModal}
                    onChange={(e) => updateField('partModal', e.target.value)}
                    className="w-full font-semibold focus:outline-none bg-transparent px-1"
                    placeholder="YHB, YED, ISUZU"
                    aria-label="Part Model"
                  />
                </td>
                <td colSpan={2} className="border border-black p-2 text-center font-bold bg-slate-50/50">
                  PFMEA Plan:
                </td>
                <td colSpan={3} className="border border-black p-1.5">
                  <PlanAttachmentCell
                    attachedSheet={data.pfmeaPlanLink}
                    labelValue={data.pfmeaPlan}
                    placeholder="Select PFMEA Plan"
                    selectTitle="Select PFMEA Plan from PE-Documents"
                    removeTitle="Remove attached PFMEA Plan sheet"
                    onOpenViewer={(sheet) => setPfmeaViewerDoc(sheet)}
                    onOpenPicker={(el) => setPfmeaPicker({ isOpen: true, selectedModelId: '', anchorEl: el })}
                    onRequestRemove={() => setPfmeaRemoveConfirmOpen(true)}
                  />
                </td>
              </tr>

              {/* 8. HEADER ROW 6: Control Plan & Latest Rev Date */}
              <tr>
                <td colSpan={2} className="border border-black p-2 pl-3 font-bold bg-slate-50/50">
                  Control Plan:
                </td>
                <td className="border border-black p-1.5">
                  <PlanAttachmentCell
                    attachedSheet={data.controlPlanLink}
                    labelValue={data.controlPlan}
                    placeholder="Select Control Plan"
                    selectTitle="Select Control Plan from PE-Documents"
                    removeTitle="Remove attached Control Plan sheet"
                    onOpenViewer={(sheet) => setCpViewerDoc(sheet)}
                    onOpenPicker={(el) => setCpPicker({ isOpen: true, selectedModelId: '', anchorEl: el })}
                    onRequestRemove={() => setCpRemoveConfirmOpen(true)}
                  />
                </td>
                <td colSpan={2} className="border border-black p-2 text-center font-bold bg-slate-50/50 text-[10px]">
                  Latest Rev No/Rev Date:
                </td>
                <td colSpan={3} className="border border-black p-1.5">
                  <input
                    type="text"
                    value={data.latestRevControl}
                    onChange={(e) => updateField('latestRevControl', e.target.value)}
                    className="w-full font-semibold focus:outline-none bg-transparent px-1"
                    placeholder="Rev: 04 / 15.01.2026"
                    aria-label="Control Plan Revision"
                  />
                </td>
              </tr>

              {/* 9. HEADER ROW 7: PFMEA Latest Rev */}
              <tr>
                <td colSpan={2} className="border border-black p-2 pl-3 font-bold bg-slate-50/50 text-[10px]">
                  Latest Rev No/Rev Date:
                </td>
                <td className="border border-black p-1.5">
                  <input
                    type="text"
                    value={data.latestRevPfmea}
                    onChange={(e) => updateField('latestRevPfmea', e.target.value)}
                    className="w-full font-semibold focus:outline-none bg-transparent px-1"
                    placeholder="Rev: 06 / 12.12.2022"
                    aria-label="PFMEA Revision"
                  />
                </td>
                <td colSpan={5} className="border border-black bg-slate-50/20" />
              </tr>

              {/* 10. CHECKPOINTS TABLE HEADERS */}
              <tr className="bg-slate-100 font-bold text-center">
                <th rowSpan={2} className="border border-black p-2 text-center font-bold">
                  S. No.
                </th>
                <th rowSpan={2} className="border border-black p-2 text-left pl-3 font-bold">
                  Check Points
                </th>
                <th rowSpan={2} className="border border-black p-2 text-left pl-3 font-bold">
                  Actual Status / Observations
                </th>
                <th colSpan={4} className="border border-black p-1 text-center font-bold">
                  NCR Status
                </th>
                <th rowSpan={2} className="border border-black p-2 text-center font-bold">
                  Remarks
                </th>
              </tr>
              <tr className="bg-slate-50 font-bold text-center text-[10px]">
                <th className="border border-black p-1">OK</th>
                <th className="border border-black p-1">Major</th>
                <th className="border border-black p-1">Minor</th>
                <th className="border border-black p-1">Improvement</th>
              </tr>

              {/* 11. CHECKPOINTS ROWS */}
              {data.checkPoints.map((cp) => (
                <tr key={cp.id} className="hover:bg-slate-50/60 group">
                  {/* S.No */}
                  <td className="border border-black p-2 text-center font-bold align-top text-xs text-slate-800">
                    {cp.sNo}
                  </td>

                  {/* Check Point */}
                  <td className="border border-black p-2 align-top text-slate-900 font-semibold leading-relaxed">
                    <AutoResizeTextarea
                      value={cp.checkPoint}
                      onChange={(e) => updateCheckPoint(cp.id, 'checkPoint', e.target.value)}
                      className="w-full font-semibold focus:outline-none bg-transparent leading-relaxed"
                      minRows={3}
                      aria-label={`Check Point ${cp.sNo}`}
                    />
                  </td>

                  {/* Actual Status / Observations */}
                  <td className="border border-black p-2 align-top text-slate-800 space-y-1">
                    <div>
                      <span className="font-bold block text-slate-900">Requirment:-</span>
                      <AutoResizeTextarea
                        value={cp.requirement}
                        onChange={(e) => updateCheckPoint(cp.id, 'requirement', e.target.value)}
                        className="w-full focus:outline-none bg-transparent pl-1 text-[11px]"
                        minRows={2}
                        aria-label={`Requirement ${cp.sNo}`}
                      />
                    </div>
                    <div>
                      <span className="font-bold block text-slate-900">Evidance:-</span>
                      <AutoResizeTextarea
                        value={cp.evidence}
                        onChange={(e) => updateCheckPoint(cp.id, 'evidence', e.target.value)}
                        className="w-full focus:outline-none bg-transparent pl-1 text-[11px]"
                        minRows={2}
                        aria-label={`Evidence ${cp.sNo}`}
                      />
                    </div>
                    <div>
                      <span className="font-bold block text-slate-900">Observation:-</span>
                      <AutoResizeTextarea
                        value={cp.observation}
                        onChange={(e) => updateCheckPoint(cp.id, 'observation', e.target.value)}
                        className="w-full focus:outline-none bg-transparent pl-1 text-[11px]"
                        minRows={2}
                        aria-label={`Observation ${cp.sNo}`}
                      />
                    </div>
                  </td>

                  {/* NCR Status: OK */}
                  <td
                    className="border border-black p-2 text-center align-middle cursor-pointer hover:bg-emerald-50/50"
                    title="Mark as OK"
                  >
                    <input
                      type="checkbox"
                      checked={cp.ncrStatus === 'OK'}
                      onChange={(e) => { e.stopPropagation(); setNcrStatus(cp.id, 'OK'); }}
                      className="h-4 w-4 border-black rounded-none cursor-pointer"
                      aria-label={`OK for row ${cp.sNo}`}
                    />
                  </td>

                  {/* NCR Status: Major */}
                  <td
                    className="border border-black p-2 text-center align-middle cursor-pointer hover:bg-red-50/50"
                    title="Mark as Major NC"
                  >
                    <input
                      type="checkbox"
                      checked={cp.ncrStatus === 'Major'}
                      onChange={(e) => { e.stopPropagation(); setNcrStatus(cp.id, 'Major'); }}
                      className="h-4 w-4 border-black rounded-none cursor-pointer text-red-600"
                      aria-label={`Major NC for row ${cp.sNo}`}
                    />
                  </td>

                  {/* NCR Status: Minor */}
                  <td
                    className="border border-black p-2 text-center align-middle cursor-pointer hover:bg-amber-50/50"
                    title="Mark as Minor NC"
                  >
                    <input
                      type="checkbox"
                      checked={cp.ncrStatus === 'Minor'}
                      onChange={(e) => { e.stopPropagation(); setNcrStatus(cp.id, 'Minor'); }}
                      className="h-4 w-4 border-black rounded-none cursor-pointer text-amber-600"
                      aria-label={`Minor NC for row ${cp.sNo}`}
                    />
                  </td>

                  {/* NCR Status: Improvement */}
                  <td
                    className="border border-black p-2 text-center align-middle cursor-pointer hover:bg-blue-50/50"
                    title="Mark as Improvement Opportunity"
                  >
                    <input
                      type="checkbox"
                      checked={cp.ncrStatus === 'Improvement'}
                      onChange={(e) => { e.stopPropagation(); setNcrStatus(cp.id, 'Improvement'); }}
                      className="h-4 w-4 border-black rounded-none cursor-pointer text-blue-600"
                      aria-label={`Improvement for row ${cp.sNo}`}
                    />
                  </td>

                  {/* Remarks */}
                  <td className="border border-black p-2 align-top relative">
                    <AutoResizeTextarea
                      value={cp.remarks}
                      onChange={(e) => updateCheckPoint(cp.id, 'remarks', e.target.value)}
                      className="w-full focus:outline-none bg-transparent text-[11px]"
                      minRows={3}
                      placeholder="Remarks..."
                      aria-label={`Remarks for row ${cp.sNo}`}
                    />
                    {data.checkPoints.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCheckPoint(cp.id)}
                        className="absolute right-1 bottom-1 text-slate-300 hover:text-red-600 p-1 opacity-0 group-hover:opacity-100 transition print:hidden"
                        title="Delete row"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}

              {/* 12. 1. SUSTENANCE CHECK ROW */}
              <tr>
                <td colSpan={8} className="border border-black p-3 bg-white">
                  <span className="font-bold block text-slate-900 mb-1">
                    1.Sustenance Check Of Previous Audit NC / C/measures
                  </span>
                  <AutoResizeTextarea
                    value={data.sustenanceCheck}
                    onChange={(e) => updateField('sustenanceCheck', e.target.value)}
                    minRows={2}
                    className="w-full focus:outline-none bg-transparent pl-1 text-[11px] leading-relaxed"
                    aria-label="Sustenance Check"
                  />
                </td>
              </tr>

              {/* 13. 2. REVIEW OF PREVIOUS CUSTOMER COMPLAINTS */}
              <tr>
                <td colSpan={8} className="border border-black p-3 bg-white">
                  <span className="font-bold block text-slate-900 mb-1">
                    2. Review Of Previous Customer complain C/measures :
                  </span>
                  <AutoResizeTextarea
                    value={data.customerComplainReview}
                    onChange={(e) => updateField('customerComplainReview', e.target.value)}
                    minRows={2}
                    className="w-full focus:outline-none bg-transparent pl-1 text-[11px] leading-relaxed"
                    aria-label="Customer Complain Review"
                  />
                </td>
              </tr>

              {/* 14. 3. SUGGESTIONS FOR QUALITY IMPROVEMENT */}
              <tr>
                <td colSpan={8} className="border border-black p-3 bg-white">
                  <span className="font-bold block text-slate-900 mb-1">
                    3. Suggestion for Quality Improvement Points :
                  </span>
                  <AutoResizeTextarea
                    value={data.qualityImprovementSuggestions}
                    onChange={(e) => updateField('qualityImprovementSuggestions', e.target.value)}
                    minRows={2}
                    className="w-full focus:outline-none bg-transparent pl-1 text-[11px] leading-relaxed"
                    aria-label="Quality Improvement Suggestions"
                  />
                </td>
              </tr>

              {/* 15. 4. SUGGESTIONS FOR KAIZEN / POKA YOKE */}
              <tr>
                <td colSpan={8} className="border border-black p-3 bg-white">
                  <span className="font-bold block text-slate-900 mb-1">
                    4. Suggestion for Kaizen / Poka Yoke (if any) :
                  </span>
                  <AutoResizeTextarea
                    value={data.kaizenPokaYokeSuggestions}
                    onChange={(e) => updateField('kaizenPokaYokeSuggestions', e.target.value)}
                    minRows={2}
                    className="w-full focus:outline-none bg-transparent pl-1 text-[11px] leading-relaxed"
                    aria-label="Kaizen Poka Yoke Suggestions"
                  />
                </td>
              </tr>

              {/* 16. NOTE ROW WITH INLINE ADD CHECK ITEM BUTTON */}
              <tr className="bg-slate-50/50">
                <td colSpan={8} className="border border-black p-2.5 px-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-900">
                      Note: Pls add new check items if found applicable to this process
                    </span>
                    <button
                      type="button"
                      onClick={handleAddCheckPoint}
                      className="print:hidden text-[11px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer bg-white px-2.5 py-1 rounded border border-slate-300 shadow-2xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Check Item</span>
                    </button>
                  </div>
                </td>
              </tr>

              {/* 17. SIGNATURES ROW */}
              <tr>
                <td colSpan={3} className="border border-black p-3 pl-3 align-bottom">
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-slate-800 whitespace-nowrap">Auditor Sign:</span>
                    <input
                      type="text"
                      value={data.auditorSign}
                      onChange={(e) => updateField('auditorSign', e.target.value)}
                      className="w-full font-semibold focus:outline-none bg-transparent"
                      aria-label="Auditor Signature"
                    />
                  </div>
                </td>
                <td colSpan={3} className="border border-black p-3 pl-3 align-bottom">
                  {(() => {
                    const rawSign = String(data.auditeeSign || '');
                    if (rawSign.startsWith('Approved | ')) {
                      const [, personName = '', actionDateTime = ''] = rawSign.split(' | ');
                      return (
                        <div className="flex flex-col gap-1">
                          <span className="font-bold text-slate-800 whitespace-nowrap">Auditee Sign:</span>
                          <div className="flex flex-col items-start justify-center gap-0.5 px-2.5 py-1.5 text-[11px] bg-emerald-50/80 rounded border border-emerald-200 w-full">
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                              Approved
                            </span>
                            <span className="text-slate-600 font-medium leading-tight">{actionDateTime}</span>
                            <span className="text-slate-900 font-bold leading-tight">{personName}</span>
                          </div>
                        </div>
                      );
                    }
                    if (rawSign.startsWith('Rejected | ')) {
                      const [firstLine = '', ...restLines] = rawSign.split('\n');
                      const [, personName = '', actionDateTime = ''] = firstLine.split(' | ');
                      const reason = restLines.join(' ').replace(/^reason\s*(?:of rejection)?\s*:\s*/i, '');
                      return (
                        <div className="flex flex-col gap-1">
                          <span className="font-bold text-slate-800 whitespace-nowrap">Auditee Sign:</span>
                          <div className="flex flex-col items-start justify-center gap-0.5 px-2.5 py-1.5 text-[11px] bg-rose-50/80 rounded border border-rose-200 w-full">
                            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                              Rejected
                            </span>
                            <span className="text-slate-600 font-medium leading-tight">{actionDateTime}</span>
                            <span className="text-slate-900 font-bold leading-tight">{personName}</span>
                            <span className="text-[10.5px] text-rose-800 whitespace-pre-wrap break-words leading-tight">
                              <span className="font-semibold">Reason:</span> {reason}
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="flex items-center gap-1">
                        <span className="font-bold text-slate-800 whitespace-nowrap">Auditee Sign:</span>
                        <input
                          type="text"
                          value={data.auditeeSign}
                          onChange={(e) => updateField('auditeeSign', e.target.value)}
                          className="w-full font-semibold focus:outline-none bg-transparent"
                          aria-label="Auditee Signature"
                        />
                      </div>
                    );
                  })()}
                </td>
                <td colSpan={2} className="border border-black p-3 pr-3 text-right align-bottom">
                  <input
                    type="text"
                    value={data.qaManager}
                    onChange={(e) => updateField('qaManager', e.target.value)}
                    className="w-full font-black text-[#002060] text-right focus:outline-none bg-transparent"
                    aria-label="QA Manager Approval"
                  />
                </td>
              </tr>

              {/* 18. REVISION RECORDS SECTION */}
              <tr>
                <td colSpan={8} className="border border-black p-0">
                  <table className="w-full border-collapse text-[11px]">
                    <tbody>
                      <tr>
                        <td colSpan={4} className="p-2 pl-3 font-bold text-slate-900 border-b border-black bg-slate-50/50">
                          Revision Records:
                        </td>
                      </tr>
                      <tr className="bg-slate-50 font-bold text-center">
                        <td rowSpan={2} className="border-r border-b border-black p-1.5 w-[12%] align-middle">
                          Revision No.
                        </td>
                        <td rowSpan={2} className="border-r border-b border-black p-1.5 w-[16%] align-middle">
                          Revision Date
                        </td>
                        <td colSpan={2} className="border-b border-black p-1 align-middle">
                          Details of Change
                        </td>
                      </tr>
                      <tr className="bg-slate-50 font-bold text-center">
                        <td className="border-r border-b border-black p-1 w-[24%] align-middle">
                          Affected Sr. No. / page
                        </td>
                        <td className="border-b border-black p-1 w-[48%] align-middle">
                          Change details
                        </td>
                      </tr>
                      {(Array.isArray(data.revisionRecords) && data.revisionRecords.length > 0
                        ? data.revisionRecords
                        : [{ revNo: '00', revDate: '02.08.09', affectedSection: 'All', changeDetails: 'Original issue' }]
                      ).map((rev, rIdx) => (
                        <tr key={rIdx}>
                          <td className="border-r border-t border-black p-1.5 text-center">{rev.revNo}</td>
                          <td className="border-r border-t border-black p-1.5 text-center">{rev.revDate}</td>
                          <td className="border-r border-t border-black p-1.5 text-center">{rev.affectedSection}</td>
                          <td className="border-t border-black p-1.5">{rev.changeDetails}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </td>
              </tr>

              {/* 19. DOCUMENT FOOTER ROW (Enclosed inside the table border at the very bottom) */}
              <tr className="bg-slate-50/40 text-[10px] text-slate-700 font-semibold">
                <td colSpan={2} className="border border-black p-2 pl-3">
                  {data.footerRefCode}
                </td>
                <td className="border border-black p-2 text-center">
                  {data.footerRevNo}
                </td>
                <td colSpan={3} className="border border-black p-2 text-center">
                  {data.footerRevDate}
                </td>
                <td colSpan={2} className="border border-black p-2 pr-3 text-right">
                  {data.footerPage}
                </td>
              </tr>

            </tbody>
          </table>

        </div>
      </div>

      <PlanAttachmentPickerModal
        isOpen={cpPicker.isOpen}
        anchorEl={cpPicker.anchorEl}
        title="Attach Control Plan (PE-Documents)"
        subtitle="Select a Model from Control Plan YHB Floor to view all Line sheets"
        models={peControlPlanModels}
        emptyMessage="No Models found under Control Plan YHB Floor in PE-Documents. Please add a Model and Line in PE-Documents first."
        selectedModelId={cpPicker.selectedModelId}
        onSelectModel={(selectedModelId) => setCpPicker((prev) => ({ ...prev, selectedModelId }))}
        onAttach={(sheet) => {
          const label = sheet.line ? `${sheet.title} (${sheet.line})` : sheet.title;
          setData((prev) => ({ ...prev, controlPlanLink: sheet, controlPlan: label }));
          setCpPicker({ isOpen: false, selectedModelId: '', anchorEl: null });
        }}
        onClose={() => setCpPicker({ isOpen: false, selectedModelId: '', anchorEl: null })}
      />

      <PlanRemoveConfirmModal
        isOpen={cpRemoveConfirmOpen}
        title="Remove Attached Control Plan?"
        message="Are you sure you want to remove the attached Control Plan sheet link from this check sheet?"
        onCancel={() => setCpRemoveConfirmOpen(false)}
        onConfirm={() => {
          setData((prev) => ({ ...prev, controlPlanLink: null, controlPlan: '' }));
          setCpRemoveConfirmOpen(false);
        }}
      />

      {cpViewerDoc && (
        <div className="fixed inset-0 z-[330] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-2 sm:p-4 print:hidden">
          <div className="relative flex h-[94vh] w-[98vw] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-300 [&>main]:static [&>main]:h-full [&>main]:w-full [&>main]:min-h-0">
            <ControlPlanSheet
              key={cpViewerDoc.id}
              doc={cpViewerDoc}
              auditLinkMode={true}
              showToast={showToast}
              onBack={() => setCpViewerDoc(null)}
            />
          </div>
        </div>
      )}

      <PlanAttachmentPickerModal
        isOpen={pfmeaPicker.isOpen}
        anchorEl={pfmeaPicker.anchorEl}
        title="Attach PFMEA Plan (PE-Documents)"
        subtitle="Select a Model from PFMEA to view all Line sheets"
        models={pePfmeaModels}
        emptyMessage="No Models found under PFMEA in PE-Documents. Please add a Model and Line in PE-Documents first."
        selectedModelId={pfmeaPicker.selectedModelId}
        onSelectModel={(selectedModelId) => setPfmeaPicker((prev) => ({ ...prev, selectedModelId }))}
        onAttach={(sheet) => {
          const label = sheet.line ? `${sheet.title} (${sheet.line})` : sheet.title;
          setData((prev) => ({ ...prev, pfmeaPlanLink: sheet, pfmeaPlan: label }));
          setPfmeaPicker({ isOpen: false, selectedModelId: '', anchorEl: null });
        }}
        onClose={() => setPfmeaPicker({ isOpen: false, selectedModelId: '', anchorEl: null })}
      />

      <PlanRemoveConfirmModal
        isOpen={pfmeaRemoveConfirmOpen}
        title="Remove Attached PFMEA Plan?"
        message="Are you sure you want to remove the attached PFMEA Plan sheet link from this check sheet?"
        onCancel={() => setPfmeaRemoveConfirmOpen(false)}
        onConfirm={() => {
          setData((prev) => ({ ...prev, pfmeaPlanLink: null, pfmeaPlan: '' }));
          setPfmeaRemoveConfirmOpen(false);
        }}
      />

      {pfmeaViewerDoc && (
        <div className="fixed inset-0 z-[330] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-3 sm:p-5 print:hidden">
          <div className="relative flex h-[92vh] w-[96vw] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-300 [&>main]:static [&>main]:h-full [&>main]:w-full">
            <PfmeaSheet
              key={pfmeaViewerDoc.id}
              doc={pfmeaViewerDoc}
              readOnly={true}
              onBack={() => setPfmeaViewerDoc(null)}
            />
          </div>
        </div>
      )}

      {rejectModal.isOpen && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 print:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setRejectModal({ isOpen: false, reason: '' });
            }
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/40">
              <h3 className="text-sm font-bold text-slate-900">Confirm Rejection</h3>
              <button
                type="button"
                onClick={() => setRejectModal({ isOpen: false, reason: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectAuditee} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Rejection Reason (will be displayed in Auditee Sign)
                </label>
                <textarea
                  rows={3}
                  value={rejectModal.reason}
                  onChange={(e) => setRejectModal((prev) => ({ ...prev, reason: e.target.value }))}
                  placeholder="Enter reason for rejection..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  required
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRejectModal({ isOpen: false, reason: '' })}
                  className="px-4 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
                >
                  Confirm Reject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ProcessAuditSendMailModal
        isOpen={sendMailModalState.isOpen}
        onClose={() => setSendMailModalState({ isOpen: false, sheetMeta: null, title: '' })}
        sheetMeta={sendMailModalState.sheetMeta}
        title={sendMailModalState.title}
        onNotify={showToast}
      />
    </main>
  );
}
