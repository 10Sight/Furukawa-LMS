import FormZoomControls from '@components/shared/FormZoomControls';
import React, { useState, useRef, useLayoutEffect, useEffect, useMemo, useCallback, useContext, startTransition } from 'react';
import { SocketContext } from '../../context/SocketContext.jsx';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Save,
  Plus,
  Upload,
  Trash2,
  X,
  Calendar,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Presentation,
  File,
  Download,
  Edit3,
  Check,
  User,
  Users,
  Image as ImageIcon,
  Images,
  AlertCircle,
  Mail,
  Lock,
  Clock,
  Video,
  Loader2
} from 'lucide-react';
import ImageEditorModal from './ImageEditorModal';
import FileUploadSelectionModal from './FileUploadSelectionModal';
import EvidenceViewerModal from './EvidenceViewerModal';
import AddStaffEmployeeModal from './AddStaffEmployeeModal';
import SendMailModal from '../common/SendMailModal';
import PDCAAlertModal from './PDCAAlertModal';
import DurationWatchPicker from './DurationWatchPicker';
import PDCAGraphSection from './PDCAGraphSection';
import ResponsiblePersonInstructionCell from './ResponsiblePersonInstructionCell';
import { usePDCA } from '@hooks/pdca/usePDCA.js';
import pdcaApi from '@/services/api/pdcaApi.js';
import { PDCA_DEPARTMENTS, PDCA_UNITS, PDCA_STATUS_OPTIONS, normalizePDCAStatus, computePDCAStatus, getEffectivePDCARowStatus, isActivePDCARow, UNIT_DEPARTMENT_MAPPING, getDepartmentsForUnit } from '../../pages/pdca/data/pdcaConstants.js';
import {
  isRecordCreator,
  isUserResponsibleForRow,
  isUserInResponsibleDepartment,
  isUserResponsibleForAnyRow,
  EDITABLE_RESPONSIBLE_COLUMNS,
  getMissingConfirmationMandatoryFields,
  getMissingImageAfterFormatRequirement,
  CONFIRMATION_MANDATORY_COLUMNS,
  SAVE_MANDATORY_COLUMNS,
  isRowStartedForSave,
  getMissingSaveMandatoryFields,
  isUserInSameDepartmentAsRecord,
  doesRowBelongToDepartment,
  getUserPrimaryDepartment
} from '../../pages/pdca/data/recordFilters.js';
import {
  parseStaffEmployee,
  findEmployeeDepartment,
  stripEmployeeId,
  VERIFIED_EMPLOYEE_MASTER
} from '../../pages/pdca/data/pdcaEmployees.js';
import SearchableLineAreaSelect, { getCachedDbSections, fetchPdcaSections } from './SearchableLineAreaSelect';
import { getDefaultSectionsWithLines } from './CascadingLineAreaSelect.jsx';
import SearchableSectionSelect, { VERIFIED_SECTION_MASTER, isSectionRelatedToDepartment } from './SearchableSectionSelect';
import { getSectionsForDepartment, getLineAreasForSection, VERIFIED_SECTIONS_WITH_LINES } from '../../pages/pdca/data/pdcaHierarchy.js';
import { getMediaUrl } from '@/utils/mediaUtils.js';

function CheckboxMultiSelect({ value = [], options = [], onChange, disabled = false, placeholder, renderTrigger = null }) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const selected = Array.isArray(value) ? value.map(String) : (value ? [String(value)] : []);
  const selectedLabels = selected.map(item => options.find(option => String(option.value) === item)?.label || item);
  const label = selectedLabels.length ? selectedLabels.join(', ') : placeholder;
  const updateMenuPosition = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewportPadding = 8;
    const width = Math.min(Math.max(rect.width, 176), window.innerWidth - viewportPadding * 2);
    const left = Math.max(viewportPadding, Math.min(rect.left, window.innerWidth - width - viewportPadding));
    const expectedHeight = Math.min(208, Math.max(48, options.length * 32 + 12));
    const viewportHeight = Math.max(
      window.innerHeight || 0,
      document.documentElement.clientHeight || 0,
      window.visualViewport?.height || 0
    );
    const spaceBelow = viewportHeight - rect.bottom - viewportPadding;
    const spaceAbove = rect.top - viewportPadding;
    const openAbove = spaceBelow < expectedHeight && spaceAbove >= expectedHeight;
    const maxHeight = Math.max(32, Math.min(208, openAbove ? spaceAbove : spaceBelow));
    const renderedHeight = Math.min(expectedHeight, maxHeight);
    const requestedTop = openAbove ? rect.top - renderedHeight - 4 : rect.bottom + 4;
    const top = Math.max(viewportPadding, Math.min(requestedTop, viewportHeight - renderedHeight - viewportPadding));
    setMenuPosition({ left, width, maxHeight, top });
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const closeOnOutsideClick = event => {
      if (!buttonRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = event => { if (event.key === 'Escape') setOpen(false); };
    const closeOnScroll = event => {
      if (menuRef.current && event?.target && menuRef.current.contains(event.target)) return;
      setOpen(false);
    };
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', closeOnScroll, true);
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', closeOnScroll, true);
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open, options.length]);

  return (
    <div className="w-full min-w-0" data-required-action-allowed="true" data-duration-picker="true">
      {renderTrigger ? (
        renderTrigger({ open, setOpen, label, selected, buttonRef })
      ) : selectedLabels.length > 1 ? (
        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen(current => !current)}
          title={selectedLabels.join('\n')}
          className={`flex flex-col w-full rounded-md border text-left leading-tight transition-colors border-blue-200 bg-blue-50/40 text-slate-800 divide-y divide-blue-200/70 overflow-hidden cursor-pointer ${open ? 'border-blue-400 ring-1 ring-blue-100' : 'hover:border-blue-300 hover:bg-blue-50/70'} disabled:cursor-default disabled:opacity-60`}
        >
          {selectedLabels.map((lbl, idx) => (
            <div key={idx} className="flex items-center justify-between gap-1 px-1.5 py-1 text-[13px] font-medium text-slate-800 text-left min-h-[26px]">
              <span className="min-w-0 flex-1 truncate">{lbl}</span>
              {idx === 0 && (
                <span className="flex items-center gap-0.5 shrink-0 ml-1">
                  <span className="rounded-full bg-blue-100 px-1 py-0.2 text-[9px] font-semibold text-blue-700">({selectedLabels.length})</span>
                  <ChevronDown className={`h-3 w-3 text-slate-400 transition-transform ${open ? 'rotate-180 text-blue-600' : ''}`} />
                </span>
              )}
            </div>
          ))}
        </button>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen(current => !current)}
          title={label}
          className={`flex w-full min-h-[30px] items-center justify-between gap-1 rounded-md border px-1.5 py-1 text-left text-[14px] leading-tight transition-colors cursor-pointer ${selected.length ? 'border-blue-200 bg-blue-50/60 text-slate-800' : 'border-slate-200 bg-white text-slate-500'} ${open ? 'border-blue-400 ring-1 ring-blue-100' : 'hover:border-blue-300 hover:bg-blue-50/40'} disabled:cursor-default disabled:opacity-60`}
        >
          <span className="min-w-0 flex-1 truncate font-medium">{label || placeholder}</span>
          <ChevronDown className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180 text-blue-600' : ''}`} />
        </button>
      )}
      {open && menuPosition && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          aria-multiselectable="true"
          className="overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 text-left shadow-[0_12px_32px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5"
          style={{ position: 'fixed', zIndex: 10000, top: menuPosition.top, left: menuPosition.left, width: menuPosition.width, maxHeight: menuPosition.maxHeight }}
        >
          {options.map(option => {
            const optionValue = String(option.value);
            const checked = selected.includes(optionValue);
            return <label key={optionValue} className={`flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] transition-colors ${checked ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50'}`}>
              <input className="h-3.5 w-3.5 shrink-0 accent-blue-600" type="checkbox" checked={checked} onChange={() => onChange(checked ? selected.filter(item => item !== optionValue) : [...selected, optionValue])} />
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
            </label>;
          })}
          {options.length === 0 && <div className="px-2 py-2 text-[10px] text-slate-400">No options available</div>}
        </div>,
        document.body
      )}
    </div>
  );
}

export const DEFAULT_OBSERVATION_WIDTH = 260;
export const MIN_OBSERVATION_WIDTH = 180;
export const MAX_OBSERVATION_WIDTH = 650;

export const DEFAULT_ROOT_CAUSE_WIDTH = 135;
export const MIN_ROOT_CAUSE_WIDTH = 95;
export const MAX_ROOT_CAUSE_WIDTH = 550;

export const DEFAULT_ACTION_TAKEN_WIDTH = 150;
export const MIN_ACTION_TAKEN_WIDTH = 100;
export const MAX_ACTION_TAKEN_WIDTH = 550;

export const DEFAULT_COUNTER_MEASURE_WIDTH = 145;
export const MIN_COUNTER_MEASURE_WIDTH = 95;
export const MAX_COUNTER_MEASURE_WIDTH = 550;

export const DEFAULT_DATE_WIDTH = 105;
export const MIN_DATE_WIDTH = 80;
export const MAX_DATE_WIDTH = 260;

export const DEFAULT_DEPARTMENT_WIDTH = 150;
export const MIN_DEPARTMENT_WIDTH = 110;
export const MAX_DEPARTMENT_WIDTH = 380;

export const DEFAULT_SECTION_WIDTH = 160;
export const MIN_SECTION_WIDTH = 110;
export const MAX_SECTION_WIDTH = 380;

export const DEFAULT_LINE_AREA_WIDTH = 130;
export const MIN_LINE_AREA_WIDTH = 85;
export const MAX_LINE_AREA_WIDTH = 380;

export const DEFAULT_REMARKS_WIDTH = 180;
export const MIN_REMARKS_WIDTH = 120;
export const MAX_REMARKS_WIDTH = 550;

const generateClientRowId = () => (
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
);

const createEmptyRow = (customDefaults = {}) => ({
  rowId: customDefaults.rowId || generateClientRowId(),
  date: customDefaults.date || '',
  shift: customDefaults.shift || '',
  status: customDefaults.status ? normalizePDCAStatus(customDefaults.status) : (customDefaults.date?.trim() ? 'Not-Started' : ''),
  department: customDefaults.department || '',
  departments: Array.isArray(customDefaults.departments) ? customDefaults.departments : (customDefaults.department ? [customDefaults.department] : []),
  unit: customDefaults.unit || '',
  units: Array.isArray(customDefaults.units) ? customDefaults.units : (customDefaults.unit ? [customDefaults.unit] : []),
  section: customDefaults.section || '',
  sections: Array.isArray(customDefaults.sections) ? customDefaults.sections : (customDefaults.section ? [{ section: customDefaults.section, sectionId: customDefaults.sectionId ?? null, sectionCode: customDefaults.sectionCode || '' }] : []),
  sectionId: customDefaults.sectionId ?? customDefaults.lineAreaSectionId ?? null,
  sectionCode: customDefaults.sectionCode || '',
  lineArea: customDefaults.lineArea || '',
  lineAreas: Array.isArray(customDefaults.lineAreas) ? customDefaults.lineAreas : (customDefaults.lineArea ? [{ lineArea: customDefaults.lineArea, lineAreaId: customDefaults.lineAreaId ?? null, lineAreaCode: customDefaults.lineAreaCode || '', sectionId: customDefaults.lineAreaSectionId ?? customDefaults.sectionId ?? null }] : []),
  lineAreaSectionId: customDefaults.lineAreaSectionId ?? customDefaults.sectionId ?? null,
  lineAreaId: customDefaults.lineAreaId ?? null,
  lineAreaCode: customDefaults.lineAreaCode || '',
  observation: customDefaults.observation || '',
  imagesBefore: Array.isArray(customDefaults.imagesBefore)
    ? customDefaults.imagesBefore
    : (customDefaults.imageBefore ? [{ id: 'legacy-before-0', url: customDefaults.imageBefore, name: customDefaults.imageBeforeName || 'Before Image', type: customDefaults.fileTypeBefore || 'image' }] : []),
  imageBefore: customDefaults.imageBefore || null,
  imageBeforeName: customDefaults.imageBeforeName || '',
  fileTypeBefore: customDefaults.fileTypeBefore || 'image',
  rootCause: customDefaults.rootCause || '',
  actionTaken: customDefaults.actionTaken || '',
  counterMeasure: customDefaults.counterMeasure || '',
  imagesAfter: Array.isArray(customDefaults.imagesAfter)
    ? customDefaults.imagesAfter
    : (customDefaults.imageAfter && (!customDefaults.fileTypeAfter || customDefaults.fileTypeAfter === 'image')
      ? [{ id: 'legacy-after-0', url: customDefaults.imageAfter, name: customDefaults.imageAfterName || 'After Image', type: customDefaults.fileTypeAfter || 'image' }]
      : []),
  attachmentsAfter: Array.isArray(customDefaults.attachmentsAfter)
    ? customDefaults.attachmentsAfter
    : (customDefaults.imageAfter && customDefaults.fileTypeAfter && ['pdf', 'excel', 'ppt', 'document', 'video'].includes(customDefaults.fileTypeAfter)
      ? [{ id: 'legacy-doc-after-0', url: customDefaults.imageAfter, name: customDefaults.imageAfterName || 'After Document', type: customDefaults.fileTypeAfter }]
      : []),
  imageAfter: customDefaults.imageAfter || null,
  imageAfterName: customDefaults.imageAfterName || '',
  fileTypeAfter: customDefaults.fileTypeAfter || 'image',
  stdDurationMin: customDefaults.stdDurationMin !== undefined ? customDefaults.stdDurationMin : (customDefaults.stdDuration !== undefined ? customDefaults.stdDuration : ''),
  initialResponseDate: customDefaults.initialResponseDate || customDefaults.responseDate || '',
  responseDate: customDefaults.responseDate || '',
  revisedDates: Array.isArray(customDefaults.revisedDates) ? customDefaults.revisedDates : [],
  noOfTimeRevised: customDefaults.noOfTimeRevised !== undefined ? customDefaults.noOfTimeRevised : 0,
  respUnit: customDefaults.respUnit || customDefaults.responsiblePersonUnit || '',
  respUnits: Array.isArray(customDefaults.respUnits) ? customDefaults.respUnits : (customDefaults.respUnit || customDefaults.responsiblePersonUnit ? [customDefaults.respUnit || customDefaults.responsiblePersonUnit] : []),
  responsiblePersonUnit: customDefaults.responsiblePersonUnit || customDefaults.respUnit || '',
  responsiblePersonDept: customDefaults.responsiblePersonDept || '',
  staffEmployee: customDefaults.staffEmployee || '',
  staffEmployees: Array.isArray(customDefaults.staffEmployees) ? customDefaults.staffEmployees : [],
  staffName: customDefaults.staffName || '',
  staffId: customDefaults.staffId || '',
  employeeId: customDefaults.employeeId || customDefaults.staffId || '',
  assignedEmployee: customDefaults.assignedEmployee || '',
  cftTopic: customDefaults.cftTopic || '',
  cftTopicId: customDefaults.cftTopicId || '',
  cftSelectedType: customDefaults.cftSelectedType || '',
  cftSelectedName: customDefaults.cftSelectedName || '',
  cftSelectedCode: customDefaults.cftSelectedCode || '',
  confirmation: customDefaults.confirmation || '',
  confirmedBy: customDefaults.confirmedBy || '',
  instruction: customDefaults.instruction || '',
  remarks: customDefaults.remarks || '',
  responsiblePersonConfirmation: customDefaults.responsiblePersonConfirmation || customDefaults.staffEmployee || ''
});

// Auto-expanding textarea that dynamically expands row height when lines are added (e.g. via Shift+Enter or text wrapping)
function AutoResizeTextarea({
  value,
  onChange,
  onKeyDown,
  placeholder,
  className,
  inputRef,
  minHeight = 44,
  readOnly = false,
  colWidth,
}) {
  const localRef = useRef(null);

  const resizeImmediate = useCallback(() => {
    const el = localRef.current;
    if (!el) return;
    if (!value) {
      const target = `${minHeight}px`;
      if (el.style.height !== target) {
        el.style.height = target;
      }
      return;
    }
    el.style.height = 'auto';
    const lines = String(value).split('\n').length;
    const estimatedHeight = 16 + (lines * 18);
    const targetHeight = Math.max(minHeight, el.scrollHeight, estimatedHeight);
    el.style.height = `${targetHeight}px`;
  }, [value, minHeight]);

  // Set an initial estimated height without forcing synchronous layout reflow on bulk mount,
  // then refine with scrollHeight in the next animation frame if needed.
  useLayoutEffect(() => {
    const el = localRef.current;
    if (!el) return;
    if (!value) {
      const target = `${minHeight}px`;
      if (el.style.height !== target) {
        el.style.height = target;
      }
      return;
    }
    const str = String(value);
    const lines = str.split('\n').length;
    const approxCharsPerLine = colWidth ? Math.max(18, Math.floor((colWidth - 16) / 7.5)) : 28;
    const wrappedLines = Math.max(lines, Math.ceil(str.length / approxCharsPerLine));
    const estimatedHeight = Math.max(minHeight, 16 + (wrappedLines * 18));
    if (el.style.height !== `${estimatedHeight}px`) {
      el.style.height = `${estimatedHeight}px`;
    }

    const rafId = requestAnimationFrame(() => {
      const node = localRef.current;
      if (!node) return;
      if (node.scrollHeight > node.clientHeight + 2) {
        node.style.height = `${Math.max(minHeight, node.scrollHeight)}px`;
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [value, colWidth, minHeight]);

  return (
    <textarea
      ref={(el) => {
        localRef.current = el;
        if (typeof inputRef === 'function') {
          inputRef(el);
        } else if (inputRef) {
          inputRef.current = el;
        }
      }}
      rows={Math.max(2, (value || '').split('\n').length)}
      value={value}
      readOnly={readOnly}
      onChange={(e) => {
        if (readOnly) return;
        onChange(e);
        resizeImmediate();
      }}
      onKeyDown={readOnly ? undefined : onKeyDown}
      placeholder={readOnly ? '' : placeholder}
      className={className}
      style={{
        overflow: 'hidden',
        resize: 'none',
        display: 'block',
        width: '100%',
        boxSizing: 'border-box',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        overflowWrap: 'break-word',
      }}
    />
  );
}

const MemoizedPdcaRow = React.memo(
  function MemoizedPdcaRow({ renderRowRef, item }) {
    return renderRowRef.current(item);
  },
  (prev, next) =>
    prev.row === next.row &&
    prev.idx === next.idx &&
    prev.sNo === next.sNo &&
    prev.canEditEntireRow === next.canEditEntireRow &&
    prev.unitSelected === next.unitSelected &&
    prev.responsibleUnitSelected === next.responsibleUnitSelected &&
    prev.canEditActionCols === next.canEditActionCols &&
    prev.canConfirmThisRow === next.canConfirmThisRow &&
    prev.canEditRemarks === next.canEditRemarks &&
    prev.observationWidth === next.observationWidth &&
    prev.rootCauseWidth === next.rootCauseWidth &&
    prev.actionTakenWidth === next.actionTakenWidth &&
    prev.counterMeasureWidth === next.counterMeasureWidth &&
    prev.dateColWidth === next.dateColWidth &&
    prev.sectionColWidth === next.sectionColWidth &&
    prev.lineAreaColWidth === next.lineAreaColWidth &&
    prev.remarksWidth === next.remarksWidth &&
    prev.usesCheckboxMultiSelects === next.usesCheckboxMultiSelects &&
    prev.isCftOpen === next.isCftOpen &&
    prev.isStaffOpen === next.isStaffOpen &&
    prev.isReasonRequired === next.isReasonRequired &&
    prev.dbEmployees === next.dbEmployees &&
    prev.canDeleteRow === next.canDeleteRow &&
    prev.canAddRow === next.canAddRow &&
    prev.isOnlyRow === next.isOnlyRow &&
    prev.imageDimensions === next.imageDimensions
);

// Auto-adjusting input for revision reason with dynamic width based on content and Shift+Enter multiline support
function AutoWidthInput({
  value = '',
  onChange,
  inputRef,
  required = false,
  dataRequiredActionAllowed = false,
  placeholder = 'Why revised...',
  readOnly = false,
  className = '',
  title = '',
}) {
  const localTextareaRef = useRef(null);

  useEffect(() => {
    const el = localTextareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.max(28, el.scrollHeight)}px`;
    }
  }, [value]);

  if (readOnly) {
    return (
      <span
        className="text-[12px] font-medium text-slate-700 italic px-1 py-0.5 whitespace-pre-wrap break-words block max-w-full select-text text-left"
        title={title || value || '-'}
      >
        {value || '-'}
      </span>
    );
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && e.shiftKey) {
      // Shift + Enter: standard multiline insertion
      // Allow default textarea newline insertion
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      // Enter without shift: finish editing / blur to avoid accidental extra blank line
      e.preventDefault();
      e.target.blur();
    }
  };

  return (
    <textarea
      ref={(element) => {
        localTextareaRef.current = element;
        if (typeof inputRef === 'function') inputRef(element);
        else if (inputRef) inputRef.current = element;
      }}
      rows={1}
      value={value}
      onChange={onChange}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      title={title || value || placeholder}
      required={required}
      aria-required={required || undefined}
      data-required-action-allowed={dataRequiredActionAllowed ? 'true' : undefined}
      style={{
        width: '100%',
        minWidth: '0',
        maxWidth: '100%',
        resize: 'none',
        overflowY: 'hidden',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
        lineHeight: '1.25'
      }}
      className={className || "w-full text-[13px] font-medium text-slate-800 bg-white border border-slate-300 focus:border-blue-500 rounded px-2 py-1 text-left shadow-2xs focus:outline-none"}
    />
  );
}

// Format ISO date (YYYY-MM-DD) into display string (DD/MM/YY)
export const formatDisplayDate = (isoStr) => {
  if (!isoStr) return '';
  const parts = String(isoStr).split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year.slice(-2)}`;
  }
  return String(isoStr);
};

const hasValidStdDuration = (value) => {
  if (value === null || value === undefined) return false;
  const str = String(value).trim();
  if (!str) return false;
  if (/^\d{1,2}:\d{1,2}/.test(str)) return true;
  const normalized = str.replace(/\s*(min|hrs|hr)$/i, '').trim();
  return normalized !== '' && Number.isFinite(Number(normalized)) && Number(normalized) >= 0;
};

// Compact Date Cell (Shows only calendar icon when empty; once date is selected, icon is removed and date is fully displayed. Navigation never auto-selects date)
function CompactDateCell({ value, onChange, readOnly = false, smallText = false }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const cellRef = useRef(null);
  const popoverRef = useRef(null);
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 });

  const parseDate = (val) => {
    if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const parts = val.split('-').map(Number);
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date();
  };

  const [viewDate, setViewDate] = useState(() => parseDate(value));

  const display = formatDisplayDate(value);

  const handleOpenPicker = (e) => {
    if (readOnly) return;
    e.stopPropagation();
    setViewDate(parseDate(value));
    const rect = cellRef.current?.getBoundingClientRect();
    if (rect) {
      const popoverWidth = 250;
      const popoverHeight = 280;
      let left = rect.left + rect.width / 2 - popoverWidth / 2;
      if (left + popoverWidth > window.innerWidth - 8) {
        left = window.innerWidth - popoverWidth - 8;
      }
      if (left < 8) left = 8;

      let top = rect.bottom + 4;
      if (top + popoverHeight > window.innerHeight - 8 && rect.top - popoverHeight > 8) {
        top = rect.top - popoverHeight - 4;
      }
      setPopoverPos({ top, left });
    }
    setCalendarOpen(true);
  };

  useEffect(() => {
    if (!calendarOpen) return;
    const handleOutside = (e) => {
      if (
        cellRef.current && !cellRef.current.contains(e.target) &&
        popoverRef.current && !popoverRef.current.contains(e.target)
      ) {
        setCalendarOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setCalendarOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [calendarOpen]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  // Navigation ONLY changes viewDate; it NEVER triggers onChange or selects any date!
  const shiftMonth = (offset, e) => {
    e.stopPropagation();
    setViewDate(new Date(year, month + offset, 1));
  };

  const shiftYear = (offset, e) => {
    e.stopPropagation();
    setViewDate(new Date(year + offset, month, 1));
  };

  // ONLY clicking a specific day selects the date!
  const selectDay = (dayNum, e) => {
    e.stopPropagation();
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(dayNum).padStart(2, '0');
    onChange(`${year}-${mm}-${dd}`);
    setCalendarOpen(false);
  };

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingDays = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
  const calendarCells = [...Array(leadingDays).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (calendarCells.length % 7) calendarCells.push(null);

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const viewedMonth = `${monthNames[month]} ${year}`;

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  if (readOnly) {
    return (
      <div className="relative w-full h-full min-h-[42px] flex items-center justify-center p-1 select-none whitespace-nowrap">
        <span className="text-[14px] font-semibold text-slate-800 text-center tracking-tight whitespace-nowrap">
          {display || '-'}
        </span>
      </div>
    );
  }

  return (
    <div
      ref={cellRef}
      onClick={handleOpenPicker}
      className="relative w-full h-full min-h-[42px] flex items-center justify-center p-1 cursor-pointer hover:bg-blue-50/50 group transition-colors select-none"
      title={display ? `Date: ${display} (Click to change)` : 'Click to select date'}
      data-duration-picker="true"
      data-required-action-allowed="true"
    >
      {display ? (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="absolute right-0.5 top-0.5 pointer-events-auto z-20 opacity-0 group-hover:opacity-100 hover:opacity-100 text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-0.5 transition-all rounded cursor-pointer shadow-2xs"
            title="Clear date"
          >
            <X className="w-2.5 h-2.5 stroke-[2.5]" />
          </button>
          <div className="w-full flex items-center justify-center text-center px-0.5 whitespace-nowrap">
            <span className="text-[14px] font-semibold text-slate-800 text-center tracking-tight whitespace-nowrap">
              {display}
            </span>
          </div>
        </>
      ) : (
        <div className="w-full flex items-center justify-center text-center">
          <Calendar className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors mx-auto" />
        </div>
      )}

      {calendarOpen && createPortal(
        <div
          ref={popoverRef}
          data-duration-picker="true"
          data-required-action-allowed="true"
          style={{ position: 'fixed', top: popoverPos.top, left: popoverPos.left, zIndex: 10000 }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="w-64 rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-[0_12px_32px_rgba(15,23,42,0.2)] ring-1 ring-slate-900/5 select-none animate-in fade-in-50 zoom-in-95 duration-100"
        >
          {/* Header with Month/Year and navigation arrows */}
          <div className="mb-2 flex items-center justify-between">
            <div className="flex gap-0.5">
              <button
                type="button"
                onClick={(e) => shiftYear(-1, e)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                title="Previous Year"
              >
                <ChevronUp className="h-3.5 w-3.5 -rotate-90" />
              </button>
              <button
                type="button"
                onClick={(e) => shiftMonth(-1, e)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
            <span className="text-xs font-bold text-slate-800 tracking-tight">{viewedMonth}</span>
            <div className="flex gap-0.5">
              <button
                type="button"
                onClick={(e) => shiftMonth(1, e)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={(e) => shiftYear(1, e)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                title="Next Year"
              >
                <ChevronUp className="h-3.5 w-3.5 rotate-90" />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
              <span key={d} className="py-0.5">{d}</span>
            ))}
          </div>

          {/* Day buttons */}
          <div className="grid grid-cols-7 gap-0.5">
            {calendarCells.map((dayNum, idx) => {
              if (!dayNum) return <span key={`empty-${idx}`} />;
              const mm = String(month + 1).padStart(2, '0');
              const dd = String(dayNum).padStart(2, '0');
              const cellIso = `${year}-${mm}-${dd}`;
              const isSelected = value === cellIso;
              const isToday = todayIso === cellIso;
              return (
                <button
                  key={cellIso}
                  type="button"
                  onClick={(e) => selectDay(dayNum, e)}
                  className={`rounded-md py-1 text-center text-[11.5px] transition-colors cursor-pointer font-medium ${isSelected
                    ? 'bg-blue-600 font-bold text-white shadow-xs'
                    : isToday
                      ? 'border border-blue-400 text-blue-700 font-semibold hover:bg-blue-50'
                      : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Bottom Actions: Clear and Today */}
          <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setCalendarOpen(false);
              }}
              className="text-slate-400 hover:text-rose-600 px-1.5 py-0.5 rounded hover:bg-rose-50 transition-colors cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(todayIso);
                setCalendarOpen(false);
              }}
              className="font-semibold text-blue-600 hover:text-blue-800 px-1.5 py-0.5 rounded hover:bg-blue-50 transition-colors cursor-pointer"
            >
              Today
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// Std. Duration in min cell with watch time picker
function DurationMinCell({ value, readOnly, onChange, cellRef, requiredActionAllowed = false, hasResponseDate = true, onDisabledClick }) {
  const [isWatchPickerOpen, setIsWatchPickerOpen] = useState(false);
  const [anchorRect, setAnchorRect] = useState(null);
  const containerRef = useRef(null);

  const rawVal = value !== undefined && value !== null ? String(value).trim() : '';
  const displayVal = rawVal;

  const handleOpenWatch = (e) => {
    if (readOnly) return;
    if (!hasResponseDate) {
      onDisabledClick?.();
      return;
    }
    const rect = containerRef.current?.getBoundingClientRect() || e?.currentTarget?.getBoundingClientRect();
    setAnchorRect(rect);
    setIsWatchPickerOpen(true);
  };

  if (readOnly || !hasResponseDate) {
    return (
      <div
        ref={(el) => {
          containerRef.current = el;
          if (cellRef) cellRef(el);
        }}
        onClick={() => {
          if (!hasResponseDate && typeof onDisabledClick === 'function') {
            onDisabledClick();
          }
        }}
        title={!hasResponseDate ? "Select Response Date first to enter duration" : undefined}
        className={`w-full py-1 text-[14px] text-center font-medium whitespace-nowrap ${!hasResponseDate ? 'cursor-not-allowed opacity-50 select-none' : ''}`}
      >
        <span className={`text-[14px] font-medium whitespace-nowrap ${requiredActionAllowed ? 'text-red-700' : 'text-slate-800'}`}>
          {displayVal || '-'}
        </span>
      </div>
    );
  }

  return (
    <>
      <div
        ref={(el) => {
          containerRef.current = el;
          if (cellRef) cellRef(el);
        }}
        data-required-action-allowed={requiredActionAllowed ? 'true' : undefined}
        tabIndex={requiredActionAllowed ? 0 : undefined}
        onClick={handleOpenWatch}
        className={`group/watch w-full py-1 px-1 flex items-center justify-center gap-1.5 text-[14px] font-semibold rounded transition-all cursor-pointer select-none whitespace-nowrap ${requiredActionAllowed
          ? 'border border-red-500 bg-red-50 text-red-700'
          : 'text-slate-800 hover:bg-blue-50/70'
          }`}
        title="Click to select duration via watch (HH:MM)"
      >
        <Clock className={`w-3.5 h-3.5 flex-shrink-0 transition-colors ${displayVal ? 'text-blue-600' : 'text-slate-400 group-hover/watch:text-blue-600'
          }`} />
        <span className={displayVal ? 'font-bold text-slate-800' : (requiredActionAllowed ? 'text-red-500 font-bold' : 'text-slate-300')}>
          {displayVal || '--:--'}
        </span>
      </div>

      {isWatchPickerOpen && (
        <DurationWatchPicker
          isOpen={isWatchPickerOpen}
          initialValue={displayVal}
          anchorRect={anchorRect}
          onClose={() => setIsWatchPickerOpen(false)}
          onSelect={(newTime) => {
            onChange(newTime);
          }}
        />
      )}
    </>
  );
}




const METADATA_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedMetadataEmployees = null;
let cachedMetadataTimestamp = 0;

export default function PDCASheet({
  topic,
  onBack,
  onSave,
  currentDate,
  onDateChange,
  readOnly = false,
  isCreator: propIsCreator = undefined,
  isAdmin: propIsAdmin = undefined,
  currentUser = null,
  isSelfView = false,
  isDepartmentView = false,
  targetDepartment = '',
  emailPdcaSheets = undefined,
  onDelete = undefined,
  companionLpaPdcaSheets = []
}) {
  const { data, setData, showToast, userContext, refreshData } = usePDCA();
  const lpaSheetIdentity = [
    topic?.id,
    topic?.recordId,
    topic?.topic,
    topic?.sheet?.headerInfo?.topicName
  ].filter(Boolean).join(' ').toLowerCase();
  const lpaSheetTitle = String(topic?.topic || topic?.sheet?.headerInfo?.topicName || '').trim().toLowerCase();
  const isLpaObservationSheet = String(topic?.id || topic?.recordId || '').startsWith('PDCA-LPA') ||
    topic?.source === 'lpa' ||
    Boolean(topic?.lpaSource) ||
    /lpa\s*observation/.test(lpaSheetIdentity) ||
    ['assembly', 'c&c', 'c & c', 'assembly pdca', 'c&c pdca', 'c & c pdca'].includes(lpaSheetTitle) ||
    ['assembly', 'cc', 'c&c', 'c & c'].includes(String(topic?.section || '').trim().toLowerCase());
  const usesCheckboxMultiSelects = true;
  const [dbSections, setDbSections] = useState(() => getCachedDbSections() || VERIFIED_SECTIONS_WITH_LINES);
  useEffect(() => {
    fetchPdcaSections().then((data) => {
      if (Array.isArray(data) && data.length) setDbSections(data);
    }).catch(() => { });
  }, []);
  const effectiveUser = currentUser || userContext?.user;
  const lpaDefaultUnit = isLpaObservationSheet
    ? (topic?.plant || topic?.unit || '')
    : '';
  const lpaDefaultDepartment = isLpaObservationSheet
    ? (String(topic?.section || '').toLowerCase() === 'cc' ? 'C&C' : (String(topic?.section || '').toLowerCase() === 'assembly' ? 'Assembly' : ''))
    : '';
  const effectiveDept = targetDepartment ||
    (isDepartmentView ? (topic?.department || getUserPrimaryDepartment(effectiveUser, VERIFIED_EMPLOYEE_MASTER)) : '');
  const deptForDefaultRow = (isDepartmentView && effectiveDept) ? effectiveDept : lpaDefaultDepartment;
  const createTopicDefaultRow = () => createEmptyRow({
    status: '',
    unit: lpaDefaultUnit,
    units: lpaDefaultUnit ? [lpaDefaultUnit] : [],
    department: deptForDefaultRow,
    departments: deptForDefaultRow ? [deptForDefaultRow] : []
  });

  // Determine if the current user has Administrator privileges
  const isAdmin = useMemo(() => {
    if (propIsAdmin !== undefined) return Boolean(propIsAdmin);
    const u = effectiveUser || userContext?.user;
    if (u) {
      if (
        u.isAdmin === true ||
        u.isAdmin === 1 ||
        String(u.role || '').toUpperCase() === 'ADMIN' ||
        String(u.role || '').toUpperCase() === 'SUPERADMIN'
      ) {
        return true;
      }
    }
    try {
      const stored = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('user') : null) ||
        (typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          parsed?.isAdmin === true ||
          parsed?.isAdmin === 1 ||
          String(parsed?.role || '').toUpperCase() === 'ADMIN' ||
          String(parsed?.role || '').toUpperCase() === 'SUPERADMIN'
        ) {
          return true;
        }
      }
    } catch { }
    return false;
  }, [effectiveUser, userContext?.user]);

  const authUser = useMemo(() => {
    let u = effectiveUser || userContext?.user;
    if (!u || !u.customRole) {
      try {
        const raw = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('user') : null) ||
          (typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed) u = { ...parsed, ...u, customRole: parsed.customRole || u?.customRole };
        }
      } catch { }
    }
    return u;
  }, [effectiveUser, userContext?.user]);

  const userPermissions = useMemo(() => {
    const perms = authUser?.customRole?.permissions;
    if (Array.isArray(perms)) return perms;
    if (typeof perms === 'string') {
      try { return JSON.parse(perms); } catch { return []; }
    }
    return [];
  }, [authUser]);

  const hasPermission = useCallback((perm) => {
    if (isAdmin) return true;
    if (userPermissions.includes('pdca:manage') || userPermissions.includes('pdca:full_access') || userPermissions.includes('lpa:manage')) return true;
    return userPermissions.includes(perm);
  }, [isAdmin, userPermissions]);

  const hasFullAccess = Boolean(isAdmin || hasPermission('pdca:manage') || hasPermission('pdca:full_access') || hasPermission('lpa:manage'));

  const isCreator = propIsCreator !== undefined
    ? Boolean(propIsCreator)
    : Boolean(topic?.id ? isRecordCreator(topic, effectiveUser) : false);
  // Database-backed employee master records
  // Database-backed employee master records (initialized above)

  const [dbEmployees, setDbEmployees] = useState(() =>
    cachedMetadataEmployees && (Date.now() - cachedMetadataTimestamp < METADATA_CACHE_TTL_MS)
      ? cachedMetadataEmployees
      : VERIFIED_EMPLOYEE_MASTER
  );
  const isSameDepartmentAsSheet = useMemo(
    () => Boolean(topic?.id && isUserInSameDepartmentAsRecord(topic, authUser || effectiveUser, dbEmployees)),
    [topic, authUser, effectiveUser, dbEmployees]
  );
  const isCreatorOrSameDept = Boolean(isCreator || isSameDepartmentAsSheet);
  const isCreatorOrAdmin = Boolean(isAdmin || isCreator || isSameDepartmentAsSheet);

  // Granular capability flags
  const canCreateSheet = Boolean(!readOnly && (hasFullAccess || hasPermission('pdca:create') || hasPermission('pdca:create_sheet') || hasPermission('lpa:create')));
  const canDeleteSheet = Boolean(!readOnly && (hasFullAccess || hasPermission('pdca:delete') || hasPermission('pdca:delete_sheet') || hasPermission('lpa:delete')));
  const canDeleteRow = Boolean(!readOnly && (hasFullAccess || hasPermission('pdca:delete') || hasPermission('pdca:delete_row')));
  const cftAssignedMembers = topic?.assignedMembers || [];
  const defaultAssignedStr = cftAssignedMembers.length > 0
    ? (cftAssignedMembers.length === 1
      ? `${cftAssignedMembers[0].name} (${cftAssignedMembers[0].code})`
      : cftAssignedMembers.map(e => `${e.name} (${e.code})`).join(', '))
    : '';

  // Dropdown state for CFT column (opened by clicking on row)
  const [openCFTDropdown, setOpenCFTDropdown] = useState(null); // { rowIndex, top, left, width }
  const [expandedTopicId, setExpandedTopicId] = useState(null); // Which topic accordion is expanded in the dropdown

  // Dropdown state for Staff column (search bar / dropdown)
  const [openStaffDropdown, setOpenStaffDropdown] = useState(null); // { rowIndex, top, left, width }
  const [staffSearchQuery, setStaffSearchQuery] = useState('');

  // Database-backed employee master records
  // Database-backed employee master records (initialized above)

  // Fetch verified employee records from database via metadata API (cached across opens)
  useEffect(() => {
    if (cachedMetadataEmployees && (Date.now() - cachedMetadataTimestamp < METADATA_CACHE_TTL_MS)) {
      return undefined;
    }
    let active = true;
    pdcaApi.getMetadata().then(meta => {
      if (!active || !meta) return;
      if (Array.isArray(meta.employees) && meta.employees.length > 0) {
        cachedMetadataEmployees = meta.employees;
        cachedMetadataTimestamp = Date.now();
        startTransition(() => {
          setDbEmployees(meta.employees);
        });
      }
    }).catch(err => {
      console.warn('Could not fetch employee metadata from database:', err);
    });
    return () => { active = false; };
  }, []);

  // Helper to ensure row has normalized imagesBefore and imagesAfter arrays
  const normalizeRow = (row, rowIdx = null, defaultDeptOverride = null) => {
    if (!row) return createEmptyRow();
    const existingRowId = typeof row.rowId === 'string' && row.rowId.trim() ? row.rowId.trim() : '';
    const resolvedRowId = existingRowId || (rowIdx !== null && rowIdx !== undefined ? `legacy-row-${rowIdx}` : generateClientRowId());
    const isDocBefore = row.fileTypeBefore && ['pdf', 'excel', 'ppt', 'document', 'video'].includes(row.fileTypeBefore);
    const imagesBefore = Array.isArray(row.imagesBefore) && !isDocBefore
      ? row.imagesBefore
      : (!isDocBefore && row.imageBefore ? [{ id: 'legacy-before-0', url: row.imageBefore, name: row.imageBeforeName || 'Before Image', type: row.fileTypeBefore || 'image' }] : []);
    const isDocAfter = row.fileTypeAfter && ['pdf', 'excel', 'ppt', 'document', 'video'].includes(row.fileTypeAfter);
    const imagesAfter = Array.isArray(row.imagesAfter) && row.imagesAfter.length > 0
      ? row.imagesAfter
      : (!isDocAfter && row.imageAfter ? [{ id: 'legacy-after-0', url: row.imageAfter, name: row.imageAfterName || 'After Image', type: row.fileTypeAfter || 'image' }] : []);
    const attachmentsAfter = Array.isArray(row.attachmentsAfter)
      ? row.attachmentsAfter
      : (isDocAfter && row.imageAfter
        ? [{ id: 'legacy-doc-after-0', url: row.imageAfter, name: row.imageAfterName || 'After Document', type: row.fileTypeAfter }]
        : []);
    let staffEmployee = stripEmployeeId(row.staffEmployee || row.responsiblePersonConfirmation || '');
    let staffEmployees = Array.isArray(row.staffEmployees) ? row.staffEmployees : [];
    let staffId = (row.staffId || row.employeeId || '').trim();
    let staffName = stripEmployeeId(row.staffName || '');

    if (staffEmployees.length > 0) {
      staffEmployees = staffEmployees.map((emp) => {
        const p = parseStaffEmployee(emp.name ? (emp.code ? `${emp.name} (${emp.code})` : emp.name) : emp);
        const name = stripEmployeeId(emp.name || p.name || '');
        const code = (emp.code || emp.empId || p.code || '').toUpperCase();
        const dbDept = findEmployeeDepartment(`${name} (${code})`, dbEmployees) ||
          findEmployeeDepartment(`${name} (${code})`, VERIFIED_EMPLOYEE_MASTER);
        const department = dbDept || (emp.department && emp.department !== 'CFT' ? emp.department : '') || (row.department && row.department !== 'CFT' ? row.department : '');
        return {
          id: emp.id || undefined,
          name,
          code,
          department
        };
      });

      if (!staffEmployee) {
        staffEmployee = staffEmployees
          .map((e) => stripEmployeeId(e.name || e.fullName))
          .join(', ');
      }
      if (!staffName) staffName = staffEmployees[0].name || staffEmployees[0].fullName || '';
      if (!staffId) staffId = staffEmployees[0].code || staffEmployees[0].empId || '';
    } else if (staffEmployee) {
      const parts = staffEmployee.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
      staffEmployees = parts.map((part) => {
        const { name, code } = parseStaffEmployee(part);
        const cleanName = stripEmployeeId(name);
        const dbDept = findEmployeeDepartment(part, dbEmployees) ||
          findEmployeeDepartment(part, VERIFIED_EMPLOYEE_MASTER);
        const dept = dbDept || (row.department && row.department !== 'CFT' ? row.department : '');
        return { name: cleanName, code, department: dept };
      });
      if (!staffName || !staffId) {
        const primary = parseStaffEmployee(staffEmployee);
        if (!staffName) staffName = stripEmployeeId(primary.name || '');
        if (!staffId) staffId = primary.code || '';
      }
    } else if (staffName) {
      const dbDept = findEmployeeDepartment(`${staffName} (${staffId})`, dbEmployees) ||
        findEmployeeDepartment(`${staffName} (${staffId})`, VERIFIED_EMPLOYEE_MASTER);
      const dept = dbDept || (row.department && row.department !== 'CFT' ? row.department : '');
      staffEmployee = stripEmployeeId(staffName);
      staffEmployees = [{ name: staffName, code: staffId, department: dept }];
    }

    // Guard against Array.prototype.map(normalizeRow) passing the entire rows array as the 3rd argument.
    const fallbackDept = typeof defaultDeptOverride === 'string' ? defaultDeptOverride : lpaDefaultDepartment;
    const rawDepts = Array.isArray(row.departments) && row.departments.length > 0
      ? row.departments
      : (row.department ? [row.department] : (fallbackDept ? [fallbackDept] : []));
    const departments = rawDepts
      .map((d) => (typeof d === 'string' ? d.trim() : (typeof d?.name === 'string' ? d.name.trim() : (typeof d?.department === 'string' ? d.department.trim() : ''))))
      .filter(Boolean);
    const department = departments[0] || (typeof row.department === 'string' ? row.department : '') || '';

    const section = row.section || '';
    const sectionId = row.sectionId ?? row.lineAreaSectionId ?? null;
    const sectionCode = row.sectionCode || '';
    const sections = Array.isArray(row.sections) && row.sections.length > 0
      ? row.sections
      : (section ? [{ section, sectionId, sectionCode }] : []);

    const lineArea = row.lineArea || '';
    const lineAreaId = row.lineAreaId ?? null;
    const lineAreaCode = row.lineAreaCode || '';
    const lineAreaSectionId = row.lineAreaSectionId ?? sectionId;
    const lineAreas = Array.isArray(row.lineAreas) && row.lineAreas.length > 0
      ? row.lineAreas
      : (lineArea ? [{ lineArea, lineAreaId, lineAreaCode, sectionId: lineAreaSectionId }] : []);

    const responseDate = row.responseDate || '';
    let normalizedRevisedDates = [];
    if (Array.isArray(row.revisedDates) && row.revisedDates.length > 0) {
      if (row.revisedDates.length === 1 && typeof row.revisedDates[0] === 'string' && row.revisedDates[0] === responseDate) {
        normalizedRevisedDates = [];
      } else {
        normalizedRevisedDates = row.revisedDates.map((item) => {
          if (typeof item === 'string') return { date: item, reason: '', previousDate: '' };
          return { date: item?.date || '', reason: item?.reason || '', previousDate: item?.previousDate || '' };
        }).filter((r) => r.date);
      }
    }

    const resolvedDbDept = staffEmployees[0]?.department || (staffEmployee ? (findEmployeeDepartment(staffEmployee, dbEmployees) || findEmployeeDepartment(staffEmployee, VERIFIED_EMPLOYEE_MASTER)) : '') || '';
    const responsiblePersonDept = (row.responsiblePersonDept && row.responsiblePersonDept !== 'CFT')
      ? row.responsiblePersonDept
      : (resolvedDbDept !== 'CFT' ? resolvedDbDept : '');

    // Confirmation & Status conditional synchronization
    let confirmation = (row.confirmation || '').trim();
    if (!confirmation && (row.responsiblePersonConfirmation === 'Confirmed' || row.responsiblePersonConfirmation === 'Not - Confirmed' || row.responsiblePersonConfirmation === 'Not-Confirmed')) {
      confirmation = row.responsiblePersonConfirmation.trim();
    }
    if (confirmation === 'Not-Confirmed') confirmation = 'Not - Confirmed';
    let confirmedBy = (row.confirmedBy || '').trim();
    const instruction = (row.instruction || '').trim();

    const hasDate = Boolean(row.date?.trim());
    let status = '';
    const normStatus = normalizePDCAStatus(row.status);
    if (!hasDate) {
      status = (normStatus && normStatus !== 'Not-Started') ? normStatus : '';
    } else {
      if (!normStatus || normStatus === 'Not-Started') {
        status = row.responseDate ? computePDCAStatus({
          ...row,
          responseDate,
          confirmation,
          status: 'Not-Started'
        }, currentDate) : 'Not-Started';
      } else {
        status = computePDCAStatus({
          ...row,
          responseDate,
          confirmation,
          status: normStatus
        }, currentDate);
      }
    }

    // Section P Unit
    const units = usesCheckboxMultiSelects
      ? (Array.isArray(row.units) && row.units.length ? [...new Set(row.units.map(String).filter(Boolean))] : (row.unit ? [row.unit] : (lpaDefaultUnit ? [lpaDefaultUnit] : [])))
      : (row.unit ? [row.unit] : (lpaDefaultUnit ? [lpaDefaultUnit] : []));
    const unit = units[0] || '';
    const stdDurationMin = (row.stdDurationMin !== undefined && row.stdDurationMin !== null)
      ? row.stdDurationMin
      : (row.stdDuration !== undefined && row.stdDuration !== null ? row.stdDuration : '');
    const noOfTimeRevised = normalizedRevisedDates.length;
    const respUnit = (row.respUnit === 'Bawal' || row.respUnit === 'Gujrat')
      ? row.respUnit
      : (row.responsiblePersonUnit || row.respUnit || '');
    const respUnits = usesCheckboxMultiSelects
      ? (Array.isArray(row.respUnits) && row.respUnits.length ? [...new Set(row.respUnits.map(String).filter(Boolean))] : (respUnit ? [respUnit] : []))
      : (respUnit ? [respUnit] : []);

    const candidateNormalizedRow = {
      ...row,
      department,
      departments,
      unit,
      units,
      stdDurationMin,
      responseDate,
      respUnit,
      respUnits,
      responsiblePersonUnit: respUnit,
      respDeptsByUnit: row.respDeptsByUnit || {},
      responsiblePersonDept,
      actionTaken: row.actionTaken || '',
      staffEmployee,
      staffEmployees,
      staffName,
      status: status || normStatus || row.status
    };
    if (confirmation && getMissingConfirmationMandatoryFields(candidateNormalizedRow).length > 0) {
      confirmation = '';
      confirmedBy = '';
    }
    const cleanedRespConf = ['Confirmed', 'Confirm', 'Not - Confirmed', 'Not-Confirmed', 'Not-Confirm'].includes((row.responsiblePersonConfirmation || '').trim()) && !confirmation
      ? ''
      : row.responsiblePersonConfirmation;

    const _unusedObj = {};

    return {
      ...row,
      rowId: resolvedRowId,
      initialResponseDate: row.initialResponseDate || responseDate || '',
      department,
      departments,
      unit,
      units,
      stdDurationMin,
      responseDate,
      revisedDates: normalizedRevisedDates,
      noOfTimeRevised,
      respUnit,
      respUnits,
      responsiblePersonUnit: respUnit,
      respDeptsByUnit: row.respDeptsByUnit || {},
      confirmation,
      confirmedBy,
      instruction,
      remarks: row.remarks || '',
      status,
      section: sections[0]?.section || section,
      sectionId: sections[0]?.sectionId ?? sectionId,
      sectionCode: sections[0]?.sectionCode || sectionCode,
      sections,
      lineArea: lineAreas[0]?.lineArea || lineArea,
      lineAreaId: lineAreas[0]?.lineAreaId ?? lineAreaId,
      lineAreaCode: lineAreas[0]?.lineAreaCode || lineAreaCode,
      lineAreaSectionId: lineAreas[0]?.sectionId ?? lineAreaSectionId,
      lineAreas,
      responsiblePersonDept,
      imagesBefore,
      imagesAfter,
      attachmentsAfter,
      imageBefore: isDocBefore ? row.imageBefore : (imagesBefore[0]?.url || row.imageBefore || null),
      imageBeforeName: isDocBefore ? row.imageBeforeName : (imagesBefore[0]?.name || row.imageBeforeName || ''),
      fileTypeBefore: row.fileTypeBefore || (imagesBefore.length > 0 ? 'image' : ''),
      imageAfter: imagesAfter[0]?.url || attachmentsAfter[0]?.url || (isDocAfter ? row.imageAfter : null) || null,
      imageAfterName: imagesAfter[0]?.name || attachmentsAfter[0]?.name || (isDocAfter ? row.imageAfterName : '') || '',
      fileTypeAfter: imagesAfter.length > 0 ? 'image' : (attachmentsAfter[0]?.type || row.fileTypeAfter || ''),
      actionTaken: row.actionTaken || '',
      staffEmployee,
      staffEmployees,
      staffName,
      staffId,
      employeeId: staffId,
      responsiblePersonConfirmation: confirmation || cleanedRespConf || staffEmployee || ''
    };
  };

  // Serialize sheet state helper for deep equality comparison
  const serializeSheet = (r, h) => {
    try {
      return JSON.stringify({ rows: r, headerInfo: h });
    } catch {
      return '';
    }
  };

  const serializeRowForDiff = (row) => {
    if (!row || typeof row !== 'object') return '';
    try {
      const { rowUpdatedAt, rowUpdatedBy, ...rest } = row;
      return JSON.stringify(rest);
    } catch {
      return '';
    }
  };

  const initialRows = useMemo(() => {
    if (Array.isArray(topic?.sheet?.rows) && topic.sheet.rows.length > 0) {
      return topic.sheet.rows.map(normalizeRow);
    }
    return Array.from({ length: 10 }, createTopicDefaultRow);
  }, []);

  const initialHeaderInfo = useMemo(() => {
    const raw = topic?.sheet?.headerInfo || {};
    const fallback = topic?.topic || (topic?.section === 'cc' ? 'C&C - LPA Observation (PDCA)' : 'Assembly - LPA Observation (PDCA)');
    return {
      topicName: raw.topicName && raw.topicName !== 'PDCA - M Tanaka San Audit' ? raw.topicName : fallback,
      preparedBy: stripEmployeeId(raw.preparedBy || ''),
      auditNo: raw.auditNo || '',
      attendees: raw.attendees || ''
    };
  }, [topic?.sheet?.headerInfo, topic?.topic, topic?.section]);

  // Initialize rows with 10 empty items by default
  const [rows, setRows] = useState(initialRows);

  const hasAnyRowResponsible = useMemo(() => isUserResponsibleForAnyRow(rows, effectiveUser), [rows, effectiveUser]);
  const isAssignedStaffAnywhere = useMemo(() => rows.some(r => isUserResponsibleForRow(r, effectiveUser)), [rows, effectiveUser]);
  const isSheetManager = Boolean(!readOnly && (isAdmin || isCreator || (isSameDepartmentAsSheet && !isAssignedStaffAnywhere)));
  const canEditEntireSheet = isSheetManager;
  const canAddRow = Boolean(!readOnly && (isAdmin || isCreator || (isSameDepartmentAsSheet && !isAssignedStaffAnywhere) || (!isAssignedStaffAnywhere && (hasPermission('pdca:add_row') || hasPermission('pdca:add_rows') || hasPermission('lpa:pdca_add_row')))));
  const canConfirmDefault = isSheetManager;
  const canShowRowActions = Boolean(canEditEntireSheet || canAddRow || canDeleteRow);
  const hasEditAccess = Boolean(!readOnly && (isSheetManager || hasAnyRowResponsible));
  const effectiveReadOnly = Boolean(readOnly || !hasEditAccess);
  const missingRequiredInputs = useMemo(() => rows.flatMap((row, rowIndex) => {
    if (!row.date?.trim()) return [];
    const missing = [];
    if (['Not - Confirmed', 'Not-Confirmed'].includes((row.confirmation || '').trim()) && getMissingConfirmationMandatoryFields(row).length === 0 && !row.instruction?.trim()) {
      missing.push({ type: 'confirmation', rowIndex, key: `confirmation:${rowIndex}` });
    }
    if (false && row.responseDate?.trim() && !hasValidStdDuration(row.stdDurationMin ?? row.stdDuration)) {
      missing.push({ type: 'duration', rowIndex, key: `duration:${rowIndex}` });
    }
    (Array.isArray(row.revisedDates) ? row.revisedDates : []).forEach((item, revisionIndex) => {
      const reason = typeof item === 'object' && item !== null ? (item.reason || '') : '';
      if (!reason.trim()) missing.push({ type: 'revision', rowIndex, revisionIndex, key: `revision:${rowIndex}:${revisionIndex}` });
    });
    return missing;
  }), [rows]);
  const mustCompleteRequiredInput = missingRequiredInputs.length > 0;
  const requiredInputKey = missingRequiredInputs.map((item) => item.key).join('|');

  const [activePreviewImage, setActivePreviewImage] = useState(null);
  const [selectedImageAction, setSelectedImageAction] = useState(null);
  const [sheetSearch, setSheetSearch] = useState('');

  // Status Column Header multi-select filter state
  const STATUS_FILTER_OPTIONS = useMemo(() => ['In-Progress', 'Done', 'Delay', 'Not-Started'], []);
  const [statusFilters, setStatusFilters] = useState([]);
  const [graphFilter, setGraphFilter] = useState(null);
  const [isStatusFilterOpen, setIsStatusFilterOpen] = useState(false);
  const statusFilterRef = useRef(null);

  useEffect(() => {
    if (!isStatusFilterOpen) return undefined;
    const handleOutside = (e) => {
      if (statusFilterRef.current && !statusFilterRef.current.contains(e.target)) {
        setIsStatusFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isStatusFilterOpen]);

  const getRowStatusForFilter = useCallback((row) => {
    if (!row) return '';
    const hasDate = Boolean(row.date?.trim());
    const norm = normalizePDCAStatus(row.status);
    const rowStatus = hasDate
      ? (norm || 'Not-Started')
      : (norm && norm !== 'Not-Started' ? norm : '');
    if (rowStatus === 'Done') return 'Done';
    if (rowStatus === 'Delay') return 'Delay';
    if (rowStatus === 'In- Progress' || rowStatus === 'In-Progress' || rowStatus === 'In Progress') return 'In-Progress';
    if (rowStatus === 'Not-Started') return 'Not-Started';
    return '';
  }, []);

  // Multi-select column header filters for Date, Shift, Unit, Department, Section, Line/Area, Staff Name
  const [colFilters, setColFilters] = useState({
    date: [],
    shift: [],
    unit: [],
    department: [],
    section: [],
    lineArea: [],
    staffName: [],
  });
  const [openColFilter, setOpenColFilter] = useState(null); // { key, label, left, top }
  const [colFilterSearch, setColFilterSearch] = useState('');
  const colFilterMenuRef = useRef(null);

  useEffect(() => {
    if (!openColFilter) return undefined;
    const handleOutside = (e) => {
      if (colFilterMenuRef.current && !colFilterMenuRef.current.contains(e.target)) {
        setOpenColFilter(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpenColFilter(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openColFilter]);

  const getRowFilterValues = useCallback((row, key) => {
    if (!row) return [];
    const cleanList = (arr) =>
      [...new Set(arr.map((v) => String(v || '').trim()).filter(Boolean))];
    switch (key) {
      case 'date':
        return row.date ? [String(row.date).trim()] : [];
      case 'shift':
        return row.shift ? [String(row.shift).trim()] : [];
      case 'unit':
        return cleanList(
          Array.isArray(row.units) && row.units.length
            ? row.units
            : row.unit
              ? [row.unit]
              : []
        );
      case 'department':
        return cleanList(
          Array.isArray(row.departments) && row.departments.length
            ? row.departments
            : row.department
              ? String(row.department).split(/[,;]/)
              : []
        );
      case 'section':
        return cleanList(
          Array.isArray(row.sections) && row.sections.length
            ? row.sections
            : row.section
              ? String(row.section).split(/[,;]/)
              : []
        );
      case 'lineArea':
        return cleanList(
          Array.isArray(row.lineAreas) && row.lineAreas.length
            ? row.lineAreas
            : row.lineArea
              ? String(row.lineArea).split(/[,;]/)
              : []
        );
      case 'staffName': {
        if (Array.isArray(row.staffEmployees) && row.staffEmployees.length > 0) {
          return cleanList(
            row.staffEmployees.map((emp) =>
              String(emp?.name || emp?.label || '').replace(/\s*\([^)]*\)\s*$/, '')
            )
          );
        }
        const raw = row.staffName || row.staffEmployee || '';
        return cleanList(
          String(raw)
            .split(/[,;]/)
            .map((s) => s.replace(/\s*\([^)]*\)\s*$/, ''))
        );
      }
      default:
        return [];
    }
  }, []);

  const colFilterOptionsMap = useMemo(() => {
    const keys = ['date', 'shift', 'unit', 'department', 'section', 'lineArea', 'staffName'];
    const map = {};
    keys.forEach((key) => {
      const set = new Set();
      (rows || []).forEach((r) => {
        getRowFilterValues(r, key).forEach((v) => set.add(v));
      });
      map[key] = Array.from(set).sort((a, b) => a.localeCompare(b));
    });
    return map;
  }, [rows, getRowFilterValues]);

  const hasActiveColFilters = useMemo(
    () => Object.values(colFilters).some((arr) => Array.isArray(arr) && arr.length > 0),
    [colFilters]
  );

  const renderColFilterButton = (key, label) => {
    const activeCount = (colFilters[key] || []).length;
    return (
      <span className="inline-flex items-center gap-0.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (openColFilter?.key === key) {
              setOpenColFilter(null);
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const menuW = 224;
            const left = Math.max(8, Math.min(rect.left + rect.width / 2 - menuW / 2, window.innerWidth - menuW - 8));
            const top = Math.min(rect.bottom + 4, window.innerHeight - 280);
            setColFilterSearch('');
            setOpenColFilter({ key, label, left, top });
          }}
          title={activeCount > 0 ? `Filtered by: ${(colFilters[key] || []).join(', ')}` : `Filter by ${label}`}
          className={`ml-0.5 p-0.5 rounded transition-colors cursor-pointer flex items-center justify-center ${
            activeCount > 0
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-500 hover:text-blue-600 hover:bg-slate-200/70'
          }`}
        >
          <Filter className="w-3 h-3 stroke-[2.5]" />
        </button>
        {activeCount > 0 && (
          <span className="inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold text-white bg-blue-600 rounded-full">
            {activeCount}
          </span>
        )}
      </span>
    );
  };

  // Evidence Viewer Modal state (Multiple Images for Before / After): { isOpen, rowIndex, field }
  const [evidenceModal, setEvidenceModal] = useState({
    isOpen: false,
    rowIndex: null,
    field: null
  });

  // Editable Sheet Header Details: Topic name, Prepared By, Audit No, Attendees (kept empty by default for manual entry)
  const [headerInfo, setHeaderInfo] = useState(initialHeaderInfo);

  const [isSaving, setIsSaving] = useState(false);

  // Form-level calendar date (defaulting to topic date or today)
  const [formDate, setFormDate] = useState(() => {
    if (currentDate) return currentDate;
    if (topic?.date) {
      const d = new Date(topic.date);
      if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
      }
    }
    return new Date().toISOString().split('T')[0];
  });

  // Scroll chaining: when wheeling down over the sheet table, scroll the outer body
  // (graph + sheet) first until the graph has scrolled out, and only then let the
  // table scroll. Wheeling up scrolls the table back to its top first, then the
  // body (native chaining already does that).
  const bodyScrollRef = useRef(null);
  const [sheetScrollEl, setSheetScrollEl] = useState(null);
  const stickyXScrollRef = useRef(null);
  const sheetTableRef = useRef(null);
  const sheetTheadRef = useRef(null);
  const isSyncingHorizontalScrollRef = useRef(false);
  const [sheetScrollMetrics, setSheetScrollMetrics] = useState({ scrollWidth: 0, clientWidth: 0 });
  const hasHorizontalOverflow = sheetScrollMetrics.scrollWidth > sheetScrollMetrics.clientWidth + 1;

  useEffect(() => {
    if (!sheetScrollEl) return undefined;
    const handleWheel = (e) => {
      if (e.ctrlKey || e.shiftKey || e.deltaY <= 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const body = bodyScrollRef.current;
      if (body) {
        const bodyRemaining = body.scrollHeight - body.clientHeight - body.scrollTop;
        if (bodyRemaining > 1) {
          e.preventDefault();
          const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? body.clientHeight : 1;
          body.scrollTop += e.deltaY * unit;
          return;
        }
      }
      const docEl = typeof document !== 'undefined' ? (document.scrollingElement || document.documentElement) : null;
      if (docEl) {
        const docRemaining = docEl.scrollHeight - docEl.clientHeight - docEl.scrollTop;
        if (docRemaining > 1) {
          e.preventDefault();
          const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? docEl.clientHeight : 1;
          docEl.scrollTop += e.deltaY * unit;
        }
      }
    };
    sheetScrollEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => sheetScrollEl.removeEventListener('wheel', handleWheel);
  }, [sheetScrollEl]);

  // Measure horizontal overflow of the sheet table so the sticky horizontal scrollbar stays accurate
  useEffect(() => {
    if (!sheetScrollEl) return undefined;
    const updateMetrics = () => {
      const nextScrollWidth = sheetScrollEl.scrollWidth;
      const nextClientWidth = sheetScrollEl.clientWidth;
      setSheetScrollMetrics((prev) => (
        prev.scrollWidth === nextScrollWidth && prev.clientWidth === nextClientWidth
          ? prev
          : { scrollWidth: nextScrollWidth, clientWidth: nextClientWidth }
      ));
    };

    updateMetrics();
    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateMetrics);
      resizeObserver.observe(sheetScrollEl);
      if (sheetTableRef.current) {
        resizeObserver.observe(sheetTableRef.current);
      }
    }
    window.addEventListener('resize', updateMetrics);
    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', updateMetrics);
    };
  }, [sheetScrollEl]);

  // Keep horizontal scroll position synchronized between the sheet table and sticky bottom scrollbar
  useEffect(() => {
    const stickyBar = stickyXScrollRef.current;
    if (!sheetScrollEl || !stickyBar || !hasHorizontalOverflow) return undefined;

    if (Math.abs(stickyBar.scrollLeft - sheetScrollEl.scrollLeft) >= 1) {
      stickyBar.scrollLeft = sheetScrollEl.scrollLeft;
    }

    const handleSheetScroll = () => {
      if (isSyncingHorizontalScrollRef.current) return;
      if (Math.abs(stickyBar.scrollLeft - sheetScrollEl.scrollLeft) < 1) return;
      isSyncingHorizontalScrollRef.current = true;
      stickyBar.scrollLeft = sheetScrollEl.scrollLeft;
      requestAnimationFrame(() => {
        isSyncingHorizontalScrollRef.current = false;
      });
    };

    const handleStickyBarScroll = () => {
      if (isSyncingHorizontalScrollRef.current) return;
      if (Math.abs(sheetScrollEl.scrollLeft - stickyBar.scrollLeft) < 1) return;
      isSyncingHorizontalScrollRef.current = true;
      sheetScrollEl.scrollLeft = stickyBar.scrollLeft;
      requestAnimationFrame(() => {
        isSyncingHorizontalScrollRef.current = false;
      });
    };

    sheetScrollEl.addEventListener('scroll', handleSheetScroll, { passive: true });
    stickyBar.addEventListener('scroll', handleStickyBarScroll, { passive: true });
    return () => {
      sheetScrollEl.removeEventListener('scroll', handleSheetScroll);
      stickyBar.removeEventListener('scroll', handleStickyBarScroll);
    };
  }, [sheetScrollEl, hasHorizontalOverflow]);

  // Keep table column headings pinned at the top of the vertical scroll container
  useEffect(() => {
    const bodyEl = bodyScrollRef.current;
    const tableEl = sheetTableRef.current;
    const theadEl = sheetTheadRef.current;
    if (!bodyEl || !tableEl || !theadEl) return undefined;

    let rafId = 0;
    const updateStickyHeader = () => {
      rafId = 0;
      const containerTop = bodyEl.getBoundingClientRect().top;
      const tableTop = tableEl.getBoundingClientRect().top;
      const maxOffset = Math.max(0, tableEl.offsetHeight - theadEl.offsetHeight);
      const offset = Math.min(maxOffset, Math.max(0, containerTop - tableTop));
      theadEl.style.transform = offset > 0.5 ? `translate3d(0, ${offset}px, 0)` : '';
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateStickyHeader);
      }
    };

    updateStickyHeader();
    bodyEl.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    let resizeObserver;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(bodyEl);
      resizeObserver.observe(tableEl);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      bodyEl.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (resizeObserver) resizeObserver.disconnect();
      theadEl.style.transform = '';
    };
  }, [sheetScrollEl]);

  // Baseline snapshot ref to detect unsaved edits during the current editing session
  const initialSnapshotRef = useRef(serializeSheet(initialRows, initialHeaderInfo));
  const initialStateRef = useRef({
    rows: initialRows.map((r) => ({ ...r })),
    headerInfo: { ...initialHeaderInfo }
  });
  const lastSavedSnapshotRef = useRef(null);
  const isDirtyRef = useRef(false);
  const userHasEditedRef = useRef(false);
  const isInternalUpdateRef = useRef(false);
  const isInitialMountRef = useRef(true);

  // Row-level multi-user tracking refs
  const lastSyncedRowsByIdRef = useRef(new Map(
    initialRows.map((r) => [r.rowId, serializeRowForDiff(r)])
  ));
  const lastSyncedHeaderRef = useRef(JSON.stringify(initialHeaderInfo || {}));
  const dirtyRowIdsRef = useRef(new Set());
  const deletedRowIdsRef = useRef(new Set());
  const activeEditingRowIdRef = useRef(null);
  const pendingRemoteRowsRef = useRef(new Map());
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  const syncBaselineFromSheet = useCallback((baseRows, baseHeader) => {
    const nextMap = new Map();
    (Array.isArray(baseRows) ? baseRows : []).forEach((r) => {
      if (r?.rowId) nextMap.set(r.rowId, serializeRowForDiff(r));
    });
    lastSyncedRowsByIdRef.current = nextMap;
    lastSyncedHeaderRef.current = JSON.stringify(baseHeader || {});
    dirtyRowIdsRef.current = new Set();
    pendingRemoteRowsRef.current = new Map();
  }, []);

  const recomputeDirtyRowIds = useCallback((currentRows) => {
    const nextDirty = new Set();
    const baseline = lastSyncedRowsByIdRef.current;
    (Array.isArray(currentRows) ? currentRows : []).forEach((r) => {
      if (!r?.rowId) return;
      const baseSerialized = baseline.get(r.rowId);
      if (baseSerialized === undefined || serializeRowForDiff(r) !== baseSerialized) {
        nextDirty.add(r.rowId);
      }
    });
    dirtyRowIdsRef.current = nextDirty;
    return nextDirty;
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return undefined;
    }
    if (isInternalUpdateRef.current || isHydratingSheet) {
      userHasEditedRef.current = false;
      isDirtyRef.current = false;
      return undefined;
    }
    recomputeDirtyRowIds(rows);
    isDirtyRef.current = true;
    userHasEditedRef.current = true;
    const timer = setTimeout(() => {
      const snap = initialSnapshotRef.current;
      const lastSaved = lastSavedSnapshotRef.current;
      if (snap || lastSaved) {
        const current = serializeSheet(rows, headerInfo);
        if (current === snap || current === lastSaved) {
          isDirtyRef.current = false;
          userHasEditedRef.current = false;
        } else {
          const sanitizedRows = rows.map((r) => {
            const hasDate = Boolean(r.date?.trim());
            const norm = normalizePDCAStatus(r.status);
            if (!hasDate && (!norm || norm === 'Not-Started')) return { ...r, status: '' };
            if (hasDate && !norm) return { ...r, status: 'Not-Started' };
            return r;
          });
          const sanitizedCurrent = serializeSheet(sanitizedRows, headerInfo);
          if (sanitizedCurrent === snap || sanitizedCurrent === lastSaved) {
            isDirtyRef.current = false;
            userHasEditedRef.current = false;
          } else {
            isDirtyRef.current = true;
            userHasEditedRef.current = true;
          }
        }
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [rows, headerInfo]);
  const responsibleConfirmationReasonRefs = useRef({});
  const responsibleConfirmationSelectRefs = useRef({});
  const revisionReasonRefs = useRef({});
  const revisionDeleteRefs = useRef({});
  const durationCellRefs = useRef({});
  const lastAllowedUrlRef = useRef(typeof window !== 'undefined' ? window.location.href : '');
  const lastRequiredNoticeAtRef = useRef(0);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const requiredInputMessage = (requiredInput) => requiredInput.type === 'confirmation'
    ? `Complete the Responsible Person Confirmation reason in row ${requiredInput.rowIndex + 1} before continuing.`
    : requiredInput.type === 'duration'
      ? `Enter a valid Std. Duration in min for row ${requiredInput.rowIndex + 1} before continuing.`
      : `Enter a reason for revision ${requiredInput.revisionIndex + 1} in row ${requiredInput.rowIndex + 1} before continuing.`;
  const requiredInputElement = (requiredInput) => requiredInput.type === 'confirmation'
    ? responsibleConfirmationReasonRefs.current[requiredInput.rowIndex]
    : requiredInput.type === 'duration'
      ? durationCellRefs.current[requiredInput.rowIndex]
      : revisionReasonRefs.current[`${requiredInput.rowIndex}:${requiredInput.revisionIndex}`];
  const requiredInputAllowedElements = (requiredInput) => requiredInput.type === 'confirmation'
    ? [responsibleConfirmationReasonRefs.current[requiredInput.rowIndex], responsibleConfirmationSelectRefs.current[requiredInput.rowIndex]]
    : requiredInput.type === 'duration'
      ? [durationCellRefs.current[requiredInput.rowIndex]]
      : [
        revisionReasonRefs.current[`${requiredInput.rowIndex}:${requiredInput.revisionIndex}`],
        revisionDeleteRefs.current[`${requiredInput.rowIndex}:${requiredInput.revisionIndex}`]
      ];
  const requireConfirmationReasonBeforeContinuing = () => {
    const requiredInput = missingRequiredInputs[0];
    if (!requiredInput) return false;
    const message = requiredInputMessage(requiredInput);
    const input = requiredInputElement(requiredInput);
    input?.focus();
    input?.reportValidity();
    showToastRef.current?.(message);
    return true;
  };
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const [isSendMailOpen, setIsSendMailOpen] = useState(false);
  const [showDoneRows, setShowDoneRows] = useState(false);
  const socketCtx = useContext(SocketContext);
  const socket = socketCtx?.socket || null;
  const editSessionIdRef = useRef(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `edit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const activeEditingRowRef = useRef(null);
  const idleReleaseTimerRef = useRef(null);

  const lpaLockTargetId = topic?.id || topic?.recordId || '';

  const flushPendingRemoteRowIfClean = useCallback((rowId) => {
    if (!rowId) return;
    if (dirtyRowIdsRef.current.has(rowId) || activeEditingRowIdRef.current === rowId) return;
    const pendingRow = pendingRemoteRowsRef.current.get(rowId);
    if (!pendingRow) return;
    pendingRemoteRowsRef.current.delete(rowId);
    isInternalUpdateRef.current = true;
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? pendingRow : r)));
    setTimeout(() => { isInternalUpdateRef.current = false; }, 100);
  }, []);

  const releaseEditingLockNow = useCallback(() => {
    if (idleReleaseTimerRef.current) {
      clearTimeout(idleReleaseTimerRef.current);
      idleReleaseTimerRef.current = null;
    }
    const prevRowId = activeEditingRowIdRef.current;
    activeEditingRowRef.current = null;
    activeEditingRowIdRef.current = null;
    if (prevRowId) {
      flushPendingRemoteRowIfClean(prevRowId);
    }
  }, [flushPendingRemoteRowIfClean]);

  const scheduleIdleLockRelease = useCallback(() => {
    if (idleReleaseTimerRef.current) {
      clearTimeout(idleReleaseTimerRef.current);
    }
    idleReleaseTimerRef.current = setTimeout(() => {
      releaseEditingLockNow();
    }, 10000);
  }, [releaseEditingLockNow]);

  const markRowEditingActive = useCallback((rowNumber) => {
    if (!isLpaObservationSheet || !lpaLockTargetId || effectiveReadOnly) return;
    const parsed = Number(rowNumber);
    if (!Number.isInteger(parsed) || parsed <= 0) return;

    const prevRowId = activeEditingRowIdRef.current;
    const targetRowId = rowsRef.current?.[parsed - 1]?.rowId || null;
    activeEditingRowRef.current = parsed;
    activeEditingRowIdRef.current = targetRowId;
    if (prevRowId && prevRowId !== targetRowId) {
      flushPendingRemoteRowIfClean(prevRowId);
    }
    scheduleIdleLockRelease();
  }, [isLpaObservationSheet, lpaLockTargetId, effectiveReadOnly, scheduleIdleLockRelease, flushPendingRemoteRowIfClean]);

  // Real-time partial row synchronization via Socket.IO (no full-sheet refresh)
  useEffect(() => {
    if (!socket || !isLpaObservationSheet || !lpaLockTargetId) return undefined;

    socket.emit('pdca:join-sheet', { sheetId: lpaLockTargetId });

    const handleRowsUpdated = (payload) => {
      if (!payload || String(payload.sheetId) !== String(lpaLockTargetId)) return;
      if (payload.senderSessionId && payload.senderSessionId === editSessionIdRef.current) return;

      const updatedRows = Array.isArray(payload.updatedRows) ? payload.updatedRows : [];
      const deletedIds = new Set(Array.isArray(payload.deletedRowIds) ? payload.deletedRowIds : []);
      if (updatedRows.length === 0 && deletedIds.size === 0) return;

      const normalizedUpdates = new Map();
      updatedRows.forEach((rawRow) => {
        if (!rawRow || typeof rawRow !== 'object') return;
        const norm = normalizeRow(rawRow);
        if (!norm?.rowId) return;
        lastSyncedRowsByIdRef.current.set(norm.rowId, serializeRowForDiff(norm));
        if (dirtyRowIdsRef.current.has(norm.rowId) || activeEditingRowIdRef.current === norm.rowId) {
          // Protect local unsaved/active edits; defer remote version
          pendingRemoteRowsRef.current.set(norm.rowId, norm);
        } else {
          normalizedUpdates.set(norm.rowId, norm);
        }
      });

      if (normalizedUpdates.size > 0 || deletedIds.size > 0) {
        isInternalUpdateRef.current = true;
        setRows((prev) => {
          const seenIds = new Set();
          const next = prev
            .filter((r) => !deletedIds.has(r?.rowId) || dirtyRowIdsRef.current.has(r?.rowId))
            .map((r) => {
              if (r?.rowId) seenIds.add(r.rowId);
              return (r?.rowId && normalizedUpdates.has(r.rowId)) ? normalizedUpdates.get(r.rowId) : r;
            });
          normalizedUpdates.forEach((remoteRow, rId) => {
            if (!seenIds.has(rId)) {
              next.push(remoteRow);
            }
          });
          return next;
        });
        setTimeout(() => {
          isInternalUpdateRef.current = false;
        }, 150);
      }
    };

    socket.on('pdca:rows-updated', handleRowsUpdated);
    return () => {
      socket.off('pdca:rows-updated', handleRowsUpdated);
      socket.emit('pdca:leave-sheet', { sheetId: lpaLockTargetId });
    };
  }, [socket, isLpaObservationSheet, lpaLockTargetId]);
  const [alertModal, setAlertModal] = useState({
    isOpen: false,
    type: 'mandatory', // 'mandatory' | 'unsaved-changes' | 'send-mail-warning' | 'warning'
    title: '',
    message: '',
    rowNumber: null,
    missingFields: [],
    confirmText: '',
    cancelText: '',
    onConfirm: null
  });

  useEffect(() => {
    if (!mustCompleteRequiredInput || typeof document === 'undefined') return undefined;

    const firstRequiredInput = missingRequiredInputs[0];
    const message = requiredInputMessage(firstRequiredInput);
    requiredInputElement(firstRequiredInput)?.focus();
    showToastRef.current?.(message);
  }, [mustCompleteRequiredInput, requiredInputKey]);

  const colScope = topic?.section ? String(topic.section).toLowerCase() : (topic?.id && topic.id.includes('CC') ? 'cc' : topic?.id && topic.id.includes('ASSEMBLY') ? 'assembly' : 'general');
  const getColWidthKey = (col) => `pdca_${colScope}_${col}_col_width`;

  // Observation Column Resizable Width (default 260px, min 180px, max 850px, persisted in localStorage scoped by section)
  const [observationWidth, setObservationWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(getColWidthKey('observation')) || window.localStorage.getItem('pdca_observation_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_OBSERVATION_WIDTH && parsed <= MAX_OBSERVATION_WIDTH) {
            return parsed;
          }
        }
      }
    } catch { }
    return DEFAULT_OBSERVATION_WIDTH;
  });

  const activeColResizeRef = useRef(null);

  const startColResize = (event) => {
    event.preventDefault();
    event.stopPropagation();
    activeColResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: observationWidth,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch { }
  };

  const continueColResize = (event) => {
    const active = activeColResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    const deltaX = event.clientX - active.startX;
    const newWidth = Math.min(
      MAX_OBSERVATION_WIDTH,
      Math.max(MIN_OBSERVATION_WIDTH, active.startWidth + deltaX)
    );
    setObservationWidth(newWidth);
  };

  const finishColResize = (event) => {
    const active = activeColResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch { }
    activeColResizeRef.current = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('observation'), String(observationWidth));
      }
    } catch { }
  };

  const handleResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setObservationWidth((prev) => Math.max(MIN_OBSERVATION_WIDTH, prev - 15));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setObservationWidth((prev) => Math.min(MAX_OBSERVATION_WIDTH, prev + 15));
    }
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('observation'), String(observationWidth));
      }
    } catch { }
  }, [observationWidth, colScope]);

  // Root Cause Column Resizable Width (default 135px, min 95px, max 550px, persisted in localStorage scoped by section)
  const [rootCauseWidth, setRootCauseWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(getColWidthKey('root_cause')) || window.localStorage.getItem('pdca_root_cause_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_ROOT_CAUSE_WIDTH && parsed <= MAX_ROOT_CAUSE_WIDTH) {
            return parsed;
          }
        }
      }
    } catch { }
    return DEFAULT_ROOT_CAUSE_WIDTH;
  });

  const activeRootCauseResizeRef = useRef(null);

  const startRootCauseResize = (event) => {
    event.preventDefault();
    event.stopPropagation();
    activeRootCauseResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: rootCauseWidth,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch { }
  };

  const continueRootCauseResize = (event) => {
    const active = activeRootCauseResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    const deltaX = event.clientX - active.startX;
    const newWidth = Math.min(
      MAX_ROOT_CAUSE_WIDTH,
      Math.max(MIN_ROOT_CAUSE_WIDTH, active.startWidth + deltaX)
    );
    setRootCauseWidth(newWidth);
  };

  const finishRootCauseResize = (event) => {
    const active = activeRootCauseResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch { }
    activeRootCauseResizeRef.current = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('pdca_root_cause_col_width', String(rootCauseWidth));
      }
    } catch { }
  };

  const handleRootCauseResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setRootCauseWidth((prev) => Math.max(MIN_ROOT_CAUSE_WIDTH, prev - 15));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setRootCauseWidth((prev) => Math.min(MAX_ROOT_CAUSE_WIDTH, prev + 15));
    }
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('pdca_root_cause_col_width', String(rootCauseWidth));
      }
    } catch { }
  }, [rootCauseWidth]);

  // Action Taken Column Resizable Width (default 135px, min 95px, max 550px, persisted in localStorage)
  const [actionTakenWidth, setActionTakenWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('pdca_action_taken_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_ACTION_TAKEN_WIDTH && parsed <= MAX_ACTION_TAKEN_WIDTH) {
            return parsed;
          }
        }
      }
    } catch { }
    return DEFAULT_ACTION_TAKEN_WIDTH;
  });

  const activeActionTakenResizeRef = useRef(null);

  const startActionTakenResize = (event) => {
    event.preventDefault();
    event.stopPropagation();
    activeActionTakenResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: actionTakenWidth,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch { }
  };

  const continueActionTakenResize = (event) => {
    const active = activeActionTakenResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    const deltaX = event.clientX - active.startX;
    const newWidth = Math.min(
      MAX_ACTION_TAKEN_WIDTH,
      Math.max(MIN_ACTION_TAKEN_WIDTH, active.startWidth + deltaX)
    );
    setActionTakenWidth(newWidth);
  };

  const finishActionTakenResize = (event) => {
    const active = activeActionTakenResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch { }
    activeActionTakenResizeRef.current = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('pdca_action_taken_col_width', String(actionTakenWidth));
      }
    } catch { }
  };

  const handleActionTakenResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setActionTakenWidth((prev) => Math.max(MIN_ACTION_TAKEN_WIDTH, prev - 15));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setActionTakenWidth((prev) => Math.min(MAX_ACTION_TAKEN_WIDTH, prev + 15));
    }
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('pdca_action_taken_col_width', String(actionTakenWidth));
      }
    } catch { }
  }, [actionTakenWidth]);

  // Counter Measure Column Resizable Width (default 145px, min 95px, max 550px, persisted in localStorage)
  const [counterMeasureWidth, setCounterMeasureWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('pdca_counter_measure_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_COUNTER_MEASURE_WIDTH && parsed <= MAX_COUNTER_MEASURE_WIDTH) {
            return parsed;
          }
        }
      }
    } catch { }
    return DEFAULT_COUNTER_MEASURE_WIDTH;
  });

  const activeCounterMeasureResizeRef = useRef(null);

  const startCounterMeasureResize = (event) => {
    event.preventDefault();
    event.stopPropagation();
    activeCounterMeasureResizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: counterMeasureWidth,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch { }
  };

  const continueCounterMeasureResize = (event) => {
    const active = activeCounterMeasureResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    const deltaX = event.clientX - active.startX;
    const newWidth = Math.min(
      MAX_COUNTER_MEASURE_WIDTH,
      Math.max(MIN_COUNTER_MEASURE_WIDTH, active.startWidth + deltaX)
    );
    setCounterMeasureWidth(newWidth);
  };

  const finishCounterMeasureResize = (event) => {
    const active = activeCounterMeasureResizeRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch { }
    activeCounterMeasureResizeRef.current = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('pdca_counter_measure_col_width', String(counterMeasureWidth));
      }
    } catch { }
  };

  const handleCounterMeasureResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setCounterMeasureWidth((prev) => Math.max(MIN_COUNTER_MEASURE_WIDTH, prev - 15));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setCounterMeasureWidth((prev) => Math.min(MAX_COUNTER_MEASURE_WIDTH, prev + 15));
    }
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('pdca_counter_measure_col_width', String(counterMeasureWidth));
      }
    } catch { }
  }, [counterMeasureWidth]);

  // Date Column Resizable Width (default 105px, min 80px, max 260px)
  const [dateWidth, setDateWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('pdca_date_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_DATE_WIDTH && parsed <= MAX_DATE_WIDTH) return parsed;
        }
      }
    } catch { }
    return DEFAULT_DATE_WIDTH;
  });
  const activeDateResizeRef = useRef(null);
  const startDateResize = (e) => {
    e.preventDefault(); e.stopPropagation();
    activeDateResizeRef.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: dateWidth };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
  };
  const continueDateResize = (e) => {
    const active = activeDateResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    setDateWidth(Math.min(MAX_DATE_WIDTH, Math.max(MIN_DATE_WIDTH, active.startWidth + (e.clientX - active.startX))));
  };
  const finishDateResize = (e) => {
    const active = activeDateResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { }
    activeDateResizeRef.current = null;
    try { window.localStorage.setItem('pdca_date_col_width', String(dateWidth)); } catch { }
  };

  // Department Column Resizable Width (default 150px, min 110px, max 380px)
  const [departmentWidth, setDepartmentWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('pdca_department_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_DEPARTMENT_WIDTH && parsed <= MAX_DEPARTMENT_WIDTH) return parsed;
        }
      }
    } catch { }
    return DEFAULT_DEPARTMENT_WIDTH;
  });
  const activeDeptResizeRef = useRef(null);
  const startDeptResize = (e) => {
    e.preventDefault(); e.stopPropagation();
    activeDeptResizeRef.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: departmentWidth };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
  };
  const continueDeptResize = (e) => {
    const active = activeDeptResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    setDepartmentWidth(Math.min(MAX_DEPARTMENT_WIDTH, Math.max(MIN_DEPARTMENT_WIDTH, active.startWidth + (e.clientX - active.startX))));
  };
  const finishDeptResize = (e) => {
    const active = activeDeptResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { }
    activeDeptResizeRef.current = null;
    try { window.localStorage.setItem('pdca_department_col_width', String(departmentWidth)); } catch { }
  };

  // Section Column Resizable Width (default 160px, min 110px, max 380px)
  const [sectionWidth, setSectionWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('pdca_section_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_SECTION_WIDTH && parsed <= MAX_SECTION_WIDTH) return parsed;
        }
      }
    } catch { }
    return DEFAULT_SECTION_WIDTH;
  });
  const activeSectionResizeRef = useRef(null);
  const startSectionResize = (e) => {
    e.preventDefault(); e.stopPropagation();
    activeSectionResizeRef.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: sectionWidth };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
  };
  const continueSectionResize = (e) => {
    const active = activeSectionResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    setSectionWidth(Math.min(MAX_SECTION_WIDTH, Math.max(MIN_SECTION_WIDTH, active.startWidth + (e.clientX - active.startX))));
  };
  const finishSectionResize = (e) => {
    const active = activeSectionResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { }
    activeSectionResizeRef.current = null;
    try { window.localStorage.setItem('pdca_section_col_width', String(sectionWidth)); } catch { }
  };

  // Line/Area Column Resizable Width (default 130px, min 85px, max 380px)
  const [lineAreaWidth, setLineAreaWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('pdca_line_area_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_LINE_AREA_WIDTH && parsed <= MAX_LINE_AREA_WIDTH) return parsed;
        }
      }
    } catch { }
    return DEFAULT_LINE_AREA_WIDTH;
  });
  const activeLineAreaResizeRef = useRef(null);
  const startLineAreaResize = (e) => {
    e.preventDefault(); e.stopPropagation();
    activeLineAreaResizeRef.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: lineAreaWidth };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
  };
  const continueLineAreaResize = (e) => {
    const active = activeLineAreaResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    setLineAreaWidth(Math.min(MAX_LINE_AREA_WIDTH, Math.max(MIN_LINE_AREA_WIDTH, active.startWidth + (e.clientX - active.startX))));
  };
  const finishLineAreaResize = (e) => {
    const active = activeLineAreaResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { }
    activeLineAreaResizeRef.current = null;
    try { window.localStorage.setItem('pdca_line_area_col_width', String(lineAreaWidth)); } catch { }
  };

  const handleDateResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setDateWidth((prev) => Math.max(MIN_DATE_WIDTH, prev - 10));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setDateWidth((prev) => Math.min(MAX_DATE_WIDTH, prev + 10));
    }
  };

  const handleDeptResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setDepartmentWidth((prev) => Math.max(MIN_DEPARTMENT_WIDTH, prev - 10));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setDepartmentWidth((prev) => Math.min(MAX_DEPARTMENT_WIDTH, prev + 10));
    }
  };

  const handleSectionResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSectionWidth((prev) => Math.max(MIN_SECTION_WIDTH, prev - 10));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSectionWidth((prev) => Math.min(MAX_SECTION_WIDTH, prev + 10));
    }
  };

  const handleLineAreaResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setLineAreaWidth((prev) => Math.max(MIN_LINE_AREA_WIDTH, prev - 10));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setLineAreaWidth((prev) => Math.min(MAX_LINE_AREA_WIDTH, prev + 10));
    }
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('date'), String(dateWidth));
      }
    } catch { }
  }, [dateWidth, colScope]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('department'), String(departmentWidth));
      }
    } catch { }
  }, [departmentWidth, colScope]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('section'), String(sectionWidth));
      }
    } catch { }
  }, [sectionWidth, colScope]);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('line_area'), String(lineAreaWidth));
      }
    } catch { }
  }, [lineAreaWidth, colScope]);

  // Remarks Column Resizable Width (default 180px, min 120px, max 550px)
  const [remarksWidth, setRemarksWidth] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(getColWidthKey('remarks')) || window.localStorage.getItem('pdca_remarks_col_width');
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed >= MIN_REMARKS_WIDTH && parsed <= MAX_REMARKS_WIDTH) return parsed;
        }
      }
    } catch { }
    return DEFAULT_REMARKS_WIDTH;
  });
  const activeRemarksResizeRef = useRef(null);
  const startRemarksResize = (e) => {
    e.preventDefault(); e.stopPropagation();
    activeRemarksResizeRef.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: remarksWidth };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { }
  };
  const continueRemarksResize = (e) => {
    const active = activeRemarksResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    setRemarksWidth(Math.min(MAX_REMARKS_WIDTH, Math.max(MIN_REMARKS_WIDTH, active.startWidth + (e.clientX - active.startX))));
  };
  const finishRemarksResize = (e) => {
    const active = activeRemarksResizeRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    e.preventDefault();
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { }
    activeRemarksResizeRef.current = null;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('remarks'), String(remarksWidth));
      }
    } catch { }
  };
  const handleRemarksResizeKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setRemarksWidth((prev) => Math.max(MIN_REMARKS_WIDTH, prev - 10));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setRemarksWidth((prev) => Math.min(MAX_REMARKS_WIDTH, prev + 10));
    }
  };
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getColWidthKey('remarks'), String(remarksWidth));
      }
    } catch { }
  }, [remarksWidth, colScope]);

  const [isHydratingSheet, setIsHydratingSheet] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [serverDoneCount, setServerDoneCount] = useState(0);
  const [serverGraphRows, setServerGraphRows] = useState(null);
  const hasLoadedFullSheetRef = useRef(false);

  useEffect(() => {
    if (!isHydratingSheet) {
      setLoadingProgress(0);
      return undefined;
    }
    setLoadingProgress(12);
    const interval = setInterval(() => {
      setLoadingProgress((prev) => {
        if (prev >= 92) return prev;
        const step = Math.max(1, Math.round((92 - prev) * 0.18));
        return Math.min(92, prev + step);
      });
    }, 180);
    return () => clearInterval(interval);
  }, [isHydratingSheet]);

  // Load saved sheet from backend on mount or when topic ID changes
  useEffect(() => {
    if (!topic?.id) return;
    let active = true;
    hasLoadedFullSheetRef.current = false;
    setServerDoneCount(0);
    setServerGraphRows(null);
    setIsHydratingSheet(true);
    const initialParams = isLpaObservationSheet && !showDoneRows
      ? { limit: 200, excludeDone: true }
      : {};
    pdcaApi.getSheet(topic.id, initialParams, {
      onDownloadProgress: (progressEvent) => {
        if (!active || !progressEvent?.total) return;
        const pct = Math.min(95, Math.round((progressEvent.loaded * 95) / progressEvent.total));
        setLoadingProgress((prev) => Math.max(prev, pct));
      }
    }).then(savedSheet => {
      if (!active || !savedSheet) return;
      if (typeof savedSheet.doneCount === 'number') {
        setServerDoneCount(savedSheet.doneCount);
      }
      hasLoadedFullSheetRef.current = !savedSheet.isPartial;
      if (savedSheet.isPartial) {
        const hasGraphRows = Array.isArray(savedSheet.graphRows) && savedSheet.graphRows.length > 0;
        const hasGraphDeptFields = hasGraphRows && savedSheet.graphRows.some(
          (g) => g && ('responsiblePersonDept' in g || 'respDeptsByUnit' in g)
        );
        if (hasGraphRows) {
          setServerGraphRows(savedSheet.graphRows);
        } else {
          setServerGraphRows(null);
        }
        if (!hasGraphDeptFields) {
          pdcaApi.getSheet(topic.id).then((fullSheet) => {
            if (!active || !fullSheet || !Array.isArray(fullSheet.rows)) return;
            setServerGraphRows(fullSheet.rows.map((r, idx) => ({
              rowId: r.rowId,
              _originalRowNumber: r._originalRowNumber || (idx + 1),
              date: r.date || '',
              responseDate: r.responseDate || '',
              status: r.status || '',
              confirmation: r.confirmation || r.responsiblePersonConfirmation || '',
              observation: r.observation ? '1' : '',
              actionTaken: (r.actionTaken || r.correctiveAction) ? '1' : '',
              counterMeasure: r.counterMeasure ? '1' : '',
              rootCause: r.rootCause ? '1' : '',
              lineArea: (r.lineArea || (Array.isArray(r.lineAreas) && r.lineAreas.some(l => l?.lineArea))) ? '1' : '',
              department: r.department ? '1' : '',
              staffName: (r.staffName || (Array.isArray(r.staffEmployees) && r.staffEmployees.some(e => e?.name || e?.fullName))) ? '1' : '',
              staffEmployee: r.staffEmployee || '',
              respUnits: r.respUnits,
              respUnit: r.respUnit,
              respDeptsByUnit: r.respDeptsByUnit,
              responsiblePersonDept: r.responsiblePersonDept,
              staffEmployees: Array.isArray(r.staffEmployees)
                ? r.staffEmployees.map((e) => ({ unit: e?.unit || '', department: e?.department || '' }))
                : [],
              imageBefore: (r.imageBefore || (Array.isArray(r.imagesBefore) && r.imagesBefore.length > 0)) ? '1' : '',
              imageAfter: (r.imageAfter || (Array.isArray(r.imagesAfter) && r.imagesAfter.length > 0)) ? '1' : '',
            })));
          }).catch(() => {});
        }
      } else {
        setServerGraphRows(null);
      }
      // If user has already started typing in this session, protect their in-progress work
      if (isDirtyRef.current || userHasEditedRef.current) return;
      isInternalUpdateRef.current = true;

      let finalHeader = headerInfo;
      if (savedSheet.headerInfo && Object.keys(savedSheet.headerInfo).length > 0) {
        const loadedTopicName = savedSheet.headerInfo.topicName;
        const normalizedTopicName = (!loadedTopicName || loadedTopicName === 'PDCA - M Tanaka San Audit')
          ? (topic?.topic || (topic?.section === 'cc' ? 'C&C - LPA Observation (PDCA)' : 'Assembly - LPA Observation (PDCA)'))
          : loadedTopicName;
        finalHeader = { ...headerInfo, ...savedSheet.headerInfo, topicName: normalizedTopicName };
        setHeaderInfo(finalHeader);
      }
      let finalRows = rows;
      const hasMeaningfulContent = (r) => Boolean(
        r && (
          r.date?.trim() ||
          r.observation?.trim() ||
          r.rootCause?.trim() ||
          r.counterMeasure?.trim() ||
          (r.status && r.status !== 'Not-Started') ||
          (Array.isArray(r.imagesBefore) && r.imagesBefore.length > 0) ||
          r.imageBefore ||
          (Array.isArray(r.imagesAfter) && r.imagesAfter.length > 0) ||
          r.imageAfter
        )
      );
      const backendHasContent = Array.isArray(savedSheet.rows) && savedSheet.rows.some(hasMeaningfulContent);
      const localHasContent = Array.isArray(rows) && rows.some(hasMeaningfulContent);

      if (backendHasContent) {
        finalRows = savedSheet.rows.map(normalizeRow);
        startTransition(() => {
          setRows(finalRows);
        });
        try {
          if (!savedSheet.isPartial && typeof window !== 'undefined' && window.localStorage && topic?.id) {
            const payload = JSON.stringify({
              rows: finalRows,
              headerInfo: finalHeader
            });
            if (payload.length <= 1500000) {
              window.localStorage.setItem(`lpa_pdca_saved_${topic.id}`, payload);
            }
          }
        } catch { }
      } else if (!localHasContent && Array.isArray(savedSheet.rows) && savedSheet.rows.length > 0) {
        finalRows = savedSheet.rows.map(normalizeRow);
        startTransition(() => {
          setRows(finalRows);
        });
      } else if (localHasContent && !backendHasContent) {
        finalRows = rows.map(normalizeRow);
        // Sync local populated rows to backend fallback so server persists them
        pdcaApi.saveSheet(topic.id, { rows: finalRows, headerInfo: finalHeader }).catch((err) => {
          console.warn('Could not auto-sync local rows to backend:', err);
        });
      } else {
        finalRows = Array.isArray(rows) && rows.length > 0 ? rows.map(normalizeRow) : Array.from({ length: 10 }, createTopicDefaultRow);
        startTransition(() => {
          setRows(finalRows);
        });
      }
      // Update baseline after successful backend load
      syncBaselineFromSheet(finalRows, finalHeader);
      initialStateRef.current = {
        rows: finalRows.map((r) => ({ ...r })),
        headerInfo: { ...finalHeader }
      };
      const hydratedSnap = serializeSheet(finalRows, finalHeader);
      initialSnapshotRef.current = hydratedSnap;
      lastSavedSnapshotRef.current = hydratedSnap;
      userHasEditedRef.current = false;
      isDirtyRef.current = false;
      requestAnimationFrame(() => {
        setTimeout(() => {
          isInternalUpdateRef.current = false;
          userHasEditedRef.current = false;
          isDirtyRef.current = false;
        }, 350);
      });
    }).catch(err => {
      console.warn('Could not fetch sheet from backend:', err);
      isInternalUpdateRef.current = false;
    }).finally(() => {
      if (active) setIsHydratingSheet(false);
    });
    return () => { active = false; };
  }, [topic?.id]);

  const sheetSnapshot = useMemo(() => {
    const normalizedRows = rows.map(r => {
      const hasDate = Boolean(r.date?.trim());
      const norm = normalizePDCAStatus(r.status);
      if (!hasDate && (!norm || norm === 'Not-Started')) {
        return { ...r, status: '' };
      }
      if (hasDate && !norm) {
        return { ...r, status: 'Not-Started' };
      }
      return r;
    });
    return { rows: normalizedRows, headerInfo };
  }, [rows, headerInfo]);
  const persistSheet = (sheet, meta = {}) => {
    if (onSave) {
      try { onSave(sheet, meta); } catch (e) { console.error(e); }
    }
    if (topic?.id) {
      try {
        localStorage.setItem(`pdca_sheet_saved_${topic.id}`, JSON.stringify(sheet));
      } catch (e) { /* ignore */ }
      try {
        setData(items => {
          if (!items || !items.some(item => item.id === topic.id)) {
            return [{ ...topic, sheet }, ...(items || [])];
          }
          return items.map(item => item.id === topic.id ? { ...item, sheet } : item);
        });
      } catch (e) {
        console.warn('Could not persist PDCA dashboard cache to localStorage (quota exceeded):', e?.message || e);
      }
    }
  };

  const saveSheet = async () => {
    if (effectiveReadOnly) {
      showToast('You are in view-only mode. Only the record creator or assigned responsible staff can save changes.');
      return false;
    }
    if (isSaving) return false;
    if (!topic?.id && !canCreateSheet) {
      showToast('You do not have permission to create new PDCA sheets.');
      return false;
    }
    if (requireConfirmationReasonBeforeContinuing()) return false;
    // Validate Save Mandatory Columns (Date, Shift, Status, Unit, Department, Observation, Staff Name) for started rows, and Confirmation Mandatory Columns when Confirmation is selected
    const saverowOpts = { defaultUnit: lpaDefaultUnit, defaultDepartment: lpaDefaultDepartment };
    const hasAnyStartedRow = rows.some((rowItem) => isRowStartedForSave(rowItem, saverowOpts));
    if (!hasAnyStartedRow && rows.length > 0) {
      const missingFirstRow = getMissingSaveMandatoryFields(rows[0]);
      if (missingFirstRow.length > 0) {
        setAlertModal({
          isOpen: true,
          type: 'mandatory',
          title: 'Mandatory Columns Required to Save Sheet',
          rowNumber: 1,
          missingFields: missingFirstRow,
          message: `Row 1 has missing mandatory column${missingFirstRow.length > 1 ? 's' : ''} required to save the sheet: ${missingFirstRow.join(', ')}.`,
          confirmText: "I'll fill them"
        });
        showToast(`Row 1: Mandatory column${missingFirstRow.length > 1 ? 's' : ''} (${missingFirstRow.join(', ')}) required to save the sheet.`);
        return false;
      }
    }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!isRowStartedForSave(r, { defaultUnit: lpaDefaultUnit, defaultDepartment: lpaDefaultDepartment })) {
        continue;
      }
      const notConfirmed = ['Not - Confirmed', 'Not-Confirmed'].includes((r.confirmation || '').trim()) && getMissingConfirmationMandatoryFields(r).length === 0;
      if (notConfirmed && !r.instruction?.trim()) {
        const reasonInput = responsibleConfirmationReasonRefs.current[i];
        reasonInput?.focus();
        reasonInput?.reportValidity();
        showToast(`Row ${i + 1}: Please enter the required Responsible Person Confirmation reason.`);
        return false;
      }
      if (Array.isArray(r.revisedDates)) {
        for (let revisionIndex = 0; revisionIndex < r.revisedDates.length; revisionIndex++) {
          const revision = r.revisedDates[revisionIndex];
          const reason = typeof revision === 'object' && revision !== null ? (revision.reason || '') : '';
          if (!reason.trim()) {
            const reasonInput = revisionReasonRefs.current[`${i}:${revisionIndex}`];
            reasonInput?.focus();
            reasonInput?.reportValidity();
            showToast(`Row ${i + 1}: Please enter a reason for revision ${revisionIndex + 1}.`);
            return false;
          }
        }
      }
      if (Array.isArray(r.revisedDates) && r.revisedDates.length > 0 && !r.responseDate?.trim()) {
        showToast(`Row ${i + 1}: Response Date is required when revisions exist.`);
        return false;
      }

      const rowForCheck = r.date?.trim() && !r.status?.trim() ? { ...r, status: 'Not-Started' } : r;
      if (r.date?.trim() && !r.status?.trim()) {
        r.status = 'Not-Started';
      }

      const missingSaveFields = getMissingSaveMandatoryFields(rowForCheck);
      if (missingSaveFields.length > 0) {
        setAlertModal({
          isOpen: true,
          type: 'mandatory',
          title: 'Mandatory Columns Required to Save Sheet',
          rowNumber: i + 1,
          missingFields: missingSaveFields,
          message: `Row ${i + 1} has missing mandatory column${missingSaveFields.length > 1 ? 's' : ''} required to save the sheet: ${missingSaveFields.join(', ')}.`,
          confirmText: "I'll fill them"
        });
        showToast(`Row ${i + 1}: Mandatory column${missingSaveFields.length > 1 ? 's' : ''} (${missingSaveFields.join(', ')}) required to save the sheet.`);
        return false;
      }

      const hasConfirmationSelected = ['Confirmed', 'Confirm', 'Not - Confirmed', 'Not-Confirmed', 'Not-Confirm'].includes((r.confirmation || '').trim());
      if (false && hasConfirmationSelected) {
        const missingForConf = getMissingConfirmationMandatoryFields(rowForCheck);
        if (missingForConf.length > 0) {
          setAlertModal({
            isOpen: true,
            type: 'mandatory',
            title: 'Mandatory Columns Required for Confirmation',
            rowNumber: i + 1,
            missingFields: missingForConf,
            message: `Row ${i + 1} has Confirmation selected but is missing mandatory columns: ${missingForConf.join(', ')}.`,
            confirmText: "I'll fill them"
          });
          showToast(`Row ${i + 1}: Mandatory column${missingForConf.length > 1 ? 's' : ''} (${missingForConf.join(', ')}) required for Confirmation.`);
          return false;
        }
      }
    }
    if (false) {
      const missing = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r.date?.trim() && !r.observation?.trim()) {
          continue;
        }
        const notConfirmed = ['Not - Confirmed', 'Not-Confirmed'].includes((r.confirmation || '').trim()) && getMissingConfirmationMandatoryFields(r).length === 0;
        if (notConfirmed && !r.instruction?.trim()) {
          const reasonInput = responsibleConfirmationReasonRefs.current[i];
          reasonInput?.focus();
          reasonInput?.reportValidity();
          showToast(`Row ${i + 1}: Please enter the required Responsible Person Confirmation reason.`);
          return false;
        }
        if (r.responseDate?.trim() && !hasValidStdDuration(r.stdDurationMin ?? r.stdDuration)) {
          durationCellRefs.current[i]?.focus();
          showToast(`Row ${i + 1}: Enter a valid Std. Duration in min when Response Date is filled.`);
          return false;
        }
        if (Array.isArray(r.revisedDates)) {
          for (let revisionIndex = 0; revisionIndex < r.revisedDates.length; revisionIndex++) {
            const revision = r.revisedDates[revisionIndex];
            const reason = typeof revision === 'object' && revision !== null ? (revision.reason || '') : '';
            if (!reason.trim()) {
              const reasonInput = revisionReasonRefs.current[`${i}:${revisionIndex}`];
              reasonInput?.focus();
              reasonInput?.reportValidity();
              showToast(`Row ${i + 1}: Please enter a reason for revision ${revisionIndex + 1}.`);
              return false;
            }
          }
        }
        if (Array.isArray(r.revisedDates) && r.revisedDates.length > 0 && !r.responseDate?.trim()) {
          showToast(`Row ${i + 1}: Response Date is required when revisions exist.`);
          return false;
        }

        // Default unit/date if row has an observation so draft can be safely saved
        if (r.observation?.trim()) {
          if (!isRowStartedForSave(r, { defaultUnit: lpaDefaultUnit, defaultDepartment: lpaDefaultDepartment })) {
            continue;
          }
          const rowForCheck = r.date?.trim() && !r.status?.trim() ? { ...r, status: 'Not-Started' } : r;
          const missingSave = getMissingSaveMandatoryFields(rowForCheck);
          if (missingSave.length > 0) {
            setAlertModal({
              isOpen: true,
              type: 'send-mail-warning',
              title: 'Cannot Send Email',
              rowNumber: i + 1,
              missingFields: missingSave,
              message: `Cannot send mail because Row ${i + 1} has mandatory column(s) required to save the sheet that are not filled: ${missingSave.join(', ')}.`,
              confirmText: 'Understood'
            });
            showToast(`Row ${i + 1}: Mandatory columns (${missingSave.join(', ')}) required before sending mail.`);
            return;
          }
          const hasConfirmationSelected = ['Confirmed', 'Confirm', 'Not - Confirmed', 'Not-Confirmed', 'Not-Confirm'].includes((r.confirmation || '').trim());
          if (false && hasConfirmationSelected) {
            const missingForConf = getMissingConfirmationMandatoryFields(rowForCheck);
            if (missingForConf.length > 0) {
              setAlertModal({
                isOpen: true,
                type: 'mandatory',
                title: 'Mandatory Columns Required for Confirmation',
                rowNumber: i + 1,
                missingFields: missingForConf,
                message: `Row ${i + 1} has Confirmation selected but is missing mandatory columns: ${missingForConf.join(', ')}.`,
                confirmText: "I'll fill them"
              });
              showToast(`Row ${i + 1}: Mandatory column${missingForConf.length > 1 ? 's' : ''} (${missingForConf.join(', ')}) required for Confirmation.`);
              return;
            }
          }
        }
        if (false) {
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            const isCompletedInner = false;
            if (!r.date?.trim()) {
              r.date = formDate || new Date().toISOString().split('T')[0];
            }
            if (!r.unit?.trim()) {
              r.unit = topic?.plant || 'Bawal';
            }
          }

          // Only enforce strict completion requirements when row is marked 'Done' or 'Confirmed'
          const isCompleted = r.status === 'Done' || r.confirmation === 'Confirmed';
          if (false) {
            const missing = [];
            if (!r.date?.trim()) missing.push('Date');
            if (!r.shift?.trim()) missing.push('Shift');
            const unitVal = (r.unit || (Array.isArray(r.units) && r.units[0]) || '').trim();
            if (!unitVal) missing.push('Unit');
            const deptVal = (r.department || (Array.isArray(r.departments) && r.departments[0]) || '').trim();
            if (!deptVal) missing.push('Department');
            if (!r.observation?.trim()) missing.push('Observation');
            const staffVal = (r.staffName || r.staffEmployee || (Array.isArray(r.staffEmployees) && (r.staffEmployees[0]?.name || r.staffEmployees[0]?.fullName)) || '').trim();
            if (!staffVal) missing.push('Staff name');
          }
          const hasConfirmationSelected = ['Confirmed', 'Confirm', 'Not - Confirmed', 'Not-Confirmed', 'Not-Confirm'].includes((r.confirmation || '').trim());
          if (false && hasConfirmationSelected) {
            const missingForConf = getMissingConfirmationMandatoryFields(r);
            if (missingForConf.length > 0) {
              setAlertModal({
                isOpen: true,
                type: 'mandatory',
                title: 'Mandatory Columns Required for Confirmation',
                rowNumber: i + 1,
                missingFields: missingForConf,
                message: `Row ${i + 1} has Confirmation selected but is missing mandatory columns: ${missingForConf.join(', ')}.`,
                confirmText: "I'll fill them"
              });
              showToast(`Row ${i + 1}: Mandatory column${missingForConf.length > 1 ? 's' : ''} (${missingForConf.join(', ')}) required for Confirmation.`);
              return false;
            }
          }
          if (false) {
            const missing = [];
            if (!r.date?.trim()) missing.push('Date');
            if (!r.shift?.trim()) missing.push('Shift');
            const unitVal = (r.unit || (Array.isArray(r.units) && r.units[0]) || '').trim();
            if (!unitVal) missing.push('Unit');
            const deptVal = (r.department || (Array.isArray(r.departments) && r.departments[0]) || '').trim();
            if (!deptVal) missing.push('Department');
            if (!r.observation?.trim()) missing.push('Observation');
            const staffVal = (r.staffName || r.staffEmployee || (Array.isArray(r.staffEmployees) && (r.staffEmployees[0]?.name || r.staffEmployees[0]?.fullName)) || '').trim();
            if (!staffVal) missing.push('Staff name');

            if (missing.length > 0) {
              setAlertModal({
                isOpen: true,
                type: 'mandatory',
                title: 'Mandatory Columns Required for Completed Row',
                rowNumber: i + 1,
                missingFields: missing,
                message: `Row ${i + 1} is marked as completed but has missing mandatory columns: ${missing.join(', ')}.`,
                confirmText: "I'll fill them"
              });
              showToast(`Row ${i + 1}: Mandatory column${missing.length > 1 ? 's' : ''} (${missing.join(', ')}) required to complete.`);
            }
          }
          return false;
        }
      }
    }

    try {
      setIsSaving(true);
      const targetId = topic?.id || topic?.recordId || (headerInfo.topicName?.trim() ? encodeURIComponent(headerInfo.topicName.trim().replace(/\//g, '-')) : 'current_topic');
      const sanitizedRows = rows.map(r => {
        const hasDate = Boolean(r.date?.trim());
        const norm = normalizePDCAStatus(r.status);
        if (!hasDate && (!norm || norm === 'Not-Started')) {
          return { ...r, status: '' };
        }
        if (hasDate && !norm) {
          return { ...r, status: 'Not-Started' };
        }
        return r;
      });
      const dirtyIds = recomputeDirtyRowIds(sanitizedRows);
      const changedRows = sanitizedRows.filter((r) => r?.rowId && dirtyIds.has(r.rowId));
      const currentRowIdSet = new Set(sanitizedRows.map((r) => r?.rowId).filter(Boolean));
      const deletedIdSet = new Set(deletedRowIdsRef.current);
      lastSyncedRowsByIdRef.current.forEach((_, syncedId) => {
        if (syncedId && !currentRowIdSet.has(syncedId)) {
          deletedIdSet.add(syncedId);
        }
      });
      const deletedRowIds = Array.from(deletedIdSet).filter((id) => !currentRowIdSet.has(id));
      const headerChanged = JSON.stringify(headerInfo || {}) !== lastSyncedHeaderRef.current;

      const snapshotToSave = isLpaObservationSheet
        ? {
            saveMode: 'row-merge',
            changedRows,
            deletedRowIds,
            headerInfo,
            headerChanged,
            sessionId: editSessionIdRef.current,
            ...(topic?.department ? { department: topic.department } : {}),
            ...(topic?.category ? { category: topic.category } : {}),
            ...(topic?.lpaCategory ? { lpaCategory: topic.lpaCategory } : {}),
            ...(topic?.topic ? { topic: topic.topic } : {})
          }
        : {
            rows: sanitizedRows,
            headerInfo,
            sessionId: editSessionIdRef.current,
            ...(topic?.department ? { department: topic.department } : {}),
            ...(topic?.category ? { category: topic.category } : {}),
            ...(topic?.lpaCategory ? { lpaCategory: topic.lpaCategory } : {}),
            ...(topic?.topic ? { topic: topic.topic } : {})
          };

      let backendError = null;
      let returnedSheet = null;
      if (targetId) {
        try {
          returnedSheet = await pdcaApi.saveSheet(targetId, snapshotToSave);
        } catch (apiErr) {
          backendError = apiErr;
          console.warn('Backend saveSheet error:', apiErr?.response?.data?.message || apiErr?.message || apiErr);
        }
      }

      releaseEditingLockNow();
      isInternalUpdateRef.current = true;

      if (!backendError) {
        deletedRowIds.forEach((id) => deletedRowIdsRef.current.delete(id));
      }

      let finalMergedRows = sanitizedRows;
      let finalMergedHeader = headerInfo;
      if (!backendError && isLpaObservationSheet && Array.isArray(returnedSheet?.rows)) {
        const normalizedServerRows = returnedSheet.rows
          .map(normalizeRow)
          .filter((srvRow) => !srvRow?.rowId || !deletedRowIdsRef.current.has(srvRow.rowId));
        const savedIdSet = new Set(changedRows.map((r) => r.rowId));
        finalMergedHeader = returnedSheet.headerInfo ? { ...headerInfo, ...returnedSheet.headerInfo } : headerInfo;
        // Preserve any rows modified locally while the save request was in flight
        const currentDirtyAfterSave = recomputeDirtyRowIds(rowsRef.current);
        const localById = new Map(rowsRef.current.map((r) => [r.rowId, r]));
        finalMergedRows = normalizedServerRows.map((srvRow) => {
          if (srvRow?.rowId && currentDirtyAfterSave.has(srvRow.rowId) && !savedIdSet.has(srvRow.rowId)) {
            return localById.get(srvRow.rowId) || srvRow;
          }
          return srvRow;
        });
      }

      const persistedSnapshot = { rows: finalMergedRows, headerInfo: finalMergedHeader };
      persistSheet(persistedSnapshot, {
        alreadySyncedToBackend: Boolean(targetId && !backendError),
        backendError
      });
      setRows(finalMergedRows);
      if (backendError) {
        showToast(`Saved locally, but server update failed: ${backendError?.response?.data?.message || backendError?.message || 'Check network connection'}`);
      } else {
        syncBaselineFromSheet(finalMergedRows, finalMergedHeader);
        isDirtyRef.current = false;
        userHasEditedRef.current = false;
        // Update baseline after successful save so subsequent navigation knows all edits are saved
        initialStateRef.current = {
          rows: finalMergedRows.map((r) => ({ ...r })),
          headerInfo: { ...finalMergedHeader }
        };
        const savedSnapshot = serializeSheet(finalMergedRows, finalMergedHeader);
        initialSnapshotRef.current = savedSnapshot;
        lastSavedSnapshotRef.current = savedSnapshot;
        showToast('PDCA is saved successfully');
      }
      if (typeof refreshData === 'function') {
        refreshData();
      }
      setTimeout(() => {
        isInternalUpdateRef.current = false;
      }, 300);
      return !backendError;
    } catch (error) {
      isInternalUpdateRef.current = true;
      try {
        persistSheet(sheetSnapshot, { alreadySyncedToBackend: true, backendError: error });
      } catch (e) {
        console.warn('Fallback persistSheet error:', e?.message || e);
      }
      const errorMsg = error?.response?.data?.message || error?.response?.data?.error || error?.message || 'Could not save PDCA. Keep the form open and try again.';
      showToast(errorMsg);
      setTimeout(() => {
        isInternalUpdateRef.current = false;
      }, 300);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSheet = async () => {
    if (!canDeleteSheet || !topic?.id) return;
    const confirmed = window.confirm(`Are you sure you want to delete this PDCA sheet "${topic?.topic || topic?.id}"? This action cannot be undone.`);
    if (!confirmed) return;
    try {
      if (typeof onDelete === 'function') {
        await onDelete(topic.id);
      } else if (typeof data?.handleDeletePDCA === 'function') {
        await data.handleDeletePDCA(topic.id);
      } else {
        await pdcaApi.deleteRecord(topic.id);
        if (typeof showToast === 'function') showToast(`Deleted PDCA sheet ${topic.id}`);
      }
      if (typeof onBack === 'function') onBack();
    } catch (err) {
      if (typeof showToast === 'function') showToast(err?.message || 'Failed to delete PDCA sheet');
    }
  };

  const handleExportToExcel = async () => {
    if (requireConfirmationReasonBeforeContinuing()) return;
    try {
      showToast('Generating complete Excel workbook with images...');
      const { exportPDCASheetToExcel } = await import('../../pages/pdca/data/pdcaExcelExport.js');
      await exportPDCASheetToExcel({
        topic,
        sheet: {
          rows,
          headerInfo
        }
      });
      showToast('✓ Complete PDCA sheet exported to Excel');
    } catch (err) {
      console.error('Failed to export PDCA sheet to Excel:', err);
      showToast('Export failed. Please try again.');
    }
  };

  // Determine if user has made unsaved changes in the current editing session
  const hasUnsavedChanges = () => {
    if (effectiveReadOnly) return false;
    if (!userHasEditedRef.current && !isDirtyRef.current) return false;
    if (!isDirtyRef.current) return false;
    if (!initialSnapshotRef.current && !lastSavedSnapshotRef.current) return false;
    const current = serializeSheet(rows, headerInfo);
    if (current === initialSnapshotRef.current || current === lastSavedSnapshotRef.current) {
      isDirtyRef.current = false;
      userHasEditedRef.current = false;
      return false;
    }
    const sanitizedRows = rows.map(r => {
      const hasDate = Boolean(r.date?.trim());
      const norm = normalizePDCAStatus(r.status);
      if (!hasDate && (!norm || norm === 'Not-Started')) {
        return { ...r, status: '' };
      }
      if (hasDate && !norm) {
        return { ...r, status: 'Not-Started' };
      }
      return r;
    });
    const sanitizedCurrent = serializeSheet(sanitizedRows, headerInfo);
    if (sanitizedCurrent === initialSnapshotRef.current || sanitizedCurrent === lastSavedSnapshotRef.current) {
      isDirtyRef.current = false;
      userHasEditedRef.current = false;
      return false;
    }
    return true;
  };

  // Navigation Back: Prompt if unsaved changes exist
  const handleBack = () => {
    if (isSaving) {
      releaseEditingLockNow(false);
      onBack?.();
      return;
    }
    if (hasUnsavedChanges()) {
      setAlertModal({
        isOpen: true,
        type: 'unsaved-changes',
        title: 'Unsaved Changes',
        message: 'Changes are not saved yet. Are you sure you want to go back? Unsaved edits will be lost.',
        confirmText: 'Discard & Go Back',
        cancelText: 'Stay & Keep Editing',
        onConfirm: () => {
          releaseEditingLockNow(false);
          handleDiscardAndGoBack();
        }
      });
    } else {
      releaseEditingLockNow(false);
      onBack?.();
    }
  };

  // Send Mail handler: Block if unsaved changes or missing mandatory fields
  const handleSendMailClick = () => {
    if (hasUnsavedChanges()) {
      setAlertModal({
        isOpen: true,
        type: 'send-mail-warning',
        title: 'Save Sheet Before Sending Mail',
        message: 'You have unsaved changes in this sheet. Please save the sheet before sending email.',
        confirmText: 'Understood'
      });
      showToast('Please save changes before sending mail.');
      return;
    }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!isRowStartedForSave(r, { defaultUnit: lpaDefaultUnit, defaultDepartment: lpaDefaultDepartment })) {
        continue;
      }
      const rowForCheck = r.date?.trim() && !r.status?.trim() ? { ...r, status: 'Not-Started' } : r;
      const missingSave = getMissingSaveMandatoryFields(rowForCheck);
      if (missingSave.length > 0) {
        setAlertModal({
          isOpen: true,
          type: 'send-mail-warning',
          title: 'Cannot Send Email',
          rowNumber: i + 1,
          missingFields: missingSave,
          message: `Cannot send mail because Row ${i + 1} has mandatory column(s) required to save the sheet that are not filled: ${missingSave.join(', ')}.`,
          confirmText: 'Understood'
        });
        showToast(`Row ${i + 1}: Mandatory columns (${missingSave.join(', ')}) required before sending mail.`);
        return;
      }
      const hasConfirmationSelected = ['Confirmed', 'Confirm', 'Not - Confirmed', 'Not-Confirmed', 'Not-Confirm'].includes((r.confirmation || '').trim());
      if (false && hasConfirmationSelected) {
        const missingForConf = getMissingConfirmationMandatoryFields(rowForCheck);
        if (missingForConf.length > 0) {
          setAlertModal({
            isOpen: true,
            type: 'mandatory',
            title: 'Mandatory Columns Required for Confirmation',
            rowNumber: i + 1,
            missingFields: missingForConf,
            message: `Row ${i + 1} has Confirmation selected but is missing mandatory columns: ${missingForConf.join(', ')}.`,
            confirmText: "I'll fill them"
          });
          showToast(`Row ${i + 1}: Mandatory column${missingForConf.length > 1 ? 's' : ''} (${missingForConf.join(', ')}) required for Confirmation.`);
          return;
        }
      }
    }
    if (false) {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const isCompletedInner = false;
        if (!r.date?.trim()) {
          continue;
        }
        const hasContent = Boolean(
          r.date?.trim() ||
          r.shift?.trim() ||
          r.lineArea?.trim() ||
          (Array.isArray(r.lineAreas) && r.lineAreas.some(l => l?.lineArea?.trim())) ||
          r.observation?.trim() ||
          r.imageBefore ||
          (Array.isArray(r.imagesBefore) && r.imagesBefore.length > 0) ||
          r.rootCause?.trim() ||
          r.actionTaken?.trim() ||
          r.counterMeasure?.trim() ||
          r.imageAfter ||
          (Array.isArray(r.imagesAfter) && r.imagesAfter.length > 0) ||
          r.responseDate?.trim() ||
          r.unit?.trim() ||
          (r.respUnit || r.responsiblePersonUnit || '').trim() ||
          r.department?.trim() ||
          (Array.isArray(r.departments) && r.departments.some(d => d?.trim())) ||
          (Array.isArray(r.sections) && r.sections.some(s => s?.section?.trim())) ||
          r.staffEmployee?.trim() ||
          r.staffName?.trim() ||
          r.cftTopic?.trim() ||
          r.responsiblePersonConfirmation?.trim()
        );
        if (hasContent) {
          const missing = [];
          if (!r.date?.trim()) missing.push('Date');
          if (!r.shift?.trim()) missing.push('Shift');
          if (!r.status?.trim()) missing.push('Status');
          const unitVal = (r.unit || (Array.isArray(r.units) && r.units[0]) || '').trim();
          if (!unitVal) missing.push('Unit');
          const deptVal = (r.department || (Array.isArray(r.departments) && r.departments[0]) || '').trim();
          if (!deptVal) missing.push('Department');
          if (!r.observation?.trim()) missing.push('Observation');
          const staffVal = (r.staffName || r.staffEmployee || (Array.isArray(r.staffEmployees) && (r.staffEmployees[0]?.name || r.staffEmployees[0]?.fullName)) || '').trim();
          if (!staffVal) missing.push('Staff name');
        }
        const hasConfirmationSelected = ['Confirmed', 'Confirm', 'Not - Confirmed', 'Not-Confirmed', 'Not-Confirm'].includes((r.confirmation || '').trim());
        if (false && hasConfirmationSelected) {
          const missingForConf = getMissingConfirmationMandatoryFields(r);
          if (missingForConf.length > 0) {
            setAlertModal({
              isOpen: true,
              type: 'mandatory',
              title: 'Mandatory Columns Required for Confirmation',
              rowNumber: i + 1,
              missingFields: missingForConf,
              message: `Row ${i + 1} has Confirmation selected but is missing mandatory columns: ${missingForConf.join(', ')}.`,
              confirmText: "I'll fill them"
            });
            showToast(`Row ${i + 1}: Mandatory column${missingForConf.length > 1 ? 's' : ''} (${missingForConf.join(', ')}) required for Confirmation.`);
            return false;
          }
        }
        if (false) {
          const missing = [];
          if (!r.date?.trim()) missing.push('Date');
          if (!r.shift?.trim()) missing.push('Shift');
          const unitVal = (r.unit || (Array.isArray(r.units) && r.units[0]) || '').trim();
          if (!unitVal) missing.push('Unit');
          const deptVal = (r.department || (Array.isArray(r.departments) && r.departments[0]) || '').trim();
          if (!deptVal) missing.push('Department');
          if (!r.observation?.trim()) missing.push('Observation');
          const staffVal = (r.staffName || r.staffEmployee || (Array.isArray(r.staffEmployees) && (r.staffEmployees[0]?.name || r.staffEmployees[0]?.fullName)) || '').trim();
          if (!staffVal) missing.push('Staff name');

          if (missing.length > 0) {
            setAlertModal({
              isOpen: true,
              type: 'send-mail-warning',
              title: 'Cannot Send Email',
              rowNumber: i + 1,
              missingFields: missing,
              message: `Cannot send mail because Row ${i + 1} has mandatory column(s) that are not filled. Please fill all mandatory columns and save before sending email.`,
              confirmText: 'Understood'
            });
            showToast(`Row ${i + 1}: Mandatory columns (${missing.join(', ')}) required before sending mail.`);
            return;
          }
        }
      }
    }
    setIsSendMailOpen(true);
  };

  // Discard all unsaved edits made during the session and navigate back immediately
  const handleDiscardAndGoBack = () => {
    setShowDiscardModal(false);
    isInternalUpdateRef.current = true;
    isDirtyRef.current = false;
    userHasEditedRef.current = false;
    if (topic?.id && initialStateRef.current) {
      setData((items) => {
        if (!items) return items;
        return items.map((item) =>
          item.id === topic.id ? { ...item, sheet: initialStateRef.current } : item
        );
      });
    }
    if (initialStateRef.current) {
      setRows(initialStateRef.current.rows);
      setHeaderInfo(initialStateRef.current.headerInfo);
      initialSnapshotRef.current = serializeSheet(initialStateRef.current.rows, initialStateRef.current.headerInfo);
    }
    setTimeout(() => {
      isInternalUpdateRef.current = false;
    }, 300);
    onBack?.();
  };

  const topicName = headerInfo.topicName || topic?.topic || '';
  const createdByName = topic?.createdBy?.name || userContext?.user?.name || '';
  const createdByCode = topic?.createdBy?.code || userContext?.user?.code || '';

  // Live CFT Topics fetched directly from backend
  const [cftTopics, setCftTopics] = useState([]);
  const [cftLoading, setCftLoading] = useState(false);
  const [cftError, setCftError] = useState(null);

  const loadCFTTopics = useCallback(async () => {
    setCftLoading(true);
    setCftError(null);
    try {
      const res = await pdcaApi.getCftTopics({
        plant: topic?.plant && !['Unit', 'All Plants'].includes(topic.plant) ? topic.plant : undefined
      });
      const list = Array.isArray(res) ? res : (res?.records || []);
      const map = new Map();
      list.forEach((item) => {
        if (item && item.id && !item.isDeleted) {
          const itemDept = item.department || item.memberDepartment || item.createdBy?.department || '';
          const members = [];
          if (item.createdBy && item.createdBy.name) {
            members.push({
              name: item.createdBy.name,
              code: item.createdBy.code || '',
              role: 'Lead Member',
              department: item.createdBy.department || itemDept
            });
          }
          const assignedEmployees = Array.isArray(item.assignedMembers)
            ? item.assignedMembers
              .map((m) => (typeof m === 'object' ? { name: m.name || '', code: m.code || '', department: m.department || itemDept } : { name: String(m), code: '', department: itemDept }))
              .filter((m) => m.name)
            : [];

          map.set(item.id, {
            id: item.id,
            name: item.topic || item.name || '',
            plant: item.plant || '',
            department: itemDept,
            members,
            assignedEmployees,
            rawItem: item
          });
        }
      });

      // Also merge any CFT records available in local context
      if (Array.isArray(data)) {
        data.forEach((item) => {
          if (item && item.id && item.scope === 'CFT' && !item.isDeleted && !map.has(item.id)) {
            const itemDept = item.department || item.memberDepartment || item.createdBy?.department || '';
            const members = [];
            if (item.createdBy && item.createdBy.name) {
              members.push({
                name: item.createdBy.name,
                code: item.createdBy.code || '',
                role: 'Lead Member',
                department: item.createdBy.department || itemDept
              });
            }
            const assignedEmployees = Array.isArray(item.assignedMembers)
              ? item.assignedMembers
                .map((m) => (typeof m === 'object' ? { name: m.name || '', code: m.code || '', department: m.department || itemDept } : { name: String(m), code: '', department: itemDept }))
                .filter((m) => m.name)
              : [];

            map.set(item.id, {
              id: item.id,
              name: item.topic || item.name || '',
              plant: item.plant || '',
              department: itemDept,
              members,
              assignedEmployees,
              rawItem: item
            });
          }
        });
      }

      setCftTopics(Array.from(map.values()));
    } catch (err) {
      console.error('Failed to load CFT topics:', err);
      setCftError(err?.message || 'Failed to load CFT records');
    } finally {
      setCftLoading(false);
    }
  }, [topic?.plant, data]);

  useEffect(() => {
    loadCFTTopics();
  }, [loadCFTTopics]);

  // Selected CFT Topic object for current row when in members mode
  const selectedRowForCFT = openCFTDropdown ? rows[openCFTDropdown.rowIndex] : null;
  const currentCFTTopicObj = useMemo(() => {
    if (!selectedRowForCFT) return null;
    const unitName = openCFTDropdown?.unitName;
    const unitCft = (unitName && selectedRowForCFT.cftByUnit?.[unitName]) ||
      (unitName && selectedRowForCFT.respUnits?.[0] === unitName ? selectedRowForCFT : selectedRowForCFT);
    const targetId = unitCft?.cftTopicId;
    const targetName = (unitCft?.cftTopic || '').toLowerCase();

    let found = targetId ? cftTopics.find((t) => t.id === targetId) : null;
    if (!found && targetName) {
      found = cftTopics.find((t) => t.name.toLowerCase() === targetName);
    }
    if (found) return found;

    if (unitCft?.cftTopic) {
      return {
        id: unitCft.cftTopicId || 'cft_custom',
        name: unitCft.cftTopic,
        department: selectedRowForCFT.responsiblePersonDept || selectedRowForCFT.department || '',
        members: unitCft.cftSelectedName
          ? [
            {
              name: unitCft.cftSelectedName,
              code: unitCft.cftSelectedCode || '',
              role: 'Member',
              department: selectedRowForCFT.responsiblePersonDept || selectedRowForCFT.department || ''
            }
          ]
          : [],
        assignedEmployees: selectedRowForCFT.assignedEmployee
          ? [{ name: selectedRowForCFT.assignedEmployee, code: '', department: selectedRowForCFT.responsiblePersonDept || selectedRowForCFT.department || '' }]
          : []
      };
    }
    return null;
  }, [selectedRowForCFT, openCFTDropdown, cftTopics]);

  // Close CFT dropdown on outside click or scroll/resize
  useEffect(() => {
    if (!openCFTDropdown) return;
    const handleClickOutside = (e) => {
      if (!e.target.closest('.cft-dropdown-menu') && !e.target.closest('.cft-trigger-btn')) {
        setOpenCFTDropdown(null);
      }
    };
    const handleScroll = (e) => {
      if (!e.target.closest?.('.cft-dropdown-menu')) {
        setOpenCFTDropdown(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [openCFTDropdown]);

  // Close Staff dropdown on outside click or scroll/resize
  useEffect(() => {
    if (!openStaffDropdown) return;
    const handleClickOutside = (e) => {
      if (!e.target.closest('.staff-dropdown-menu') && !e.target.closest('.staff-trigger-btn')) {
        setOpenStaffDropdown(null);
      }
    };
    const handleScroll = (e) => {
      if (!e.target.closest?.('.staff-dropdown-menu')) {
        setOpenStaffDropdown(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [openStaffDropdown]);

  const handleToggleStaffDropdown = (rowIndex, e) => {
    e.stopPropagation();
    if (openStaffDropdown?.rowIndex === rowIndex) {
      setOpenStaffDropdown(null);
      return;
    }
    setStaffSearchQuery('');
    const rect = e.currentTarget.getBoundingClientRect();
    const dropdownWidth = 280;
    let leftPos = rect.left + (rect.width / 2) - (dropdownWidth / 2);
    if (leftPos + dropdownWidth > window.innerWidth - 12) {
      leftPos = window.innerWidth - dropdownWidth - 12;
    }
    if (leftPos < 12) {
      leftPos = 12;
    }

    let topPos = rect.bottom + 4;
    const estimatedHeight = 320;
    if (topPos + estimatedHeight > window.innerHeight - 12 && rect.top - estimatedHeight > 12) {
      topPos = rect.top - estimatedHeight - 4;
    }

    setOpenStaffDropdown({
      rowIndex,
      top: topPos,
      left: Math.max(12, leftPos),
      width: dropdownWidth
    });
  };

  // Formatted employee options derived from verified database employee records
  const employeeOptionList = useMemo(() => {
    const map = new Map();
    // 1. From database employee records
    dbEmployees.forEach((emp) => {
      const cleanName = stripEmployeeId(emp.name);
      if (!cleanName) return;
      map.set(cleanName, {
        label: cleanName,
        name: cleanName,
        code: emp.code || '',
        department: emp.department || '',
        unit: emp.unit || (emp.code?.toUpperCase().startsWith('GJ') ? 'Gujrat' : (emp.code?.toUpperCase().startsWith('BW') ? 'Bawal' : ''))
      });
    });

    // 2. From CFT topic assigned members if any
    (topic?.assignedMembers || []).forEach((m) => {
      if (m.name) {
        const cleanName = stripEmployeeId(m.name);
        if (cleanName && !map.has(cleanName)) {
          const dept = findEmployeeDepartment(m.name, dbEmployees);
          map.set(cleanName, {
            label: cleanName,
            name: cleanName,
            code: m.code || '',
            department: dept || '',
            unit: m.unit || ''
          });
        }
      }
    });

    // 3. From any existing rows loaded from saved sheet (so historical entries remain visible)
    rows.forEach((r) => {
      if (r.staffEmployee?.trim()) {
        const cleanName = stripEmployeeId(r.staffEmployee);
        if (cleanName && !map.has(cleanName)) {
          const dept = findEmployeeDepartment(r.staffEmployee, dbEmployees);
          map.set(cleanName, {
            label: cleanName,
            name: cleanName,
            code: '',
            department: dept || r.department || '',
            unit: r.unit || r.respUnit || ''
          });
        }
      }
    });

    return Array.from(map.values());
  }, [dbEmployees, topic?.assignedMembers, rows]);

  const getStaffOptionsForRow = (rowIndex, targetUnit = null, targetDept = null) => {
    const row = rows[rowIndex];
    const unitToUse = targetUnit || '';
    const deptToUse = targetDept || '';
    const currentUnit = unitToUse.trim().toLowerCase();
    const currentDept = deptToUse.trim().toLowerCase();
    const query = staffSearchQuery.trim().toLowerCase();

    let list = employeeOptionList;
    if (query) {
      list = list.filter(
        (item) =>
          item.label.toLowerCase().includes(query) ||
          (item.department && item.department.toLowerCase().includes(query)) ||
          (item.code && item.code.toLowerCase().includes(query))
      );
    }

    if (currentUnit || currentDept) {
      const deptMatches = list.filter((item) => {
        const itemDept = (item.department || '').toLowerCase();
        const itemUnit = (item.unit || '').toLowerCase();
        const itemCode = (item.code || '').toUpperCase();

        let matchesUnit = true;
        if (currentUnit && itemUnit) {
          if (currentUnit === 'bawal') {
            matchesUnit = itemUnit === 'bawal' || itemCode.startsWith('BW');
          } else if (currentUnit === 'gujrat' || currentUnit === 'gujarat') {
            matchesUnit = itemUnit === 'gujrat' || itemUnit === 'gujarat' || itemCode.startsWith('GJ');
          }
        }

        let matchesDept = true;
        if (currentDept) {
          matchesDept = itemDept === currentDept;
        }

        return matchesUnit && matchesDept;
      });

      if (deptMatches.length > 0) {
        return deptMatches;
      }

      if (currentDept) {
        const deptOnlyMatches = list.filter((item) => (item.department || '').toLowerCase() === currentDept);
        if (deptOnlyMatches.length > 0) {
          return deptOnlyMatches;
        }
      }
    }

    return list;
  };

  const handleToggleCFTDropdown = (rowIndex, e, mode = 'auto', unitName = null) => {
    e.stopPropagation();
    const row = rows[rowIndex];
    const unitCft = (unitName && row?.cftByUnit?.[unitName]) ||
      (unitName && row?.respUnits?.[0] === unitName ? row : row);
    const targetTopic = unitName ? unitCft?.cftTopic : row?.cftTopic;
    const targetMode = mode === 'auto' ? (targetTopic ? 'members' : 'topics') : mode;

    if (openCFTDropdown?.rowIndex === rowIndex && openCFTDropdown?.unitName === unitName && openCFTDropdown?.mode === targetMode) {
      setOpenCFTDropdown(null);
      return;
    }
    if (targetMode === 'topics') {
      loadCFTTopics();
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const dropdownWidth = 320;
    let leftPos = rect.left + (rect.width / 2) - (dropdownWidth / 2);
    if (leftPos + dropdownWidth > window.innerWidth - 12) {
      leftPos = window.innerWidth - dropdownWidth - 12;
    }
    if (leftPos < 12) {
      leftPos = 12;
    }

    let topPos = rect.bottom + 4;
    const estimatedHeight = 350;
    if (topPos + estimatedHeight > window.innerHeight - 12 && rect.top - estimatedHeight > 12) {
      topPos = rect.top - estimatedHeight - 4;
    }

    setOpenCFTDropdown({
      rowIndex,
      unitName,
      mode: targetMode,
      top: topPos,
      left: Math.max(12, leftPos),
      width: dropdownWidth
    });
  };

  // Track async request tokens per row to prevent stale responses from overwriting newer selections
  const cftRequestRef = useRef({});

  const handleSelectTopic = (rowIndex, topicItem, unitName = null) => {
    if (!topicItem || !topicItem.name) {
      handleDeleteCFT(rowIndex, null, unitName);
      return;
    }

    const requestId = Date.now();
    cftRequestRef.current[rowIndex] = requestId;

    // Always fetch employees fresh from the selected CFT, discarding old CFT data
    const candidateList = (Array.isArray(topicItem.assignedEmployees) && topicItem.assignedEmployees.length > 0)
      ? topicItem.assignedEmployees
      : (Array.isArray(topicItem.members) && topicItem.members.length > 0 ? topicItem.members : []);

    const newStaffEmployees = candidateList.map((emp) => {
      const p = parseStaffEmployee(emp.name ? (emp.code ? `${emp.name} (${emp.code})` : emp.name) : emp);
      const name = emp.name || p.name || '';
      const code = (emp.code || emp.empId || p.code || '').toUpperCase();
      const dbDept = findEmployeeDepartment(`${name} (${code})`, dbEmployees) ||
        findEmployeeDepartment(`${name} (${code})`, VERIFIED_EMPLOYEE_MASTER);
      const department = dbDept ||
        (emp.department && emp.department !== 'CFT' ? emp.department : '') ||
        (topicItem.department && topicItem.department !== 'CFT' ? topicItem.department : '') ||
        '';
      return { id: emp.id || undefined, name, code, department, unit: unitName || undefined };
    });

    const targetDept = newStaffEmployees[0]?.department || (topicItem.department && topicItem.department !== 'CFT' ? topicItem.department : '') || '';

    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};

      if (unitName) {
        const currentCftByUnit = currentRow.cftByUnit || {};
        const updatedCftByUnit = {
          ...currentCftByUnit,
          [unitName]: {
            cftTopic: topicItem.name,
            cftTopicId: topicItem.id,
            cftSelectedType: '',
            cftSelectedName: '',
            cftSelectedCode: ''
          }
        };

        const prevDeptsByUnit = currentRow.respDeptsByUnit || {};
        const unitDepts = prevDeptsByUnit[unitName] || [];
        const nextUnitDepts = (targetDept && !unitDepts.includes(targetDept)) ? [...unitDepts, targetDept] : unitDepts;
        const updatedDeptsByUnit = {
          ...prevDeptsByUnit,
          [unitName]: nextUnitDepts
        };

        const existingStaff = (currentRow.staffEmployees || []).filter(e => e.unit !== unitName);
        const mergedStaff = [...existingStaff, ...newStaffEmployees];
        const formattedStaff = mergedStaff.map(e => e.code ? `${e.name} (${e.code})` : e.name).join(', ');
        const isPrimary = !currentRow.respUnits || currentRow.respUnits[0] === unitName;

        updated[rowIndex] = {
          ...currentRow,
          cftByUnit: updatedCftByUnit,
          cftTopic: isPrimary ? topicItem.name : (currentRow.cftTopic || topicItem.name),
          cftTopicId: isPrimary ? topicItem.id : (currentRow.cftTopicId || topicItem.id),
          cftSelectedType: isPrimary ? '' : currentRow.cftSelectedType,
          cftSelectedName: isPrimary ? '' : currentRow.cftSelectedName,
          cftSelectedCode: isPrimary ? '' : currentRow.cftSelectedCode,
          respDeptsByUnit: updatedDeptsByUnit,
          department: isPrimary ? targetDept : currentRow.department,
          responsiblePersonDept: isPrimary ? targetDept : currentRow.responsiblePersonDept,
          staffEmployees: mergedStaff,
          staffEmployee: formattedStaff,
          staffName: mergedStaff[0]?.name || '',
          staffId: mergedStaff[0]?.code || '',
          employeeId: mergedStaff[0]?.code || '',
          responsiblePersonConfirmation: formattedStaff
        };
        return updated;
      }

      const formattedStaff = newStaffEmployees
        .map((e) => (e.code ? `${e.name} (${e.code})` : e.name))
        .join(', ');

      // Case A & B: Update CFT and dependent Department and Staff Name immediately
      // Remove previously fetched values and do not retain stale data from prior CFT
      updated[rowIndex] = {
        ...currentRow,
        cftTopic: topicItem.name,
        cftTopicId: topicItem.id,
        cftSelectedType: '',
        cftSelectedName: '',
        cftSelectedCode: '',
        assignedEmployee: '',
        department: targetDept,
        responsiblePersonDept: targetDept,
        staffEmployees: newStaffEmployees,
        staffEmployee: formattedStaff,
        staffName: newStaffEmployees[0]?.name || '',
        staffId: newStaffEmployees[0]?.code || '',
        employeeId: newStaffEmployees[0]?.code || '',
        responsiblePersonConfirmation: formattedStaff
      };
      return updated;
    });

    // Close topic dropdown so topic name is now visible on row
    setOpenCFTDropdown(null);

    // Asynchronous check for fresh member assignments from API
    if (topicItem.id) {
      pdcaApi.getCftMembers(topicItem.id).then((freshMembers) => {
        // Prevent older responses from overwriting newer selections
        if (cftRequestRef.current[rowIndex] !== requestId) return;
        if (!Array.isArray(freshMembers) || freshMembers.length === 0) return;

        setRows((prev) => {
          const curr = prev[rowIndex];
          if (!curr) return prev;
          const matchingTopicId = unitName ? curr.cftByUnit?.[unitName]?.cftTopicId : curr.cftTopicId;
          if (matchingTopicId !== topicItem.id) return prev;

          const resolvedFresh = freshMembers.map((emp) => {
            const p = parseStaffEmployee(emp.name ? (emp.code ? `${emp.name} (${emp.code})` : emp.name) : emp);
            const name = emp.name || p.name || '';
            const code = (emp.code || emp.empId || p.code || '').toUpperCase();
            const dbDept = findEmployeeDepartment(`${name} (${code})`, dbEmployees) ||
              findEmployeeDepartment(`${name} (${code})`, VERIFIED_EMPLOYEE_MASTER);
            const department = dbDept ||
              (emp.department && emp.department !== 'CFT' ? emp.department : '') ||
              (topicItem.department && topicItem.department !== 'CFT' ? topicItem.department : '') ||
              '';
            return { id: emp.id || undefined, name, code, department, unit: unitName || undefined };
          });

          if (unitName) {
            const existingStaff = (curr.staffEmployees || []).filter(e => e.unit !== unitName);
            const mergedStaff = [...existingStaff, ...resolvedFresh];
            const freshFormatted = mergedStaff
              .map((e) => (e.code ? `${e.name} (${e.code})` : e.name))
              .join(', ');
            return prev.map((r, i) => i !== rowIndex ? r : {
              ...r,
              staffEmployees: mergedStaff,
              staffEmployee: freshFormatted,
              staffName: mergedStaff[0]?.name || '',
              staffId: mergedStaff[0]?.code || '',
              employeeId: mergedStaff[0]?.code || '',
              responsiblePersonConfirmation: freshFormatted
            });
          }

          const freshFormatted = resolvedFresh
            .map((e) => (e.code ? `${e.name} (${e.code})` : e.name))
            .join(', ');
          const freshDept = resolvedFresh[0]?.department || (topicItem.department && topicItem.department !== 'CFT' ? topicItem.department : '') || (curr.responsiblePersonDept !== 'CFT' ? curr.responsiblePersonDept : '');

          return prev.map((r, i) => {
            if (i !== rowIndex) return r;
            return {
              ...r,
              department: freshDept,
              responsiblePersonDept: freshDept,
              staffEmployees: resolvedFresh,
              staffEmployee: freshFormatted,
              staffName: resolvedFresh[0]?.name || '',
              staffId: resolvedFresh[0]?.code || '',
              employeeId: resolvedFresh[0]?.code || '',
              responsiblePersonConfirmation: freshFormatted
            };
          });
        });
      }).catch((err) => {
        console.warn('Could not fetch fresh CFT members:', err);
      });
    }
  };

  const handleSelectCFTMember = (rowIndex, memberObj, type, unitName = null) => {
    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};
      const p = parseStaffEmployee(memberObj.name ? (memberObj.code ? `${memberObj.name} (${memberObj.code})` : memberObj.name) : memberObj);
      const name = memberObj.name || p.name || '';
      const code = (memberObj.code || p.code || '').toUpperCase();
      const dbDept = findEmployeeDepartment(`${name} (${code})`, dbEmployees) ||
        findEmployeeDepartment(`${name} (${code})`, VERIFIED_EMPLOYEE_MASTER);
      const dept = dbDept ||
        (memberObj.department && memberObj.department !== 'CFT' ? memberObj.department : '') ||
        (currentCFTTopicObj?.department && currentCFTTopicObj?.department !== 'CFT' ? currentCFTTopicObj?.department : '') ||
        (currentRow.responsiblePersonDept && currentRow.responsiblePersonDept !== 'CFT' ? currentRow.responsiblePersonDept : '') ||
        '';

      const empEntry = {
        id: memberObj.id || undefined,
        name,
        code,
        department: dept,
        unit: unitName || undefined
      };

      const formattedStaff = code ? `${name} (${code})` : name;

      if (unitName) {
        const currentCftByUnit = currentRow.cftByUnit || {};
        const updatedCftByUnit = {
          ...currentCftByUnit,
          [unitName]: {
            ...(currentCftByUnit[unitName] || {}),
            cftSelectedType: type,
            cftSelectedName: name,
            cftSelectedCode: code
          }
        };

        const existingStaff = (currentRow.staffEmployees || []).filter(e => e.unit !== unitName);
        const mergedStaff = [...existingStaff, empEntry];
        const mergedFormatted = mergedStaff.map(e => e.code ? `${e.name} (${e.code})` : e.name).join(', ');
        const isPrimary = !currentRow.respUnits || currentRow.respUnits[0] === unitName;

        updated[rowIndex] = {
          ...currentRow,
          cftByUnit: updatedCftByUnit,
          cftSelectedType: isPrimary ? type : currentRow.cftSelectedType,
          cftSelectedName: isPrimary ? name : currentRow.cftSelectedName,
          cftSelectedCode: isPrimary ? code : currentRow.cftSelectedCode,
          assignedEmployee: isPrimary ? formattedStaff : currentRow.assignedEmployee,
          staffEmployees: mergedStaff,
          staffEmployee: mergedFormatted,
          staffName: mergedStaff[0]?.name || '',
          staffId: mergedStaff[0]?.code || '',
          employeeId: mergedStaff[0]?.code || '',
          responsiblePersonConfirmation: mergedFormatted
        };
        return updated;
      }

      updated[rowIndex] = {
        ...currentRow,
        cftSelectedType: type,
        cftSelectedName: name,
        cftSelectedCode: code,
        assignedEmployee: formattedStaff,
        department: dept || currentRow.department,
        responsiblePersonDept: dept || currentRow.responsiblePersonDept,
        staffEmployees: [empEntry],
        staffEmployee: formattedStaff,
        staffName: name,
        staffId: code,
        employeeId: code,
        responsiblePersonConfirmation: formattedStaff
      };
      return updated;
    });
    setOpenCFTDropdown(null);
  };

  const handleClearMemberOnly = (rowIndex, unitName = null) => {
    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};
      const unitCft = unitName && currentRow.cftByUnit?.[unitName] ? currentRow.cftByUnit[unitName] : currentRow;
      const topicObj = cftTopics.find((t) => t.id === unitCft.cftTopicId || t.name === unitCft.cftTopic);
      const candidateList = topicObj ? ((Array.isArray(topicObj.assignedEmployees) && topicObj.assignedEmployees.length > 0)
        ? topicObj.assignedEmployees
        : (Array.isArray(topicObj.members) && topicObj.members.length > 0 ? topicObj.members : [])) : [];

      const restoredStaff = candidateList.map((emp) => {
        const p = parseStaffEmployee(emp.name ? (emp.code ? `${emp.name} (${emp.code})` : emp.name) : emp);
        const name = emp.name || p.name || '';
        const code = (emp.code || emp.empId || p.code || '').toUpperCase();
        const dbDept = findEmployeeDepartment(`${name} (${code})`, dbEmployees) ||
          findEmployeeDepartment(`${name} (${code})`, VERIFIED_EMPLOYEE_MASTER);
        const department = dbDept || (emp.department && emp.department !== 'CFT' ? emp.department : '') || (topicObj?.department && topicObj?.department !== 'CFT' ? topicObj?.department : '') || '';
        return { id: emp.id || undefined, name, code, department, unit: unitName || undefined };
      });

      if (unitName) {
        const currentCftByUnit = currentRow.cftByUnit || {};
        const updatedCftByUnit = {
          ...currentCftByUnit,
          [unitName]: {
            ...(currentCftByUnit[unitName] || {}),
            cftSelectedType: '',
            cftSelectedName: '',
            cftSelectedCode: ''
          }
        };

        const existingStaff = (currentRow.staffEmployees || []).filter(e => e.unit !== unitName);
        const mergedStaff = [...existingStaff, ...restoredStaff];
        const formattedStaff = mergedStaff.map((e) => (e.code ? `${e.name} (${e.code})` : e.name)).join(', ');
        const isPrimary = !currentRow.respUnits || currentRow.respUnits[0] === unitName;

        updated[rowIndex] = {
          ...currentRow,
          cftByUnit: updatedCftByUnit,
          cftSelectedType: isPrimary ? '' : currentRow.cftSelectedType,
          cftSelectedName: isPrimary ? '' : currentRow.cftSelectedName,
          cftSelectedCode: isPrimary ? '' : currentRow.cftSelectedCode,
          staffEmployees: mergedStaff,
          staffEmployee: formattedStaff,
          staffName: mergedStaff[0]?.name || '',
          staffId: mergedStaff[0]?.code || '',
          employeeId: mergedStaff[0]?.code || '',
          responsiblePersonConfirmation: formattedStaff
        };
        return updated;
      }

      const formattedStaff = restoredStaff.map((e) => (e.code ? `${e.name} (${e.code})` : e.name)).join(', ');
      const targetDept = restoredStaff[0]?.department || (topicObj?.department && topicObj?.department !== 'CFT' ? topicObj?.department : '') || '';

      updated[rowIndex] = {
        ...currentRow,
        cftSelectedType: '',
        cftSelectedName: '',
        cftSelectedCode: '',
        assignedEmployee: '',
        department: targetDept,
        responsiblePersonDept: targetDept,
        staffEmployees: restoredStaff,
        staffEmployee: formattedStaff,
        staffName: restoredStaff[0]?.name || '',
        staffId: restoredStaff[0]?.code || '',
        employeeId: restoredStaff[0]?.code || '',
        responsiblePersonConfirmation: formattedStaff
      };
      return updated;
    });
    setOpenCFTDropdown(null);
  };

  const handleEditCFTTopic = (rowIndex, e, unitName = null) => {
    e.stopPropagation();
    handleToggleCFTDropdown(rowIndex, e, 'topics', unitName);
  };

  const handleDeleteCFT = (rowIndex, e, unitName = null) => {
    if (e?.stopPropagation) e.stopPropagation();
    // Cancel in-flight async response
    cftRequestRef.current[rowIndex] = Date.now();

    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};

      if (unitName) {
        const currentCftByUnit = { ...(currentRow.cftByUnit || {}) };
        delete currentCftByUnit[unitName];

        const remainingStaff = (currentRow.staffEmployees || []).filter(e => e.unit !== unitName);
        const formattedStaff = remainingStaff.map(e => e.code ? `${e.name} (${e.code})` : e.name).join(', ');
        const isPrimary = !currentRow.respUnits || currentRow.respUnits[0] === unitName;
        const fallbackTopic = currentCftByUnit[currentRow.respUnits?.[1]]?.cftTopic || '';
        const fallbackTopicId = currentCftByUnit[currentRow.respUnits?.[1]]?.cftTopicId || '';

        updated[rowIndex] = {
          ...currentRow,
          cftByUnit: currentCftByUnit,
          cftTopic: isPrimary ? fallbackTopic : currentRow.cftTopic,
          cftTopicId: isPrimary ? fallbackTopicId : currentRow.cftTopicId,
          cftSelectedType: isPrimary ? '' : currentRow.cftSelectedType,
          cftSelectedName: isPrimary ? '' : currentRow.cftSelectedName,
          cftSelectedCode: isPrimary ? '' : currentRow.cftSelectedCode,
          staffEmployees: remainingStaff,
          staffEmployee: formattedStaff,
          staffName: remainingStaff[0]?.name || '',
          staffId: remainingStaff[0]?.code || '',
          employeeId: remainingStaff[0]?.code || '',
          responsiblePersonConfirmation: formattedStaff
        };
        return updated;
      }

      // Case C: Clear CFT and clear dependent Department and Staff Name fields
      updated[rowIndex] = {
        ...currentRow,
        cftByUnit: {},
        cftTopic: '',
        cftTopicId: '',
        cftSelectedType: '',
        cftSelectedName: '',
        cftSelectedCode: '',
        assignedEmployee: '',
        department: '',
        responsiblePersonDept: '',
        staffEmployees: [],
        staffEmployee: '',
        staffName: '',
        staffId: '',
        employeeId: '',
        responsiblePersonConfirmation:
          currentRow.responsiblePersonConfirmation === currentRow.staffEmployee
            ? ''
            : (currentRow.responsiblePersonConfirmation || '')
      };
      return updated;
    });
    setOpenCFTDropdown(null);
  };

  // The page keys this sheet by PDCA ID. Do not reset headers when autosave
  // publishes a new record object for the same form.

  // Image Editor Modal state: { isOpen, rowIndex, field, nameField, imageSrc, title }
  const [editorModal, setEditorModal] = useState({
    isOpen: false,
    rowIndex: null,
    field: null,
    nameField: null,
    imageSrc: null,
    title: ''
  });

  // 4-Box Upload Type Selection Modal: { isOpen, rowIndex, field, nameField, typeField, columnTitle }
  const [uploadSelectionModal, setUploadSelectionModal] = useState({
    isOpen: false,
    rowIndex: null,
    field: null,
    nameField: null,
    typeField: null,
    columnTitle: ''
  });

  // Add Staff Employee Modal: { isOpen, rowIndex, initialValue, initialEmployees }
  const [staffEmployeeModal, setStaffEmployeeModal] = useState({
    isOpen: false,
    rowIndex: null,
    unit: null,
    department: null,
    initialValue: '',
    initialEmployees: null
  });

  const handleOpenAddStaffModal = (rowIndex, unit = null, department = null) => {
    const row = rows[rowIndex];
    const allExisting = Array.isArray(row?.staffEmployees) && row.staffEmployees.length > 0
      ? row.staffEmployees
      : (row?.staffEmployee
        ? row.staffEmployee.split(/[,;]/).map((s) => s.trim()).filter(Boolean).map((p) => {
          const parsed = parseStaffEmployee(p);
          return {
            name: parsed.name,
            code: parsed.code,
            department: findEmployeeDepartment(p, dbEmployees) || findEmployeeDepartment(p, VERIFIED_EMPLOYEE_MASTER) || ''
          };
        })
        : []);
    const existing = unit && department
      ? allExisting.filter((employee) => employee.department === department && (employee.unit === unit || !employee.unit))
      : allExisting;

    // When clicking (+) on an existing group, append an empty row for immediate entry
    const initialEmployees = existing.length > 0
      ? [...existing, { name: '', code: '', department: '' }]
      : [{ name: '', code: '', department: '' }];

    setStaffEmployeeModal({
      isOpen: true,
      rowIndex,
      unit,
      department,
      initialValue: row?.staffEmployee || '',
      initialEmployees
    });
  };

  const handleRemoveStaffEmployee = (rowIndex, empIndex) => {
    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex];
      if (!currentRow) return prev;
      const currentList = Array.isArray(currentRow.staffEmployees) ? [...currentRow.staffEmployees] : [];
      if (empIndex >= 0 && empIndex < currentList.length) {
        currentList.splice(empIndex, 1);
      }

      if (currentList.length === 0) {
        updated[rowIndex] = {
          ...currentRow,
          staffEmployee: '',
          staffEmployees: [],
          staffName: '',
          staffId: '',
          employeeId: '',
          responsiblePersonConfirmation: ''
        };
      } else {
        const formatted = currentList
          .map((e) => (e.code ? `${e.name} (${e.code})` : e.name))
          .join(', ');
        const primary = currentList[0];
        updated[rowIndex] = {
          ...currentRow,
          staffEmployee: formatted,
          staffEmployees: currentList,
          staffName: primary.name || '',
          staffId: primary.code || '',
          employeeId: primary.code || '',
          department: primary.department || currentRow.department,
          responsiblePersonConfirmation: formatted
        };
      }
      return updated;
    });
  };

  const handleRemoveDepartmentEmployee = (rowIndex, unit, department, employee) => {
    setRows((prev) => prev.map((row, index) => {
      if (index !== rowIndex) return row;
      const staffEmployees = (Array.isArray(row.staffEmployees) ? row.staffEmployees : []).filter((entry) => {
        const sameDepartment = entry.department === department && (entry.unit === unit || !entry.unit);
        const sameEmployee = employee.code ? entry.code === employee.code : entry.name === employee.name;
        return !(sameDepartment && sameEmployee);
      });
      const primary = staffEmployees[0] || {};
      const staffEmployee = staffEmployees.map((entry) => entry.code ? `${entry.name} (${entry.code})` : entry.name).join(', ');
      const targetUnit = unit || row.respUnit || 'Bawal';
      const remainingUnitDepts = [...new Set(
        staffEmployees
          .filter((e) => !e.unit || e.unit === targetUnit)
          .map((e) => e.department)
          .filter(Boolean)
      )];
      const prevDeptsByUnit = row.respDeptsByUnit || {};
      const updatedDeptsByUnit = {
        ...prevDeptsByUnit,
        [targetUnit]: remainingUnitDepts
      };
      const allDepts = [...new Set(Object.values(updatedDeptsByUnit).flat().concat(staffEmployees.map((e) => e.department)).filter(Boolean))];
      return {
        ...row,
        staffEmployees,
        staffEmployee,
        staffName: primary.name || '',
        staffId: primary.code || '',
        employeeId: primary.code || '',
        respDeptsByUnit: updatedDeptsByUnit,
        responsiblePersonDept: allDepts.join(', '),
        responsiblePersonConfirmation: staffEmployee
      };
    }));
  };

  const handleSaveDepartmentStaff = (_rowIndex, _formattedValue, employees) => {
    const { rowIndex, unit, department } = staffEmployeeModal;
    if (rowIndex == null) return;
    setRows((prev) => prev.map((row, index) => {
      if (index !== rowIndex) return row;
      const current = Array.isArray(row.staffEmployees) ? row.staffEmployees : [];
      const retained = department
        ? current.filter((employee) => !(employee.department === department && (employee.unit === unit || !employee.unit)))
        : current.filter((employee) => (unit ? employee.unit !== unit : false));
      const targetUnit = unit || row.respUnit || (Array.isArray(row.respUnits) && row.respUnits[0]) || 'Bawal';
      const additions = employees
        .filter((employee) => employee.name)
        .map((employee) => {
          const cleanName = stripEmployeeId(employee.name);
          const code = (employee.code || '').toUpperCase();
          const query = code ? `${cleanName} (${code})` : cleanName;
          const dbDept =
            findEmployeeDepartment(query, dbEmployees) ||
            findEmployeeDepartment(query, VERIFIED_EMPLOYEE_MASTER) ||
            (employee.department && employee.department !== 'CFT' ? employee.department : '') ||
            department ||
            '';
          return {
            ...employee,
            name: cleanName,
            code,
            department: dbDept,
            unit: targetUnit
          };
        });
      const staffEmployees = [...retained, ...additions];
      const primary = staffEmployees[0] || {};
      const staffEmployee = staffEmployees.map((employee) => employee.code ? `${employee.name} (${employee.code})` : employee.name).join(', ');
      const unitStaffDepts = staffEmployees
        .filter((e) => !e.unit || e.unit === targetUnit)
        .map((e) => e.department)
        .filter(Boolean);
      const prevUnitDepts = Array.isArray(row.respDeptsByUnit?.[targetUnit]) ? row.respDeptsByUnit[targetUnit] : [];
      const mergedUnitDepts = [...new Set([...prevUnitDepts.filter((d) => d !== department || unitStaffDepts.includes(d)), ...unitStaffDepts])];
      const updatedDeptsByUnit = {
        ...(row.respDeptsByUnit || {}),
        [targetUnit]: mergedUnitDepts
      };
      const allDepts = [...new Set(Object.values(updatedDeptsByUnit).flat().concat(staffEmployees.map((e) => e.department)).filter(Boolean))];
      return {
        ...row,
        staffEmployees,
        staffEmployee,
        staffName: primary.name || '',
        staffId: primary.code || '',
        employeeId: primary.code || '',
        respUnit: row.respUnit || targetUnit,
        respUnits: (Array.isArray(row.respUnits) && row.respUnits.length > 0) ? row.respUnits : [targetUnit],
        respDeptsByUnit: updatedDeptsByUnit,
        responsiblePersonDept: allDepts.join(', '),
        responsiblePersonConfirmation: staffEmployee
      };
    }));
  };

  const handleSaveStaffEmployee = (rowIndex, formattedValue, employeeList = []) => {
    handleSelectStaffMember(rowIndex, formattedValue, employeeList);
  };

  // Focus navigation refs grid: cellRefs.current[`${rowIndex}_${colName}`]
  const cellRefs = useRef({});


  const registerRef = (rowIndex, colName, el) => {
    if (el) {
      cellRefs.current[`${rowIndex}_${colName}`] = el;
    } else {
      delete cellRefs.current[`${rowIndex}_${colName}`];
    }
  };

  const handleCellChange = (rowIndex, field, value) => {
    setRows((prev) => {
      const updated = [...prev];
      const current = updated[rowIndex];
      if (!current) return prev;
      if (!canEditEntireSheet) {
        if (!EDITABLE_RESPONSIBLE_COLUMNS.includes(field)) return prev;
        if (!isUserInResponsibleDepartment(current, effectiveUser)) return prev;
      }
      if (field === 'remarks' && isUserResponsibleForRow(current, effectiveUser)) {
        return prev;
      }
      if (field === 'stdDurationMin' && !current.responseDate?.trim() && value) {
        if (typeof showToast === 'function') {
          showToast(`Row ${rowIndex + 1}: Select Response Date first before entering Std. Duration.`);
        }
        return prev;
      }
      if (field === 'stdDurationMin') {
        updated[rowIndex] = { ...current, stdDurationMin: value, stdDuration: value };
      } else if (field === 'date') {
        const hasDate = Boolean(value?.trim());
        let nextStatus = current.status || '';
        const currentNorm = normalizePDCAStatus(current.status);
        if (hasDate) {
          if (!currentNorm || currentNorm === 'Not-Started') {
            nextStatus = current.responseDate ? computePDCAStatus({ ...current, date: value }, currentDate) : 'Not-Started';
          }
        } else {
          if (!currentNorm || currentNorm === 'Not-Started') {
            nextStatus = '';
          }
        }
        updated[rowIndex] = { ...current, date: value, status: nextStatus };
      } else if (field === 'unit' && current.unit !== value) {
        updated[rowIndex] = {
          ...current,
          unit: value,
          departments: [], department: '',
          sections: [], section: '', sectionId: null, sectionCode: '',
          lineAreas: [], lineArea: '', lineAreaId: null, lineAreaCode: '', lineAreaSectionId: null,
        };
      } else {
        updated[rowIndex] = { ...current, [field]: value };
      }
      return updated;
    });
  };

  const getResponsiblePersonStructure = (row) => {
    if (!row) return { units: [], deptsByUnit: {} };
    const units = (Array.isArray(row.respUnits) && row.respUnits.length > 0)
      ? row.respUnits.filter((u) => PDCA_UNITS.includes(u))
      : (row.respUnit && PDCA_UNITS.includes(row.respUnit) ? [row.respUnit] : []);

    const deptsByUnit = {};
    units.forEach((u) => {
      if (Array.isArray(row.respDeptsByUnit?.[u])) {
        deptsByUnit[u] = row.respDeptsByUnit[u];
      } else {
        const staffDepts = (row.staffEmployees || [])
          .filter((e) => (e.unit === u || (!e.unit && units.length === 1)))
          .map((e) => e.department)
          .filter(Boolean);
        if (staffDepts.length > 0) {
          deptsByUnit[u] = [...new Set(staffDepts)];
        } else if (units.length === 1 && row.responsiblePersonDept && row.responsiblePersonDept !== 'CFT') {
          deptsByUnit[u] = row.responsiblePersonDept.split(/[,;]/).map((d) => d.trim()).filter(Boolean);
        } else {
          deptsByUnit[u] = [];
        }
      }
    });

    return { units, deptsByUnit };
  };

  // Helper to extract all responsible person departments for a row
  const getRowResponsibleDepartments = useCallback((row) => {
    if (!row) return [];
    const depts = new Set();
    const { deptsByUnit } = getResponsiblePersonStructure(row);
    if (deptsByUnit) {
      Object.values(deptsByUnit).forEach((dList) => {
        if (Array.isArray(dList)) {
          dList.forEach((d) => {
            if (d && typeof d === 'string' && d.trim() && d.trim() !== 'CFT') {
              depts.add(d.trim());
            }
          });
        }
      });
    }
    if (row.respDeptsByUnit && typeof row.respDeptsByUnit === 'object') {
      Object.values(row.respDeptsByUnit).forEach((dList) => {
        if (Array.isArray(dList)) {
          dList.forEach((d) => {
            if (d && typeof d === 'string' && d.trim() && d.trim() !== 'CFT') {
              depts.add(d.trim());
            }
          });
        }
      });
    }
    if (row.responsiblePersonDept && typeof row.responsiblePersonDept === 'string') {
      row.responsiblePersonDept.split(/[,;/]/).forEach((d) => {
        const trimmed = d.trim();
        if (trimmed && trimmed !== 'CFT') depts.add(trimmed);
      });
    }
    if (Array.isArray(row.staffEmployees)) {
      row.staffEmployees.forEach((emp) => {
        if (emp?.department && typeof emp.department === 'string' && emp.department.trim() && emp.department.trim() !== 'CFT') {
          depts.add(emp.department.trim());
        }
      });
    }
    if (depts.size === 0 && row.staffEmployee) {
      const d = findEmployeeDepartment(row.staffEmployee, dbEmployees) || findEmployeeDepartment(row.staffEmployee, VERIFIED_EMPLOYEE_MASTER);
      if (d && d !== 'CFT') depts.add(d);
    }
    return Array.from(depts);
  }, [dbEmployees]);

  // Responsible Person Department Column Header multi-select filter state
  const [respDeptFilters, setRespDeptFilters] = useState([]);
  const [isRespDeptFilterOpen, setIsRespDeptFilterOpen] = useState(false);
  const [deptFilterSearch, setDeptFilterSearch] = useState('');
  const respDeptFilterRef = useRef(null);
  const [crossSheetLpaRows, setCrossSheetLpaRows] = useState([]);
  const [companionRawSheets, setCompanionRawSheets] = useState([]);

  // Defer and parallelize companion sheet loading so the main sheet paints immediately.
  useEffect(() => {
    if (!isLpaObservationSheet || !Array.isArray(companionLpaPdcaSheets) || companionLpaPdcaSheets.length === 0) {
      setCompanionRawSheets([]);
      setCrossSheetLpaRows([]);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const results = await Promise.all(
        companionLpaPdcaSheets.map(async (comp) => {
          if (!comp?.id) return null;
          let rawRows = Array.isArray(comp.sheet?.rows) && comp.sheet.rows.length > 0 ? comp.sheet.rows : null;
          if (!rawRows) {
            try {
              const cached = localStorage.getItem(`lpa_pdca_saved_${comp.id}`);
              if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed?.rows) && parsed.rows.length > 0) {
                  rawRows = parsed.rows;
                }
              }
            } catch { }
          }
          if (!rawRows) {
            try {
              const fetched = await pdcaApi.getSheet(comp.id);
              if (Array.isArray(fetched?.rows) && fetched.rows.length > 0) {
                rawRows = fetched.rows;
              }
            } catch { }
          }
          if (!rawRows) return null;
          return { comp, rawRows };
        })
      );

      if (!cancelled) {
        startTransition(() => {
          setCompanionRawSheets(results.filter(Boolean));
        });
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isLpaObservationSheet, companionLpaPdcaSheets]);

  // Only run heavy normalizeRow on companion rows when a Department filter is actually selected.
  useEffect(() => {
    if (!isLpaObservationSheet || respDeptFilters.length === 0 || companionRawSheets.length === 0) {
      setCrossSheetLpaRows([]);
      return;
    }

    const hasMeaningfulContent = (r) => Boolean(
      r?.date?.trim() ||
      r?.observation?.trim() ||
      r?.lineArea?.trim() ||
      (Array.isArray(r?.lineAreas) && r.lineAreas.some((l) => l?.lineArea?.trim())) ||
      r?.rootCause?.trim() ||
      r?.counterMeasure?.trim() ||
      r?.staffEmployee?.trim() ||
      r?.responsiblePersonDept?.trim()
    );

    const collected = [];
    for (const { comp, rawRows } of companionRawSheets) {
      const compSectionLabel = comp.sectionLabel || (String(comp.section || '').toLowerCase() === 'cc' ? 'C&C' : 'Assembly');
      rawRows.forEach((rawRow, rIdx) => {
        if (!hasMeaningfulContent(rawRow)) return;
        const normalized = normalizeRow(rawRow, rIdx, compSectionLabel);
        collected.push({
          ...normalized,
          _isCrossSheet: true,
          _sourceSheetId: comp.id,
          _sourceSheetTitle: comp.title || compSectionLabel,
          _sourceSectionLabel: compSectionLabel,
          _crossSheetKey: `${comp.id}-${normalized.rowId || rIdx}`,
          _sourceRowIndex: rIdx,
        });
      });
    }
    setCrossSheetLpaRows(collected);
  }, [isLpaObservationSheet, respDeptFilters.length, companionRawSheets]);

  useEffect(() => {
    if (!isRespDeptFilterOpen) return undefined;
    const handleOutside = (e) => {
      if (respDeptFilterRef.current && !respDeptFilterRef.current.contains(e.target)) {
        setIsRespDeptFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isRespDeptFilterOpen]);

  const allDepartmentOptions = useMemo(() => {
    const set = new Set(isLpaObservationSheet ? [] : PDCA_DEPARTMENTS);
    rows.forEach((r) => {
      getRowResponsibleDepartments(r).forEach((d) => set.add(d));
    });
    if (isLpaObservationSheet) {
      if (Array.isArray(serverGraphRows)) {
        serverGraphRows.forEach((r) => {
          getRowResponsibleDepartments(r).forEach((d) => set.add(d));
        });
      }
      companionRawSheets.forEach(({ rawRows }) => {
        rawRows.forEach((r) => {
          getRowResponsibleDepartments(r).forEach((d) => set.add(d));
        });
      });
      if (Array.isArray(companionLpaPdcaSheets)) {
        companionLpaPdcaSheets.forEach((comp) => {
          const compRows = Array.isArray(comp?.sheet?.rows) ? comp.sheet.rows : [];
          compRows.forEach((r) => {
            getRowResponsibleDepartments(r).forEach((d) => set.add(d));
          });
        });
      }
    }
    return Array.from(set);
  }, [rows, serverGraphRows, companionRawSheets, getRowResponsibleDepartments, isLpaObservationSheet, companionLpaPdcaSheets]);

  const filteredDeptOptions = useMemo(() => {
    if (!deptFilterSearch.trim()) return allDepartmentOptions;
    const q = deptFilterSearch.trim().toLowerCase();
    return allDepartmentOptions.filter((d) => d.toLowerCase().includes(q));
  }, [allDepartmentOptions, deptFilterSearch]);

  const handleResponsibleUnitsChange = (rowIndex, newUnits) => {
    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex];
      if (!currentRow) return prev;

      const prevDeptsByUnit = currentRow.respDeptsByUnit || {};
      const updatedDeptsByUnit = {};
      newUnits.forEach((u) => {
        updatedDeptsByUnit[u] = prevDeptsByUnit[u] || [];
      });

      // Filter staffEmployees to only retained units
      const currentList = Array.isArray(currentRow.staffEmployees) ? [...currentRow.staffEmployees] : [];
      const updatedStaffList = currentList.filter((emp) => {
        return !emp.unit || newUnits.includes(emp.unit);
      });

      const formattedStaff = updatedStaffList
        .map((e) => (e.code ? `${e.name} (${e.code})` : e.name))
        .join(', ');

      const primary = updatedStaffList[0] || {};
      const activeDepts = Object.values(updatedDeptsByUnit).flat();

      updated[rowIndex] = {
        ...currentRow,
        respUnits: newUnits,
        respUnit: newUnits[0] || '',
        responsiblePersonUnit: newUnits[0] || '',
        respDeptsByUnit: updatedDeptsByUnit,
        staffEmployees: updatedStaffList,
        staffEmployee: formattedStaff,
        staffName: primary.name || '',
        staffId: primary.code || '',
        employeeId: primary.code || '',
        responsiblePersonDept: activeDepts.join(', ') || ''
      };
      return updated;
    });
  };

  const handleUnitDepartmentsChange = (rowIndex, unit, newDepts) => {
    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex];
      if (!currentRow) return prev;

      const prevDeptsByUnit = currentRow.respDeptsByUnit || {};
      const updatedDeptsByUnit = {
        ...prevDeptsByUnit,
        [unit]: newDepts
      };

      // In staffEmployees, retain employees from other units,
      // and for this unit, retain only employees whose department is still in newDepts
      const currentList = Array.isArray(currentRow.staffEmployees) ? [...currentRow.staffEmployees] : [];
      const updatedStaffList = currentList.filter((emp) => {
        if (emp.unit && emp.unit !== unit) return true;
        return newDepts.includes(emp.department);
      });

      const formattedStaff = updatedStaffList
        .map((e) => (e.code ? `${e.name} (${e.code})` : e.name))
        .join(', ');

      const primary = updatedStaffList[0] || {};
      const activeDepts = Object.values(updatedDeptsByUnit).flat();

      updated[rowIndex] = {
        ...currentRow,
        respDeptsByUnit: updatedDeptsByUnit,
        staffEmployees: updatedStaffList,
        staffEmployee: formattedStaff,
        staffName: primary.name || '',
        staffId: primary.code || '',
        employeeId: primary.code || '',
        responsiblePersonDept: activeDepts.join(', ') || (newDepts[0] || '')
      };
      return updated;
    });
  };

  const handleSelectStaffForUnitDept = (rowIndex, unit, department, empObj) => {
    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex];
      if (!currentRow) return prev;

      let targetDept = department;
      let targetUnit = unit;

      if (empObj && empObj.name) {
        const cleanName = stripEmployeeId(empObj.name);
        const code = (empObj.code || '').toUpperCase();
        const autoDept = empObj.department || findEmployeeDepartment(`${cleanName} (${code})`, dbEmployees) || findEmployeeDepartment(`${cleanName} (${code})`, VERIFIED_EMPLOYEE_MASTER) || '';
        targetDept = targetDept || autoDept;
        if (!targetUnit) {
          targetUnit = empObj.unit || (code.startsWith('GJ') ? 'Gujrat' : (code.startsWith('BW') ? 'Bawal' : (currentRow.respUnit || currentRow.unit || 'Bawal')));
        }
      }

      const currentList = Array.isArray(currentRow.staffEmployees) ? [...currentRow.staffEmployees] : [];
      const filtered = currentList.filter(
        (emp) => !(targetUnit && emp.unit === targetUnit && (targetDept ? emp.department === targetDept : true))
      );

      if (empObj && empObj.name) {
        const cleanName = stripEmployeeId(empObj.name);
        const code = (empObj.code || '').toUpperCase();
        filtered.push({
          id: empObj.id || undefined,
          name: cleanName,
          code,
          department: targetDept,
          unit: targetUnit
        });
      }

      const formattedStaff = filtered
        .map((e) => (e.code ? `${e.name} (${e.code})` : e.name))
        .join(', ');

      const primary = filtered[0] || {};
      const allDepts = [...new Set(filtered.map((e) => e.department).filter(Boolean))];
      const finalUnit = targetUnit || primary.unit || currentRow.respUnit || 'Bawal';
      const prevDeptsByUnit = currentRow.respDeptsByUnit || {};
      const updatedDeptsByUnit = {
        ...prevDeptsByUnit,
        [finalUnit]: allDepts.length > 0 ? allDepts : (prevDeptsByUnit[finalUnit] || [])
      };

      updated[rowIndex] = {
        ...currentRow,
        staffEmployees: filtered,
        staffEmployee: formattedStaff,
        staffName: primary.name || '',
        staffId: primary.code || '',
        employeeId: primary.code || '',
        respUnit: finalUnit,
        respUnits: (currentRow.respUnits && currentRow.respUnits.length > 0) ? currentRow.respUnits : [finalUnit],
        responsiblePersonUnit: finalUnit,
        respDeptsByUnit: updatedDeptsByUnit,
        responsiblePersonConfirmation: formattedStaff || currentRow.responsiblePersonConfirmation || '',
        responsiblePersonDept: allDepts.join(', ') || currentRow.responsiblePersonDept || ''
      };
      return updated;
    });
  };

  const handleToggleStaffDropdownForDept = (rowIndex, unit, department, e) => {
    e.stopPropagation();
    if (
      openStaffDropdown?.rowIndex === rowIndex &&
      openStaffDropdown?.unit === unit &&
      openStaffDropdown?.department === department
    ) {
      setOpenStaffDropdown(null);
      return;
    }
    setStaffSearchQuery('');
    const rect = e.currentTarget.getBoundingClientRect();
    const dropdownWidth = 280;
    let leftPos = rect.left + (rect.width / 2) - (dropdownWidth / 2);
    if (leftPos + dropdownWidth > window.innerWidth - 12) {
      leftPos = window.innerWidth - dropdownWidth - 12;
    }
    if (leftPos < 12) {
      leftPos = 12;
    }

    let topPos = rect.bottom + 4;
    const estimatedHeight = 320;
    if (topPos + estimatedHeight > window.innerHeight - 12 && rect.top - estimatedHeight > 12) {
      topPos = rect.top - estimatedHeight - 4;
    }

    setOpenStaffDropdown({
      rowIndex,
      unit,
      department,
      top: topPos,
      left: Math.max(12, leftPos),
      width: dropdownWidth
    });
  };

  const handleResponsiblePersonUnitChange = (rowIndex, value, employeeIndex = null) => {
    if (employeeIndex !== null && employeeIndex > 0) {
      setRows((prev) => {
        const updated = [...prev];
        const current = updated[rowIndex];
        if (!current) return prev;
        const staffEmployees = Array.isArray(current.staffEmployees)
          ? current.staffEmployees.map((employee, index) => ({
            ...employee,
            ...(index === employeeIndex ? { unit: value } : {}),
            department: ''
          }))
          : [];
        updated[rowIndex] = {
          ...current,
          staffEmployees
        };
        return updated;
      });
      return;
    }
    handleResponsibleUnitsChange(rowIndex, value ? [value] : []);
  };

  // Column 5: Department change handler (Plan phase - before Section)
  const handleDepartmentChange = (rowIndex, dept) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;

      let nextSection = curr.section;
      let nextSectionId = curr.sectionId;
      let nextSectionCode = curr.sectionCode;
      let nextLineArea = curr.lineArea;
      let nextLineAreaId = curr.lineAreaId;
      let nextLineAreaCode = curr.lineAreaCode;
      let nextLineAreaSectionId = curr.lineAreaSectionId;

      // Dependent Unit logic:
      // - If Department selection is cleared, clear the dependent Unit selection as well.
      // - If the user changes the Department, revalidate the Unit selection and clear it if necessary.
      let nextUnit = curr.unit || '';
      if (!dept) {
        nextUnit = '';
      } else if (curr.unit && curr.unit !== 'Bawal' && curr.unit !== 'Gujrat') {
        nextUnit = '';
      }

      // Changing the Department must clear the Section only when the previously selected Section is no longer valid for that Department
      if (dept && (curr.sectionId || curr.section)) {
        const secMatch = VERIFIED_SECTION_MASTER.find((s) => String(s.id) === String(curr.sectionId)) || { id: curr.sectionId, name: curr.section };
        if (!isSectionRelatedToDepartment(secMatch, dept)) {
          nextSection = '';
          nextSectionId = null;
          nextSectionCode = '';
          nextLineArea = '';
          nextLineAreaId = null;
          nextLineAreaCode = '';
          nextLineAreaSectionId = null;
        }
      }

      updated[rowIndex] = {
        ...curr,
        department: dept,
        unit: nextUnit,
        section: nextSection,
        sectionId: nextSectionId,
        sectionCode: nextSectionCode,
        lineArea: nextLineArea,
        lineAreaId: nextLineAreaId,
        lineAreaCode: nextLineAreaCode,
        lineAreaSectionId: nextLineAreaSectionId
      };
      return updated;
    });
  };

  const handleAddDepartment = (rowIndex) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      const depts = Array.isArray(curr.departments) && curr.departments.length > 0
        ? [...curr.departments]
        : (curr.department ? [curr.department] : ['']);
      depts.push('');
      updated[rowIndex] = {
        ...curr,
        departments: depts,
        department: depts[0] || ''
      };
      return updated;
    });
  };

  const handleRemoveDepartment = (rowIndex, dIdx) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      let depts = Array.isArray(curr.departments) ? [...curr.departments] : (curr.department ? [curr.department] : []);
      depts.splice(dIdx, 1);
      if (depts.length === 0) depts = [''];
      updated[rowIndex] = {
        ...curr,
        departments: depts,
        department: depts[0] || ''
      };
      return updated;
    });
  };

  const handleUpdateDepartment = (rowIndex, dIdx, val) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      let depts = Array.isArray(curr.departments) ? [...curr.departments] : (curr.department ? [curr.department] : []);
      if (depts.length === 0) depts = [''];
      const oldVal = depts[dIdx];
      depts[dIdx] = val;
      const primary = depts[0] || '';

      const deptChanged = oldVal !== val;
      let secs = deptChanged
        ? [{ section: '', sectionId: null, sectionCode: '' }]
        : (Array.isArray(curr.sections) ? [...curr.sections] : (curr.section ? [{ section: curr.section, sectionId: curr.sectionId, sectionCode: curr.sectionCode }] : []));
      let lineAreas = deptChanged
        ? [{ lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null }]
        : (Array.isArray(curr.lineAreas) ? [...curr.lineAreas] : (curr.lineArea ? [{ lineArea: curr.lineArea, lineAreaId: curr.lineAreaId, lineAreaCode: curr.lineAreaCode, sectionId: curr.lineAreaSectionId }] : []));

      updated[rowIndex] = {
        ...curr,
        departments: depts,
        department: primary,
        sections: secs,
        section: secs[0]?.section || '',
        sectionId: secs[0]?.sectionId ?? null,
        sectionCode: secs[0]?.sectionCode || '',
        lineAreas: lineAreas,
        lineArea: lineAreas[0]?.lineArea || '',
        lineAreaId: lineAreas[0]?.lineAreaId ?? null,
        lineAreaCode: lineAreas[0]?.lineAreaCode || '',
        lineAreaSectionId: null
      };
      return updated;
    });
  };

  const handleAddSection = (rowIndex) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      const secs = Array.isArray(curr.sections) && curr.sections.length > 0
        ? [...curr.sections]
        : (curr.section ? [{ section: curr.section, sectionId: curr.sectionId, sectionCode: curr.sectionCode }] : [{ section: '', sectionId: null, sectionCode: '' }]);
      secs.push({ section: '', sectionId: null, sectionCode: '' });
      updated[rowIndex] = {
        ...curr,
        sections: secs,
        section: secs[0]?.section || '',
        sectionId: secs[0]?.sectionId ?? null,
        sectionCode: secs[0]?.sectionCode || ''
      };
      return updated;
    });
  };

  const handleRemoveSection = (rowIndex, sIdx) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      let secs = Array.isArray(curr.sections) ? [...curr.sections] : (curr.section ? [{ section: curr.section, sectionId: curr.sectionId, sectionCode: curr.sectionCode }] : []);
      secs.splice(sIdx, 1);
      if (secs.length === 0) secs = [{ section: '', sectionId: null, sectionCode: '' }];
      updated[rowIndex] = {
        ...curr,
        sections: secs,
        section: secs[0]?.section || '',
        sectionId: secs[0]?.sectionId ?? null,
        sectionCode: secs[0]?.sectionCode || ''
      };
      return updated;
    });
  };

  const handleUpdateSection = (rowIndex, sIdx, sectionName, meta = {}) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      let secs = Array.isArray(curr.sections) ? [...curr.sections] : (curr.section ? [{ section: curr.section, sectionId: curr.sectionId, sectionCode: curr.sectionCode }] : []);
      if (secs.length === 0) secs = [{ section: '', sectionId: null, sectionCode: '' }];
      const oldSec = secs[sIdx];
      const secChanged = oldSec?.section !== sectionName || oldSec?.sectionId !== (meta?.sectionId ?? null);

      secs[sIdx] = {
        section: sectionName,
        sectionId: meta?.sectionId ?? null,
        sectionCode: meta?.sectionCode || ''
      };
      const primary = secs[0] || { section: '', sectionId: null, sectionCode: '' };

      // Rule: If Section changes, reset Line/Area
      let las = secChanged
        ? [{ lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: primary.sectionId ?? null }]
        : (Array.isArray(curr.lineAreas) ? [...curr.lineAreas] : (curr.lineArea ? [{ lineArea: curr.lineArea, lineAreaId: curr.lineAreaId, lineAreaCode: curr.lineAreaCode, sectionId: curr.lineAreaSectionId }] : []));
      const primaryLine = las[0] || { lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null };

      updated[rowIndex] = {
        ...curr,
        sections: secs,
        section: primary.section || '',
        sectionId: primary.sectionId ?? null,
        sectionCode: primary.sectionCode || '',
        lineAreaSectionId: primary.sectionId ?? null,
        lineAreas: las,
        lineArea: primaryLine.lineArea || '',
        lineAreaId: primaryLine.lineAreaId ?? null,
        lineAreaCode: primaryLine.lineAreaCode || ''
      };
      return updated;
    });
  };

  const handleAddLineArea = (rowIndex) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      const las = Array.isArray(curr.lineAreas) && curr.lineAreas.length > 0
        ? [...curr.lineAreas]
        : (curr.lineArea ? [{ lineArea: curr.lineArea, lineAreaId: curr.lineAreaId, lineAreaCode: curr.lineAreaCode, sectionId: curr.lineAreaSectionId }] : [{ lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null }]);
      las.push({ lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null });
      updated[rowIndex] = {
        ...curr,
        lineAreas: las,
        lineArea: las[0]?.lineArea || '',
        lineAreaId: las[0]?.lineAreaId ?? null,
        lineAreaCode: las[0]?.lineAreaCode || '',
        lineAreaSectionId: las[0]?.sectionId ?? null
      };
      return updated;
    });
  };

  const handleRemoveLineArea = (rowIndex, laIdx) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      let las = Array.isArray(curr.lineAreas) ? [...curr.lineAreas] : (curr.lineArea ? [{ lineArea: curr.lineArea, lineAreaId: curr.lineAreaId, lineAreaCode: curr.lineAreaCode, sectionId: curr.lineAreaSectionId }] : []);
      las.splice(laIdx, 1);
      if (las.length === 0) las = [{ lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null }];
      updated[rowIndex] = {
        ...curr,
        lineAreas: las,
        lineArea: las[0]?.lineArea || '',
        lineAreaId: las[0]?.lineAreaId ?? null,
        lineAreaCode: las[0]?.lineAreaCode || '',
        lineAreaSectionId: las[0]?.sectionId ?? null
      };
      return updated;
    });
  };

  const handleUpdateLineArea = (rowIndex, laIdx, val, meta = {}) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      let las = Array.isArray(curr.lineAreas) ? [...curr.lineAreas] : (curr.lineArea ? [{ lineArea: curr.lineArea, lineAreaId: curr.lineAreaId, lineAreaCode: curr.lineAreaCode, sectionId: curr.lineAreaSectionId }] : []);
      if (las.length === 0) las = [{ lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null }];
      const lineSectionId = meta?.sectionId ?? curr.sections?.[laIdx]?.sectionId ?? curr.sectionId ?? null;
      las[laIdx] = {
        lineArea: val,
        lineAreaId: meta?.lineAreaId ?? meta?.lineId ?? null,
        lineAreaCode: meta?.lineAreaCode || '',
        sectionId: lineSectionId
      };
      const primary = las[0] || { lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null };
      updated[rowIndex] = {
        ...curr,
        lineAreas: las,
        lineArea: primary.lineArea || '',
        lineAreaId: primary.lineAreaId ?? null,
        lineAreaCode: primary.lineAreaCode || '',
        lineAreaSectionId: primary.sectionId ?? null
      };
      return updated;
    });
  };

  const handleResponseDateChange = (rowIndex, newDate) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;

      const oldDate = curr.responseDate || '';
      let revisions = [];
      if (Array.isArray(curr.revisedDates) && curr.revisedDates.length > 0) {
        if (curr.revisedDates.length === 1 && typeof curr.revisedDates[0] === 'string' && curr.revisedDates[0] === oldDate) {
          revisions = [];
        } else {
          revisions = curr.revisedDates.map((item) => {
            if (typeof item === 'string') return { date: item, reason: '', previousDate: '' };
            return { date: item?.date || '', reason: item?.reason || '', previousDate: item?.previousDate || '' };
          }).filter((r) => r.date);
        }
      }

      if (!newDate) {
        const hasRevisionHistory = revisions.length > 0;
        const restoredDate = hasRevisionHistory
          ? (curr.initialResponseDate || '')
          : '';
        updated[rowIndex] = {
          ...curr,
          initialResponseDate: hasRevisionHistory ? (curr.initialResponseDate || oldDate || '') : '',
          responseDate: restoredDate,
          stdDurationMin: restoredDate ? curr.stdDurationMin : '',
          revisedDates: [],
          noOfTimeRevised: 0,
          status: restoredDate ? computePDCAStatus({ ...curr, responseDate: restoredDate }, currentDate) : ''
        };
        return updated;
      }

      // Check if this is the first time selecting a response date
      const isFirstTime = !curr.initialResponseDate && !oldDate && revisions.length === 0;

      let nextRevisions = revisions;
      if (!isFirstTime && oldDate && oldDate !== newDate) {
        // User selected response date for second or subsequent time: record revision with current date
        const currentDateIso = new Date().toISOString().split('T')[0];
        nextRevisions = [...revisions, { date: currentDateIso, reason: '', previousDate: oldDate, responseDate: newDate }];
      }

      const tempRow = {
        ...curr,
        initialResponseDate: curr.initialResponseDate || oldDate || newDate,
        responseDate: newDate,
        revisedDates: nextRevisions,
        noOfTimeRevised: nextRevisions.length
      };

      const nextStatus = computePDCAStatus(tempRow, currentDate);

      updated[rowIndex] = {
        ...tempRow,
        status: nextStatus
      };
      return updated;
    });
  };

  // Update why revised input reason
  const handleRevisionReasonChange = (rowIndex, revIndex, reason) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;

      const revisions = Array.isArray(curr.revisedDates) ? [...curr.revisedDates] : [];
      if (!revisions[revIndex]) return prev;

      const target = revisions[revIndex];
      revisions[revIndex] = typeof target === 'string'
        ? { date: target, reason }
        : { ...target, reason };

      updated[rowIndex] = {
        ...curr,
        revisedDates: revisions
      };
      return updated;
    });
  };

  // Number of revisions for a row in the last saved/loaded baseline. Revisions at or
  // beyond this index were added in the current session and are not yet saved.
  const getSavedRevisionCount = (rowIndex) => {
    const savedRow = initialStateRef.current?.rows?.[rowIndex];
    return Array.isArray(savedRow?.revisedDates) ? savedRow.revisedDates.length : 0;
  };

  // Delete and persist a revision date (Administrators only). This action is
  // intentionally independent of the normal sheet edit permission/save flow.
  // A revision that has not been saved yet can also be cancelled by the editor;
  // in that case the Response Date reverts to its previous value locally.
  const handleDeleteRevisedDate = async (rowIndex, dateIndex) => {
    if (!isAdmin && !isCreatorOrAdmin) {
      if (typeof showToast === 'function') {
        showToast('Access Denied: Only administrators or sheet creators can delete revised dates.');
      }
      return;
    }

    const curr = rows[rowIndex];
    if (!curr || !Array.isArray(curr.revisedDates)) return;

    const revisions = curr.revisedDates.map(item => typeof item === 'string'
      ? { date: item, reason: '', previousDate: '' }
      : { ...item, date: item?.date || '', reason: item?.reason || '', previousDate: item?.previousDate || '' });
    const removed = revisions[dateIndex];
    if (!removed) return;
    const priorDate = removed.previousDate || (dateIndex > 0
      ? revisions[dateIndex - 1]?.date || ''
      : curr.initialResponseDate || '');
    const remaining = revisions.filter((_, i) => i !== dateIndex);
    // If a middle revision is removed, connect the next revision to the date
    // that preceded the removed entry so later removals still restore correctly.
    if (remaining[dateIndex]) remaining[dateIndex] = { ...remaining[dateIndex], previousDate: priorDate };
    const removedLatestRevision = dateIndex === revisions.length - 1;
    const latestDate = removedLatestRevision
      ? (remaining.length > 0
        ? (remaining[remaining.length - 1]?.responseDate || remaining[remaining.length - 1]?.date || priorDate)
        : (priorDate || curr.initialResponseDate || curr.responseDate || ''))
      : (curr.responseDate || revisions[revisions.length - 1]?.date || curr.initialResponseDate || '');
    const tempRow = {
      ...curr,
      revisedDates: remaining,
      responseDate: latestDate,
      noOfTimeRevised: remaining.length
    };
    const nextRows = rows.map((row, index) => index === rowIndex
      ? { ...tempRow, status: computePDCAStatus(tempRow, currentDate) }
      : row);

    // 1. Immediately apply the deletion to state so the date is removed from the UI instantly
    isInternalUpdateRef.current = true;
    setRows(nextRows);

    // 2. Persist to local cache / parent snapshot
    const nextSnapshot = { rows: nextRows, headerInfo };
    persistSheet(nextSnapshot);
    initialStateRef.current = {
      rows: nextRows.map((row) => ({ ...row })),
      headerInfo: { ...headerInfo }
    };
    const nextSerialized = serializeSheet(nextRows, headerInfo);
    initialSnapshotRef.current = nextSerialized;
    lastSavedSnapshotRef.current = nextSerialized;
    isDirtyRef.current = false;
    userHasEditedRef.current = false;
    setTimeout(() => {
      isInternalUpdateRef.current = false;
    }, 300);

    // 3. Persist to backend asynchronously without blocking the local deletion
    const targetId = topic?.id || topic?.recordId || (headerInfo.topicName?.trim() ? encodeURIComponent(headerInfo.topicName.trim()) : 'current_topic');
    if (targetId) {
      try {
        setIsSaving(true);
        await pdcaApi.saveSheet(targetId, nextSnapshot);
        if (typeof showToast === 'function') showToast('Revised date deleted successfully.');
      } catch (error) {
        console.warn('Backend saveSheet sync warning while deleting revision:', error);
        if (typeof showToast === 'function') showToast('Revised date deleted.');
      } finally {
        setIsSaving(false);
      }
    } else {
      if (typeof showToast === 'function') showToast('Revised date deleted.');
    }
  };

  // Section A: Responsible Person Instruction, etc. Confirmation change handler
  const handleConfirmationChange = (rowIndex, value, userName = '') => {
    const targetRow = rows[rowIndex];
    const isRowResponsible = targetRow ? isUserResponsibleForRow(targetRow, effectiveUser) : false;
    const canConfirmThisRow = Boolean(!readOnly && (isAdmin || isCreator || (isSameDepartmentAsSheet && !isAssignedStaffAnywhere)) && !isRowResponsible);
    if (!canConfirmThisRow) {
      if ((isRowResponsible || isAssignedStaffAnywhere) && !isAdmin && !isCreator) {
        if (typeof showToast === 'function') showToast('Responsible person cannot select Confirmation.');
      } else {
        if (typeof showToast === 'function') showToast('Only the sheet creator, employees of the same department & section, or Admin have access to select Confirmation.');
      }
      return false;
    }
    const isSelectingConfirmation = ['Confirmed', 'Confirm', 'Not - Confirmed', 'Not-Confirmed', 'Not-Confirm'].includes((value || '').trim());
    if (isSelectingConfirmation && targetRow) {
      const formatReq = getMissingImageAfterFormatRequirement(targetRow);
      const missing = getMissingConfirmationMandatoryFields(targetRow);
      if (missing.length > 0) {
        const formatAlertMessage = formatReq.isMissing
          ? `Image (Before) is uploaded in ${formatReq.requiredFormat.toUpperCase()} format, so Image (After) must include a mandatory ${formatReq.requiredFormat.toUpperCase()} attachment before selecting Confirmation (other formats are optional).`
          : '';
        setAlertModal({
          isOpen: true,
          type: 'mandatory',
          title: formatReq.isMissing && missing.length === 1
            ? 'Matching Format Required in Image (After)'
            : 'Mandatory Columns Required for Confirmation',
          rowNumber: rowIndex + 1,
          missingFields: missing,
          message: formatReq.isMissing && missing.length === 1
            ? `Row ${rowIndex + 1}: ${formatAlertMessage}`
            : `Row ${rowIndex + 1}: Please fill all mandatory columns before selecting Confirmation (${missing.join(', ')}).${formatAlertMessage ? ` ${formatAlertMessage}` : ''}`,
          confirmText: "I'll fill them"
        });
        if (typeof showToast === 'function') {
          showToast(
            formatReq.isMissing && missing.length === 1
              ? `Row ${rowIndex + 1}: ${formatAlertMessage}`
              : `Row ${rowIndex + 1}: Mandatory column${missing.length > 1 ? 's' : ''} (${missing.join(', ')}) required to select Confirmation.`
          );
        }
        return false;
      }
    }
    if (false) {
      return;
    }
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;

      const resolvedUser = userName || effectiveUser?.fullName || effectiveUser?.name || 'Administrator';
      let nextConfirmedBy = curr.confirmedBy || '';

      const isConf = value === 'Confirmed' || value === 'Confirm';
      const isNotConf = value === 'Not - Confirmed' || value === 'Not-Confirmed' || value === 'Not-Confirm';

      if (isConf) {
        nextConfirmedBy = resolvedUser;
      } else if (isNotConf) {
        nextConfirmedBy = resolvedUser;
      } else {
        nextConfirmedBy = '';
      }

      const tempRow = {
        ...curr,
        confirmation: value,
        confirmedBy: nextConfirmedBy
      };

      let nextStatus = '';
      if (isConf) {
        nextStatus = 'Done';
      } else if (isNotConf) {
        nextStatus = 'In- Progress';
      } else {
        nextStatus = computePDCAStatus(tempRow, currentDate);
      }

      updated[rowIndex] = {
        ...tempRow,
        status: nextStatus,
        responsiblePersonConfirmation: value || ''
      };
      return updated;
    });
  };

  // Instruction change handler for Responsible Person Instruction, etc. column
  const handleInstructionChange = (rowIndex, text) => {
    const targetRow = rows[rowIndex];
    const canConfirmThisRow = Boolean(!readOnly && (isAdmin || isCreator || isSameDepartmentAsSheet));
    if (!canConfirmThisRow) {
      if (typeof showToast === 'function') showToast('You do not have permission to change instruction.');
      return;
    }
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;
      updated[rowIndex] = {
        ...curr,
        instruction: text,
        responsiblePersonConfirmation: curr.confirmation === 'Confirmed' ? 'Confirmed' : text
      };
      return updated;
    });
  };

  // Column 4: Status change handler
  const handleStatusChange = (rowIndex, value) => {
    if (!value) {
      setRows(prev => prev.map((row, index) => index === rowIndex ? { ...row, status: '' } : row));
      return;
    }
    const normalizedStatus = normalizePDCAStatus(value);
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;

      let actualStatus = normalizedStatus;
      if (false && !curr.responseDate && normalizedStatus !== 'Not-Started') {
        actualStatus = 'Not-Started';
        if (typeof showToast === 'function') {
          showToast('Response date is required before updating status.');
        }
      }

      let nextConfirmation = curr.confirmation;
      let nextConfirmedBy = curr.confirmedBy;
      if (false && actualStatus === 'Done') {
        nextConfirmation = 'Confirmed';
        if (!nextConfirmedBy) {
          nextConfirmedBy = effectiveUser?.fullName || effectiveUser?.name || 'Administrator';
        }
      } else if (false && actualStatus === 'In- Progress') {
        nextConfirmation = 'Not - Confirmed';
        if (!nextConfirmedBy) {
          nextConfirmedBy = effectiveUser?.fullName || effectiveUser?.name || 'Administrator';
        }
      } else if (false && actualStatus === 'Not-Started') {
        nextConfirmation = '';
        nextConfirmedBy = '';
      }

      updated[rowIndex] = {
        ...curr,
        status: actualStatus,
        confirmation: nextConfirmation,
        confirmedBy: nextConfirmedBy,
        responsiblePersonConfirmation: nextConfirmation || curr.responsiblePersonConfirmation || ''
      };
      return updated;
    });
  };

  // Column 6: Section change handler (Plan phase - before Line/Area)
  const handleSectionChange = (rowIndex, sectionName, meta = {}) => {
    setRows((prev) => {
      const updated = [...prev];
      const curr = updated[rowIndex];
      if (!curr) return prev;

      const newSectionId = meta?.sectionId ?? null;
      const newSectionCode = meta?.sectionCode ?? '';

      // Check if existing Line/Area belongs to this section
      let nextLineArea = curr.lineArea;
      let nextLineAreaId = curr.lineAreaId;
      let nextLineAreaCode = curr.lineAreaCode;

      if (curr.lineAreaId && newSectionId != null) {
        const dbSections = getCachedDbSections() || [];
        const secMatch = dbSections.find((s) => String(s.id) === String(newSectionId));
        if (secMatch && Array.isArray(secMatch.lines) && secMatch.lines.length > 0) {
          const lineBelongs = secMatch.lines.some((l) => String(l.id) === String(curr.lineAreaId));
          if (!lineBelongs) {
            nextLineArea = '';
            nextLineAreaId = null;
            nextLineAreaCode = '';
          }
        }
      } else if (!sectionName) {
        nextLineArea = '';
        nextLineAreaId = null;
        nextLineAreaCode = '';
      }

      updated[rowIndex] = {
        ...curr,
        section: sectionName,
        sectionId: newSectionId,
        sectionCode: newSectionCode,
        lineAreaSectionId: newSectionId,
        lineArea: nextLineArea,
        lineAreaId: nextLineAreaId,
        lineAreaCode: nextLineAreaCode
      };
      return updated;
    });
  };

  // Column 14: Responsible Person Confirmation Dept handler (Check phase)
  const handleResponsiblePersonDeptChange = (rowIndex, dept) => {
    setRows((prev) => {
      const updated = [...prev];
      const prevDept = updated[rowIndex]?.responsiblePersonDept || updated[rowIndex]?.department || '';
      const shouldClearStaff = prevDept !== dept;

      const currentEmps = Array.isArray(updated[rowIndex]?.staffEmployees) ? [...updated[rowIndex].staffEmployees] : [];
      if (currentEmps.length > 0) {
        currentEmps[0] = { ...currentEmps[0], department: dept };
      }

      updated[rowIndex] = {
        ...updated[rowIndex],
        responsiblePersonDept: dept,
        staffEmployees: shouldClearStaff ? [] : currentEmps,
        staffEmployee: shouldClearStaff ? '' : (updated[rowIndex]?.staffEmployee || ''),
        staffName: shouldClearStaff ? '' : (updated[rowIndex]?.staffName || ''),
        staffId: shouldClearStaff ? '' : (updated[rowIndex]?.staffId || ''),
        employeeId: shouldClearStaff ? '' : (updated[rowIndex]?.employeeId || '')
      };
      return updated;
    });
  };

  // Scenarios A, C & E: When staff member is selected
  const handleSelectStaffMember = (rowIndex, staffValue, employeeList = []) => {
    if (typeof rowIndex !== 'number' || rowIndex < 0) return;

    if (!staffValue || !staffValue.trim()) {
      setRows((prev) => {
        const updated = [...prev];
        updated[rowIndex] = {
          ...updated[rowIndex],
          staffEmployee: '',
          staffEmployees: [],
          staffName: '',
          staffId: '',
          employeeId: '',
          responsiblePersonConfirmation: ''
        };
        return updated;
      });
      return;
    }

    const trimmedStaff = staffValue.trim();
    const { name: parsedStaffName, code: staffCode } = parseStaffEmployee(trimmedStaff);
    const cleanStaffName = stripEmployeeId(parsedStaffName || trimmedStaff);

    let rawList = Array.isArray(employeeList) && employeeList.length > 0
      ? employeeList
      : trimmedStaff.split(/[,;]/).map((s) => s.trim()).filter(Boolean).map((part) => {
        const p = parseStaffEmployee(part);
        return { name: stripEmployeeId(p.name), code: p.code };
      });

    const employeesArray = rawList.map((emp) => {
      const p = parseStaffEmployee(emp.name ? (emp.code ? `${emp.name} (${emp.code})` : emp.name) : emp);
      const name = stripEmployeeId(emp.name || p.name || '');
      const code = (emp.code || emp.empId || p.code || '').toUpperCase();
      const dbDept = findEmployeeDepartment(`${name} (${code})`, dbEmployees) ||
        findEmployeeDepartment(`${name} (${code})`, VERIFIED_EMPLOYEE_MASTER);
      const department = dbDept || (emp.department && emp.department !== 'CFT' ? emp.department : '') || '';
      return {
        id: emp.id || undefined,
        name,
        code,
        department
      };
    });

    // Match against verified employee records in database using Staff ID and Staff Name
    const primaryDept = employeesArray[0]?.department || findEmployeeDepartment(trimmedStaff, dbEmployees) || findEmployeeDepartment(trimmedStaff, VERIFIED_EMPLOYEE_MASTER) || '';
    const empCode = employeesArray[0]?.code || staffCode || '';
    const empUnit = employeesArray[0]?.unit || (empCode.startsWith('GJ') ? 'Gujrat' : (empCode.startsWith('BW') ? 'Bawal' : ''));

    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};
      const targetUnit = empUnit || currentRow.respUnit || (currentRow.respUnits && currentRow.respUnits[0]) || currentRow.unit || 'Bawal';

      const normalizedEmployees = employeesArray.map((emp, idx) => ({
        ...emp,
        department: idx === 0 ? (primaryDept || emp.department || '') : (emp.department || ''),
        unit: emp.unit || targetUnit
      }));

      const allEmpDepts = [...new Set(normalizedEmployees.map((e) => e.department).filter(Boolean))];
      const prevDeptsByUnit = currentRow.respDeptsByUnit || {};
      const updatedDeptsByUnit = {
        ...prevDeptsByUnit,
        [targetUnit]: allEmpDepts.length > 0 ? allEmpDepts : (prevDeptsByUnit[targetUnit] || [])
      };

      const formattedStaffStr = normalizedEmployees.length > 1
        ? normalizedEmployees.map((e) => e.name).join(', ')
        : cleanStaffName;

      const newRow = {
        ...currentRow,
        staffEmployee: formattedStaffStr,
        staffEmployees: normalizedEmployees,
        staffName: cleanStaffName || currentRow.staffName || normalizedEmployees[0]?.name || '',
        staffId: staffCode || currentRow.staffId || normalizedEmployees[0]?.code || '',
        employeeId: staffCode || currentRow.employeeId || normalizedEmployees[0]?.code || '',
        responsiblePersonConfirmation: formattedStaffStr,
        respUnit: targetUnit,
        respUnits: (currentRow.respUnits && currentRow.respUnits.length > 0) ? currentRow.respUnits : [targetUnit],
        responsiblePersonUnit: targetUnit,
        respDeptsByUnit: updatedDeptsByUnit,
        responsiblePersonDept: allEmpDepts.join(', ') || primaryDept || currentRow.responsiblePersonDept || ''
      };

      if (primaryDept && primaryDept !== 'CFT') {
        newRow.department = primaryDept;
      }

      updated[rowIndex] = newRow;
      return updated;
    });

    if (!primaryDept && employeesArray.every((e) => !e.department)) {
      showToast?.(
        `Staff member "${trimmedStaff}" could not be matched to a verified database department. Please select department manually.`
      );
    }
  };

  // Detect file category from file extension or mime type
  const getFileType = (fileName = '', mimeType = '') => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext) || mimeType.startsWith('image/')) {
      return 'image';
    }
    if (['pdf'].includes(ext) || mimeType.includes('pdf')) {
      return 'pdf';
    }
    if (['xls', 'xlsx', 'csv'].includes(ext) || mimeType.includes('excel') || mimeType.includes('spreadsheet')) {
      return 'excel';
    }
    if (['ppt', 'pptx'].includes(ext) || mimeType.includes('presentation') || mimeType.includes('powerpoint')) {
      return 'ppt';
    }
    if (['mp4', 'webm', 'ogg', 'mov', 'avi', 'mkv', 'wmv', 'flv'].includes(ext) || mimeType.startsWith('video/')) {
      return 'video';
    }
    return 'document';
  };

  // Open 4-box Upload Selection Modal
  const handleOpenUploadModal = (rowIndex, field, nameField, typeField, columnTitle) => {
    setUploadSelectionModal({
      isOpen: true,
      rowIndex,
      field,
      nameField,
      typeField,
      columnTitle,
      allowedTypes: null,
    });
  };

  // Upload file(s) selected from the 4-box modal
  const handleFileUploadFromModal = async (uploadTypeId, fileOrFiles) => {
    const { rowIndex, field, nameField, typeField } = uploadSelectionModal;
    if (rowIndex === null || !fileOrFiles) return;

    const IMAGE_MAX_SIZE = 50 * 1024 * 1024; // 50 MB limit for images

    // Multiple uploads permitted strictly for Images
    if (uploadTypeId === 'image') {
      const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
      if (files.length === 0) return;

      const oversized = files.filter((f) => f.size > IMAGE_MAX_SIZE);
      if (oversized.length > 0) {
        const sizeMB = (oversized[0].size / (1024 * 1024)).toFixed(1);
        setAlertModal({
          isOpen: true,
          type: 'warning',
          title: 'File Too Large',
          message: `File "${oversized[0].name}" is ${sizeMB} MB, which exceeds the maximum allowed limit of 50 MB. Please select smaller files.`,
          confirmText: 'Understood'
        });
        return;
      }

      const newImages = [];
      for (const file of files) {
        let serverUrl = null;
        if (topic?.id) {
          try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('fieldName', field);
            fd.append('rowId', `row-${rowIndex + 1}`);
            const uploadRes = await pdcaApi.uploadAttachment(topic.id, fd);
            if (uploadRes?.url) {
              serverUrl = uploadRes.url;
            }
          } catch (err) {
            console.warn('Backend attachment upload failed, using local fallback:', err);
          }
        }

        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target.result);
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });

        newImages.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: serverUrl || dataUrl,
          name: file.name,
          size: file.size,
          type: 'image',
          createdAt: new Date().toISOString()
        });
      }

      setRows((prev) => {
        const updated = [...prev];
        const currentRow = updated[rowIndex] || {};
        const imagesField = field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter';
        const currentList = Array.isArray(currentRow[imagesField])
          ? currentRow[imagesField]
          : (currentRow[field] && (!currentRow[typeField] || currentRow[typeField] === 'image')
            ? [{ id: 'legacy-0', url: currentRow[field], name: currentRow[nameField] || 'Image', type: 'image' }]
            : []);
        const updatedList = [...currentList, ...newImages];

        updated[rowIndex] = {
          ...currentRow,
          [imagesField]: updatedList,
          [field]: updatedList[0]?.url || null,
          [nameField]: updatedList[0]?.name || '',
          [typeField]: 'image'
        };
        return updated;
      });

      // Close selection modal
      setUploadSelectionModal((prev) => ({ ...prev, isOpen: false }));
      return;
    }

    // Single upload for PDF, PPT, Excel, Video documents
    const file = Array.isArray(fileOrFiles) ? fileOrFiles[0] : fileOrFiles;
    if (!file) return;

    const isVideo = uploadTypeId === 'video';
    const MAX_SIZE = isVideo ? 200 * 1024 * 1024 : 50 * 1024 * 1024;
    const maxMbLabel = isVideo ? '200 MB' : '50 MB';

    if (file.size > MAX_SIZE) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
      setAlertModal({
        isOpen: true,
        type: 'warning',
        title: 'File Too Large',
        message: `The selected file is ${sizeMB} MB, which exceeds the maximum allowed limit of ${maxMbLabel}. Please select a smaller file.`,
        confirmText: 'Understood'
      });
      return;
    }

    const detectedType = getFileType(file.name, file.type) || uploadTypeId;
    const finalType = ['image', 'pdf', 'excel', 'ppt', 'video'].includes(uploadTypeId) ? uploadTypeId : detectedType;

    let serverUrl = null;
    if (topic?.id) {
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('fieldName', field);
        fd.append('rowId', `row-${rowIndex + 1}`);
        const uploadRes = await pdcaApi.uploadAttachment(topic.id, fd);
        if (uploadRes?.url) {
          serverUrl = uploadRes.url;
        }
      } catch (err) {
        console.warn('Backend attachment upload failed, using local fallback:', err);
      }
    }

    const handleProcessedFile = (dataUrl) => {
      const fileSrc = serverUrl || dataUrl;
      const imagesField = field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter';
      const newAttachmentId = field === 'imageAfter'
        ? `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        : null;

      setRows((prev) => {
        const updated = [...prev];
        const currentRow = updated[rowIndex] || {};
        if (field === 'imageAfter') {
          const existingImages = Array.isArray(currentRow.imagesAfter) ? currentRow.imagesAfter : [];
          const existingAttachments = Array.isArray(currentRow.attachmentsAfter)
            ? currentRow.attachmentsAfter
            : (currentRow.imageAfter && currentRow.fileTypeAfter && ['pdf', 'excel', 'ppt', 'document', 'video'].includes(currentRow.fileTypeAfter)
              ? [{ id: 'legacy-doc-after-0', url: currentRow.imageAfter, name: currentRow.imageAfterName || 'Document', type: currentRow.fileTypeAfter }]
              : []);
          const newAttachment = {
            id: newAttachmentId,
            url: fileSrc,
            name: file.name,
            size: file.size,
            type: finalType,
            createdAt: new Date().toISOString()
          };
          const updatedAttachments = [...existingAttachments, newAttachment];
          updated[rowIndex] = {
            ...currentRow,
            attachmentsAfter: updatedAttachments,
            imagesAfter: existingImages,
            [field]: existingImages[0]?.url || updatedAttachments[0]?.url || fileSrc,
            [nameField]: existingImages[0]?.name || updatedAttachments[0]?.name || file.name,
            [typeField]: existingImages.length > 0 ? 'image' : (updatedAttachments[0]?.type || finalType)
          };
        } else {
          updated[rowIndex] = {
            ...currentRow,
            [field]: fileSrc,
            [nameField]: file.name,
            [typeField]: finalType,
            [imagesField]: []
          };
        }
        return updated;
      });

      // Close selection modal
      setUploadSelectionModal((prev) => ({ ...prev, isOpen: false }));

      // Directly open the View modal for the uploaded document / video
      setSelectedImageAction({
        rowIndex,
        field,
        nameField,
        typeField,
        title: field === 'imageBefore' ? 'Image (Before)' : 'Image (After)',
        imageSrc: dataUrl || getMediaUrl(fileSrc),
        imageName: file.name,
        fileType: finalType,
        ...(newAttachmentId ? { attachmentId: newAttachmentId } : {})
      });
    };

    if (isVideo && file.size > 25 * 1024 * 1024) {
      handleProcessedFile(URL.createObjectURL(file));
    } else {
      const reader = new FileReader();
      reader.onload = (event) => handleProcessedFile(event.target.result);
      reader.onerror = () => handleProcessedFile(URL.createObjectURL(file));
      reader.readAsDataURL(file);
    }
  };

  // Open editor screen (applicable for Images only with Pen, Crop, and Add Text)
  const handleOpenEditor = (rowIndex, field, nameField) => {
    const targetFile = rows[rowIndex]?.[field];
    if (!targetFile) return;

    setEditorModal({
      isOpen: true,
      rowIndex,
      field,
      nameField,
      imageSrc: getMediaUrl(targetFile),
      title: `Edit Image - Row ${rowIndex + 1}`
    });
  };

  // Save changes from image editor modal back to the specific row
  const handleSaveEditedImage = (newImageSrc) => {
    if (editorModal.rowIndex === null || !editorModal.field) return;

    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[editorModal.rowIndex] || {};
      const imagesField = editorModal.field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter';
      const nameField = editorModal.field === 'imageBefore' ? 'imageBeforeName' : 'imageAfterName';
      const currentList = Array.isArray(currentRow[imagesField]) ? currentRow[imagesField] : [];

      let updatedList;
      if (editorModal.evidenceImageId) {
        updatedList = currentList.map((img) =>
          img.id === editorModal.evidenceImageId ? { ...img, url: newImageSrc } : img
        );
      } else if (currentList.length > 0) {
        updatedList = [{ ...currentList[0], url: newImageSrc }, ...currentList.slice(1)];
      } else {
        updatedList = [{ id: `img-${Date.now()}`, url: newImageSrc, name: 'Edited Image', type: 'image' }];
      }

      updated[editorModal.rowIndex] = {
        ...currentRow,
        [imagesField]: updatedList,
        [editorModal.field]: updatedList[0]?.url || newImageSrc,
        [nameField]: updatedList[0]?.name || (editorModal.field === 'imageBefore' ? 'Before Image' : 'After Image')
      };
      return updated;
    });

    setEditorModal((prev) => ({ ...prev, isOpen: false }));
  };

  // Open Evidence Viewer Modal for multiple evidence images
  const handleOpenEvidenceViewer = (rowIndex, field) => {
    setEvidenceModal({
      isOpen: true,
      rowIndex,
      field
    });
  };

  // Add multiple images as evidence
  const handleAddEvidenceImages = async (files) => {
    const { rowIndex, field } = evidenceModal;
    if (rowIndex === null || !field) return;

    const newImages = [];
    for (const file of files) {
      let serverUrl = null;
      if (topic?.id) {
        try {
          const fd = new FormData();
          fd.append('file', file);
          fd.append('fieldName', field);
          fd.append('rowId', `row-${rowIndex + 1}`);
          const uploadRes = await pdcaApi.uploadAttachment(topic.id, fd);
          if (uploadRes?.url) {
            serverUrl = uploadRes.url;
          }
        } catch (err) {
          console.warn('Backend upload failed, using data URL fallback:', err);
        }
      }

      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });

      newImages.push({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        url: serverUrl || dataUrl,
        name: file.name,
        size: file.size,
        type: 'image',
        createdAt: new Date().toISOString()
      });
    }

    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};
      const imagesField = field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter';
      const nameField = field === 'imageBefore' ? 'imageBeforeName' : 'imageAfterName';
      const currentList = Array.isArray(currentRow[imagesField])
        ? currentRow[imagesField]
        : (currentRow[field] ? [{ id: 'legacy-0', url: currentRow[field], name: currentRow[nameField] || 'Image', type: 'image' }] : []);
      const updatedList = [...currentList, ...newImages];

      updated[rowIndex] = {
        ...currentRow,
        [imagesField]: updatedList,
        [field]: updatedList[0]?.url || null,
        [nameField]: updatedList[0]?.name || ''
      };
      return updated;
    });
  };

  // Remove individual evidence image (All users with edit access to row/sheet)
  const handleRemoveEvidenceImage = (imageId) => {
    const isModalReadOnly = evidenceModal.field === 'imageAfter' ? !canUserEditActionColsForModalRow : !canEditEntireSheet;
    if (isModalReadOnly) return;
    const { rowIndex, field } = evidenceModal;
    if (rowIndex === null || !field) return;

    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};
      const imagesField = field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter';
      const nameField = field === 'imageBefore' ? 'imageBeforeName' : 'imageAfterName';
      const currentList = Array.isArray(currentRow[imagesField])
        ? currentRow[imagesField]
        : (currentRow[field] ? [{ id: 'legacy-0', url: currentRow[field], name: currentRow[nameField] || 'Image', type: 'image' }] : []);
      const updatedList = currentList.filter((img) => img.id !== imageId);
      const remainingAttachments = field === 'imageAfter' && Array.isArray(currentRow.attachmentsAfter)
        ? currentRow.attachmentsAfter
        : [];
      const typeField = field === 'imageBefore' ? 'fileTypeBefore' : 'fileTypeAfter';

      updated[rowIndex] = {
        ...currentRow,
        [imagesField]: updatedList,
        [field]: updatedList[0]?.url || remainingAttachments[0]?.url || null,
        [nameField]: updatedList[0]?.name || remainingAttachments[0]?.name || '',
        [typeField]: updatedList.length > 0 ? 'image' : (remainingAttachments[0]?.type || 'image')
      };
      return updated;
    });
  };

  // Replace individual evidence image
  const handleReplaceEvidenceImage = async (imageId, file) => {
    const { rowIndex, field } = evidenceModal;
    if (rowIndex === null || !field) return;

    let serverUrl = null;
    if (topic?.id) {
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('fieldName', field);
        fd.append('rowId', `row-${rowIndex + 1}`);
        const uploadRes = await pdcaApi.uploadAttachment(topic.id, fd);
        if (uploadRes?.url) {
          serverUrl = uploadRes.url;
        }
      } catch (err) {
        console.warn('Backend replace upload failed, using data URL fallback:', err);
      }
    }

    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};
      const imagesField = field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter';
      const nameField = field === 'imageBefore' ? 'imageBeforeName' : 'imageAfterName';
      const currentList = Array.isArray(currentRow[imagesField])
        ? currentRow[imagesField]
        : (currentRow[field] ? [{ id: 'legacy-0', url: currentRow[field], name: currentRow[nameField] || 'Image', type: 'image' }] : []);
      const updatedList = currentList.map((img) => {
        if (img.id === imageId) {
          return {
            ...img,
            url: serverUrl || dataUrl,
            name: file.name,
            size: file.size,
            updatedAt: new Date().toISOString()
          };
        }
        return img;
      });

      updated[rowIndex] = {
        ...currentRow,
        [imagesField]: updatedList,
        [field]: updatedList[0]?.url || null,
        [nameField]: updatedList[0]?.name || ''
      };
      return updated;
    });
  };

  // Open editor for a specific evidence image
  const handleOpenEditorForEvidence = (img) => {
    const { rowIndex, field } = evidenceModal;
    setEditorModal({
      isOpen: true,
      rowIndex,
      field,
      evidenceImageId: img.id,
      imageSrc: getMediaUrl(img.url),
      title: `Edit Evidence Photo - Row ${rowIndex + 1} (${field === 'imageBefore' ? 'Before' : 'After'})`
    });
  };

  const handleRemoveFile = (rowIndex, field, nameField, typeField, attachmentId = null, attachmentSrc = null) => {
    if (effectiveReadOnly) return;
    const canEdit = field === 'imageAfter'
      ? (canEditEntireSheet || (rows[rowIndex] && isUserResponsibleForRow(rows[rowIndex], effectiveUser)))
      : canEditEntireSheet;
    if (!canEdit) return;
    setRows((prev) => {
      const updated = [...prev];
      const currentRow = updated[rowIndex] || {};
      const imagesField = field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter';
      if (field === 'imageAfter') {
        const existingImages = Array.isArray(currentRow.imagesAfter) ? currentRow.imagesAfter : [];
        const existingAttachments = Array.isArray(currentRow.attachmentsAfter)
          ? currentRow.attachmentsAfter
          : (currentRow.imageAfter && currentRow.fileTypeAfter && ['pdf', 'excel', 'ppt', 'document', 'video'].includes(currentRow.fileTypeAfter)
            ? [{ id: 'legacy-doc-after-0', url: currentRow.imageAfter, name: currentRow.imageAfterName || 'Document', type: currentRow.fileTypeAfter }]
            : []);
        const nextAttachments = (attachmentId || attachmentSrc)
          ? existingAttachments.filter((att) => (attachmentId ? att.id !== attachmentId : att.url !== attachmentSrc))
          : [];
        updated[rowIndex] = {
          ...currentRow,
          attachmentsAfter: nextAttachments,
          [imagesField]: existingImages,
          [field]: existingImages[0]?.url || nextAttachments[0]?.url || null,
          [nameField]: existingImages[0]?.name || nextAttachments[0]?.name || '',
          [typeField]: existingImages.length > 0 ? 'image' : (nextAttachments[0]?.type || 'image')
        };
      } else {
        updated[rowIndex] = {
          ...currentRow,
          [field]: null,
          [nameField]: '',
          [typeField]: 'image',
          [imagesField]: []
        };
      }
      return updated;
    });
  };

  // Open/view/download uploaded file (image in lightbox, doc in new tab or download)
  const handleViewFile = (fileData, fileName, fileType) => {
    if (!fileData) return;
    const resolvedUrl = getMediaUrl(fileData);
    if (fileType === 'image') {
      setActivePreviewImage(resolvedUrl);
    } else {
      // For PDF, Excel, PPT: trigger download or open
      const link = document.createElement('a');
      link.href = resolvedUrl;
      link.download = fileName || 'download';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handleOpenImageActions = (rowIndex, field) => {
    const row = rows[rowIndex];
    if (!row || !row[field]) return;
    const isBefore = field === 'imageBefore';
    const nameField = isBefore ? 'imageBeforeName' : 'imageAfterName';
    const typeField = isBefore ? 'fileTypeBefore' : 'fileTypeAfter';
    setSelectedImageAction({
      rowIndex,
      field,
      nameField,
      typeField,
      title: isBefore ? 'Image (Before)' : 'Image (After)',
      imageSrc: getMediaUrl(row[field]),
      imageName: row[nameField] || (isBefore ? 'Before Image' : 'After Image'),
      fileType: row[typeField] || 'image',
    });
  };

  const handleAddRow = () => {
    if (!canAddRow) {
      if (typeof showToast === 'function') showToast('You do not have permission to add rows.');
      return;
    }
    setRows((prev) => [...prev, createTopicDefaultRow()]);
    setCurrentPage(Math.max(1, Math.ceil((visiblePdcaRows.length + 1) / PDCA_ROWS_PER_PAGE)));
  };

  const handleInsertRowAbove = (rowIndex) => {
    if (!canAddRow) {
      if (typeof showToast === 'function') showToast('You do not have permission to add rows.');
      return;
    }
    setRows((prev) => {
      const updated = [...prev];
      updated.splice(rowIndex, 0, createTopicDefaultRow());
      return updated;
    });
  };

  const handleDeleteRow = (rowIndex) => {
    if (!canDeleteRow) {
      if (typeof showToast === 'function') showToast('You do not have permission to delete rows.');
      return;
    }
    setRows((prev) => {
      const targetRow = prev[rowIndex];
      if (targetRow?.rowId) {
        deletedRowIdsRef.current.add(targetRow.rowId);
      }
      if (prev.length <= 1) {
        return [createTopicDefaultRow()];
      }
      return prev.filter((_, idx) => idx !== rowIndex);
    });
  };

  // Excel-like Enter key down-navigation
  const handleKeyDown = (e, rowIndex, colName) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const nextRowIndex = rowIndex + 1;

      if (nextRowIndex < rows.length) {
        const nextEl = cellRefs.current[`${nextRowIndex}_${colName}`];
        if (nextEl) {
          nextEl.focus();
          if (typeof nextEl.select === 'function') nextEl.select();
        }
      } else {
        if (!canAddRow) return;
        setRows((prev) => [...prev, createTopicDefaultRow()]);
        setTimeout(() => {
          const nextEl = cellRefs.current[`${nextRowIndex}_${colName}`];
          if (nextEl) {
            nextEl.focus();
            if (typeof nextEl.select === 'function') nextEl.select();
          }
        }, 50);
      }
    }
  };

  const departmentsList = PDCA_DEPARTMENTS;

  // Track natural dimensions of loaded images to auto-adjust column width and height proportionally
  const [imageDimensions, setImageDimensions] = useState({});

  const handleImageLoad = (url, e) => {
    if (!url || !e?.target) return;
    const { naturalWidth, naturalHeight } = e.target;
    if (naturalWidth && naturalHeight) {
      setImageDimensions((prev) => {
        if (prev[url]?.width === naturalWidth && prev[url]?.height === naturalHeight) return prev;
        return {
          ...prev,
          [url]: { width: naturalWidth, height: naturalHeight }
        };
      });
    }
  };

  // Auto-adjust columns to fit the longest visible values while keeping usable minimums and user-resized widths.
  const {
    dateColWidth,
    departmentColWidth,
    sectionColWidth,
    lineAreaColWidth,
    imageBeforeColWidth,
    imageAfterColWidth,
    revisedColWidth
  } = useMemo(() => {
    let maxDateLen = 0;
    let maxDepartmentLen = 0;
    let maxSectionLen = 0;
    let maxLineAreaLen = 0;
    let maxRevisedLineLen = 0;

    for (const r of rows) {
      maxDateLen = Math.max(maxDateLen, formatDisplayDate(r.date).length);
      const deptList = (r.departments?.length ? r.departments : [r.department]).filter(Boolean);
      deptList.forEach(d => {
        maxDepartmentLen = Math.max(maxDepartmentLen, String(d).trim().length);
      });
      const secList = (Array.isArray(r.sections) && r.sections.length
        ? r.sections.map(s => s?.section || s?.sectionCode || '')
        : [r.section || r.sectionCode || '']).filter(Boolean);
      secList.forEach(s => {
        maxSectionLen = Math.max(maxSectionLen, String(s).trim().length);
      });
      const lineList = (Array.isArray(r.lineAreas) && r.lineAreas.length
        ? r.lineAreas.map(l => l?.lineArea || l?.lineAreaCode || '')
        : [r.lineArea || r.lineAreaCode || '']).filter(Boolean);
      lineList.forEach(l => {
        maxLineAreaLen = Math.max(maxLineAreaLen, String(l).trim().length);
      });

      if (Array.isArray(r.revisedDates)) {
        for (const item of r.revisedDates) {
          const reason = typeof item === 'object' && item !== null ? (item.reason || '') : '';
          if (reason) {
            const lines = String(reason).split('\n');
            for (const line of lines) {
              maxRevisedLineLen = Math.max(maxRevisedLineLen, line.length);
            }
          }
        }
      }
    }

    const calculatedDateWidth = Math.min(MAX_DATE_WIDTH, Math.max(dateWidth, Math.round(maxDateLen * 10 + 40)));
    const calculatedDeptWidth = Math.min(MAX_DEPARTMENT_WIDTH, Math.max(departmentWidth, Math.round(maxDepartmentLen * 8 + 36)));
    const calculatedSecWidth = Math.min(MAX_SECTION_WIDTH, Math.max(sectionWidth, Math.round(maxSectionLen * 8 + 36)));
    const calculatedLineAreaWidth = Math.min(MAX_LINE_AREA_WIDTH, Math.max(lineAreaWidth, Math.round(maxLineAreaLen * 7.5 + 36)));
    const isLpaObservationSheet = String(topic?.id || topic?.recordId || '').startsWith('PDCA-LPA') ||
      topic?.source === 'lpa' || Boolean(topic?.lpaSource) ||
      /lpa\s*observation/i.test(`${topic?.topic || ''} ${topic?.sheet?.headerInfo?.topicName || ''}`) ||
      ['assembly', 'cc', 'c&c'].includes(String(topic?.section || '').trim().toLowerCase());
    const calculatedRevisedWidth = Math.min(isLpaObservationSheet ? counterMeasureWidth : 420, Math.max(135, Math.round(maxRevisedLineLen * 7.5 + 50)));

    // Auto-adjust Image Before & After column widths according to uploaded images
    let maxBeforeRatio = 0;
    let hasBeforeImg = false;
    for (const r of rows) {
      const isDoc = r.fileTypeBefore && ['pdf', 'excel', 'ppt', 'document'].includes(r.fileTypeBefore);
      const imgs = !isDoc && Array.isArray(r.imagesBefore) && r.imagesBefore.length > 0
        ? r.imagesBefore
        : (!isDoc && r.imageBefore ? [{ url: r.imageBefore }] : []);
      if (imgs.length > 0) {
        hasBeforeImg = true;
        const dims = imgs[0]?.url ? imageDimensions[imgs[0].url] : null;
        if (dims && dims.height > 0) {
          maxBeforeRatio = Math.max(maxBeforeRatio, dims.width / dims.height);
        }
      }
    }

    let maxAfterRatio = 0;
    let hasAfterImg = false;
    for (const r of rows) {
      const isDoc = r.fileTypeAfter && ['pdf', 'excel', 'ppt', 'document'].includes(r.fileTypeAfter);
      const imgs = !isDoc && Array.isArray(r.imagesAfter) && r.imagesAfter.length > 0
        ? r.imagesAfter
        : (!isDoc && r.imageAfter ? [{ url: r.imageAfter }] : []);
      if (imgs.length > 0) {
        hasAfterImg = true;
        const dims = imgs[0]?.url ? imageDimensions[imgs[0].url] : null;
        if (dims && dims.height > 0) {
          maxAfterRatio = Math.max(maxAfterRatio, dims.width / dims.height);
        }
      }
    }

    const calculatedImageBeforeWidth = hasBeforeImg
      ? (maxBeforeRatio > 0 ? Math.min(280, Math.max(180, Math.round(135 * maxBeforeRatio))) : 200)
      : 140;

    const calculatedImageAfterWidth = hasAfterImg
      ? (maxAfterRatio > 0 ? Math.min(280, Math.max(180, Math.round(135 * maxAfterRatio))) : 200)
      : 140;

    return {
      dateColWidth: calculatedDateWidth,
      departmentColWidth: calculatedDeptWidth,
      sectionColWidth: calculatedSecWidth,
      lineAreaColWidth: calculatedLineAreaWidth,
      imageBeforeColWidth: calculatedImageBeforeWidth,
      imageAfterColWidth: calculatedImageAfterWidth,
      revisedColWidth: calculatedRevisedWidth
    };
  }, [rows, dateWidth, departmentWidth, sectionWidth, lineAreaWidth, imageDimensions, topic?.lpaSource, counterMeasureWidth]);

  const graphRowsForChart = useMemo(() => {
    if (!Array.isArray(serverGraphRows) || serverGraphRows.length === 0) return rows;
    const liveByRowId = new Map();
    const liveByRowNum = new Map();
    const extraRows = [];
    for (const r of (rows || [])) {
      if (r?.rowId) liveByRowId.set(r.rowId, r);
      else if (r?._originalRowNumber) liveByRowNum.set(r._originalRowNumber, r);
    }
    const seenIds = new Set();
    const merged = serverGraphRows.map((gr) => {
      const live = (gr?.rowId && liveByRowId.get(gr.rowId)) || (gr?._originalRowNumber && liveByRowNum.get(gr._originalRowNumber));
      if (live) {
        if (live.rowId) seenIds.add(live.rowId);
        return live;
      }
      return gr;
    });
    for (const r of (rows || [])) {
      if (r?.rowId && !seenIds.has(r.rowId) && !serverGraphRows.some(g => g?.rowId === r.rowId)) {
        extraRows.push(r);
      }
    }
    return extraRows.length > 0 ? [...merged, ...extraRows] : merged;
  }, [serverGraphRows, rows]);

  // Live Cumulative Points calculation across this sheet (includes all rows, even hidden Done rows)
  const liveCumulativeStats = useMemo(() => {
    let total = 0;
    let inProgress = 0;
    let done = 0;
    let delay = 0;
    let notStarted = 0;
    const refDate = formDate || topic?.date || '';

    (graphRowsForChart || []).forEach(r => {
      const hasContent = Boolean(
        isActivePDCARow(r) ||
        r.responseDate ||
        r.status
      );
      if (!hasContent) return;
      total += 1;
      const rawStatus = getEffectivePDCARowStatus(r, refDate);
      if (rawStatus === 'Done') done += 1;
      else if (rawStatus === 'In- Progress') inProgress += 1;
      else if (rawStatus === 'Delay') delay += 1;
      else notStarted += 1;
    });

    return { total, inProgress, done, delay, notStarted };
  }, [graphRowsForChart, formDate, topic?.date]);

  const totalCols = canShowRowActions ? 24 : 23;

  const canUserEditActionColsForModalRow = Boolean(
    !readOnly && (
      canEditEntireSheet ||
      (evidenceModal.rowIndex !== null && rows[evidenceModal.rowIndex] && isUserInResponsibleDepartment(rows[evidenceModal.rowIndex], effectiveUser))
    )
  );

  const canUserEditActionColsForSelectedImage = Boolean(
    !readOnly && (
      canEditEntireSheet ||
      (selectedImageAction?.rowIndex !== undefined && rows[selectedImageAction.rowIndex] && isUserResponsibleForRow(rows[selectedImageAction.rowIndex], effectiveUser))
    )
  );

  const matchesGraphFilter = useCallback((row) => {
    if (!graphFilter) return true;
    const hasContent = Boolean(
      row?.observation ||
      row?.counterMeasure ||
      row?.rootCause ||
      row?.lineArea ||
      row?.department ||
      row?.staffEmployee ||
      row?.date ||
      row?.responseDate ||
      row?.status
    );
    if (!hasContent && !row?.date) return false;

    const defaultDateStr = formDate || topic?.date;
    const dateStr = row?.date || defaultDateStr || new Date().toISOString().slice(0, 10);
    let parsedDate = new Date(dateStr);
    if (isNaN(parsedDate.getTime())) {
      const parts = String(dateStr).split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          parsedDate = new Date(parts[0], parseInt(parts[1], 10) - 1, parts[2]);
        } else {
          const y = parts[2].length === 2 ? 2000 + parseInt(parts[2], 10) : parseInt(parts[2], 10);
          parsedDate = new Date(y, parseInt(parts[1], 10) - 1, parts[0]);
        }
      }
    }
    const valid = !isNaN(parsedDate.getTime());
    const fallbackD = defaultDateStr ? new Date(defaultDateStr) : new Date();
    const safeFallback = !isNaN(fallbackD.getTime()) ? fallbackD : new Date();
    const year = valid ? parsedDate.getFullYear() : safeFallback.getFullYear();
    const month = valid ? parsedDate.getMonth() : safeFallback.getMonth();
    const day = valid ? parsedDate.getDate() : 1;
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    if (graphFilter.kind === 'day' && dateKey !== graphFilter.dateKey) return false;
    if (graphFilter.kind === 'month' && (year !== graphFilter.year || month !== graphFilter.month)) return false;
    if (graphFilter.kind === 'year' && year !== graphFilter.year) return false;

    if (graphFilter.statusKey) {
      const rawStatus = normalizePDCAStatus(row?.status);
      let category = 'notStarted';
      if (rawStatus === 'Done') category = 'done';
      else if (rawStatus === 'In- Progress') category = 'inProgress';
      else if (rawStatus === 'Delay') category = 'delay';
      if (category !== graphFilter.statusKey) return false;
    }
    return true;
  }, [graphFilter, formDate, topic?.date]);

  const visiblePdcaRows = useMemo(() => {
    const result = [];
    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const isDone = normalizePDCAStatus(row.status) === 'Done';
      if (!showDoneRows && isDone && (!graphFilter || (graphFilter.statusKey && graphFilter.statusKey !== 'done'))) continue;
      if (!matchesGraphFilter(row)) continue;

      if (isSelfView) {
        const isAssigned = isUserResponsibleForRow(row, effectiveUser);
        const isCreatorUnassigned = isCreatorOrAdmin && (topic?.scope === 'Self PDCA' || topic?.isSelf) && !row.staffName && !row.staffEmployee;
        if (!isAssigned && !isCreatorUnassigned) continue;
      }

      if (isDepartmentView && effectiveDept) {
        const belongs = doesRowBelongToDepartment(row, effectiveDept, dbEmployees);
        if (!belongs) continue;
      }

      if (statusFilters.length > 0) {
        const rowStatus = getRowStatusForFilter(row);
        if (!statusFilters.includes(rowStatus)) continue;
      }

      if (respDeptFilters.length > 0) {
        const rowDepts = getRowResponsibleDepartments(row);
        if (!rowDepts.some((d) => respDeptFilters.includes(d))) continue;
      }

      let colFilterFailed = false;
      for (const [filterKey, selectedVals] of Object.entries(colFilters)) {
        if (selectedVals && selectedVals.length > 0) {
          const rowVals = getRowFilterValues(row, filterKey);
          if (!rowVals.some((v) => selectedVals.includes(v))) {
            colFilterFailed = true;
            break;
          }
        }
      }
      if (colFilterFailed) continue;

      const isResponsiblePerson = isUserResponsibleForRow(row, effectiveUser);
      const isDeptMember = isUserInResponsibleDepartment(row, effectiveUser);
      const isRowResponsible = isResponsiblePerson || (isDeptMember && !isAssignedStaffAnywhere);
      const canEditEntireRow = Boolean(!readOnly && (isAdmin || isCreator || (isSameDepartmentAsSheet && !isAssignedStaffAnywhere && !isResponsiblePerson)));
      const unitSelected = usesCheckboxMultiSelects
        ? (row.units || (row.unit ? [row.unit] : [])).some(unit => PDCA_UNITS.includes(unit))
        : ['Bawal', 'Gujrat'].includes(row.unit);
      const responsibleUnitSelected = usesCheckboxMultiSelects
        ? (row.respUnits || (row.respUnit || row.responsiblePersonUnit ? [row.respUnit || row.responsiblePersonUnit] : [])).some(unit => PDCA_UNITS.includes(unit))
        : ['Bawal', 'Gujrat'].includes(row.respUnit || row.responsiblePersonUnit);
      const canEditActionCols = Boolean(!readOnly && (isAdmin || isCreator || (isSameDepartmentAsSheet && !isAssignedStaffAnywhere) || isRowResponsible));
      const canConfirmThisRow = Boolean(!readOnly && (isAdmin || isCreator || (isSameDepartmentAsSheet && !isAssignedStaffAnywhere)) && !isResponsiblePerson);
      const sNo = row._originalRowNumber || (idx + 1);
      const canEditRemarks = Boolean(canConfirmThisRow && !(isRowResponsible && !isAdmin && !isCreator));

      result.push({
        row,
        idx,
        sNo,
        canEditEntireRow,
        unitSelected,
        responsibleUnitSelected,
        canEditActionCols,
        canConfirmThisRow,
        canEditRemarks,
      });
    }

    // When a Department filter is selected on an LPA Observation PDCA Sheet,
    // also include matching rows from the companion LPA PDCA sheet(s) (Assembly <-> C&C).
    if (isLpaObservationSheet && respDeptFilters.length > 0 && crossSheetLpaRows.length > 0) {
      for (let cIdx = 0; cIdx < crossSheetLpaRows.length; cIdx++) {
        const row = crossSheetLpaRows[cIdx];
        const isDone = normalizePDCAStatus(row.status) === 'Done';
        if (!showDoneRows && isDone && (!graphFilter || (graphFilter.statusKey && graphFilter.statusKey !== 'done'))) continue;
        if (!matchesGraphFilter(row)) continue;

        if (isSelfView) {
          const isAssigned = isUserResponsibleForRow(row, effectiveUser);
          if (!isAssigned) continue;
        }

        if (isDepartmentView && effectiveDept) {
          const belongs = doesRowBelongToDepartment(row, effectiveDept, dbEmployees);
          if (!belongs) continue;
        }

        if (statusFilters.length > 0) {
          const rowStatus = getRowStatusForFilter(row);
          if (!statusFilters.includes(rowStatus)) continue;
        }

        const rowDepts = getRowResponsibleDepartments(row);
        if (!rowDepts.some((d) => respDeptFilters.includes(d))) continue;

        let colFilterFailed = false;
        for (const [filterKey, selectedVals] of Object.entries(colFilters)) {
          if (selectedVals && selectedVals.length > 0) {
            const rowVals = getRowFilterValues(row, filterKey);
            if (!rowVals.some((v) => selectedVals.includes(v))) {
              colFilterFailed = true;
              break;
            }
          }
        }
        if (colFilterFailed) continue;

        const unitSelected = usesCheckboxMultiSelects
          ? (row.units || (row.unit ? [row.unit] : [])).some(unit => PDCA_UNITS.includes(unit))
          : ['Bawal', 'Gujrat'].includes(row.unit);
        const responsibleUnitSelected = usesCheckboxMultiSelects
          ? (row.respUnits || (row.respUnit || row.responsiblePersonUnit ? [row.respUnit || row.responsiblePersonUnit] : [])).some(unit => PDCA_UNITS.includes(unit))
          : ['Bawal', 'Gujrat'].includes(row.respUnit || row.responsiblePersonUnit);

        result.push({
          row,
          idx: rows.length + cIdx,
          sNo: (row._sourceRowIndex ?? cIdx) + 1,
          canEditEntireRow: false,
          unitSelected,
          responsibleUnitSelected,
          canEditActionCols: false,
          canConfirmThisRow: false,
          canEditRemarks: false,
          _isCrossSheet: true,
          _sourceSectionLabel: row._sourceSectionLabel,
          _sourceSheetTitle: row._sourceSheetTitle,
          _crossSheetKey: row._crossSheetKey,
        });
      }
    }

    return result;
  }, [
    rows,
    crossSheetLpaRows,
    isLpaObservationSheet,
    showDoneRows,
    isSelfView,
    effectiveUser,
    isCreatorOrAdmin,
    topic?.scope,
    topic?.isSelf,
    isDepartmentView,
    effectiveDept,
    dbEmployees,
    statusFilters,
    graphFilter,
    matchesGraphFilter,
    respDeptFilters,
    colFilters,
    readOnly,
    isAdmin,
    isCreator,
    isSameDepartmentAsSheet,
    isAssignedStaffAnywhere,
    usesCheckboxMultiSelects,
  ]);

  // Paginate sheet rows (50 rows per page) so large 600-800 row sheets stay fast
  const PDCA_ROWS_PER_PAGE = 50;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(visiblePdcaRows.length / PDCA_ROWS_PER_PAGE));

  useEffect(() => {
    setCurrentPage(1);
  }, [topic?.id, showDoneRows, sheetSearch, statusFilters, graphFilter, respDeptFilters, colFilters]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const renderRowFnRef = useRef(null);

  return (
    <div className="pdca-form-root w-full min-w-0 flex-1 flex flex-col min-h-0 space-y-2 animate-in fade-in duration-150">
      {isHydratingSheet && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/25 backdrop-blur-[2px]"
          role="status"
          aria-live="polite"
          aria-label={`Loading sheet data ${loadingProgress}%`}
        >
          <div className="w-full max-w-md mx-4 rounded-2xl border border-slate-200 bg-white px-7 py-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex-shrink-0">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-800 leading-tight">Loading sheet data...</p>
                <p className="text-xs text-slate-500 mt-0.5">Please wait while observations are synced</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-3 flex-1 rounded-full bg-slate-100 border border-slate-200/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-200 ease-out"
                  style={{ width: `${loadingProgress}%` }}
                />
              </div>
              <span className="text-sm font-bold text-blue-700 tabular-nums min-w-[3.2rem] text-right">
                {loadingProgress}%
              </span>
            </div>
          </div>
        </div>
      )}
      {/* Control Bar: Back Button, Save, Calendar Date, Excel Export, Search & Add Row (Frozen with screen) */}
      <div className="sticky top-0 shrink-0 z-50 w-full min-w-0 bg-white rounded-xl border border-[#D5DCE5] shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
        {/* Control Toolbar */}
        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs bg-white">
          <div className="flex flex-wrap items-center gap-2 text-slate-500 font-medium">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                handleBack();
              }}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-slate-700 bg-white hover:bg-slate-100 hover:text-blue-600 transition-colors font-medium text-xs border border-slate-300 shadow-2xs cursor-pointer flex-shrink-0"
              title="Return to PDCA list"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            {!effectiveReadOnly && (
              <button
                type="button"
                disabled={isSaving}
                onClick={saveSheet}
                title="Save all PDCA form changes"
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-semibold text-xs shadow-xs cursor-pointer transition-opacity ${isSaving ? 'opacity-70 cursor-not-allowed' : ''}`}
              >
                <Save className={`w-3.5 h-3.5 ${isSaving ? 'animate-spin' : ''}`} />
                <span>{isSaving ? 'Saving...' : 'Save'}</span>
              </button>
            )}
            {!canEditEntireSheet && !effectiveReadOnly && hasAnyRowResponsible && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-300 text-blue-800 text-xs font-bold shadow-2xs">
                <User className="w-3.5 h-3.5 text-blue-600" />
                <span>Responsible Staff Mode</span>
              </span>
            )}
            {effectiveReadOnly && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 text-xs font-bold shadow-2xs">
                <Eye className="w-3.5 h-3.5 text-amber-600" />
                <span>View-Only Mode</span>
              </span>
            )}
            {/* Calendar Date Picker on PDCA Form Page */}
            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer shadow-2xs hover:bg-slate-100 transition-colors">
              <Calendar className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
              <span className="font-semibold text-slate-600">Date:</span>
              <input
                type="date"
                value={formDate || ''}
                disabled={!canEditEntireSheet}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormDate(val);
                  if (onDateChange) onDateChange(val);
                }}
                className="bg-transparent border-0 outline-none text-xs font-semibold text-slate-800 cursor-pointer p-0"
                title="Select date for this PDCA sheet"
              />
            </label>
            {/* Complete Excel Workbook Export Button */}
            <button
              type="button"
              onClick={handleExportToExcel}
              title="Download complete PDCA sheet with images and dropdown options as Excel (.xlsx)"
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs cursor-pointer transition-colors flex-shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
            {/* Send Mail Button */}
            <button
              type="button"
              onClick={handleSendMailClick}
              title="Send PDCA report by email (Requires sheet to be saved and mandatory columns filled)"
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-blue-600 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs shadow-2xs cursor-pointer transition-colors flex-shrink-0"
            >
              <Mail className="w-3.5 h-3.5 text-blue-600" />
              <span>Send Mail</span>
            </button>
            {/* Done Rows Visibility Toggle Button */}
            {(serverDoneCount > 0 || liveCumulativeStats.done > 0) && (
              <button
                type="button"
                onClick={async () => {
                  const nextShow = !showDoneRows;
                  startTransition(() => setShowDoneRows(nextShow));
                  if (nextShow && isLpaObservationSheet && !hasLoadedFullSheetRef.current && topic?.id) {
                    setIsHydratingSheet(true);
                    try {
                      const fullSheet = await pdcaApi.getSheet(topic.id, {}, {
                        onDownloadProgress: (progressEvent) => {
                          if (!progressEvent?.total) return;
                          const pct = Math.min(95, Math.round((progressEvent.loaded * 95) / progressEvent.total));
                          setLoadingProgress((prev) => Math.max(prev, pct));
                        }
                      });
                      if (fullSheet && Array.isArray(fullSheet.rows) && fullSheet.rows.length > 0) {
                        const normalizedFull = fullSheet.rows.map(normalizeRow);
                        const dirtyIds = recomputeDirtyRowIds(rowsRef.current);
                        const dirtyMap = new Map(
                          rowsRef.current
                            .filter((r) => r?.rowId && dirtyIds.has(r.rowId))
                            .map((r) => [r.rowId, r])
                        );
                        const merged = normalizedFull
                          .filter((r) => !r?.rowId || !deletedRowIdsRef.current.has(r.rowId))
                          .map((r) => (r?.rowId && dirtyMap.has(r.rowId) ? dirtyMap.get(r.rowId) : r));
                        isInternalUpdateRef.current = true;
                        startTransition(() => {
                          setRows(merged);
                        });
                        hasLoadedFullSheetRef.current = true;
                        setServerGraphRows(null);
                        if (typeof fullSheet.doneCount === 'number') {
                          setServerDoneCount(fullSheet.doneCount);
                        }
                        syncBaselineFromSheet(normalizedFull, fullSheet.headerInfo || headerInfo);
                        requestAnimationFrame(() => {
                          setTimeout(() => {
                            isInternalUpdateRef.current = false;
                          }, 350);
                        });
                      }
                    } catch (err) {
                      console.warn('Could not load remaining Done rows:', err);
                    } finally {
                      setIsHydratingSheet(false);
                    }
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex-shrink-0 ${showDoneRows
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                  }`}
                title={showDoneRows ? "Click to hide rows with Done status from sheet" : "Click to view rows with Done status in sheet"}
              >
                {showDoneRows ? <EyeOff className="w-3.5 h-3.5 text-emerald-600" /> : <Eye className="w-3.5 h-3.5 text-slate-500" />}
                <span>{showDoneRows ? 'Hide Done Rows' : `Done Rows Hidden (${Math.max(serverDoneCount, liveCumulativeStats.done)})`}</span>
              </button>
            )}
            {!isLpaObservationSheet && canDeleteSheet && topic?.id && (
              <button
                type="button"
                onClick={handleDeleteSheet}
                title="Delete this entire PDCA sheet"
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs shadow-2xs cursor-pointer transition-colors flex-shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span>Delete Sheet</span>
              </button>
            )}
            {headerInfo.auditNo ? (
              <span className="text-slate-500 text-xs">
                Audit No: <span className="font-semibold text-slate-700 font-mono">{headerInfo.auditNo}</span>
              </span>
            ) : null}
          </div>

          {/* Right: Search & Add Row (non-LPA sheets) + Pagination & Zoom */}
          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-0">
            {/* Search Box (removed on LPA Observation PDCA Sheet) */}
            {!isLpaObservationSheet && (
              <div className="relative flex-1 sm:w-56 min-w-[150px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sheetSearch}
                  onChange={(e) => setSheetSearch(e.target.value)}
                  placeholder="Search activities..."
                  className="w-full bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg pl-7 pr-2.5 py-1 text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                />
              </div>
            )}

            {/* Add Row Button (Only for creator/admin on non-LPA sheets) */}
            {!isLpaObservationSheet && canShowRowActions && (
              <button
                onClick={handleAddRow}
                className={`flex items-center gap-1.5 px-3.5 py-1 bg-[#2563EB] hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer whitespace-nowrap flex-shrink-0 ${!canAddRow ? 'hidden' : ''}`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Add Row</span>
              </button>
            )}
            <div className="flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-lg px-1.5 py-0.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-medium border border-slate-200 rounded shadow-2xs cursor-pointer text-[11px]"
                title="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <span className="px-1.5 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-medium border border-slate-200 rounded shadow-2xs cursor-pointer text-[11px]"
                title="Next page"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <FormZoomControls rootSelector=".pdca-form-root" />
          </div>
        </div>

        {/* Multi-Select Checkbox Department Buttons for LPA Observation PDCA Sheet */}
        {isLpaObservationSheet && allDepartmentOptions.length > 0 && (
          <div
            className="px-4 py-2.5 border-t border-slate-200/80 bg-slate-50/70 flex flex-row-reverse flex-wrap items-center gap-2.5"
            role="group"
            aria-label="Filter by Department"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 ml-1 select-none">
              <Filter className="w-4 h-4 text-blue-600" />
              <span>Departments</span>
            </span>
            <div className="flex flex-row-reverse flex-wrap items-center gap-2 flex-1">
              {allDepartmentOptions.map((dept) => {
                const isSelected = respDeptFilters.includes(dept);
                return (
                  <button
                    key={dept}
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    onClick={() => {
                      setRespDeptFilters((prev) =>
                        prev.includes(dept)
                          ? prev.filter((item) => item !== dept)
                          : [...prev, dept]
                      );
                    }}
                    className={`group inline-flex items-center gap-2.5 px-5 py-2.5 min-h-[48px] rounded-lg border text-xl leading-none cursor-pointer transition-colors duration-150 select-none ${
                      isSelected
                        ? 'bg-blue-50 border-blue-600 text-blue-700 font-semibold ring-1 ring-blue-500/20 shadow-2xs'
                        : 'bg-white border-blue-500 text-slate-700 font-medium hover:bg-blue-50/50 hover:border-blue-600'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-[4px] border flex items-center justify-center transition-colors duration-150 ${
                        isSelected
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-blue-400 group-hover:border-blue-600'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </span>
                    <span>{dept}</span>
                  </button>
                );
              })}
              {respDeptFilters.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRespDeptFilters([])}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[48px] rounded-lg border border-blue-500 bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-600 text-lg leading-none font-semibold cursor-pointer transition-colors duration-150"
                  title="Clear selected departments"
                >
                  <X className="w-4 h-4" />
                  <span>Clear ({respDeptFilters.length})</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Scrollable body: graph + sheet scroll under the fixed toolbar */}
      <div ref={bodyScrollRef} className="pdca-body-scroll-container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-2 overflow-x-hidden overflow-y-auto">
        {/* Monthly PDCA Status Analytics Graph */}
        <PDCAGraphSection
          rows={graphRowsForChart}
          currentDate={formDate}
          topic={topic}
          graphFilter={graphFilter}
          setGraphFilter={setGraphFilter}
        />

        {/* Self PDCA Notice Banner */}
        {isSelfView && (
          <div className="w-full px-4 py-2 bg-blue-50 border border-blue-200 rounded-xl text-blue-800 text-xs font-semibold flex items-center justify-between shadow-2xs">
            <span>Self PDCA View: Displaying only points assigned to <strong>{effectiveUser?.name || 'you'}</strong></span>
            <span className="text-[11px] bg-blue-100/80 text-blue-900 px-2 py-0.5 rounded-md font-bold">Personal Work Queue</span>
          </div>
        )}

        {/* Spreadsheet Matrix Table Grid */}
        <style>{`
        .pdca-sheet-scroll-container {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .pdca-sheet-scroll-container::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
      `}</style>
        <div className="w-full min-w-0 flex-auto shrink-0 flex flex-col">
          <div ref={setSheetScrollEl} className="pdca-sheet-scroll-container w-full min-w-0 flex-auto shrink-0 min-h-[320px] bg-white border border-[#B0BEC5] shadow-xs overflow-x-auto overflow-y-visible">
            <table ref={sheetTableRef} className="w-full min-w-max text-left table-fixed border-separate border-spacing-0 border-t border-l border-[#B0BEC5] text-[11px]">
              <colgroup>
                <col style={{ width: `${dateColWidth}px`, minWidth: `${dateColWidth}px` }} />
                <col style={{ width: '38px', minWidth: '34px' }} />
                <col style={{ width: '34px', minWidth: '30px' }} />
                <col style={{ width: '124px', minWidth: '118px' }} />
                <col style={{ width: '115px', minWidth: '100px' }} />
                <col style={{ width: `${departmentColWidth}px`, minWidth: `${departmentColWidth}px` }} />
                <col style={{ width: `${sectionColWidth}px`, minWidth: `${sectionColWidth}px` }} />
                <col style={{ width: `${lineAreaColWidth}px`, minWidth: `${lineAreaColWidth}px` }} />
                <col style={{ width: `${observationWidth}px`, minWidth: `${observationWidth}px` }} />
                <col style={{ width: `${imageBeforeColWidth}px`, minWidth: `${imageBeforeColWidth}px` }} />
                <col style={{ width: `${rootCauseWidth}px`, minWidth: `${rootCauseWidth}px` }} />
                <col style={{ width: `${actionTakenWidth}px`, minWidth: `${actionTakenWidth}px` }} />
                <col style={{ width: `${counterMeasureWidth}px`, minWidth: `${counterMeasureWidth}px` }} />
                <col style={{ width: `${imageAfterColWidth}px`, minWidth: `${imageAfterColWidth}px` }} />
                <col style={{ width: '115px', minWidth: '105px' }} />
                <col style={{ width: '105px', minWidth: '95px' }} />
                <col style={{ width: `${revisedColWidth}px`, minWidth: `${revisedColWidth}px`, maxWidth: `${revisedColWidth}px` }} />
                <col style={{ width: '110px', minWidth: '100px' }} />
                <col style={{ width: '145px', minWidth: '135px' }} />
                <col style={{ width: '160px', minWidth: '150px' }} />
                <col style={{ width: '120px', minWidth: '110px' }} />
                <col style={{ width: '150px', minWidth: '140px' }} />
                <col style={{ width: '180px', minWidth: '160px' }} />
                {canShowRowActions && <col style={{ width: '55px', minWidth: '45px' }} />}
              </colgroup>

              {/* Table Column Headers - Frozen on vertical scroll */}
              <thead ref={sheetTheadRef} className="relative z-30 bg-white shadow-xs">
                {/* Row 1: 会議名 (Meeting Name) [Left] & 作成者 : (Prepared By) [Right] */}
                <tr className="bg-white text-[15px]">
                  <th
                    colSpan={2}
                    className="text-slate-900 font-bold text-center border-r border-b border-[#94A3B8] py-1.5 px-2 select-none whitespace-nowrap text-[16px] tracking-wider"
                    style={{ backgroundColor: '#FFFF99' }}
                    title="Meeting Name (会議名)"
                  >
                    会議名
                  </th>
                  <th
                    colSpan={11}
                    className="bg-white border-r border-b border-[#94A3B8] p-0 font-normal align-middle"
                  >
                    <input
                      type="text"
                      value={headerInfo.topicName}
                      readOnly={!canEditEntireSheet}
                      disabled={!canEditEntireSheet}
                      onChange={(e) => setHeaderInfo({ ...headerInfo, topicName: e.target.value })}
                      className={`w-full h-full px-3 py-1.5 bg-transparent border-0 outline-none text-slate-900 font-semibold text-base ${!canEditEntireSheet ? 'cursor-default' : 'focus:bg-blue-50/20'}`}
                    />
                  </th>
                  <th
                    colSpan={2}
                    className="text-slate-900 font-bold text-center border-r border-b border-[#94A3B8] py-1.5 px-2 select-none whitespace-nowrap text-[16px] tracking-wider"
                    style={{ backgroundColor: '#FFFF99' }}
                    title="Prepared By (作成者 :)"
                  >
                    作成者 :
                  </th>
                  <th
                    colSpan={totalCols - 15}
                    className="bg-white border-r border-b border-[#94A3B8] p-0 font-normal align-middle"
                  >
                    <input
                      type="text"
                      value={stripEmployeeId(headerInfo.preparedBy)}
                      readOnly={!canEditEntireSheet}
                      disabled={!canEditEntireSheet}
                      onChange={(e) => setHeaderInfo({ ...headerInfo, preparedBy: stripEmployeeId(e.target.value) })}
                      className={`w-full h-full px-3 py-1.5 bg-transparent border-0 outline-none text-slate-900 font-medium text-base ${!canEditEntireSheet ? 'cursor-default' : 'focus:bg-blue-50/20'}`}
                    />
                  </th>
                </tr>

                {/* Row 2: 出席者 (Attendees) [Left] & 議事録No (Minutes / Audit No) [Right] */}
                <tr className="bg-white text-[15px]">
                  <th
                    colSpan={2}
                    className="text-slate-900 font-bold text-center border-r border-b border-[#94A3B8] py-1.5 px-2 select-none whitespace-nowrap text-[16px] tracking-wider"
                    style={{ backgroundColor: '#FFFF99' }}
                    title="Attendees (出席者)"
                  >
                    出席者
                  </th>
                  <th
                    colSpan={11}
                    className="bg-white border-r border-b border-[#94A3B8] p-0 font-normal align-middle"
                  >
                    <input
                      type="text"
                      value={headerInfo.attendees}
                      readOnly={!canEditEntireSheet}
                      disabled={!canEditEntireSheet}
                      onChange={(e) => setHeaderInfo({ ...headerInfo, attendees: e.target.value })}
                      className={`w-full h-full px-3 py-1.5 bg-transparent border-0 outline-none text-slate-800 font-normal text-xs ${!canEditEntireSheet ? 'cursor-default' : 'focus:bg-blue-50/20'}`}
                    />
                  </th>
                  <th
                    colSpan={2}
                    className="text-slate-900 font-bold text-center border-r border-b border-[#94A3B8] py-1.5 px-2 select-none whitespace-nowrap text-[12px] tracking-wider"
                    style={{ backgroundColor: '#FFFF99' }}
                    title="Audit / Minutes No (議事録No)"
                  >
                    議事録No
                  </th>
                  <th
                    colSpan={totalCols - 15}
                    className="bg-white border-r border-b border-[#94A3B8] p-0 font-normal align-middle"
                  >
                    <input
                      type="text"
                      value={headerInfo.auditNo}
                      readOnly={!canEditEntireSheet}
                      disabled={!canEditEntireSheet}
                      onChange={(e) => setHeaderInfo({ ...headerInfo, auditNo: e.target.value })}
                      className={`w-full h-full px-3 py-1.5 bg-transparent border-0 outline-none text-slate-900 font-medium text-xs ${!canEditEntireSheet ? 'cursor-default' : 'focus:bg-blue-50/20'}`}
                    />
                  </th>
                </tr>

                {/* Row 3: P D C A Phase Labels Row */}
                <tr className="bg-white text-center select-none text-xs">
                  {/* Empty cell above Date, Shift, S.No */}
                  <th
                    colSpan={3}
                    className="bg-white border-r border-b-2 border-[#475569] py-1 px-1"
                  />

                  {/* P: Plan */}
                  <th
                    colSpan={8}
                    className="bg-white text-slate-900 font-bold border-r border-b-2 border-slate-700 py-1 px-2 text-center text-xs tracking-widest"
                    title="Plan (P)"
                  >
                    P
                  </th>

                  {/* D: Do */}
                  <th
                    colSpan={6}
                    className="bg-white text-slate-900 font-bold border-r border-b-2 border-slate-700 py-1 px-2 text-center text-xs tracking-widest"
                    title="Do (D)"
                  >
                    D
                  </th>

                  {/* C: Check */}
                  <th
                    colSpan={4}
                    className="bg-white text-slate-900 font-bold border-r border-b-2 border-slate-700 py-1 px-2 text-center text-xs tracking-widest"
                    title="Check (C)"
                  >
                    C
                  </th>

                  {/* A: Act */}
                  <th
                    colSpan={totalCols - 21}
                    className="bg-white text-slate-900 font-bold border-r border-b-2 border-slate-700 py-1 px-2 text-center text-xs tracking-widest"
                    title="Act (A)"
                  >
                    A
                  </th>
                </tr>

                <tr className="bg-[#ECEFF1] text-slate-800 text-[15px] font-semibold select-none text-center">
                  <th
                    rowSpan={2}
                    style={{ width: `${dateColWidth}px`, minWidth: `${dateColWidth}px` }}
                    className="relative py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] select-none transition-[width] duration-150"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-1">
                      <span>Date</span> <span className="text-red-500 font-bold">*</span>
                      {renderColFilterButton('date', 'Date')}
                    </div>
                    <span
                      role="separator"
                      aria-label="Resize Date column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_DATE_WIDTH}
                      aria-valuemax={MAX_DATE_WIDTH}
                      aria-valuenow={dateColWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Date column width (${dateColWidth}px)`}
                      onPointerDown={startDateResize}
                      onPointerMove={continueDateResize}
                      onPointerUp={finishDateResize}
                      onPointerCancel={finishDateResize}
                      onLostPointerCapture={finishDateResize}
                      onKeyDown={handleDateResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1 w-[68px] min-w-[64px] text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[12px] whitespace-normal">
                    <div className="flex flex-wrap items-center justify-center gap-0.5 leading-tight">
                      <span>Shift</span> <span className="text-red-500 font-bold">*</span>
                      {renderColFilterButton('shift', 'Shift')}
                    </div>
                  </th>
                  <th rowSpan={2} className="py-1.5 px-0.5 w-[34px] min-w-[30px] text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[11px]">
                    S.No
                  </th>
                  <th
                    rowSpan={2}
                    ref={statusFilterRef}
                    className="relative py-1.5 px-1 w-[124px] min-w-[118px] text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800">
                      <span>Status</span>
                      <span className="text-red-500 font-bold">*</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsStatusFilterOpen((prev) => !prev);
                        }}
                        title={statusFilters.length > 0 ? `Filtered by: ${statusFilters.join(', ')}` : 'Filter by Status'}
                        className={`ml-0.5 p-0.5 rounded transition-colors cursor-pointer flex items-center justify-center ${statusFilters.length > 0
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-500 hover:text-blue-600 hover:bg-slate-200/70'
                          }`}
                      >
                        <Filter className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                      {statusFilters.length > 0 && (
                        <span className="inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold text-white bg-blue-600 rounded-full">
                          {statusFilters.length}
                        </span>
                      )}
                    </div>

                    {/* Status Multi-select Filter Popover */}
                    {isStatusFilterOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-1/2 -translate-x-1/2 top-full mt-1 z-50 w-52 bg-white rounded-xl shadow-xl border border-slate-200 p-2.5 text-left text-xs font-normal"
                        style={{ minWidth: '190px' }}
                      >
                        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100">
                          <span className="font-bold text-slate-800 text-[12px] flex items-center gap-1">
                            <Filter className="w-3 h-3 text-blue-600" /> Filter Status
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsStatusFilterOpen(false)}
                            className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1.5 py-1">
                          {STATUS_FILTER_OPTIONS.map((opt) => {
                            const isChecked = statusFilters.includes(opt);
                            const badgeColor =
                              opt === 'Done' ? 'bg-[#dcfce7] text-[#14532d] border-[#86efac]' :
                                opt === 'In-Progress' ? 'bg-[#fef3c7] text-[#78350f] border-[#fcd34d]' :
                                  opt === 'Delay' ? 'bg-[#fee2e2] text-[#991b1b] border-[#fca5a5]' :
                                    'bg-[#dbeafe] text-[#1e40af] border-[#93c5fd]';
                            return (
                              <label
                                key={opt}
                                className="flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-slate-50 cursor-pointer select-none"
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setStatusFilters((prev) =>
                                      prev.includes(opt) ? prev.filter((s) => s !== opt) : [...prev, opt]
                                    );
                                  }}
                                  className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                />
                                <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeColor}`}>
                                  {opt}
                                </span>
                              </label>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-100 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setStatusFilters([...STATUS_FILTER_OPTIONS])}
                            className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatusFilters([])}
                            className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1 w-[115px] min-w-[100px] text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px]">
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800">
                      <span>Unit</span> <span className="text-red-500 font-bold">*</span>
                      {renderColFilterButton('unit', 'Unit')}
                    </div>
                  </th>
                  <th
                    rowSpan={2}
                    style={{ width: `${departmentColWidth}px`, minWidth: `${departmentColWidth}px` }}
                    className="relative py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none transition-[width] duration-150"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-1">
                      <span>Department</span> <span className="text-red-500 font-bold">*</span>
                      {renderColFilterButton('department', 'Department')}
                    </div>
                    <span
                      role="separator"
                      aria-label="Resize Department column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_DEPARTMENT_WIDTH}
                      aria-valuemax={MAX_DEPARTMENT_WIDTH}
                      aria-valuenow={departmentColWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Department column width (${departmentColWidth}px)`}
                      onPointerDown={startDeptResize}
                      onPointerMove={continueDeptResize}
                      onPointerUp={finishDeptResize}
                      onPointerCancel={finishDeptResize}
                      onLostPointerCapture={finishDeptResize}
                      onKeyDown={handleDeptResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>
                  <th
                    rowSpan={2}
                    style={{
                      width: `${sectionColWidth}px`,
                      minWidth: `${sectionColWidth}px`
                    }}
                    className="relative py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none whitespace-nowrap transition-[width] duration-150"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-1">
                      <span>Section</span>
                      {renderColFilterButton('section', 'Section')}
                    </div>
                    <span
                      role="separator"
                      aria-label="Resize Section column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_SECTION_WIDTH}
                      aria-valuemax={MAX_SECTION_WIDTH}
                      aria-valuenow={sectionColWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Section column width (${sectionColWidth}px)`}
                      onPointerDown={startSectionResize}
                      onPointerMove={continueSectionResize}
                      onPointerUp={finishSectionResize}
                      onPointerCancel={finishSectionResize}
                      onLostPointerCapture={finishSectionResize}
                      onKeyDown={handleSectionResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>
                  <th
                    rowSpan={2}
                    style={{
                      width: `${lineAreaColWidth}px`,
                      minWidth: `${lineAreaColWidth}px`
                    }}
                    className="relative py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none whitespace-nowrap transition-[width] duration-150"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-1">
                      <span>Line/Area</span>
                      {renderColFilterButton('lineArea', 'Line/Area')}
                    </div>
                    <span
                      role="separator"
                      aria-label="Resize Line/Area column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_LINE_AREA_WIDTH}
                      aria-valuemax={MAX_LINE_AREA_WIDTH}
                      aria-valuenow={lineAreaColWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Line/Area column width (${lineAreaColWidth}px)`}
                      onPointerDown={startLineAreaResize}
                      onPointerMove={continueLineAreaResize}
                      onPointerUp={finishLineAreaResize}
                      onPointerCancel={finishLineAreaResize}
                      onLostPointerCapture={finishLineAreaResize}
                      onKeyDown={handleLineAreaResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>
                  <th
                    rowSpan={2}
                    style={{
                      width: `${observationWidth}px`,
                      minWidth: `${observationWidth}px`,
                      maxWidth: `${observationWidth}px`
                    }}
                    className="relative py-1.5 px-2 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-2">
                      <span>Observation</span> <span className="text-red-500 font-bold">*</span>
                    </div>

                    {/* Draggable Resize Handle */}
                    <span
                      role="separator"
                      aria-label="Resize Observation column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_OBSERVATION_WIDTH}
                      aria-valuemax={MAX_OBSERVATION_WIDTH}
                      aria-valuenow={observationWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Observation column width (${observationWidth}px)`}
                      onPointerDown={startColResize}
                      onPointerMove={continueColResize}
                      onPointerUp={finishColResize}
                      onPointerCancel={finishColResize}
                      onLostPointerCapture={finishColResize}
                      onKeyDown={handleResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>
                  <th
                    rowSpan={2}
                    style={{
                      width: `${imageBeforeColWidth}px`,
                      minWidth: `${imageBeforeColWidth}px`
                    }}
                    className="py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none transition-[width] duration-150"
                  >
                    Image Before
                  </th>
                  <th
                    rowSpan={2}
                    style={{
                      width: `${rootCauseWidth}px`,
                      minWidth: `${rootCauseWidth}px`,
                      maxWidth: `${rootCauseWidth}px`
                    }}
                    className="relative py-1.5 px-2 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-2">
                      <span>Root Cause</span>
                    </div>

                    {/* Draggable Resize Handle */}
                    <span
                      role="separator"
                      aria-label="Resize Root Cause column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_ROOT_CAUSE_WIDTH}
                      aria-valuemax={MAX_ROOT_CAUSE_WIDTH}
                      aria-valuenow={rootCauseWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Root Cause column width (${rootCauseWidth}px)`}
                      onPointerDown={startRootCauseResize}
                      onPointerMove={continueRootCauseResize}
                      onPointerUp={finishRootCauseResize}
                      onPointerCancel={finishRootCauseResize}
                      onLostPointerCapture={finishRootCauseResize}
                      onKeyDown={handleRootCauseResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>

                  <th
                    rowSpan={2}
                    style={{
                      width: `${actionTakenWidth}px`,
                      minWidth: `${actionTakenWidth}px`,
                      maxWidth: `${actionTakenWidth}px`
                    }}
                    className="relative py-1.5 px-2 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-2">
                      <span>Corrective Action</span>
                    </div>

                    {/* Draggable Resize Handle */}
                    <span
                      role="separator"
                      aria-label="Resize Corrective Action column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_ACTION_TAKEN_WIDTH}
                      aria-valuemax={MAX_ACTION_TAKEN_WIDTH}
                      aria-valuenow={actionTakenWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Corrective Action column width (${actionTakenWidth}px)`}
                      onPointerDown={startActionTakenResize}
                      onPointerMove={continueActionTakenResize}
                      onPointerUp={finishActionTakenResize}
                      onPointerCancel={finishActionTakenResize}
                      onLostPointerCapture={finishActionTakenResize}
                      onKeyDown={handleActionTakenResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>

                  <th
                    rowSpan={2}
                    style={{
                      width: `${counterMeasureWidth}px`,
                      minWidth: `${counterMeasureWidth}px`,
                      maxWidth: `${counterMeasureWidth}px`
                    }}
                    className="relative py-1.5 px-2 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] leading-tight text-[14px] select-none"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800 pr-2">
                      <span>Counter Measure</span>
                    </div>

                    {/* Draggable Resize Handle */}
                    <span
                      role="separator"
                      aria-label="Resize Counter Measure column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_COUNTER_MEASURE_WIDTH}
                      aria-valuemax={MAX_COUNTER_MEASURE_WIDTH}
                      aria-valuenow={counterMeasureWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Counter Measure column width (${counterMeasureWidth}px)`}
                      onPointerDown={startCounterMeasureResize}
                      onPointerMove={continueCounterMeasureResize}
                      onPointerUp={finishCounterMeasureResize}
                      onPointerCancel={finishCounterMeasureResize}
                      onLostPointerCapture={finishCounterMeasureResize}
                      onKeyDown={handleCounterMeasureResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>
                  <th
                    rowSpan={2}
                    style={{
                      width: `${imageAfterColWidth}px`,
                      minWidth: `${imageAfterColWidth}px`
                    }}
                    className="py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] select-none transition-[width] duration-150"
                  >
                    Image After
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1.5 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 leading-tight select-none">
                    <div>Std. Duration</div>
                    <div className="text-[12px] font-semibold text-slate-600">in min</div>
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 leading-tight select-none">
                    <div>Response</div>
                    <div>Date</div>
                  </th>
                  <th
                    rowSpan={2}
                    style={{ width: `${revisedColWidth}px`, minWidth: `${revisedColWidth}px`, maxWidth: `${revisedColWidth}px` }}
                    className="py-1.5 px-2 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 leading-tight select-none"
                    title="Past revisions of Response Date. Only administrators have permission to delete revised dates."
                  >
                    <div>No. of time</div>
                    <div className="flex items-center justify-center gap-1">
                      <span>Revised</span>
                      {isAdmin && (
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-100/90 px-1.5 py-0.5 rounded border border-amber-300" title="Administrator access: you can delete revised dates">
                          Admin
                        </span>
                      )}
                    </div>
                  </th>
                  <th colSpan={4} className="py-1.5 px-1 border-r border-b border-[#475569] bg-[#ECEFF1] text-center select-none">
                    <div className="text-center font-bold text-[14px] text-slate-800 px-1 tracking-wide">
                      Responsible Person
                    </div>
                  </th>
                  <th rowSpan={2} className="py-1.5 px-1.5 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 leading-tight select-none">
                    <div className="flex items-center justify-center gap-1.5 text-[14px] font-bold text-slate-800 leading-tight">
                      <Lock className="w-3.5 h-3.5 text-slate-700 flex-shrink-0" />
                      <span>Confirmation</span>
                    </div>
                  </th>
                  <th
                    rowSpan={2}
                    style={{
                      width: `${remarksWidth}px`,
                      minWidth: `${remarksWidth}px`,
                      maxWidth: `${remarksWidth}px`
                    }}
                    className="relative py-1.5 px-1.5 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 leading-tight select-none transition-[width] duration-150"
                  >
                    <div className="flex items-center justify-center gap-1.5 text-[14px] font-bold text-slate-800 leading-tight pr-1">
                      <Lock className="w-3.5 h-3.5 text-slate-700 flex-shrink-0" />
                      <span>Remarks</span>
                    </div>
                    <span
                      role="separator"
                      aria-label="Resize Remarks column width"
                      aria-orientation="vertical"
                      aria-valuemin={MIN_REMARKS_WIDTH}
                      aria-valuemax={MAX_REMARKS_WIDTH}
                      aria-valuenow={remarksWidth}
                      tabIndex={0}
                      title={`Drag horizontally or use arrow keys to adjust Remarks column width (${remarksWidth}px)`}
                      onPointerDown={startRemarksResize}
                      onPointerMove={continueRemarksResize}
                      onPointerUp={finishRemarksResize}
                      onPointerCancel={finishRemarksResize}
                      onLostPointerCapture={finishRemarksResize}
                      onKeyDown={handleRemarksResizeKeyDown}
                      className="group absolute inset-y-0 right-0 z-20 flex w-3 cursor-col-resize touch-none items-center justify-center hover:bg-blue-100/70 active:bg-blue-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors"
                    >
                      <span className="h-4 w-0.5 rounded-full bg-slate-400 opacity-0 group-hover:opacity-100 group-focus:opacity-100 group-active:opacity-100 transition-opacity" />
                    </span>
                  </th>
                  {canShowRowActions && (
                    <th rowSpan={2} className="py-1.5 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 select-none">
                      Actions
                    </th>
                  )}
                </tr>

                <tr className="bg-[#ECEFF1] text-slate-800 font-bold text-[14px] select-none text-center">
                  <th className="py-1 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 w-[110px] min-w-[100px]">
                    Unit
                  </th>
                  <th
                    ref={respDeptFilterRef}
                    className="relative py-1 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 w-[145px] min-w-[135px] select-none"
                  >
                    <div className="flex items-center justify-center gap-1 font-bold text-slate-800">
                      <span>Dept</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsRespDeptFilterOpen((prev) => !prev);
                        }}
                        title={respDeptFilters.length > 0 ? `Filtered by: ${respDeptFilters.join(', ')}` : 'Filter by Department'}
                        className={`ml-0.5 p-0.5 rounded transition-colors cursor-pointer flex items-center justify-center ${respDeptFilters.length > 0
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-500 hover:text-blue-600 hover:bg-slate-200/70'
                          }`}
                      >
                        <Filter className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                      {respDeptFilters.length > 0 && (
                        <span className="inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold text-white bg-blue-600 rounded-full">
                          {respDeptFilters.length}
                        </span>
                      )}
                    </div>

                    {/* Responsible Person Department Multi-select Filter Popover */}
                    {isRespDeptFilterOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-1/2 -translate-x-1/2 top-full mt-1 z-50 w-56 bg-white rounded-xl shadow-xl border border-slate-200 p-2.5 text-left text-xs font-normal"
                        style={{ minWidth: '220px' }}
                      >
                        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100">
                          <span className="font-bold text-slate-800 text-[12px] flex items-center gap-1">
                            <Filter className="w-3 h-3 text-blue-600" /> Filter Department
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsRespDeptFilterOpen(false)}
                            className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Department search */}
                        <div className="relative mb-2">
                          <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={deptFilterSearch}
                            onChange={(e) => setDeptFilterSearch(e.target.value)}
                            placeholder="Search department..."
                            className="w-full bg-slate-50 border border-slate-200 rounded-md pl-6 pr-2 py-1 text-[11px] text-slate-700 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
                          />
                        </div>

                        {/* Department Checkboxes List */}
                        <div className="space-y-1 py-1 max-h-48 overflow-y-auto pr-0.5">
                          {filteredDeptOptions.map((dept) => {
                            const isChecked = respDeptFilters.includes(dept);
                            return (
                              <label
                                key={dept}
                                className={`flex items-center gap-2 px-1.5 py-1 rounded-md cursor-pointer select-none transition-colors ${isChecked ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                                  }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setRespDeptFilters((prev) =>
                                      prev.includes(dept) ? prev.filter((d) => d !== dept) : [...prev, dept]
                                    );
                                  }}
                                  className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                />
                                <span className="text-[12px] truncate">{dept}</span>
                              </label>
                            );
                          })}
                          {filteredDeptOptions.length === 0 && (
                            <div className="py-2 text-center text-slate-400 text-[11px]">No departments found</div>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-100 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setRespDeptFilters([...allDepartmentOptions])}
                            className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() => setRespDeptFilters([])}
                            className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}
                  </th>
                  <th className="py-1 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 w-[160px] min-w-[150px]">
                    <div className="flex items-center justify-center gap-1">
                      <span>Staff Name</span> <span className="text-red-500 font-bold">*</span>
                      {renderColFilterButton('staffName', 'Staff Name')}
                    </div>
                  </th>
                  <th className="py-1 px-1 text-center border-r border-b-2 border-[#475569] bg-[#ECEFF1] text-[14px] font-bold text-slate-800 w-[120px] min-w-[110px]">
                    CFT
                  </th>
                </tr>
              </thead>

              {/* Table Rows with thin bordered cells matching reference style */}
              <tbody
                className="bg-white"
                onFocusCapture={(e) => {
                  const rowEl = e.target?.closest?.('tr[data-row-number]');
                  if (rowEl) {
                    markRowEditingActive(rowEl.getAttribute('data-row-number'));
                  }
                }}
                onInputCapture={(e) => {
                  const rowEl = e.target?.closest?.('tr[data-row-number]');
                  if (rowEl) {
                    markRowEditingActive(rowEl.getAttribute('data-row-number'));
                  }
                }}
                onChangeCapture={(e) => {
                  const rowEl = e.target?.closest?.('tr[data-row-number]');
                  if (rowEl) {
                    markRowEditingActive(rowEl.getAttribute('data-row-number'));
                  }
                }}
                onBlurCapture={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    scheduleIdleLockRelease();
                  }
                }}
              >
                {(() => {
                  renderRowFnRef.current = ({
                    row,
                    idx,
                    sNo,
                    canEditEntireRow,
                    unitSelected,
                    responsibleUnitSelected,
                    canEditActionCols,
                    canConfirmThisRow,
                    canEditRemarks,
                    _isCrossSheet,
                    _sourceSectionLabel,
                    _sourceSheetTitle,
                  }) => {
                    return (
                      <tr
                        key={idx}
                        data-row-number={idx + 1}
                        style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 68px' }}
                        className="group/row transition-colors"
                      >
                        {/* 1. Date (Stacked: Format on top, Calendar icon below) */}
                        <td style={{ width: `${dateColWidth}px`, minWidth: `${dateColWidth}px` }} className="p-1 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] transition-[width] duration-150">
                          <div className="w-full flex items-center justify-center">
                            <CompactDateCell
                              value={row.date}
                              readOnly={!canEditEntireRow}
                              onChange={(val) => handleCellChange(idx, 'date', val)}
                            />
                          </div>
                        </td>

                        {/* 2. Shift (Single letter A/B/C/G, centered in cell) */}
                        <td className="p-1 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[68px] min-w-[64px] focus-within:bg-blue-50/30">
                          <div className="relative w-full flex items-center justify-center">
                            <select
                              disabled={!canEditEntireRow}
                              value={row.shift === 'General' ? 'G' : (row.shift || '')}
                              onChange={(e) => handleCellChange(idx, 'shift', e.target.value)}
                              className={`w-full bg-transparent border-0 outline-none px-1 py-1 text-[14px] text-slate-800 font-semibold text-center focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-600 ${!canEditEntireRow ? 'cursor-default appearance-none' : 'cursor-pointer'} transition-colors appearance-none`}
                            >
                              <option value="">-</option>
                              <option value="A">A</option>
                              <option value="B">B</option>
                              <option value="C">C</option>
                              <option value="G">G</option>
                            </select>
                            {canEditEntireRow && (
                              <ChevronDown className="w-2.5 h-2.5 text-slate-400 absolute right-0.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            )}
                          </div>
                        </td>

                        {/* 3. S.No (Clean uneditable number, centered) */}
                        <td className="p-1 align-middle text-center border-r border-b border-[#64748B] font-semibold text-slate-600 bg-[#FAFAFA] group-hover/row:bg-[#F1F5F9] select-none w-[34px] min-w-[30px] text-[14px]">
                          <div className="flex flex-col items-center justify-center gap-0.5">
                            <span>{sNo}</span>
                            {_isCrossSheet && _sourceSectionLabel && (
                              <span
                                title={`From ${_sourceSheetTitle || _sourceSectionLabel} PDCA Sheet (read-only)`}
                                className="px-1 py-0.2 rounded bg-blue-100 text-blue-700 border border-blue-200 text-[9px] font-bold leading-tight whitespace-nowrap"
                              >
                                {_sourceSectionLabel}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 4. Status (Frozen - clearly visible, vivid & darker colors without browser fade) */}
                        <td className="p-1 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[124px] min-w-[118px]">
                          {(() => {
                            const hasDate = Boolean(row.date?.trim());
                            const norm = normalizePDCAStatus(row.status);
                            const rowStatus = hasDate
                              ? (norm || 'Not-Started')
                              : (norm && norm !== 'Not-Started' ? norm : '');
                            return (
                              <div className="w-full flex items-center justify-center">
                                <div
                                  tabIndex={-1}
                                  aria-label={`Status for row ${sNo}`}
                                  className={`w-full min-w-full rounded-md border px-2 py-1 text-[13px] font-bold outline-none whitespace-nowrap select-none flex items-center justify-between cursor-default shadow-xs ${rowStatus === 'Done' ? 'bg-[#dcfce7] text-[#14532d] border-[#86efac]' :
                                    rowStatus === 'In- Progress' ? 'bg-[#fef3c7] text-[#78350f] border-[#fcd34d]' :
                                      rowStatus === 'Delay' ? 'bg-[#fee2e2] text-[#991b1b] border-[#fca5a5]' :
                                        rowStatus === 'Not-Started' ? 'bg-[#dbeafe] text-[#1e40af] border-[#93c5fd]' :
                                          'bg-slate-50 text-slate-500 border-slate-200'
                                    }`}
                                  style={{
                                    color: rowStatus === 'Done' ? '#14532d' :
                                      rowStatus === 'In- Progress' ? '#78350f' :
                                        rowStatus === 'Delay' ? '#991b1b' :
                                          rowStatus === 'Not-Started' ? '#1e40af' : '#64748b',
                                    backgroundColor: rowStatus === 'Done' ? '#dcfce7' :
                                      rowStatus === 'In- Progress' ? '#fef3c7' :
                                        rowStatus === 'Delay' ? '#fee2e2' :
                                          rowStatus === 'Not-Started' ? '#dbeafe' : '#f8fafc',
                                    borderColor: rowStatus === 'Done' ? '#86efac' :
                                      rowStatus === 'In- Progress' ? '#fcd34d' :
                                        rowStatus === 'Delay' ? '#fca5a5' :
                                          rowStatus === 'Not-Started' ? '#93c5fd' : '#cbd5e1'
                                  }}
                                >
                                  <span className="flex-1 text-center font-bold tracking-wide">
                                    {rowStatus || 'Select'}
                                  </span>
                                  <ChevronDown className="w-3.5 h-3.5 opacity-70 flex-shrink-0" />
                                </div>
                              </div>
                            );
                          })()}
                        </td>

                        {/* 5. Unit (Section P) - Immediately before Department */}
                        <td className="p-0.5 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[115px] min-w-[100px] focus-within:bg-blue-50/30">
                          {usesCheckboxMultiSelects ? <CheckboxMultiSelect
                            disabled={!canEditEntireRow}
                            value={row.units || (row.unit ? [row.unit] : [])}
                            options={PDCA_UNITS.map(unit => ({ value: unit, label: unit }))}
                            placeholder="Unit..."
                            onChange={values => setRows(prev => prev.map((item, rowIndex) => rowIndex === idx ? { ...item, units: values, unit: values[0] || '' } : item))}
                          /> : <div className="relative w-full flex items-center justify-center">
                            <select disabled={!canEditEntireRow} value={row.unit || ''} onChange={event => handleCellChange(idx, 'unit', event.target.value)} className={`w-full bg-transparent border-0 outline-none pl-1 pr-3 py-1 text-[14px] text-slate-800 text-center font-medium focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-600 ${!canEditEntireRow ? 'cursor-default' : 'cursor-pointer'} appearance-none truncate`} title={row.unit || 'Select Unit'}>
                              <option value="">Unit...</option><option value="Bawal">Bawal</option><option value="Gujrat">Gujrat</option>
                            </select>
                            {canEditEntireRow && <ChevronDown className="w-2.5 h-2.5 text-slate-400 absolute right-0.5 top-1/2 -translate-y-1/2 pointer-events-none" />}
                          </div>}
                        </td>

                        {/* 6. Department */}
                        <td style={{ width: `${departmentColWidth}px`, minWidth: `${departmentColWidth}px` }} className="p-0.5 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] transition-[width] duration-150">
                          {usesCheckboxMultiSelects ? <CheckboxMultiSelect
                            disabled={!canEditEntireRow || !unitSelected}
                            value={row.departments || (row.department ? [row.department] : [])}
                            options={getDepartmentsForUnit(row.unit).map(department => ({ value: department, label: department }))}
                            placeholder="Dept..."
                            onChange={values => setRows(prev => prev.map((item, rowIndex) => {
                              if (rowIndex !== idx) return item;
                              const prevDepts = item.departments || (item.department ? [item.department] : []);
                              const deptsChanged = prevDepts.join(',') !== values.join(',');

                              // Rule: If Department changes, reset Section and Line/Area
                              if (deptsChanged) {
                                return {
                                  ...item,
                                  departments: values,
                                  department: values[0] || '',
                                  sections: [],
                                  section: '',
                                  sectionId: null,
                                  sectionCode: '',
                                  lineAreas: [],
                                  lineArea: '',
                                  lineAreaId: null,
                                  lineAreaCode: '',
                                  lineAreaSectionId: null
                                };
                              }
                              return { ...item, departments: values, department: values[0] || '' };
                            }))}
                          /> : <div className="flex flex-col h-full justify-between">
                            <div className="flex flex-col divide-y divide-[#CBD5E1]">
                              {((row.departments?.length ? row.departments : (row.department ? [row.department] : ['']))).map((department, deptIndex, all) => <div key={deptIndex} className="relative min-h-[30px] p-0.5">
                                <select disabled={!canEditEntireRow || !unitSelected} value={department || ''} onChange={event => handleUpdateDepartment(idx, deptIndex, event.target.value)} className="w-full bg-transparent px-1 py-1 text-center text-[14px]">
                                  <option value="">Dept...</option>{getDepartmentsForUnit(row.unit).map(value => <option key={value} value={value}>{value}</option>)}
                                </select>
                                {all.length > 1 && canEditEntireRow && <button type="button" onClick={() => handleRemoveDepartment(idx, deptIndex)} className="absolute right-0 top-1 text-slate-400 hover:text-rose-600" title="Remove Department"><X className="h-2.5 w-2.5" /></button>}
                              </div>)}
                            </div>
                            {canEditEntireRow && <button type="button" disabled={!unitSelected} onClick={() => handleAddDepartment(idx)} className="border-t border-slate-100 bg-slate-50/50 px-1 py-0.5 text-[9px] text-blue-600 disabled:opacity-40"><Plus className="inline h-2.5 w-2.5" /> Add</button>}
                          </div>}
                        </td>

                        {/* 7. Section */}
                        <td style={{ width: `${sectionColWidth}px`, minWidth: `${sectionColWidth}px` }} className="p-0.5 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] transition-[width] duration-150">
                          {usesCheckboxMultiSelects ? <CheckboxMultiSelect
                            disabled={!canEditEntireRow || !(row.departments?.length || row.department)}
                            value={row.sections?.length ? row.sections.map(section => section.sectionId ?? section.section) : (row.sectionId || row.section ? [row.sectionId || row.section] : [])}
                            options={getSectionsForDepartment(row.departments || row.department, dbSections).map(section => ({ value: section.id, label: section.name }))}
                            placeholder="Section..."
                            onChange={values => setRows(prev => prev.map((item, rowIndex) => {
                              if (rowIndex !== idx) return item;
                              const prevSecVals = (item.sections?.length ? item.sections.map(s => s.sectionId ?? s.section) : (item.sectionId || item.section ? [item.sectionId || item.section] : [])).map(String);
                              const newSecVals = values.map(String);
                              const secChanged = prevSecVals.join(',') !== newSecVals.join(',');

                              const sections = values.map(value => {
                                const match = (dbSections.length ? dbSections : VERIFIED_SECTIONS_WITH_LINES).find(section => String(section.id) === String(value) || section.name === value);
                                const existing = item.sections?.find(section => String(section.sectionId) === String(value) || section.section === value);
                                return match ? { section: match.name, sectionId: match.id, sectionCode: match.uniCode || '' } : existing;
                              }).filter(Boolean);
                              const first = sections[0] || {};

                              // Rule: If Section changes, reset Line/Area
                              const lineAreas = secChanged ? [] : (item.lineAreas || []);
                              const firstLine = lineAreas[0] || {};

                              return {
                                ...item,
                                sections,
                                section: first.section || '',
                                sectionId: first.sectionId ?? null,
                                sectionCode: first.sectionCode || '',
                                lineAreas,
                                lineArea: firstLine.lineArea || '',
                                lineAreaId: firstLine.lineAreaId ?? null,
                                lineAreaCode: firstLine.lineAreaCode || '',
                                lineAreaSectionId: firstLine.sectionId ?? (first.sectionId ?? null)
                              };
                            }))}
                          /> : <div className="flex flex-col h-full justify-between">
                            {((row.sections?.length ? row.sections : (row.section ? [{ section: row.section, sectionId: row.sectionId, sectionCode: row.sectionCode }] : [{ section: '', sectionId: null, sectionCode: '' }]))).map((section, sectionIndex, all) => <div key={sectionIndex} className="relative min-h-[30px] p-0.5">
                              <SearchableSectionSelect disabled={!canEditEntireRow} value={section.section} sectionId={section.sectionId} sectionCode={section.sectionCode} department={row.departments?.[sectionIndex] || row.departments?.[0] || row.department} onChange={(name, meta) => handleUpdateSection(idx, sectionIndex, name, meta)} placeholder="Section..." />
                              {all.length > 1 && canEditEntireRow && <button type="button" onClick={() => handleRemoveSection(idx, sectionIndex)} className="absolute right-0 top-1 text-slate-400 hover:text-rose-600" title="Remove Section"><X className="h-2.5 w-2.5" /></button>}
                            </div>)}
                            {canEditEntireRow && <button type="button" onClick={() => handleAddSection(idx)} className="border-t border-slate-100 bg-slate-50/50 px-1 py-0.5 text-[9px] text-blue-600"><Plus className="inline h-2.5 w-2.5" /> Add</button>}
                          </div>}
                        </td>

                        {/* 8. Line/Area */}
                        <td style={{ width: `${lineAreaColWidth}px`, minWidth: `${lineAreaColWidth}px` }} className="p-0.5 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] transition-[width] duration-150">
                          {usesCheckboxMultiSelects ? <CheckboxMultiSelect
                            disabled={!canEditEntireRow || !(row.sections?.length || row.section || row.sectionId)}
                            value={row.lineAreas?.length ? row.lineAreas.map(line => line.lineArea) : (row.lineArea ? [row.lineArea] : [])}
                            options={(() => {
                              const activeSecs = (row.sections?.length ? row.sections : (row.section || row.sectionId ? [{ section: row.section, sectionId: row.sectionId }] : []));
                              if (!activeSecs.length) return [];
                              const lines = activeSecs.flatMap(s => getLineAreasForSection(s.sectionId ?? s.section, dbSections));
                              const seen = new Set();
                              const res = [];
                              for (const l of lines) {
                                const name = l.name || l;
                                if (name && !seen.has(name)) {
                                  seen.add(name);
                                  res.push({ value: name, label: name });
                                }
                              }
                              return res;
                            })()}
                            placeholder="Line/Area..."
                            onChange={values => setRows(prev => prev.map((item, rowIndex) => {
                              if (rowIndex !== idx) return item;
                              const activeSecs = (item.sections?.length ? item.sections : [{ section: item.section, sectionId: item.sectionId }]).filter(s => s.section || s.sectionId);
                              const lineAreas = values.map(lineArea => {
                                const existing = item.lineAreas?.find(l => l.lineArea === lineArea);
                                let matchedLine = null;
                                let ownerSec = null;
                                for (const sec of activeSecs) {
                                  const sLines = getLineAreasForSection(sec.sectionId ?? sec.section, dbSections);
                                  const found = sLines.find(l => (l.name || l) === lineArea);
                                  if (found) {
                                    matchedLine = found;
                                    ownerSec = sec;
                                    break;
                                  }
                                }
                                return existing || {
                                  lineArea,
                                  lineAreaId: matchedLine?.id ?? null,
                                  lineAreaCode: matchedLine?.uniCode || '',
                                  sectionId: ownerSec?.sectionId ?? item.sectionId ?? null
                                };
                              });
                              const first = lineAreas[0] || {};
                              return {
                                ...item,
                                lineAreas,
                                lineArea: first.lineArea || '',
                                lineAreaId: first.lineAreaId ?? null,
                                lineAreaCode: first.lineAreaCode || '',
                                lineAreaSectionId: first.sectionId ?? null
                              };
                            }))}
                          /> : <div className="flex flex-col h-full justify-between">
                            {((row.lineAreas?.length ? row.lineAreas : (row.lineArea ? [{ lineArea: row.lineArea, lineAreaId: row.lineAreaId, lineAreaCode: row.lineAreaCode, sectionId: row.lineAreaSectionId }] : [{ lineArea: '', lineAreaId: null, lineAreaCode: '', sectionId: null }]))).map((line, lineIndex, all) => <div key={lineIndex} className="relative min-h-[30px] p-0.5">
                              <SearchableLineAreaSelect
                                disabled={!canEditEntireRow || !(row.sections?.[lineIndex]?.sectionId ?? row.sections?.[lineIndex]?.section ?? row.sectionId ?? row.section)}
                                value={line.lineArea}
                                sectionId={line.sectionId ?? row.sections?.[lineIndex]?.sectionId ?? row.sectionId}
                                section={row.sections?.[lineIndex]?.section ?? row.section}
                                department={row.departments?.[lineIndex] || row.departments?.[0] || row.department}
                                lineId={line.lineAreaId}
                                onChange={(value, meta) => handleUpdateLineArea(idx, lineIndex, value, meta)}
                              />
                              {all.length > 1 && canEditEntireRow && <button type="button" onClick={() => handleRemoveLineArea(idx, lineIndex)} className="absolute right-0 top-1 text-slate-400 hover:text-rose-600" title="Remove Line/Area"><X className="h-2.5 w-2.5" /></button>}
                            </div>)}
                            {canEditEntireRow && <button type="button" onClick={() => handleAddLineArea(idx)} className="border-t border-slate-100 bg-slate-50/50 px-1 py-0.5 text-[9px] text-blue-600"><Plus className="inline h-2.5 w-2.5" /> Add</button>}
                          </div>}
                        </td>

                        {/* 6. Observation (Auto-expanding, resizable width, wrapped multiline text) */}
                        <td
                          style={{
                            width: `${observationWidth}px`,
                            minWidth: `${observationWidth}px`,
                            maxWidth: `${observationWidth}px`
                          }}
                          className="p-1 align-top border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] focus-within:bg-blue-50/30 text-left overflow-hidden"
                        >
                          <AutoResizeTextarea
                            inputRef={(el) => registerRef(idx, 'observation', el)}
                            value={row.observation}
                            colWidth={observationWidth}
                            readOnly={!canEditEntireRow}
                            onChange={(e) => handleCellChange(idx, 'observation', e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, idx, 'observation')}
                            placeholder="Observation details..."
                            className="w-full bg-transparent border-0 outline-none p-1.5 text-[14px] text-slate-800 text-left leading-relaxed focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-600 transition-colors block placeholder:text-slate-400 whitespace-pre-wrap break-words"
                          />
                        </td>

                        {/* 7. Image (Before) - Auto-adjusts width/height, shows image in whole cell, hover reveals View and count */}
                        {(() => {
                          const isDoc = row.fileTypeBefore && ['pdf', 'excel', 'ppt', 'document', 'video'].includes(row.fileTypeBefore);
                          const beforeImages = Array.isArray(row.imagesBefore)
                            ? row.imagesBefore
                            : (row.imageBefore && (!row.fileTypeBefore || row.fileTypeBefore === 'image')
                              ? [{ id: 'legacy-before-0', url: row.imageBefore, name: row.imageBeforeName || 'Before Image', type: 'image' }]
                              : []);
                          const hasImages = !isDoc && beforeImages.length > 0;

                          return (
                            <td
                              style={{
                                width: `${imageBeforeColWidth}px`,
                                minWidth: `${imageBeforeColWidth}px`
                              }}
                              className={`align-middle border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] text-center transition-all ${hasImages ? 'p-0 overflow-hidden' : 'p-1'
                                }`}
                            >
                              {(() => {
                                if (isDoc && row.imageBefore) {
                                  return (
                                    <div className="flex items-center justify-center w-full py-1">
                                      <button
                                        type="button"
                                        onClick={() => setSelectedImageAction({
                                          rowIndex: idx,
                                          field: 'imageBefore',
                                          nameField: 'imageBeforeName',
                                          typeField: 'fileTypeBefore',
                                          title: 'Image (Before)',
                                          imageSrc: row.imageBefore,
                                          imageName: row.imageBeforeName || 'Document',
                                          fileType: row.fileTypeBefore
                                        })}
                                        className="group relative inline-flex flex-col items-center justify-center p-2 rounded-xl border border-slate-300 hover:border-blue-500 hover:ring-2 hover:ring-blue-100 transition-all cursor-pointer bg-slate-50/80 shadow-2xs overflow-hidden w-full"
                                        title={`Click to view, download, edit, or replace ${row.imageBeforeName || 'file'}`}
                                      >
                                        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-white shadow-2xs border border-slate-200 mb-1">
                                          {row.fileTypeBefore === 'pdf' ? (
                                            <FileText className="w-5 h-5 text-rose-600" />
                                          ) : row.fileTypeBefore === 'excel' ? (
                                            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                                          ) : row.fileTypeBefore === 'ppt' ? (
                                            <Presentation className="w-5 h-5 text-amber-600" />
                                          ) : row.fileTypeBefore === 'video' ? (
                                            <Video className="w-5 h-5 text-purple-600" />
                                          ) : (
                                            <File className="w-5 h-5 text-blue-600" />
                                          )}
                                        </div>
                                        <span className="text-[10px] font-semibold text-slate-700 truncate max-w-[120px] block">
                                          {row.imageBeforeName || row.fileTypeBefore?.toUpperCase()}
                                        </span>
                                        <span className="text-[9px] uppercase font-bold text-slate-400 mt-0.5">
                                          {row.fileTypeBefore}
                                        </span>
                                      </button>
                                    </div>
                                  );
                                }

                                if (hasImages) {
                                  const count = beforeImages.length;
                                  const countText = `${count} ${count === 1 ? 'Photo' : 'Photos'}`;

                                  return (
                                    <div className="relative w-full h-full min-h-[90px] flex items-center justify-center p-1.5 m-0 overflow-hidden group/imgcell">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEvidenceViewer(idx, 'imageBefore')}
                                        className="relative w-full h-full min-h-[85px] flex items-center justify-center p-0 m-0 border-0 rounded-md bg-transparent cursor-pointer overflow-hidden block"
                                        title={`View evidence: ${countText}`}
                                      >
                                        <img
                                          src={getMediaUrl(beforeImages[0].url)}
                                          alt={beforeImages[0].name || `Row ${sNo} Before`}
                                          loading="lazy"
                                          decoding="async"
                                          onLoad={(e) => handleImageLoad(beforeImages[0].url, e)}
                                          className="w-full h-full object-cover block m-0 p-0 rounded-md transition-transform duration-200 group-hover/imgcell:scale-105"
                                          style={{
                                            minHeight: '85px',
                                            maxHeight: '260px',
                                            aspectRatio: imageDimensions[beforeImages[0].url]
                                              ? `${imageDimensions[beforeImages[0].url].width} / ${imageDimensions[beforeImages[0].url].height}`
                                              : 'auto'
                                          }}
                                        />
                                        <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/imgcell:opacity-100 flex items-center justify-center transition-opacity duration-150 pointer-events-none rounded-md">
                                          <span className="flex items-center gap-1.5 bg-black/75 backdrop-blur-xs px-2.5 py-1 rounded-md text-[11px] font-semibold text-white shadow-md">
                                            <Eye className="w-3.5 h-3.5" />
                                            <span>View</span>
                                            <span className="text-white/60">•</span>
                                            <span>{countText}</span>
                                          </span>
                                        </div>
                                      </button>
                                    </div>
                                  );
                                }

                                if (!canEditEntireRow) {
                                  return (
                                    <div className="flex items-center justify-center w-full py-1 text-slate-300 text-xs select-none">
                                      -
                                    </div>
                                  );
                                }

                                // Compact default icon button when empty - opens 4-box upload selection modal
                                return (
                                  <div className="flex items-center justify-center w-full py-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenUploadModal(idx, 'imageBefore', 'imageBeforeName', 'fileTypeBefore', 'Image (Before)')}
                                      className="group flex items-center justify-center w-9 h-9 rounded-lg border border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/80 hover:bg-blue-50/50 transition-all cursor-pointer shadow-2xs hover:scale-105"
                                      title="Click to choose upload type"
                                    >
                                      <ImageIcon className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
                                    </button>
                                  </div>
                                );
                              })()}
                            </td>
                          );
                        })()}

                        {/* 8. Root Cause (Auto-expanding, resizable width, vertically and horizontally centered) */}
                        <td
                          style={{
                            width: `${rootCauseWidth}px`,
                            minWidth: `${rootCauseWidth}px`,
                            maxWidth: `${rootCauseWidth}px`
                          }}
                          className="p-1 align-middle border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] focus-within:bg-blue-50/30 text-left overflow-hidden"
                        >
                          <div className="w-full flex items-center justify-start">
                            <AutoResizeTextarea
                              inputRef={(el) => registerRef(idx, 'rootCause', el)}
                              value={row.rootCause}
                              colWidth={rootCauseWidth}
                              readOnly={!canEditActionCols}
                              onChange={(e) => handleCellChange(idx, 'rootCause', e.target.value)}
                              onKeyDown={(e) => handleKeyDown(e, idx, 'rootCause')}
                              placeholder="Root cause..."
                              className="w-full bg-transparent border-0 outline-none p-1.5 text-[14px] text-slate-800 text-left leading-snug whitespace-pre-wrap break-words [overflow-wrap:anywhere] focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-600 transition-colors block placeholder:text-slate-400 placeholder:text-left"
                            />
                          </div>
                        </td>

                        {/* 8b. Action taken (Auto-expanding, resizable width, vertically and horizontally centered) */}
                        <td
                          style={{
                            width: `${actionTakenWidth}px`,
                            minWidth: `${actionTakenWidth}px`,
                            maxWidth: `${actionTakenWidth}px`
                          }}
                          className="p-1 align-middle border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] focus-within:bg-blue-50/30 text-left overflow-hidden"
                        >
                          <div className="w-full flex items-center justify-start">
                            <AutoResizeTextarea
                              inputRef={(el) => registerRef(idx, 'actionTaken', el)}
                              value={row.actionTaken || ''}
                              colWidth={actionTakenWidth}
                              readOnly={!canEditActionCols}
                              onChange={(e) => handleCellChange(idx, 'actionTaken', e.target.value)}
                              onKeyDown={(e) => handleKeyDown(e, idx, 'actionTaken')}
                              placeholder={canEditActionCols ? "Corrective action..." : ""}
                              className="w-full bg-transparent border-0 outline-none p-1.5 text-[14px] text-slate-800 text-left leading-snug whitespace-pre-wrap break-words [overflow-wrap:anywhere] focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-600 transition-colors block placeholder:text-slate-400 placeholder:text-left"
                            />
                          </div>
                        </td>

                        {/* 9. Counter Measure (Auto-expanding, resizable width, vertically and horizontally centered) */}
                        <td
                          style={{
                            width: `${counterMeasureWidth}px`,
                            minWidth: `${counterMeasureWidth}px`,
                            maxWidth: `${counterMeasureWidth}px`
                          }}
                          className="p-1 align-middle border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] focus-within:bg-blue-50/30 text-left overflow-hidden"
                        >
                          <div className="w-full flex items-center justify-start">
                            <AutoResizeTextarea
                              inputRef={(el) => registerRef(idx, 'counterMeasure', el)}
                              value={row.counterMeasure}
                              colWidth={counterMeasureWidth}
                              readOnly={!canEditActionCols}
                              onChange={(e) => handleCellChange(idx, 'counterMeasure', e.target.value)}
                              onKeyDown={(e) => handleKeyDown(e, idx, 'counterMeasure')}
                              placeholder="Counter measure..."
                              className="w-full bg-transparent border-0 outline-none p-1.5 text-[14px] text-slate-800 text-left leading-snug whitespace-pre-wrap break-words [overflow-wrap:anywhere] focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-600 transition-colors block placeholder:text-slate-400 placeholder:text-left"
                            />
                          </div>
                        </td>

                        {/* 10. Image After - Auto-adjusts width/height, shows image in whole cell, hover reveals View and count, plus optional extra attachments */}
                        {(() => {
                          const isDoc = row.fileTypeAfter && ['pdf', 'excel', 'ppt', 'document', 'video'].includes(row.fileTypeAfter);
                          const afterImages = Array.isArray(row.imagesAfter) && row.imagesAfter.length > 0
                            ? row.imagesAfter
                            : (row.imageAfter && (!row.fileTypeAfter || row.fileTypeAfter === 'image')
                              ? [{ id: 'legacy-after-0', url: row.imageAfter, name: row.imageAfterName || 'After Image', type: 'image' }]
                              : []);
                          const afterDocs = Array.isArray(row.attachmentsAfter) && row.attachmentsAfter.length > 0
                            ? row.attachmentsAfter
                            : (isDoc && row.imageAfter
                              ? [{ id: 'legacy-doc-after-0', url: row.imageAfter, name: row.imageAfterName || 'Document', type: row.fileTypeAfter }]
                              : []);
                          const hasImages = afterImages.length > 0;
                          const hasDocs = afterDocs.length > 0;
                          const hasAnyAttachment = hasImages || hasDocs;

                          return (
                            <td
                              style={{
                                width: `${imageAfterColWidth}px`,
                                minWidth: `${imageAfterColWidth}px`
                              }}
                              className={`align-middle border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] text-center transition-all ${hasImages && !hasDocs ? 'p-0 overflow-hidden' : 'p-1'
                                }`}
                            >
                              {(() => {
                                if (hasAnyAttachment) {
                                  const count = afterImages.length;
                                  const countText = `${count} ${count === 1 ? 'Photo' : 'Photos'}`;

                                  return (
                                    <div className="flex flex-col items-center justify-center w-full gap-1">
                                      {hasImages && (
                                        <div className="relative w-full h-full min-h-[85px] flex items-center justify-center p-1 m-0 overflow-hidden group/imgcell">
                                          <button
                                            type="button"
                                            onClick={() => handleOpenEvidenceViewer(idx, 'imageAfter')}
                                            className="relative w-full h-full min-h-[80px] flex items-center justify-center p-0 m-0 border-0 rounded-md bg-transparent cursor-pointer overflow-hidden block"
                                            title={`View evidence: ${countText}`}
                                          >
                                            <img
                                              src={getMediaUrl(afterImages[0].url)}
                                              alt={afterImages[0].name || `Row ${sNo} After`}
                                              loading="lazy"
                                              decoding="async"
                                              onLoad={(e) => handleImageLoad(afterImages[0].url, e)}
                                              className="w-full h-full object-cover block m-0 p-0 rounded-md transition-transform duration-200 group-hover/imgcell:scale-105"
                                              style={{
                                                minHeight: '80px',
                                                maxHeight: '240px',
                                                aspectRatio: imageDimensions[afterImages[0].url]
                                                  ? `${imageDimensions[afterImages[0].url].width} / ${imageDimensions[afterImages[0].url].height}`
                                                  : 'auto'
                                              }}
                                            />
                                            <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/imgcell:opacity-100 flex items-center justify-center transition-opacity duration-150 pointer-events-none rounded-md">
                                              <span className="flex items-center gap-1.5 bg-black/75 backdrop-blur-xs px-2.5 py-1 rounded-md text-[11px] font-semibold text-white shadow-md">
                                                <Eye className="w-3.5 h-3.5" />
                                                <span>View</span>
                                                <span className="text-white/60">•</span>
                                                <span>{countText}</span>
                                              </span>
                                            </div>
                                          </button>
                                        </div>
                                      )}

                                      {hasDocs && (
                                        <div className="flex flex-col items-center justify-center w-full gap-1">
                                          {afterDocs.map((doc, docIdx) => (
                                            <button
                                              key={doc.id || `doc-${docIdx}`}
                                              type="button"
                                              onClick={() => setSelectedImageAction({
                                                rowIndex: idx,
                                                field: 'imageAfter',
                                                nameField: 'imageAfterName',
                                                typeField: 'fileTypeAfter',
                                                title: 'Image (After)',
                                                imageSrc: doc.url,
                                                imageName: doc.name || 'Document',
                                                fileType: doc.type,
                                                attachmentId: doc.id
                                              })}
                                              className="group relative inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-slate-300 hover:border-blue-500 hover:ring-2 hover:ring-blue-100 transition-all cursor-pointer bg-slate-50/80 shadow-2xs overflow-hidden w-full"
                                              title={`Click to view, download, or delete ${doc.name || 'file'}`}
                                            >
                                              <span className="flex items-center justify-center w-6 h-6 rounded bg-white shadow-2xs border border-slate-200 flex-shrink-0">
                                                {doc.type === 'pdf' ? (
                                                  <FileText className="w-3.5 h-3.5 text-rose-600" />
                                                ) : doc.type === 'excel' ? (
                                                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                                                ) : doc.type === 'ppt' ? (
                                                  <Presentation className="w-3.5 h-3.5 text-amber-600" />
                                                ) : doc.type === 'video' ? (
                                                  <Video className="w-3.5 h-3.5 text-purple-600" />
                                                ) : (
                                                  <File className="w-3.5 h-3.5 text-blue-600" />
                                                )}
                                              </span>
                                              <span className="text-[10px] font-semibold text-slate-700 truncate flex-1 text-left">
                                                {doc.name || doc.type?.toUpperCase()}
                                              </span>
                                            </button>
                                          ))}
                                        </div>
                                      )}

                                      {canEditActionCols && (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenUploadModal(idx, 'imageAfter', 'imageAfterName', 'fileTypeAfter', 'Image (After)')}
                                          className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded border border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/80 hover:bg-blue-50/60 text-[10px] font-semibold text-slate-500 hover:text-blue-600 transition-colors cursor-pointer w-full"
                                          title="Upload additional attachment (optional)"
                                        >
                                          <Plus className="w-3 h-3" />
                                          <span>Add</span>
                                        </button>
                                      )}
                                    </div>
                                  );
                                }

                                if (!canEditActionCols) {
                                  return (
                                    <div className="flex items-center justify-center w-full py-1 text-slate-300 text-xs select-none">
                                      -
                                    </div>
                                  );
                                }

                                // Compact default icon button when empty - opens 4-box upload selection modal
                                return (
                                  <div className="flex items-center justify-center w-full py-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenUploadModal(idx, 'imageAfter', 'imageAfterName', 'fileTypeAfter', 'Image (After)')}
                                      className="group flex items-center justify-center w-9 h-9 rounded-lg border border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/80 hover:bg-blue-50/50 transition-all cursor-pointer shadow-2xs hover:scale-105"
                                      title="Click to choose upload type"
                                    >
                                      <ImageIcon className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
                                    </button>
                                  </div>
                                );
                              })()}
                            </td>
                          );
                        })()}

                        {/* Std. Duration in min - Automatically formats with 'min' suffix */}
                        <td className="p-1 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[80px] min-w-[75px] focus-within:bg-blue-50/30">
                          <div className="w-full flex items-center justify-center">
                            <DurationMinCell
                              value={row.stdDurationMin}
                              readOnly={!canEditActionCols}
                              hasResponseDate={Boolean(row.responseDate?.trim())}
                              onDisabledClick={() => {
                                showToast(`Row ${idx + 1}: Select Response Date first before entering Std. Duration.`);
                              }}
                              cellRef={(element) => {
                                if (element) durationCellRefs.current[idx] = element;
                                else delete durationCellRefs.current[idx];
                              }}
                              requiredActionAllowed={Boolean(row.responseDate?.trim() && !hasValidStdDuration(row.stdDurationMin ?? row.stdDuration))}
                              onChange={(val) => handleCellChange(idx, 'stdDurationMin', val)}
                            />
                          </div>
                        </td>

                        {/* Response Date (Stacked: Format on top, Calendar icon below, centered) */}
                        <td className="p-1 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[82px] min-w-[78px]">
                          <div className="w-full flex items-center justify-center">
                            <CompactDateCell
                              value={row.responseDate}
                              readOnly={!canEditActionCols}
                              smallText
                              onChange={(val) => handleResponseDateChange(idx, val)}
                            />
                          </div>
                        </td>

                        {/* No. of time Revised - Stacked past and current response dates */}
                        <td
                          style={{ width: `${revisedColWidth}px`, minWidth: `${revisedColWidth}px`, maxWidth: `${revisedColWidth}px` }}
                          className="p-1 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC]"
                        >
                          {Array.isArray(row.revisedDates) && row.revisedDates.length > 0 ? (
                            <div className="flex flex-col h-full divide-y divide-[#CBD5E1] justify-center">
                              {row.revisedDates.map((rItem, rIdx) => {
                                const revDate = typeof rItem === 'object' && rItem !== null ? rItem.date : rItem;
                                const revReason = typeof rItem === 'object' && rItem !== null ? (rItem.reason || '') : '';
                                return (
                                  <div
                                    key={rIdx}
                                    className="group/rev w-full min-w-0 py-1.5 px-1.5 flex flex-col items-center justify-center text-center gap-1.5 hover:bg-slate-50 transition-colors"
                                  >
                                    <div className="w-full flex items-center justify-between gap-1">
                                      <span className="flex-1 text-[14px] font-semibold text-slate-800 whitespace-nowrap text-center">
                                        {rIdx + 1}) {formatDisplayDate(revDate)}
                                      </span>
                                      {(isAdmin || isCreatorOrAdmin) && (
                                        <button
                                          type="button"
                                          ref={(element) => {
                                            const key = `${idx}:${rIdx}`;
                                            if (element) revisionDeleteRefs.current[key] = element;
                                            else delete revisionDeleteRefs.current[key];
                                          }}
                                          data-required-action-allowed="true"
                                          onPointerDown={(e) => {
                                            e.stopPropagation();
                                          }}
                                          onMouseDown={(e) => {
                                            e.stopPropagation();
                                          }}
                                          onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            handleDeleteRevisedDate(idx, rIdx);
                                          }}
                                          title={`Delete Revision ${rIdx + 1} (${formatDisplayDate(revDate)})`}
                                          className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-0.5 rounded transition-colors cursor-pointer shrink-0 opacity-80 hover:opacity-100 group-hover/rev:opacity-100"
                                        >
                                          <X className="w-3.5 h-3.5 stroke-[2.5]" />
                                        </button>
                                      )}
                                    </div>
                                    <AutoWidthInput
                                      value={revReason}
                                      readOnly={!canEditActionCols}
                                      inputRef={(element) => {
                                        const key = `${idx}:${rIdx}`;
                                        if (element) revisionReasonRefs.current[key] = element;
                                        else delete revisionReasonRefs.current[key];
                                      }}
                                      required
                                      dataRequiredActionAllowed={!revReason.trim()}
                                      onChange={(e) => handleRevisionReasonChange(idx, rIdx, e.target.value)}
                                      placeholder="Why revised..."
                                      className="w-full min-w-0 max-w-full text-[14px] font-medium text-slate-800 bg-white border border-slate-300 focus:border-blue-500 rounded px-2 py-1 text-left shadow-2xs focus:outline-none"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="w-full py-1 flex items-center justify-center text-slate-300 text-xs select-none">
                              -
                            </div>
                          )}
                        </td>

                        {/* Responsible Person: When both units chosen, parent cell with single dividing line */}
                        {(() => {
                          const { units, deptsByUnit } = getResponsiblePersonStructure(row);
                          if (units.length > 1) {
                            return (
                              <td
                                colSpan={4}
                                className="p-0 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC]"
                              >
                                <div className="flex flex-col w-full h-full divide-y divide-[#CBD5E1]">
                                  {units.map((unitName) => {
                                    const unitDepts = deptsByUnit[unitName] || [];
                                    const unitOptions = getDepartmentsForUnit(unitName).map((d) => ({ value: d, label: d }));
                                    const flexGrow = Math.max(1, unitDepts.length);
                                    const unitCft = (row.cftByUnit && row.cftByUnit[unitName]) ||
                                      (unitName === units[0] ? {
                                        cftTopic: row.cftTopic,
                                        cftTopicId: row.cftTopicId,
                                        cftSelectedType: row.cftSelectedType,
                                        cftSelectedName: row.cftSelectedName,
                                        cftSelectedCode: row.cftSelectedCode
                                      } : { cftTopic: '', cftTopicId: '', cftSelectedType: '', cftSelectedName: '', cftSelectedCode: '' });
                                    const hasTopic = Boolean(unitCft.cftTopic);

                                    return (
                                      <div
                                        key={unitName}
                                        style={{ flex: flexGrow }}
                                        className="flex w-full items-stretch divide-x divide-[#CBD5E1]"
                                      >
                                        {/* 1. Unit Child */}
                                        <div className="w-[110px] min-w-[100px] shrink-0 relative min-h-[30px] flex items-center justify-between px-2 py-1 bg-white hover:bg-slate-50 transition-colors">
                                          <span className="text-[14px] font-bold text-slate-800">{unitName}</span>
                                          {canEditEntireRow && (
                                            <CheckboxMultiSelect
                                              value={units}
                                              options={PDCA_UNITS.map((u) => ({ value: u, label: u }))}
                                              onChange={(newUnits) => handleResponsibleUnitsChange(idx, newUnits)}
                                              renderTrigger={({ open, setOpen, buttonRef }) => (
                                                <button
                                                  ref={buttonRef}
                                                  type="button"
                                                  onClick={() => setOpen(!open)}
                                                  className="text-slate-400 hover:text-blue-600 p-0.5 rounded cursor-pointer"
                                                  title={`Change units (currently: ${units.join(', ')})`}
                                                >
                                                  <ChevronDown className="w-2.5 h-2.5" />
                                                </button>
                                              )}
                                            />
                                          )}
                                        </div>

                                        {/* 2. Dept Child */}
                                        <div className="w-[145px] min-w-[135px] shrink-0 flex items-center justify-center">
                                          {unitDepts.length === 0 ? (
                                            <div className="w-full p-1 min-h-[30px] flex items-center justify-center">
                                              <CheckboxMultiSelect
                                                disabled={!canEditEntireRow}
                                                value={[]}
                                                options={unitOptions}
                                                placeholder="Dept..."
                                                onChange={(newDepts) => handleUnitDepartmentsChange(idx, unitName, newDepts)}
                                              />
                                            </div>
                                          ) : unitDepts.length === 1 ? (
                                            <div className="flex-1 w-full min-h-[30px] flex items-center justify-between px-2 py-1 gap-1 hover:bg-blue-50/40 transition-colors">
                                              <span className="text-[14px] font-semibold text-slate-800 whitespace-nowrap text-left" title={unitDepts[0]}>
                                                {unitDepts[0]}
                                              </span>
                                              {canEditEntireRow && (
                                                <CheckboxMultiSelect
                                                  value={unitDepts}
                                                  options={unitOptions}
                                                  onChange={(newDepts) => handleUnitDepartmentsChange(idx, unitName, newDepts)}
                                                  renderTrigger={({ open, setOpen, buttonRef }) => (
                                                    <button
                                                      ref={buttonRef}
                                                      type="button"
                                                      onClick={() => setOpen(!open)}
                                                      className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer ml-1 shrink-0"
                                                      title={`Edit ${unitName} departments`}
                                                    >
                                                      <ChevronDown className="w-2.5 h-2.5" />
                                                    </button>
                                                  )}
                                                />
                                              )}
                                            </div>
                                          ) : (
                                            <div className="flex flex-col h-full w-full divide-y divide-[#CBD5E1] justify-center">
                                              {unitDepts.map((deptName) => (
                                                <div
                                                  key={deptName}
                                                  className="flex-1 min-h-[30px] flex items-center justify-between px-2 py-1 gap-1 hover:bg-blue-50/40 transition-colors"
                                                >
                                                  <span className="text-[14px] font-semibold text-slate-800 whitespace-nowrap text-left" title={deptName}>
                                                    {deptName}
                                                  </span>
                                                  {canEditEntireRow && (
                                                    <CheckboxMultiSelect
                                                      value={unitDepts}
                                                      options={unitOptions}
                                                      onChange={(newDepts) => handleUnitDepartmentsChange(idx, unitName, newDepts)}
                                                      renderTrigger={({ open, setOpen, buttonRef }) => (
                                                        <button
                                                          ref={buttonRef}
                                                          type="button"
                                                          onClick={() => setOpen(!open)}
                                                          className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer ml-1 shrink-0"
                                                          title={`Edit ${unitName} departments`}
                                                        >
                                                          <ChevronDown className="w-2.5 h-2.5" />
                                                        </button>
                                                      )}
                                                    />
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>

                                        {/* 3. Staff Name Child */}
                                        <div className="w-[160px] min-w-[150px] shrink-0 flex items-center justify-center">
                                          {unitDepts.length === 0 ? (
                                            (() => {
                                              const assignedEmps = (row.staffEmployees || []).filter(
                                                (e) => e.unit === unitName || (!e.unit && units.length === 1)
                                              );
                                              const legacyDisplay = units.length === 1 && !assignedEmps.length ? (row.staffEmployee ? stripEmployeeId(row.staffEmployee) : '') : '';

                                              if (assignedEmps.length || legacyDisplay) {
                                                return (
                                                  <div className="relative flex-1 w-full min-h-[30px] px-1 py-1 flex flex-col gap-1 group/emp hover:bg-slate-50 transition-colors justify-center">
                                                    {(assignedEmps.length ? assignedEmps : [{ name: legacyDisplay, legacy: true }]).map((employee, employeeIndex) => (
                                                      <div key={`${employee.code || employee.name}-${employeeIndex}`} className="flex w-full items-center gap-1">
                                                        <button type="button" disabled={!canEditEntireRow} onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, '', e)} className={`min-w-0 flex-1 truncate text-left text-[14px] font-semibold text-slate-800 ${canEditEntireRow ? 'cursor-pointer hover:text-blue-600' : 'cursor-default'}`} title={`${unitName}: ${employee.name}`}>
                                                          {stripEmployeeId(employee.name || employee.label || '')}
                                                        </button>
                                                        {canEditEntireRow && <button type="button" onClick={() => employee.legacy ? handleSelectStaffForUnitDept(idx, unitName, '', null) : handleRemoveDepartmentEmployee(idx, unitName, '', employee)} className="shrink-0 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer" title="Remove employee"><X className="h-3 w-3 stroke-[2.5]" /></button>}
                                                      </div>
                                                    ))}
                                                    {canEditEntireRow && <button type="button" onClick={() => handleOpenAddStaffModal(idx, unitName, '')} className="flex items-center justify-center gap-1 rounded py-0.5 text-[13px] font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"><Plus className="h-3 w-3" /> Add Employee</button>}
                                                  </div>
                                                );
                                              }

                                              if (!canEditEntireRow) {
                                                return (
                                                  <div className="w-full py-1.5 flex items-center justify-center text-slate-300 text-[14px] select-none">
                                                    -
                                                  </div>
                                                );
                                              }

                                              return (
                                                <div className="flex-1 w-full min-h-[30px] flex items-center justify-center px-1">
                                                  <button
                                                    type="button"
                                                    onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, '', e)}
                                                    className="w-full py-1 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50/50 rounded group cursor-pointer"
                                                    title={`Select staff for ${unitName} (Department will auto-fetch)`}
                                                  >
                                                    <div className="flex items-center gap-1 text-[14px]">
                                                      <Search className="h-3.5 w-3.5" />
                                                      <span>Staff...</span>
                                                      <ChevronDown className="h-3 w-3" />
                                                    </div>
                                                  </button>
                                                </div>
                                              );
                                            })()
                                          ) : (
                                            <div className="flex flex-col h-full w-full divide-y divide-[#CBD5E1] justify-center">
                                              {unitDepts.map((deptName) => {
                                                const assignedEmps = (row.staffEmployees || []).filter(
                                                  (e) => e.department === deptName && (e.unit === unitName || (!e.unit && units.length === 1))
                                                );
                                                const legacyDisplay = units.length === 1 && unitDepts.length === 1 && !(row.staffEmployees || []).length ? row.staffEmployee : '';

                                                if (assignedEmps.length || legacyDisplay) {
                                                  return (
                                                    <div
                                                      key={deptName}
                                                      className="relative flex-1 w-full min-h-[30px] px-1 py-1 flex flex-col gap-1 group/emp hover:bg-slate-50 transition-colors justify-center"
                                                    >
                                                      {(assignedEmps.length ? assignedEmps : (legacyDisplay ? [{ name: legacyDisplay, department: deptName, unit: unitName, legacy: true }] : [])).map((employee, employeeIndex) => (
                                                        <div key={`${employee.code || employee.name}-${employeeIndex}`} className="flex w-full items-center gap-1">
                                                          <button type="button" disabled={!canEditEntireRow} onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, deptName, e)} className={`min-w-0 flex-1 truncate text-left text-[14px] font-semibold text-slate-800 ${canEditEntireRow ? 'cursor-pointer hover:text-blue-600' : 'cursor-default'}`} title={`${unitName} - ${deptName}: ${employee.name}`}>
                                                            {stripEmployeeId(employee.name || employee.label || '')}
                                                          </button>
                                                          {canEditEntireRow && <button type="button" onClick={() => employee.legacy ? handleSelectStaffForUnitDept(idx, unitName, deptName, null) : handleRemoveDepartmentEmployee(idx, unitName, deptName, employee)} className="shrink-0 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer" title="Remove employee"><X className="h-3 w-3 stroke-[2.5]" /></button>}
                                                        </div>
                                                      ))}
                                                      {canEditEntireRow && <button type="button" onClick={() => handleOpenAddStaffModal(idx, unitName, deptName)} className="flex items-center justify-center gap-1 rounded py-0.5 text-[13px] font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"><Plus className="h-3 w-3" /> Add Employee</button>}
                                                    </div>
                                                  );
                                                }

                                                if (!canEditEntireRow) {
                                                  return (
                                                    <div
                                                      key={deptName}
                                                      className="flex-1 w-full min-h-[30px] flex items-center justify-center text-slate-300 text-[14px] select-none"
                                                    >
                                                      -
                                                    </div>
                                                  );
                                                }

                                                return (
                                                  <div
                                                    key={deptName}
                                                    className="flex-1 w-full min-h-[30px] flex items-center justify-center px-1"
                                                  >
                                                    <div className="flex w-full flex-col items-center">
                                                      <button type="button" onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, deptName, e)} className="w-full py-1 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50/50 rounded group cursor-pointer" title={`Select staff for ${unitName} - ${deptName}`}><div className="flex items-center gap-1 text-[14px]"><Search className="h-3.5 w-3.5" /><span>Staff...</span><ChevronDown className="h-3 w-3" /></div></button>
                                                      {canEditEntireRow && <button type="button" onClick={() => handleOpenAddStaffModal(idx, unitName, deptName)} className="flex items-center gap-1 py-0.5 text-[13px] font-semibold text-blue-600 hover:bg-blue-50 rounded cursor-pointer"><Plus className="h-3 w-3" /> Add Employee</button>}
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          )}
                                        </div>

                                        {/* 4. CFT Child */}
                                        <div className="w-[120px] min-w-[110px] shrink-0 relative flex items-center justify-center p-0.5">
                                          {hasTopic ? (
                                            <div className="w-full px-1 py-0.5 flex items-center justify-between gap-0.5 group/cft-cell">
                                              <button
                                                type="button"
                                                onClick={canEditEntireRow ? (e) => handleToggleCFTDropdown(idx, e, 'members', unitName) : undefined}
                                                className={`cft-trigger-btn flex-1 min-w-0 text-left ${canEditEntireRow ? 'cursor-pointer hover:opacity-85' : 'cursor-default'} flex flex-col justify-center py-0.5 transition-opacity`}
                                                title={`${unitName} CFT Topic: ${unitCft.cftTopic} (Click to view members)`}
                                              >
                                                <span
                                                  className="text-[14px] font-semibold truncate max-w-[85px] leading-tight text-blue-900 hover:text-blue-700 transition-colors"
                                                  title={unitCft.cftTopic}
                                                >
                                                  {unitCft.cftTopic}
                                                </span>
                                                {unitCft.cftSelectedName && (
                                                  <div className="flex items-center gap-0.5 mt-0.5">
                                                    <span
                                                      className={`text-[13px] font-medium truncate max-w-[80px] px-0.5 py-0.2 rounded leading-tight ${unitCft.cftSelectedType === 'member'
                                                        ? 'text-blue-700 bg-blue-50 border border-blue-200'
                                                        : 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                                                        }`}
                                                      title={unitCft.cftSelectedName}
                                                    >
                                                      {unitCft.cftSelectedName}
                                                    </span>
                                                  </div>
                                                )}
                                              </button>
                                              {canEditEntireRow && (
                                                <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover/cft-cell:opacity-100 transition-opacity">
                                                  <button
                                                    type="button"
                                                    onClick={(e) => handleEditCFTTopic(idx, e, unitName)}
                                                    className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                                    title={`Change ${unitName} CFT Topic`}
                                                  >
                                                    <Edit3 className="w-2.5 h-2.5" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={(e) => handleDeleteCFT(idx, e, unitName)}
                                                    className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                                    title={`Delete ${unitName} CFT Topic`}
                                                  >
                                                    <Trash2 className="w-2.5 h-2.5" />
                                                  </button>
                                                </div>
                                              )}
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={canEditEntireRow ? (e) => handleToggleCFTDropdown(idx, e, 'topics', unitName) : undefined}
                                              className={`cft-trigger-btn w-full h-full min-h-[30px] flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50/40 transition-colors ${canEditEntireRow ? 'cursor-pointer' : 'cursor-default'}`}
                                              title={canEditEntireRow ? `Click to select CFT Topic for ${unitName}` : undefined}
                                            >
                                              <span className="text-[14px] font-medium">-</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            );
                          }

                          // units.length <= 1: Render 4 individual cells
                          return (
                            <>
                              {/* Unit in Responsible Person */}
                              <td className="p-0 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[110px] min-w-[100px]">
                                <div className="p-1 w-full">
                                  <CheckboxMultiSelect
                                    disabled={!canEditEntireRow}
                                    value={units}
                                    options={PDCA_UNITS.map((u) => ({ value: u, label: u }))}
                                    placeholder="Unit..."
                                    onChange={(newUnits) => handleResponsibleUnitsChange(idx, newUnits)}
                                  />
                                </div>
                              </td>

                              {/* Department Dropdown in Responsible Person */}
                              <td className="p-0 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[145px] min-w-[135px]">
                                {units.length === 0 ? (
                                  <div className="w-full py-1 text-center text-slate-300 text-[14px] select-none" title="Select Staff Name to auto-fetch Department">
                                    -
                                  </div>
                                ) : (() => {
                                  const unitName = units[0];
                                  const unitDepts = deptsByUnit[unitName] || [];
                                  const unitOptions = getDepartmentsForUnit(unitName).map((d) => ({ value: d, label: d }));

                                  if (unitDepts.length === 0) {
                                    return (
                                      <div className="p-1 min-h-[30px] flex items-center justify-center">
                                        <CheckboxMultiSelect
                                          disabled={!canEditEntireRow}
                                          value={[]}
                                          options={unitOptions}
                                          placeholder="Dept..."
                                          onChange={(newDepts) => handleUnitDepartmentsChange(idx, unitName, newDepts)}
                                        />
                                      </div>
                                    );
                                  }

                                  if (unitDepts.length === 1) {
                                    return (
                                      <div className="flex-1 min-h-[30px] flex items-center justify-between px-2 py-1 gap-1 hover:bg-blue-50/40 transition-colors">
                                        <span className="text-[14px] font-semibold text-slate-800 whitespace-nowrap text-left" title={unitDepts[0]}>
                                          {unitDepts[0]}
                                        </span>
                                        {canEditEntireRow && (
                                          <CheckboxMultiSelect
                                            value={unitDepts}
                                            options={unitOptions}
                                            onChange={(newDepts) => handleUnitDepartmentsChange(idx, unitName, newDepts)}
                                            renderTrigger={({ open, setOpen, buttonRef }) => (
                                              <button
                                                ref={buttonRef}
                                                type="button"
                                                onClick={() => setOpen(!open)}
                                                className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer ml-1 shrink-0"
                                                title={`Edit ${unitName} departments`}
                                              >
                                                <ChevronDown className="w-2.5 h-2.5" />
                                              </button>
                                            )}
                                          />
                                        )}
                                      </div>
                                    );
                                  }

                                  return (
                                    <div className="flex flex-col h-full w-full divide-y divide-[#CBD5E1] justify-center">
                                      {unitDepts.map((deptName) => (
                                        <div
                                          key={deptName}
                                          className="flex-1 min-h-[30px] flex items-center justify-between px-2 py-1 gap-1 hover:bg-blue-50/40 transition-colors"
                                        >
                                          <span className="text-[14px] font-semibold text-slate-800 whitespace-nowrap text-left" title={deptName}>
                                            {deptName}
                                          </span>
                                          {canEditEntireRow && (
                                            <CheckboxMultiSelect
                                              value={unitDepts}
                                              options={unitOptions}
                                              onChange={(newDepts) => handleUnitDepartmentsChange(idx, unitName, newDepts)}
                                              renderTrigger={({ open, setOpen, buttonRef }) => (
                                                <button
                                                  ref={buttonRef}
                                                  type="button"
                                                  onClick={() => setOpen(!open)}
                                                  className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer ml-1 shrink-0"
                                                  title={`Edit ${unitName} departments`}
                                                >
                                                  <ChevronDown className="w-2.5 h-2.5" />
                                                </button>
                                              )}
                                            />
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  );
                                })()}
                              </td>

                              {/* 13. Staff Name in Responsible Person */}
                              <td className="p-0 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[160px] min-w-[150px]">
                                {units.length === 0 ? (
                                  (() => {
                                    const assignedEmps = row.staffEmployees || [];
                                    const legacyDisplay = !assignedEmps.length ? (row.staffEmployee ? stripEmployeeId(row.staffEmployee) : '') : '';
                                    if (assignedEmps.length || legacyDisplay) {
                                      return (
                                        <div className="relative flex-1 w-full min-h-[30px] px-1 py-1 flex flex-col gap-1 group/emp hover:bg-slate-50 transition-colors">
                                          {(assignedEmps.length ? assignedEmps : [{ name: legacyDisplay, legacy: true }]).map((employee, employeeIndex) => (
                                            <div key={`${employee.code || employee.name}-${employeeIndex}`} className="flex w-full items-center gap-1">
                                              <button type="button" disabled={!canEditEntireRow} onClick={(e) => handleToggleStaffDropdown(idx, e)} className={`min-w-0 flex-1 truncate text-left text-[14px] font-semibold text-slate-800 ${canEditEntireRow ? 'cursor-pointer hover:text-blue-600' : 'cursor-default'}`} title={`Staff: ${employee.name}`}>
                                                {stripEmployeeId(employee.name || employee.label || '')}
                                              </button>
                                              {canEditEntireRow && <button type="button" onClick={() => handleSelectStaffMember(idx, '')} className="shrink-0 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer" title="Remove employee"><X className="h-3 w-3 stroke-[2.5]" /></button>}
                                            </div>
                                          ))}
                                        </div>
                                      );
                                    }
                                    if (!canEditEntireRow) {
                                      return (
                                        <div className="w-full py-1 text-center text-slate-300 text-[14px] select-none">
                                          -
                                        </div>
                                      );
                                    }
                                    return (
                                      <div className="flex-1 w-full min-h-[30px] flex items-center justify-center px-1">
                                        <button
                                          type="button"
                                          onClick={(e) => handleToggleStaffDropdown(idx, e)}
                                          className="w-full py-1 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50/50 rounded group cursor-pointer"
                                          title="Select staff name (Department will auto-fetch)"
                                        >
                                          <div className="flex items-center gap-1 text-[14px]">
                                            <Search className="h-3.5 w-3.5" />
                                            <span>Staff...</span>
                                            <ChevronDown className="h-3 w-3" />
                                          </div>
                                        </button>
                                      </div>
                                    );
                                  })()
                                ) : (() => {
                                  const unitName = units[0];
                                  const unitDepts = deptsByUnit[unitName] || [];

                                  if (unitDepts.length === 0) {
                                    const assignedEmps = (row.staffEmployees || []).filter(
                                      (e) => e.unit === unitName || (!e.unit && units.length === 1)
                                    );
                                    const legacyDisplay = units.length === 1 && !assignedEmps.length ? (row.staffEmployee ? stripEmployeeId(row.staffEmployee) : '') : '';

                                    if (assignedEmps.length || legacyDisplay) {
                                      return (
                                        <div className="relative flex-1 w-full min-h-[30px] px-1 py-1 flex flex-col gap-1 group/emp hover:bg-slate-50 transition-colors">
                                          {(assignedEmps.length ? assignedEmps : [{ name: legacyDisplay, legacy: true }]).map((employee, employeeIndex) => (
                                            <div key={`${employee.code || employee.name}-${employeeIndex}`} className="flex w-full items-center gap-1">
                                              <button type="button" disabled={!canEditEntireRow} onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, '', e)} className={`min-w-0 flex-1 truncate text-left text-[14px] font-semibold text-slate-800 ${canEditEntireRow ? 'cursor-pointer hover:text-blue-600' : 'cursor-default'}`} title={`${unitName}: ${employee.name}`}>
                                                {stripEmployeeId(employee.name || employee.label || '')}
                                              </button>
                                              {canEditEntireRow && <button type="button" onClick={() => employee.legacy ? handleSelectStaffForUnitDept(idx, unitName, '', null) : handleRemoveDepartmentEmployee(idx, unitName, '', employee)} className="shrink-0 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer" title="Remove employee"><X className="h-3 w-3 stroke-[2.5]" /></button>}
                                            </div>
                                          ))}
                                        </div>
                                      );
                                    }

                                    if (!canEditEntireRow) {
                                      return (
                                        <div className="w-full py-1.5 flex items-center justify-center text-slate-300 text-[14px] select-none">
                                          -
                                        </div>
                                      );
                                    }

                                    return (
                                      <div className="flex-1 w-full min-h-[30px] flex items-center justify-center px-1">
                                        <button
                                          type="button"
                                          onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, '', e)}
                                          className="w-full py-1 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50/50 rounded group cursor-pointer"
                                          title={`Select staff for ${unitName} (Department will auto-fetch)`}
                                        >
                                          <div className="flex items-center gap-1 text-[14px]">
                                            <Search className="h-3.5 w-3.5" />
                                            <span>Staff...</span>
                                            <ChevronDown className="h-3 w-3" />
                                          </div>
                                        </button>
                                      </div>
                                    );
                                  }

                                  return (
                                    <div className="flex flex-col h-full w-full divide-y divide-[#CBD5E1] justify-center">
                                      {unitDepts.map((deptName) => {
                                        const assignedEmps = (row.staffEmployees || []).filter(
                                          (e) => e.department === deptName && (e.unit === unitName || (!e.unit && units.length === 1))
                                        );
                                        const legacyDisplay = units.length === 1 && unitDepts.length === 1 && !(row.staffEmployees || []).length ? row.staffEmployee : '';

                                        if (assignedEmps.length || legacyDisplay) {
                                          return (
                                            <div
                                              key={deptName}
                                              className="relative flex-1 w-full min-h-[30px] px-1 py-1 flex flex-col gap-1 group/emp hover:bg-slate-50 transition-colors"
                                            >
                                              {(assignedEmps.length ? assignedEmps : (legacyDisplay ? [{ name: legacyDisplay, department: deptName, unit: unitName, legacy: true }] : [])).map((employee, employeeIndex) => (
                                                <div key={`${employee.code || employee.name}-${employeeIndex}`} className="flex w-full items-center gap-1">
                                                  <button type="button" disabled={!canEditEntireRow} onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, deptName, e)} className={`min-w-0 flex-1 truncate text-left text-[14px] font-semibold text-slate-800 ${canEditEntireRow ? 'cursor-pointer hover:text-blue-600' : 'cursor-default'}`} title={`${unitName} - ${deptName}: ${employee.name}`}>
                                                    {stripEmployeeId(employee.name || employee.label || '')}
                                                  </button>
                                                  {canEditEntireRow && <button type="button" onClick={() => employee.legacy ? handleSelectStaffForUnitDept(idx, unitName, deptName, null) : handleRemoveDepartmentEmployee(idx, unitName, deptName, employee)} className="shrink-0 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer" title="Remove employee"><X className="h-3 w-3 stroke-[2.5]" /></button>}
                                                </div>
                                              ))}
                                              {canEditEntireRow && <button type="button" onClick={() => handleOpenAddStaffModal(idx, unitName, deptName)} className="flex items-center justify-center gap-1 rounded py-0.5 text-[13px] font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"><Plus className="h-3 w-3" /> Add Employee</button>}
                                            </div>
                                          );
                                        }

                                        if (!canEditEntireRow) {
                                          return (
                                            <div
                                              key={deptName}
                                              className="flex-1 w-full min-h-[30px] flex items-center justify-center text-slate-300 text-[14px] select-none"
                                            >
                                              -
                                            </div>
                                          );
                                        }

                                        return (
                                          <div
                                            key={deptName}
                                            className="flex-1 w-full min-h-[30px] flex items-center justify-center px-1"
                                          >
                                            <div className="flex w-full flex-col items-center">
                                              <button type="button" onClick={(e) => handleToggleStaffDropdownForDept(idx, unitName, deptName, e)} className="w-full py-1 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50/50 rounded group cursor-pointer" title={`Select staff for ${unitName} - ${deptName}`}><div className="flex items-center gap-1 text-[14px]"><Search className="h-3.5 w-3.5" /><span>Staff...</span><ChevronDown className="h-3 w-3" /></div></button>
                                              {canEditEntireRow && <button type="button" onClick={() => handleOpenAddStaffModal(idx, unitName, deptName)} className="flex items-center gap-1 py-0.5 text-[13px] font-semibold text-blue-600 hover:bg-blue-50 rounded cursor-pointer"><Plus className="h-3 w-3" /> Add Employee</button>}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  );
                                })()}
                              </td>

                              {/* 14. CFT in Responsible Person */}
                              <td className="p-0 align-middle text-center border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] w-[120px] min-w-[110px]">
                                <div className="relative w-full h-full p-1 flex items-center justify-center">
                                  {row.cftTopic ? (
                                    <div className="w-full px-1 py-0.5 flex items-center justify-between gap-0.5 group/cft-cell">
                                      <button
                                        type="button"
                                        onClick={canEditEntireRow ? (e) => handleToggleCFTDropdown(idx, e, 'members') : undefined}
                                        className={`cft-trigger-btn flex-1 min-w-0 text-left ${canEditEntireRow ? 'cursor-pointer hover:opacity-85' : 'cursor-default'} flex flex-col justify-center py-0.5 transition-opacity`}
                                        title={`CFT Topic: ${row.cftTopic} (Click to view members)`}
                                      >
                                        <span
                                          className="text-[14px] font-semibold truncate max-w-[85px] leading-tight text-blue-900 hover:text-blue-700 transition-colors"
                                          title={row.cftTopic}
                                        >
                                          {row.cftTopic}
                                        </span>
                                        {row.cftSelectedName && (
                                          <div className="flex items-center gap-0.5 mt-0.5">
                                            <span
                                              className={`text-[13px] font-medium truncate max-w-[80px] px-0.5 py-0.2 rounded leading-tight ${row.cftSelectedType === 'member'
                                                ? 'text-blue-700 bg-blue-50 border border-blue-200'
                                                : 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                                                }`}
                                              title={row.cftSelectedName}
                                            >
                                              {row.cftSelectedName}
                                            </span>
                                          </div>
                                        )}
                                      </button>
                                      {canEditEntireRow && (
                                        <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover/cft-cell:opacity-100 transition-opacity">
                                          <button
                                            type="button"
                                            onClick={(e) => handleEditCFTTopic(idx, e)}
                                            className="p-0.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                            title="Change CFT Topic"
                                          >
                                            <Edit3 className="w-2.5 h-2.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(e) => handleDeleteCFT(idx, e)}
                                            className="p-0.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                            title="Delete CFT Topic & Member"
                                          >
                                            <Trash2 className="w-2.5 h-2.5" />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={canEditEntireRow ? (e) => handleToggleCFTDropdown(idx, e, 'topics') : undefined}
                                      className={`cft-trigger-btn w-full h-full min-h-[30px] flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50/40 transition-colors ${canEditEntireRow ? 'cursor-pointer' : 'cursor-default'}`}
                                      title={canEditEntireRow ? 'Click to select CFT Topic' : undefined}
                                    >
                                      <span className="text-[14px] font-medium">-</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </>
                          );
                        })()}
                        {/* 15. Responsible Person Instruction, etc. Column: Upside Name, Middle Confirmed/Not-Confirmed dropdown, Downside Mandatory Input */}
                        <td className="p-1.5 align-top border-r border-b border-[#64748B] w-[185px] min-w-[175px] bg-white group-hover/row:bg-[#F8FAFC] focus-within:bg-blue-50/30 text-left">
                          <div className="w-full flex flex-col items-start justify-start">
                            <ResponsiblePersonInstructionCell
                              row={row}
                              rowIndex={idx}
                              reasonRef={(element) => {
                                if (element) responsibleConfirmationReasonRefs.current[idx] = element;
                                else delete responsibleConfirmationReasonRefs.current[idx];
                              }}
                              confirmationRef={(element) => {
                                if (element) responsibleConfirmationSelectRefs.current[idx] = element;
                                else delete responsibleConfirmationSelectRefs.current[idx];
                              }}
                              reasonRequired={missingRequiredInputs.some((item) => item.type === 'confirmation' && item.rowIndex === idx)}
                              currentUser={effectiveUser}
                              creatorName={headerInfo?.preparedBy || topic?.createdBy?.name || topic?.createdBy || topic?.topicCreatedBy || effectiveUser?.name}
                              readOnly={!canConfirmThisRow}
                              missingMandatoryFields={getMissingConfirmationMandatoryFields(row)}
                              onConfirmationChange={(val, uName) => handleConfirmationChange(idx, val, uName)}
                              onInstructionChange={(text) => handleInstructionChange(idx, text)}
                              sNo={sNo}
                            />
                          </div>
                        </td>

                        {/* 16. Remarks Column (Optional, cannot be filled by Responsible) */}
                        <td
                          style={{
                            width: `${remarksWidth}px`,
                            minWidth: `${remarksWidth}px`,
                            maxWidth: `${remarksWidth}px`
                          }}
                          className="p-1.5 align-top border-r border-b border-[#64748B] bg-white group-hover/row:bg-[#F8FAFC] focus-within:bg-blue-50/30 text-left"
                        >
                          <AutoResizeTextarea
                            value={row.remarks || ''}
                            readOnly={!canEditRemarks}
                            onChange={(e) => handleCellChange(idx, 'remarks', e.target.value)}
                            placeholder={canEditRemarks ? 'Optional remarks...' : ''}
                            minHeight={44}
                            colWidth={remarksWidth}
                            className={`w-full bg-transparent border-0 outline-none px-1 py-0.5 text-[13px] leading-snug text-slate-800 ${!canEditRemarks ? 'cursor-default text-slate-600' : 'focus:bg-white focus:ring-1 focus:ring-inset focus:ring-blue-600 rounded'}`}
                          />
                        </td>

                        {/* 17. Actions Column (Insert Row Above / Delete Row) */}
                        {canShowRowActions && (
                          <td className="p-1 align-middle text-center border-r border-b border-[#64748B] w-[44px] min-w-[40px] bg-white group-hover/row:bg-[#F8FAFC]">
                            <div className="flex flex-col items-center justify-center gap-1">
                              {canShowRowActions && (
                                <button
                                  type="button"
                                  onClick={() => handleInsertRowAbove(idx)}
                                  className={`flex items-center justify-center w-5 h-5 shrink-0 rounded-md bg-white border border-slate-200 text-slate-400 hover:text-blue-600 hover:border-blue-400 hover:bg-blue-50 transition-all shadow-2xs cursor-pointer ${!canAddRow ? 'hidden' : ''}`}
                                  title="Insert row above"
                                >
                                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                </button>
                              )}
                              {canDeleteRow && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRow(idx)}
                                  className="flex items-center justify-center w-5 h-5 shrink-0 rounded-md bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-400 hover:bg-rose-50 transition-all shadow-2xs cursor-pointer"
                                  title="Delete this row"
                                >
                                  <Trash2 className="w-3.5 h-3.5 stroke-[2]" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}

                      </tr>
                    );
                  };

                  const pageStartIdx = (currentPage - 1) * PDCA_ROWS_PER_PAGE;
                  const renderedRows = visiblePdcaRows.slice(pageStartIdx, pageStartIdx + PDCA_ROWS_PER_PAGE).map((item) => (
                    <MemoizedPdcaRow
                      key={item._crossSheetKey || item.idx}
                      renderRowRef={renderRowFnRef}
                      item={item}
                      row={item.row}
                      idx={item.idx}
                      sNo={item.sNo}
                      canEditEntireRow={item.canEditEntireRow}
                      unitSelected={item.unitSelected}
                      responsibleUnitSelected={item.responsibleUnitSelected}
                      canEditActionCols={item.canEditActionCols}
                      canConfirmThisRow={item.canConfirmThisRow}
                      canEditRemarks={item.canEditRemarks}
                      observationWidth={observationWidth}
                      rootCauseWidth={rootCauseWidth}
                      actionTakenWidth={actionTakenWidth}
                      counterMeasureWidth={counterMeasureWidth}
                      dateColWidth={dateColWidth}
                      sectionColWidth={sectionColWidth}
                      lineAreaColWidth={lineAreaColWidth}
                      remarksWidth={remarksWidth}
                      usesCheckboxMultiSelects={usesCheckboxMultiSelects}
                      isCftOpen={openCFTDropdown?.rowIndex === item.idx}
                      isStaffOpen={openStaffDropdown?.rowIndex === item.idx}
                      isReasonRequired={missingRequiredInputs.some((m) => m.type === 'confirmation' && m.rowIndex === item.idx)}
                      dbEmployees={dbEmployees}
                      canDeleteRow={canDeleteRow}
                      canAddRow={canAddRow}
                      isOnlyRow={rows.length <= 1}
                      imageDimensions={imageDimensions}
                    />
                  ));

                  if (visiblePdcaRows.length === 0) {
                    let candidateRows = rows;
                    if (isSelfView) {
                      candidateRows = rows.filter(r => isUserResponsibleForRow(r, effectiveUser) || (isCreatorOrAdmin && (topic?.scope === 'Self PDCA' || topic?.isSelf) && !r.staffName && !r.staffEmployee));
                    } else if (isDepartmentView && effectiveDept) {
                      candidateRows = rows.filter(r => doesRowBelongToDepartment(r, effectiveDept, dbEmployees));
                    }

                    if (graphFilter && candidateRows.length > 0) {
                      return (
                        <tr>
                          <td colSpan={totalCols} className="py-8 text-center text-slate-500 bg-slate-50/50">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Filter className="w-8 h-8 text-blue-500" />
                              <span className="font-semibold text-slate-700">
                                No PDCA points match the selected graph filter ({graphFilter.label}{graphFilter.statusLabel ? ` · ${graphFilter.statusLabel}` : ''}).
                              </span>
                              <button
                                type="button"
                                onClick={() => setGraphFilter(null)}
                                className="mt-1 px-3 py-1 text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                              >
                                Clear Graph Filter
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    if (statusFilters.length > 0 && candidateRows.length > 0) {
                      return (
                        <tr>
                          <td colSpan={totalCols} className="py-8 text-center text-slate-500 bg-slate-50/50">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Filter className="w-8 h-8 text-blue-500" />
                              <span className="font-semibold text-slate-700">No PDCA points match the selected status filter ({statusFilters.join(', ')}).</span>
                              <button
                                type="button"
                                onClick={() => setStatusFilters([])}
                                className="mt-1 px-3 py-1 text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                              >
                                Clear Status Filter
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    if (respDeptFilters.length > 0 && candidateRows.length > 0) {
                      return (
                        <tr>
                          <td colSpan={totalCols} className="py-8 text-center text-slate-500 bg-slate-50/50">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Filter className="w-8 h-8 text-blue-500" />
                              <span className="font-semibold text-slate-700">No PDCA points match the selected department filter ({respDeptFilters.join(', ')}).</span>
                              <button
                                type="button"
                                onClick={() => setRespDeptFilters([])}
                                className="mt-1 px-3 py-1 text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                              >
                                Clear Department Filter
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    if (hasActiveColFilters && candidateRows.length > 0) {
                      return (
                        <tr>
                          <td colSpan={totalCols} className="py-8 text-center text-slate-500 bg-slate-50/50">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Filter className="w-8 h-8 text-blue-500" />
                              <span className="font-semibold text-slate-700">No PDCA points match the selected column filters.</span>
                              <button
                                type="button"
                                onClick={() => setColFilters({ date: [], shift: [], unit: [], department: [], section: [], lineArea: [], staffName: [] })}
                                className="mt-1 px-3 py-1 text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                              >
                                Clear Column Filters
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    if (candidateRows.length === 0) {
                      const message = isSelfView
                        ? `No assigned PDCA points for ${effectiveUser?.name || 'this user'} in this sheet.`
                        : (isDepartmentView ? `No points assigned to ${effectiveDept || 'your department'} in this sheet.` : 'No PDCA points found in this sheet.');
                      return (
                        <tr>
                          <td colSpan={totalCols} className="py-10 text-center text-xs text-slate-500 font-medium bg-slate-50/50">
                            {message}
                          </td>
                        </tr>
                      );
                    }

                    const doneCount = candidateRows.filter(r => normalizePDCAStatus(r.status) === 'Done').length;
                    return (
                      <tr>
                        <td colSpan={totalCols} className="py-8 text-center text-slate-500 bg-slate-50/50">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <Check className="w-8 h-8 text-emerald-600" />
                            <span className="font-semibold text-slate-700">All points are marked as Done and currently hidden from sheet view.</span>
                            <span className="text-xs text-slate-500">Done status records are fully preserved in graph calculations and Excel exports.</span>
                            <button
                              type="button"
                              onClick={() => setShowDoneRows(true)}
                              className="mt-1 px-3 py-1 text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
                            >
                              Show Hidden Done Rows ({doneCount})
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }
                  return renderedRows;
                })()}
              </tbody>
            </table>

            {/* Compact bottom strip with pagination */}
            <div className="bg-[#F8FAFC] border-t border-[#CBD5E1] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span>
                  {visiblePdcaRows.length > 0
                    ? `Showing ${(currentPage - 1) * PDCA_ROWS_PER_PAGE + 1}–${Math.min(currentPage * PDCA_ROWS_PER_PAGE, visiblePdcaRows.length)} of ${visiblePdcaRows.length} rows`
                    : `0 visible rows (${rows.length} total)`}
                </span>
              </div>

              {canAddRow && (
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="flex items-center gap-1 px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 font-medium border border-slate-300 rounded shadow-2xs cursor-pointer text-[11px]"
                >
                  <Plus className="w-3 h-3 text-blue-600" />
                  <span>Add Row</span>
                </button>
              )}
            </div>
          </div>
          {hasHorizontalOverflow && (
            <div
              ref={stickyXScrollRef}
              aria-label="Horizontal sheet scrollbar"
              className="pdca-sheet-sticky-x-scroll sticky bottom-0 z-30 w-full min-w-0 overflow-x-auto overflow-y-hidden bg-slate-100/95 border-x border-b border-[#B0BEC5] shrink-0"
              style={{ height: '16px' }}
            >
              <div style={{ width: `${sheetScrollMetrics.scrollWidth}px`, height: '1px' }} />
            </div>
          )}
        </div>
      </div>

      {/* Image Preview Lightbox Modal */}
      {activePreviewImage && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 animate-in fade-in duration-150"
          onClick={() => setActivePreviewImage(null)}
        >
          <div
            className="relative bg-white rounded-xl max-w-3xl max-h-[85vh] overflow-hidden p-2 shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setActivePreviewImage(null)}
              className="absolute top-4 right-4 bg-slate-900/80 hover:bg-slate-900 text-white p-1.5 rounded-full transition-colors cursor-pointer shadow-md"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={getMediaUrl(activePreviewImage)}
              alt="Enlarged preview"
              className="max-h-[80vh] w-auto rounded-lg object-contain mx-auto"
            />
          </div>
        </div>,
        document.body
      )}

      {/* Column Header Filter Popover Portal (Date, Shift, Unit, Department, Section, Line/Area, Staff Name) */}
      {openColFilter && createPortal(
        (() => {
          const allOptions = colFilterOptionsMap[openColFilter.key] || [];
          const q = colFilterSearch.trim().toLowerCase();
          const visibleOptions = q
            ? allOptions.filter((opt) => opt.toLowerCase().includes(q))
            : allOptions;
          const selectedValues = colFilters[openColFilter.key] || [];

          return (
            <div
              ref={colFilterMenuRef}
              onClick={(e) => e.stopPropagation()}
              style={{ position: 'fixed', left: `${openColFilter.left}px`, top: `${openColFilter.top}px`, width: '224px' }}
              className="z-[9999] bg-white rounded-xl shadow-xl border border-slate-200 p-2.5 text-left text-xs font-normal"
            >
              <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-100">
                <span className="font-bold text-slate-800 text-[12px] flex items-center gap-1">
                  <Filter className="w-3 h-3 text-blue-600" /> Filter {openColFilter.label}
                </span>
                <button
                  type="button"
                  onClick={() => setOpenColFilter(null)}
                  className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative mb-2">
                <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={colFilterSearch}
                  onChange={(e) => setColFilterSearch(e.target.value)}
                  placeholder={`Search ${openColFilter.label.toLowerCase()}...`}
                  className="w-full bg-slate-50 border border-slate-200 rounded-md pl-6 pr-2 py-1 text-[11px] text-slate-700 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div className="space-y-1 py-1 max-h-48 overflow-y-auto pr-0.5">
                {visibleOptions.map((opt) => {
                  const isChecked = selectedValues.includes(opt);
                  return (
                    <label
                      key={opt}
                      className={`flex items-center gap-2 px-1.5 py-1 rounded-md cursor-pointer select-none transition-colors ${
                        isChecked ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          setColFilters((prev) => {
                            const cur = prev[openColFilter.key] || [];
                            const next = isChecked ? cur.filter((v) => v !== opt) : [...cur, opt];
                            return { ...prev, [openColFilter.key]: next };
                          });
                        }}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="text-[12px] truncate">{opt}</span>
                    </label>
                  );
                })}
                {visibleOptions.length === 0 && (
                  <div className="py-2 text-center text-slate-400 text-[11px]">No values found</div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-100 text-[11px]">
                <button
                  type="button"
                  onClick={() => setColFilters((prev) => ({ ...prev, [openColFilter.key]: [...allOptions] }))}
                  className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setColFilters((prev) => ({ ...prev, [openColFilter.key]: [] }))}
                  className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* Image Editor Screen Modal (Pen, Crop, Add Text) */}
      <ImageEditorModal
        isOpen={editorModal.isOpen}
        imageSrc={editorModal.imageSrc}
        title={editorModal.title}
        onSave={handleSaveEditedImage}
        onClose={() => setEditorModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* 4-Box File Upload Type Selection Modal (Upload Image, Upload PDF, Upload PPT, Upload Excel) */}
      <FileUploadSelectionModal
        isOpen={uploadSelectionModal.isOpen}
        columnTitle={uploadSelectionModal.columnTitle}
        allowedTypes={uploadSelectionModal.allowedTypes || null}
        onSelectType={handleFileUploadFromModal}
        onClose={() => setUploadSelectionModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Evidence Viewer Modal (Multiple Evidence Images for Before / After) */}
      <EvidenceViewerModal
        isOpen={evidenceModal.isOpen}
        onClose={() => setEvidenceModal({ isOpen: false, rowIndex: null, field: null })}
        field={evidenceModal.field}
        readOnly={evidenceModal.field === 'imageAfter' ? !canUserEditActionColsForModalRow : !canEditEntireSheet}
        canDelete={evidenceModal.field === 'imageAfter' ? canUserEditActionColsForModalRow : canEditEntireSheet}
        rowIndex={evidenceModal.rowIndex ?? 0}
        images={
          evidenceModal.rowIndex !== null && evidenceModal.field
            ? (Array.isArray(rows[evidenceModal.rowIndex]?.[evidenceModal.field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter'])
              ? rows[evidenceModal.rowIndex][evidenceModal.field === 'imageBefore' ? 'imagesBefore' : 'imagesAfter']
              : (rows[evidenceModal.rowIndex]?.[evidenceModal.field] ? [{ id: 'legacy-0', url: rows[evidenceModal.rowIndex][evidenceModal.field], name: rows[evidenceModal.rowIndex][evidenceModal.field === 'imageBefore' ? 'imageBeforeName' : 'imageAfterName'] || 'Image', type: 'image' }] : []))
            : []
        }
        onAddImages={handleAddEvidenceImages}
        onRemoveImage={handleRemoveEvidenceImage}
        onReplaceImage={handleReplaceEvidenceImage}
        onOpenEditor={handleOpenEditorForEvidence}
        onViewEnlarged={(url) => setActivePreviewImage(url)}
      />

      {/* Full-view Image & Attachment Modal (Image Name, Edit, Download, Delete actions + Full View) */}
      {selectedImageAction && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-[9999] p-3 sm:p-6 animate-in fade-in duration-150"
          onClick={() => setSelectedImageAction(null)}
        >
          <div
            className="relative bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header: Image Name on Left, Actions (Edit, Delete, Download, Close) on Right */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-200 bg-white z-10 flex-shrink-0">
              {/* Left: File Icon + Image Name + Column Tag */}
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
                  {selectedImageAction.fileType === 'pdf' ? (
                    <FileText className="w-4 h-4 text-rose-600" />
                  ) : selectedImageAction.fileType === 'excel' ? (
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  ) : selectedImageAction.fileType === 'ppt' ? (
                    <Presentation className="w-4 h-4 text-amber-600" />
                  ) : selectedImageAction.fileType === 'video' ? (
                    <Video className="w-4 h-4 text-purple-600" />
                  ) : (
                    <Eye className="w-4 h-4 text-blue-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-800 truncate" title={selectedImageAction.imageName}>
                    {selectedImageAction.imageName}
                  </h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                    <span className="text-blue-600 font-semibold">{selectedImageAction.title}</span>
                    <span>•</span>
                    <span className="uppercase text-[10px] font-bold tracking-wider text-slate-400">{selectedImageAction.fileType}</span>
                  </div>
                </div>
              </div>

              {/* Right: Actions (Replace, Edit, Download, Delete, Close) */}
              <div className="flex items-center gap-2 flex-shrink-0">
                {/* Replace Button (Only if user has edit permission for this field) */}
                {canUserEditActionColsForSelectedImage && (
                  <button
                    type="button"
                    onClick={() => {
                      const { rowIndex, field, nameField, typeField, title } = selectedImageAction;
                      setSelectedImageAction(null);
                      handleOpenUploadModal(rowIndex, field, nameField, typeField, title);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-blue-200"
                    title="Replace this file with a new upload"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Replace</span>
                  </button>
                )}

                {/* Edit Button (visible for images and only if user has edit permission for this field) */}
                {canUserEditActionColsForSelectedImage && selectedImageAction.fileType === 'image' && (
                  <button
                    type="button"
                    onClick={() => {
                      const { rowIndex, field, nameField } = selectedImageAction;
                      setSelectedImageAction(null);
                      handleOpenEditor(rowIndex, field, nameField);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-indigo-200"
                    title="Edit image with pen, crop & text"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                )}

                {/* Download Button - available for everyone */}
                <button
                  type="button"
                  onClick={() => {
                    const link = document.createElement('a');
                    link.href = getMediaUrl(selectedImageAction.imageSrc);
                    link.download = selectedImageAction.imageName || 'download';
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-slate-200"
                  title="Download file"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </button>

                {/* Delete Button (All users with edit access to row/sheet) */}
                {(!effectiveReadOnly && (selectedImageAction?.field === 'imageAfter' ? canUserEditActionColsForSelectedImage : canEditEntireSheet)) && (
                  <button
                    type="button"
                    onClick={() => {
                      const { rowIndex, field, nameField, typeField, attachmentId, imageSrc } = selectedImageAction;
                      handleRemoveFile(rowIndex, field, nameField, typeField, attachmentId, imageSrc);
                      setSelectedImageAction(null);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer border border-rose-200"
                    title="Delete this file"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}

                <div className="h-5 w-px bg-slate-200 mx-0.5" />

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setSelectedImageAction(null)}
                  className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1.5 rounded-lg transition-colors cursor-pointer"
                  title="Close viewer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Main View Area: High-Res Image View with Click to Enlarge */}
            <div className="flex-1 min-h-[320px] max-h-[75vh] bg-slate-900/95 flex items-center justify-center p-3 sm:p-5 overflow-auto relative group">
              {selectedImageAction.fileType === 'image' ? (
                <div className="relative inline-flex items-center justify-center max-w-full max-h-full">
                  <img
                    src={getMediaUrl(selectedImageAction.imageSrc)}
                    alt={selectedImageAction.imageName}
                    onClick={() => setActivePreviewImage(selectedImageAction.imageSrc)}
                    className="max-h-[70vh] max-w-full w-auto h-auto rounded-lg object-contain shadow-2xl mx-auto cursor-zoom-in transition-transform hover:scale-[1.01]"
                    title="Click for full-screen preview"
                  />
                  <button
                    type="button"
                    onClick={() => setActivePreviewImage(selectedImageAction.imageSrc)}
                    className="absolute bottom-3 right-3 bg-slate-900/80 hover:bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-md backdrop-blur-xs transition-opacity opacity-0 group-hover:opacity-100 cursor-pointer"
                    title="Enlarge to full screen"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Click to Enlarge</span>
                  </button>
                </div>
              ) : selectedImageAction.fileType === 'video' ? (
                <div className="flex flex-col items-center justify-center p-4 bg-slate-900 rounded-xl shadow-lg border border-slate-700 max-w-2xl w-full">
                  <video
                    controls
                    src={getMediaUrl(selectedImageAction.imageSrc)}
                    className="max-h-[60vh] max-w-full rounded-lg"
                  >
                    Your browser does not support the video tag.
                  </video>
                  <div className="mt-3 flex items-center justify-between w-full text-slate-300 text-xs px-2">
                    <span className="truncate font-semibold">{selectedImageAction.imageName}</span>
                    <span className="text-[10px] uppercase font-bold text-purple-400 bg-purple-950/60 px-2 py-0.5 rounded border border-purple-800">
                      Video (Max 200 MB)
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center p-8 text-center bg-white rounded-xl shadow-lg border border-slate-200 max-w-sm">
                  {selectedImageAction.fileType === 'pdf' && <FileText className="w-16 h-16 text-rose-500 mb-2" />}
                  {selectedImageAction.fileType === 'excel' && <FileSpreadsheet className="w-16 h-16 text-emerald-500 mb-2" />}
                  {selectedImageAction.fileType === 'ppt' && <Presentation className="w-16 h-16 text-amber-500 mb-2" />}
                  {selectedImageAction.fileType === 'document' && <File className="w-16 h-16 text-blue-500 mb-2" />}
                  <span className="text-sm font-bold text-slate-800 max-w-[260px] truncate">{selectedImageAction.imageName}</span>
                  <span className="text-xs text-slate-400 uppercase mt-0.5 font-bold tracking-wider">{selectedImageAction.fileType} Document</span>
                  <button
                    type="button"
                    onClick={() => handleViewFile(selectedImageAction.imageSrc, selectedImageAction.imageName, selectedImageAction.fileType)}
                    className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold cursor-pointer shadow-sm"
                  >
                    Open Document
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* CFT Dropdown Popover Portal */}
      {openCFTDropdown && createPortal(
        <div
          style={{
            position: 'fixed',
            top: `${openCFTDropdown.top}px`,
            left: `${openCFTDropdown.left}px`,
            width: `${openCFTDropdown.width}px`,
            zIndex: 9999
          }}
          className="cft-dropdown-menu bg-white rounded-xl shadow-2xl border border-slate-200 p-2.5 animate-in fade-in zoom-in-95 duration-100 select-none max-h-[85vh] flex flex-col"
        >
          {openCFTDropdown.mode === 'topics' ? (
            /* ========================================================= */
            /* MODE 1: Show Topic Names ONLY                              */
            /* ========================================================= */
            <>
              {/* Header */}
              <div className="px-2 py-1 pb-2 border-b border-slate-100 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-600" />
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Select CFT Topic
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenCFTDropdown(null)}
                  className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer transition-colors"
                  title="Close"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Body: List of Topic Names ONLY */}
              <div className="py-1.5 space-y-1 overflow-y-auto flex-1 pr-0.5 max-h-[350px]">
                {cftLoading ? (
                  <div className="py-8 flex flex-col items-center justify-center gap-2 text-slate-500">
                    <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                    <span className="text-xs font-medium">Loading CFT records...</span>
                  </div>
                ) : cftError ? (
                  <div className="py-6 px-3 text-center space-y-2">
                    <p className="text-xs text-rose-600 font-medium">{cftError}</p>
                    <button
                      type="button"
                      onClick={loadCFTTopics}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold shadow-xs cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : cftTopics.length === 0 ? (
                  <div className="py-8 px-3 text-center text-slate-500 space-y-1.5">
                    <Users className="w-8 h-8 text-slate-300 mx-auto mb-1" />
                    <p className="text-xs font-semibold text-slate-700">No CFT records available. Create a CFT first.</p>
                    <p className="text-[11px] text-slate-400">Genuinely saved CFT records will appear here.</p>
                  </div>
                ) : (
                  <>
                    {/* Clear CFT option when a CFT is currently selected on this row / unit */}
                    {(() => {
                      const currentRow = rows[openCFTDropdown.rowIndex];
                      const unitName = openCFTDropdown.unitName;
                      const unitCft = (unitName && currentRow?.cftByUnit?.[unitName]) ||
                        (unitName && currentRow?.respUnits?.[0] === unitName ? currentRow : currentRow);
                      const activeTopic = unitName ? unitCft?.cftTopic : currentRow?.cftTopic;
                      if (!activeTopic) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => handleDeleteCFT(openCFTDropdown.rowIndex, null, openCFTDropdown.unitName)}
                          className="w-full text-left px-2.5 py-1.5 mb-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors flex items-center justify-between text-xs font-semibold cursor-pointer"
                          title="Clear CFT and dependent Department and Staff Name"
                        >
                          <div className="flex items-center gap-2">
                            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                            <span>Clear CFT Selection</span>
                          </div>
                        </button>
                      );
                    })()}
                    {cftTopics.map((topicItem) => {
                      const currentRow = rows[openCFTDropdown.rowIndex];
                      const unitName = openCFTDropdown.unitName;
                      const unitCft = (unitName && currentRow?.cftByUnit?.[unitName]) ||
                        (unitName && currentRow?.respUnits?.[0] === unitName ? currentRow : currentRow);
                      const isSelected =
                        unitCft?.cftTopicId === topicItem.id ||
                        (!unitCft?.cftTopicId && unitCft?.cftTopic === topicItem.name);

                      return (
                        <button
                          key={topicItem.id}
                          type="button"
                          onClick={() => handleSelectTopic(openCFTDropdown.rowIndex, topicItem, openCFTDropdown.unitName)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between cursor-pointer group ${isSelected
                            ? 'bg-blue-50 text-blue-900 font-semibold border border-blue-200'
                            : 'hover:bg-slate-100/80 text-slate-800 border border-transparent'
                            }`}
                          title={`Select "${topicItem.name}" (${topicItem.id})`}
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-blue-600 ring-2 ring-blue-200' : 'bg-slate-400 group-hover:bg-blue-500'
                                }`}
                            />
                            <div className="min-w-0">
                              <span className="text-xs font-semibold leading-snug line-clamp-2 block">
                                {topicItem.name}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono block">
                                {topicItem.plant ? `${topicItem.plant} • ` : ''}{topicItem.id}
                              </span>
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 ml-1" />}
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            </>
          ) : (
            /* ========================================================= */
            /* MODE 2: Topic Clicked on Row -> Show Members & Employees  */
            /* ========================================================= */
            <>
              {/* Header: Displays selected topic name and Change Topic button */}
              <div className="px-2 py-1.5 pb-2 border-b border-slate-100 flex items-start justify-between shrink-0">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                    <span
                      className="text-xs font-bold text-slate-800 truncate block leading-snug"
                      title={currentCFTTopicObj?.name}
                    >
                      {currentCFTTopicObj?.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-slate-500 font-medium">
                      Select Member / Assigned Employee
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        loadCFTTopics();
                        setOpenCFTDropdown((prev) => ({ ...prev, mode: 'topics' }));
                      }}
                      className="text-[10px] text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-0.5 font-semibold cursor-pointer"
                      title="Change to another CFT Topic"
                    >
                      <Edit3 className="w-2.5 h-2.5" />
                      <span>Change Topic</span>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenCFTDropdown(null)}
                  className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer transition-colors shrink-0"
                  title="Close"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Body: Members Name and Assigned Employee Name of this specific topic */}
              <div className="py-2 space-y-3 overflow-y-auto flex-1 pr-0.5 max-h-[350px]">
                {/* 1. Members Name */}
                <div>
                  <div className="px-1 pb-1 text-[9.5px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <User className="w-3 h-3 text-blue-600" />
                    <span>Members Name</span>
                  </div>
                  {currentCFTTopicObj?.members && currentCFTTopicObj.members.length > 0 ? (
                    <div className="space-y-1">
                      {currentCFTTopicObj.members.map((member, mIdx) => {
                        const isSelected =
                          rows[openCFTDropdown.rowIndex]?.cftSelectedType === 'member' &&
                          rows[openCFTDropdown.rowIndex]?.cftSelectedName === member.name;

                        return (
                          <button
                            key={mIdx}
                            type="button"
                            onClick={() =>
                              handleSelectCFTMember(openCFTDropdown.rowIndex, member, 'member', openCFTDropdown.unitName)
                            }
                            className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors flex items-center justify-between cursor-pointer ${isSelected
                              ? 'bg-blue-50 text-blue-900 border border-blue-200 font-medium'
                              : 'hover:bg-slate-50 text-slate-800'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold text-[9px] flex items-center justify-center shrink-0">
                                {member.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold leading-tight truncate">
                                  {member.name}
                                </div>
                                {member.code && (
                                  <div className="text-[9.5px] text-slate-500 font-mono leading-tight truncate">
                                    {member.code}
                                  </div>
                                )}
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 ml-1" />}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-2 py-1 text-[11px] text-slate-400 italic">No members in this topic</div>
                  )}
                </div>

                {/* 2. Assigned Employee Name */}
                <div className="border-t border-slate-100 pt-2">
                  <div className="px-1 pb-1 text-[9.5px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Users className="w-3 h-3 text-emerald-600" />
                    <span>Assigned Employee Name</span>
                  </div>
                  {currentCFTTopicObj?.assignedEmployees && currentCFTTopicObj.assignedEmployees.length > 0 ? (
                    <div className="space-y-1">
                      {currentCFTTopicObj.assignedEmployees.map((emp, eIdx) => {
                        const isSelected =
                          rows[openCFTDropdown.rowIndex]?.cftSelectedType === 'assigned' &&
                          rows[openCFTDropdown.rowIndex]?.cftSelectedName === emp.name;

                        return (
                          <button
                            key={eIdx}
                            type="button"
                            onClick={() =>
                              handleSelectCFTMember(openCFTDropdown.rowIndex, emp, 'assigned', openCFTDropdown.unitName)
                            }
                            className={`w-full text-left px-2.5 py-1.5 rounded-md transition-colors flex items-center justify-between cursor-pointer ${isSelected
                              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 font-medium'
                              : 'hover:bg-slate-50 text-slate-800'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[9px] flex items-center justify-center shrink-0">
                                {emp.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold leading-tight truncate">
                                  {emp.name}
                                </div>
                                {emp.code && (
                                  <div className="text-[9.5px] text-slate-500 font-mono leading-tight truncate">
                                    {emp.code}
                                  </div>
                                )}
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 ml-1" />}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-2 py-1 text-[11px] text-slate-400 italic">No assigned employees in this topic</div>
                  )}
                </div>

                {/* Optional Clear Member (keep topic only) */}
                {rows[openCFTDropdown.rowIndex]?.cftSelectedName && (
                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleClearMemberOnly(openCFTDropdown.rowIndex)}
                      className="w-full text-center py-1 text-[10.5px] text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors font-medium border border-rose-200 cursor-pointer"
                    >
                      Clear Member (Keep Topic Only)
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>,
        document.body
      )}

      {/* Staff Dropdown Popover Portal */}
      {openStaffDropdown && createPortal(
        <div
          style={{
            position: 'fixed',
            top: `${openStaffDropdown.top}px`,
            left: `${openStaffDropdown.left}px`,
            width: `${openStaffDropdown.width}px`,
            zIndex: 9999
          }}
          className="staff-dropdown-menu bg-white rounded-xl shadow-2xl border border-slate-200 p-2.5 animate-in fade-in zoom-in-95 duration-100 select-none max-h-[85vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-2 py-1 pb-2 border-b border-slate-100 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                {openStaffDropdown.department ? `${openStaffDropdown.unit ? `${openStaffDropdown.unit} - ` : ''}${openStaffDropdown.department} Staff` : 'Select Staff Name'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenStaffDropdown(null)}
              className="text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer transition-colors"
              title="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Search bar */}
          <div className="pt-2 pb-1.5 px-0.5 shrink-0">
            <div className="relative w-full">
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={staffSearchQuery}
                onChange={(e) => setStaffSearchQuery(e.target.value)}
                placeholder="Search staff name or ID..."
                className="w-full bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg pl-7 pr-7 py-1 text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
              />
              {staffSearchQuery && (
                <button
                  type="button"
                  onClick={() => setStaffSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Staff Options List */}
          <div className="py-1 space-y-1 overflow-y-auto flex-1 pr-0.5 max-h-[240px]">
            {getStaffOptionsForRow(openStaffDropdown.rowIndex, openStaffDropdown.unit, openStaffDropdown.department).length > 0 ? (
              getStaffOptionsForRow(openStaffDropdown.rowIndex, openStaffDropdown.unit, openStaffDropdown.department).map((empItem, i) => {
                const empName = empItem.label;
                const empDept = empItem.department;
                const isSelected = openStaffDropdown.unit && openStaffDropdown.department
                  ? (rows[openStaffDropdown.rowIndex]?.staffEmployees || []).some(
                    (e) => e.department === openStaffDropdown.department && (e.unit === openStaffDropdown.unit || (!e.unit && (!rows[openStaffDropdown.rowIndex]?.respUnits || rows[openStaffDropdown.rowIndex]?.respUnits?.length <= 1))) && (e.name === empItem.label || e.name === empItem.name)
                  )
                  : rows[openStaffDropdown.rowIndex]?.staffEmployee === empName;
                const isDeptMatch = rows[openStaffDropdown.rowIndex]?.department &&
                  empDept &&
                  empDept.toLowerCase() === rows[openStaffDropdown.rowIndex].department.toLowerCase();

                return (
                  <button
                    key={`${empName}_${i}`}
                    type="button"
                    onClick={() => {
                      const empObj = {
                        id: empItem.id,
                        name: empItem.name || empItem.label,
                        code: empItem.code || '',
                        department: openStaffDropdown.department || empItem.department || '',
                        unit: openStaffDropdown.unit || empItem.unit || ''
                      };
                      if (openStaffDropdown.unit && openStaffDropdown.department) {
                        handleSelectStaffForUnitDept(openStaffDropdown.rowIndex, openStaffDropdown.unit, openStaffDropdown.department, empObj);
                      } else {
                        handleSelectStaffMember(openStaffDropdown.rowIndex, empName, [empObj]);
                      }
                      setOpenStaffDropdown(null);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-colors flex items-center justify-between cursor-pointer group text-xs ${isSelected
                      ? 'bg-blue-50 text-blue-900 font-semibold border border-blue-200'
                      : 'hover:bg-slate-100/80 text-slate-800 border border-transparent'
                      }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-1 truncate">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSelected ? 'bg-blue-600' : 'bg-slate-300 group-hover:bg-blue-500'
                          }`}
                      />
                      <span className="truncate font-medium">{empItem.name || empName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {empItem.code && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                          {empItem.code}
                        </span>
                      )}
                      {empDept && (
                        <span
                          className={`text-[9.5px] font-medium px-1.5 py-0.5 rounded border ${isDeptMatch
                            ? 'bg-blue-100/80 text-blue-800 border-blue-300 font-semibold'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                        >
                          {empDept}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="py-4 text-center text-xs text-slate-400">
                No matching staff found
              </div>
            )}
          </div>

          {/* Add custom staff button at bottom */}
          <button
            type="button"
            onClick={() => {
              const idx = openStaffDropdown.rowIndex;
              setOpenStaffDropdown(null);
              handleOpenAddStaffModal(idx);
            }}
            className="w-full mt-2 pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>+ Add / Enter Custom Staff Details</span>
          </button>
        </div>,
        document.body
      )}

      {/* Add Staff Employee Modal */}
      <AddStaffEmployeeModal
        isOpen={staffEmployeeModal.isOpen}
        rowIndex={staffEmployeeModal.rowIndex}
        initialValue={staffEmployeeModal.initialValue}
        initialEmployees={staffEmployeeModal.initialEmployees}
        onSave={staffEmployeeModal.department ? handleSaveDepartmentStaff : handleSaveStaffEmployee}
        onClose={() => setStaffEmployeeModal((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Conflict modal removed for lock-free row-level multi-user saving */}

      {/* Upgraded PDCA Alert & Confirmation Modal */}
      <PDCAAlertModal
        isOpen={alertModal.isOpen}
        onClose={() => setAlertModal((prev) => ({ ...prev, isOpen: false }))}
        type={alertModal.type}
        title={alertModal.title}
        message={alertModal.message}
        rowNumber={alertModal.rowNumber}
        missingFields={alertModal.missingFields}
        confirmText={alertModal.confirmText}
        cancelText={alertModal.cancelText}
        onConfirm={alertModal.onConfirm}
      />

      {/* Send Mail Modal */}
      {(() => {
        const currentPdcaSheet = {
          id: topic?.id || topic?.recordId || `PDCA-${Date.now()}`,
          source: isLpaObservationSheet ? 'lpa' : (topic?.source || 'pdca'),
          topic: headerInfo?.topicName || topic?.topic || (isLpaObservationSheet ? (topic?.section === 'cc' ? 'C&C - LPA Observation (PDCA)' : 'Assembly - LPA Observation (PDCA)') : 'PDCA Sheet'),
          title: headerInfo?.topicName || topic?.topic || (isLpaObservationSheet ? (topic?.section === 'cc' ? 'C&C - LPA Observation (PDCA)' : 'Assembly - LPA Observation (PDCA)') : 'PDCA Sheet'),
          section: isLpaObservationSheet ? (topic?.section || (String(headerInfo?.topicName || topic?.topic || '').toLowerCase().includes('c&c') ? 'cc' : 'assembly')) : '',
          plant: topic?.plant || topic?.unit || 'Bawal',
          unit: topic?.plant || topic?.unit || 'Bawal',
          date: formDate,
          sheet: sheetSnapshot
        };
        return (
          <SendMailModal
            isOpen={isSendMailOpen}
            onClose={() => setIsSendMailOpen(false)}
            formType="pdca"
            pdcaOnly={true}
            currentPdcaSheet={currentPdcaSheet}
            pdcaLabel={isLpaObservationSheet ? 'LPA Observation PDCA' : 'PDCA'}
            title={currentPdcaSheet.title}
            metadata={{
              date: formDate,
              auditDate: formDate,
              unit: currentPdcaSheet.unit,
              section: currentPdcaSheet.section,
              sectionName: isLpaObservationSheet ? (currentPdcaSheet.section === 'cc' ? 'C&C' : 'Assembly') : '',
              topicName: currentPdcaSheet.title,
              auditNo: headerInfo?.auditNo
            }}
            pdcaSheets={[currentPdcaSheet]}
          />
        );
      })()}
    </div>
  );
}
