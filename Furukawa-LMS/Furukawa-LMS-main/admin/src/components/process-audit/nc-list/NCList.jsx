import FormZoomControls from '../../shared/FormZoomControls';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, Plus, Trash2, Upload, X, ZoomIn, ZoomOut, RotateCcw,
  Save, Image as ImageIcon, ChevronDown, Folder, FolderOpen,
  Calendar, BarChart3, FileText, Clock, ChevronRight, ExternalLink, Layers,
  FileSpreadsheet, Presentation, Users, Search, Download, Copy, Edit3, AlignLeft, Check, AlertCircle,
} from 'lucide-react';
import { SubNavTabs, getTodayDateStr } from '../auditor-plan/AuditorPlan';
import { PDCA_DEPARTMENTS, PDCA_UNITS } from '../../../pages/pdca/data/pdcaConstants.js';
import { getSectionsForDepartment, getLineAreasForSection, VERIFIED_SECTIONS_WITH_LINES } from '../../../pages/pdca/data/pdcaHierarchy.js';
import { employeeApi } from '../../../pages/ptm/services/api';
import FileUploadSelectionModal from '../../pdca/FileUploadSelectionModal';
import CascadingLineAreaSelect from '../../pdca/CascadingLineAreaSelect';
import { getCurrentAuditUser } from '../shared/processAuditHelpers';
import processAuditApi from '../shared/processAuditApi';
import ControlPlanSheet from '../control-plan/ControlPlanSheet';
import { DEFAULT_CONTROL_PLAN_DOCUMENTS } from '../control-plan/controlPlanInitialData';
import PfmeaSheet from '../pfmea/PfmeaSheet';
import { DEFAULT_PFMEA_DOCUMENTS } from '../pfmea/pfmeaInitialData';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const CURRENT_YEAR = new Date().getFullYear();
const FIRST_YEARLY_FOLDER = 2024;

function loadPeModelsByPage(pageId) {
  try {
    const raw = localStorage.getItem('pe_documents_structure_v1');
    const parsed = raw ? JSON.parse(raw) : {};
    const models = parsed?.[pageId]?.models || [];
    const defaultDocs = pageId === 'pfmea' ? DEFAULT_PFMEA_DOCUMENTS : DEFAULT_CONTROL_PLAN_DOCUMENTS;
    return models.map((model) => {
      const sheets = [];
      (model.lines || []).forEach((line) => {
        const lineSheets =
          line.checkSheets && line.checkSheets.length > 0
            ? line.checkSheets
            : defaultDocs.map((doc, idx) => ({
                ...doc,
                id: `${pageId}_${model.id}_${line.id}_${doc.id || idx}`,
                title: doc.title || doc.partName || doc.model || `${pageId === 'pfmea' ? 'PFMEA' : 'Control Plan YHB Floor'} #${idx + 1}`,
                subtitle: doc.partNo || doc.docNo || doc.line || 'Check Sheet',
                createdAt: doc.createdAt || new Date().toISOString().slice(0, 10),
              }));
        lineSheets.forEach((sheet) => {
          sheets.push({
            ...sheet,
            model: sheet.model || model.name,
            modelId: model.id,
            line: sheet.line || line.name,
            lineId: line.id,
            title: sheet.title || sheet.partName || `${model.name} - ${line.name}`,
          });
        });
      });
      return { id: model.id, name: model.name, lines: model.lines || [], sheets };
    });
  } catch {
    return [];
  }
}

function NcCheckboxMultiSelect({ value = [], options = [], onChange, placeholder = 'Select...', disabled = false, displayLabel = null }) {
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const selected = Array.isArray(value) ? value.map(String) : (value ? String(value).split(',').map((s) => s.trim()).filter(Boolean) : []);
  const selectedLabels = selected.map((item) => options.find((o) => String(o.value) === item)?.label || item);
  const label = displayLabel || (selectedLabels.length ? selectedLabels.join(', ') : placeholder);
  const showSingleButton = Boolean(displayLabel) || selectedLabels.length <= 1;

  const updateMenuPosition = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pad = 8;
    const width = Math.min(Math.max(rect.width, 190), window.innerWidth - pad * 2);
    const left = Math.max(pad, Math.min(rect.left, window.innerWidth - width - pad));
    const expectedHeight = Math.min(220, Math.max(48, options.length * 32 + 12));
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const spaceBelow = vh - rect.bottom - pad;
    const spaceAbove = rect.top - pad;
    const openAbove = spaceBelow < expectedHeight && spaceAbove >= expectedHeight;
    const maxHeight = Math.max(40, Math.min(220, openAbove ? spaceAbove : spaceBelow));
    const top = Math.max(pad, Math.min(openAbove ? rect.top - Math.min(expectedHeight, maxHeight) - 4 : rect.bottom + 4, vh - Math.min(expectedHeight, maxHeight) - pad));
    setMenuPosition({ left, width, maxHeight, top });
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    updateMenuPosition();
    const closeOutside = (e) => {
      if (!buttonRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setOpen(false);
    };
    const closeEsc = (e) => { if (e.key === 'Escape') setOpen(false); };
    const closeScroll = (e) => {
      if (menuRef.current && e?.target && menuRef.current.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', closeScroll, true);
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeEsc);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', closeScroll, true);
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeEsc);
    };
  }, [open, options.length]);

  return (
    <div className="w-full min-w-0">
      {!showSingleButton ? (
        <button
          ref={buttonRef}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((c) => !c)}
          title={selectedLabels.join('\n')}
          className={`flex flex-col w-full rounded-md border text-left leading-tight transition-colors border-blue-200 bg-blue-50/40 text-slate-800 divide-y divide-blue-200/70 overflow-hidden ${disabled ? 'cursor-default opacity-80' : 'cursor-pointer'} ${open ? 'border-blue-400 ring-1 ring-blue-100' : disabled ? '' : 'hover:border-blue-300'}`}
        >
          {selectedLabels.map((lbl, idx) => (
            <div key={idx} className="flex items-center justify-between gap-1 px-1.5 py-1 text-[11px] font-medium text-slate-800 min-h-[24px]">
              <span className="min-w-0 flex-1 whitespace-normal break-words">{lbl}</span>
              {idx === 0 && (
                <span className="flex items-center gap-0.5 shrink-0 ml-1">
                  <span className="rounded-full bg-blue-100 px-1 text-[9px] font-semibold text-blue-700">({selectedLabels.length})</span>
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
          onClick={() => !disabled && setOpen((c) => !c)}
          title={label}
          className={`flex w-full min-h-[30px] items-center justify-between gap-1 rounded-md border px-1.5 py-1 text-left text-[11px] leading-tight transition-colors ${disabled ? 'cursor-default opacity-80' : 'cursor-pointer'} ${selected.length ? 'border-blue-200 bg-blue-50/60 text-slate-800' : 'border-slate-200 bg-white text-slate-400'} ${open ? 'border-blue-400 ring-1 ring-blue-100' : disabled ? '' : 'hover:border-blue-300'}`}
        >
          <span className="min-w-0 flex-1 whitespace-normal break-words font-medium">{label}</span>
          <ChevronDown className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180 text-blue-600' : ''}`} />
        </button>
      )}
      {open && menuPosition && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          aria-multiselectable="true"
          className="overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 text-left shadow-xl ring-1 ring-slate-900/5"
          style={{ position: 'fixed', zIndex: 10000, top: menuPosition.top, left: menuPosition.left, width: menuPosition.width, maxHeight: menuPosition.maxHeight }}
        >
          {options.length === 0 ? (
            <div className="px-2 py-2 text-[11px] text-slate-400 text-center">No options available</div>
          ) : (
            options.map((option) => {
              const optionValue = String(option.value);
              const checked = selected.includes(optionValue);
              return (
                <label
                  key={optionValue}
                  className={`flex min-h-7 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-[11px] transition-colors ${checked ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-700 hover:bg-slate-50'}`}
                >
                  <input
                    className="h-3.5 w-3.5 shrink-0 accent-blue-600 cursor-pointer"
                    type="checkbox"
                    checked={checked}
                    onChange={() => onChange(checked ? selected.filter((item) => item !== optionValue) : [...selected, optionValue])}
                  />
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                </label>
              );
            })
          )}
        </div>,
        document.body
      )}
    </div>
  );
}

function storageKeyMonthly(unit, year, monthIdx) {
  return `nc_list_monthly_${unit || 'All'}_${year}_${monthIdx}`;
}

function storageKeyIndex(unit) {
  return `nc_list_index_${unit || 'All'}`;
}

const _ncMemStore = {
  indexByUnit: {},
  monthlyByKey: {},
  weeklyByUnit: {},
};

function loadIndex(unit) {
  return _ncMemStore.indexByUnit[storageKeyIndex(unit)] || null;
}

function saveIndex(unit, idx) {
  _ncMemStore.indexByUnit[storageKeyIndex(unit)] = idx;
}

function loadMonthRows(unit, year, monthIdx) {
  return _ncMemStore.monthlyByKey[storageKeyMonthly(unit, year, monthIdx)] || null;
}

function saveMonthRows(unit, year, monthIdx, rows) {
  _ncMemStore.monthlyByKey[storageKeyMonthly(unit, year, monthIdx)] = rows;
}

function buildInitialIndex(unit) {
  return [];
}

function storageKeyWeeklySheets(unit) {
  return `nc_list_weekly_sheets_${unit || 'All'}`;
}

function loadWeeklySheets(unit) {
  return _ncMemStore.weeklyByUnit[storageKeyWeeklySheets(unit)] || [];
}

function saveWeeklySheets(unit, sheets) {
  _ncMemStore.weeklyByUnit[storageKeyWeeklySheets(unit)] = sheets;
}

function getYearMonthFromDateStr(dateStr) {
  const parsed = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(parsed.getTime())) {
    const now = new Date();
    return { year: now.getFullYear(), monthIdx: now.getMonth() };
  }
  return { year: parsed.getFullYear(), monthIdx: parsed.getMonth() };
}

function syncWeeklySheetRowsToMonthly(unit, sheet, onEnsureMonthIndexed) {
  if (!sheet?.id) return;
  const { year, monthIdx } = getYearMonthFromDateStr(sheet.date);
  const existing = loadMonthRows(unit, year, monthIdx) || [];
  const otherRows = existing.filter((r) => r.weeklySheetId !== sheet.id);
  const taggedRows = (sheet.rows || []).map((r) => ({ ...r, weeklySheetId: sheet.id }));
  saveMonthRows(unit, year, monthIdx, [...taggedRows, ...otherRows]);
  onEnsureMonthIndexed?.(year, monthIdx);
}

function removeWeeklySheetRowsFromMonthly(unit, sheet) {
  if (!sheet?.id) return;
  const { year, monthIdx } = getYearMonthFromDateStr(sheet.date);
  const existing = loadMonthRows(unit, year, monthIdx);
  if (!Array.isArray(existing)) return;
  saveMonthRows(
    unit,
    year,
    monthIdx,
    existing.filter((r) => r.weeklySheetId !== sheet.id)
  );
}

function formatHumanSheetDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getWeeklySheetStatusCounts(rows = []) {
  const todayStr = getTodayDateStr();
  let open = 0;
  let closed = 0;
  let delay = 0;
  (rows || []).forEach((r) => {
    if (r.statusCA === 'Closed') {
      closed += 1;
    } else if (r.targetDateCA && r.targetDateCA < todayStr) {
      delay += 1;
    } else {
      open += 1;
    }
  });
  return { open, closed, delay };
}

function ImagePopup({ images, onClose, onSave }) {
  const [localImages, setLocalImages] = useState(images || []);
  const [activeIdx, setActiveIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const fileRef = useRef(null);

  const handleAddImages = (e) => {
    Array.from(e.target.files || []).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => setLocalImages((p) => [...p, { src: ev.target.result, name: file.name }]);
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleDelete = (idx) => {
    setLocalImages((p) => p.filter((_, i) => i !== idx));
    setActiveIdx((p) => Math.max(0, p - 1));
  };

  const active = localImages[activeIdx];

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative flex flex-col w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-blue-600" />
            <span className="font-bold text-slate-800 text-sm">Evidence Images</span>
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700">
              {localImages.length} {localImages.length === 1 ? 'image' : 'images'}
            </span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 transition">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0 overflow-hidden">
          <div className="flex flex-col w-28 shrink-0 border-r border-slate-200 bg-slate-50 overflow-y-auto gap-2 p-2">
            {localImages.map((img, idx) => (
              <div key={idx}
                className={`relative rounded-lg overflow-hidden border-2 cursor-pointer transition ${activeIdx === idx ? 'border-blue-500 shadow-md' : 'border-transparent hover:border-slate-300'}`}
                onClick={() => setActiveIdx(idx)}>
                <img src={img.src} alt={img.name || `Img ${idx + 1}`} className="w-full h-20 object-cover" />
                <button type="button" onClick={(e) => { e.stopPropagation(); handleDelete(idx); }}
                  className="absolute top-1 right-1 rounded-full bg-red-500 text-white p-0.5 hover:bg-red-600">
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1 h-20 rounded-lg border-2 border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/40 text-slate-400 hover:text-blue-500 transition text-[10px] font-bold">
              <Plus className="h-5 w-5" /><span>Add</span>
            </button>
          </div>

          <div className="flex flex-1 flex-col min-h-0">
            {active ? (
              <>
                <div className="flex items-center gap-1.5 px-4 py-2 border-b border-slate-100 bg-white">
                  <button type="button" onClick={() => setZoom((z) => Math.max(0.3, z - 0.2))} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"><ZoomOut className="h-4 w-4" /></button>
                  <span className="text-xs font-bold text-slate-600 w-12 text-center">{Math.round(zoom * 100)}%</span>
                  <button type="button" onClick={() => setZoom((z) => Math.min(3, z + 0.2))} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"><ZoomIn className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setZoom(1)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"><RotateCcw className="h-4 w-4" /></button>
                  <span className="ml-2 text-[11px] text-slate-400 truncate max-w-[180px]">{active.name}</span>
                </div>
                <div className="flex flex-1 min-h-0 overflow-auto items-center justify-center bg-slate-100 p-4">
                  <img src={active.src} alt={active.name}
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'center', transition: 'transform 0.15s' }}
                    className="max-w-full max-h-full object-contain rounded-lg shadow-md" />
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-400">
                <ImageIcon className="h-12 w-12 opacity-30" />
                <p className="text-sm font-semibold">No images yet</p>
                <button type="button" onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition">
                  <Upload className="h-3.5 w-3.5" />Upload Image
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 bg-slate-50">
          <button type="button" onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 transition shadow-xs">
            <Upload className="h-3.5 w-3.5 text-blue-600" />Add More Images
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 transition">Cancel</button>
            <button type="button" onClick={() => { onSave(localImages); onClose(); }}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95">
              <Save className="h-3.5 w-3.5" />Save Images
            </button>
          </div>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleAddImages} />
      </div>
    </div>
  );
}

function EvidenceCell({ value, images = [], files = [], onValueChange, onImagesChange, onFilesChange, compact = false, readOnly = false }) {
  const [popupOpen, setPopupOpen] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const handleSelect = (opt) => {
    onValueChange(opt);
    setDropOpen(false);
    if (opt === 'Image Upload' || opt === 'File Upload') {
      setUploadModalOpen(true);
    }
  };

  const handleUploadTypeSelect = (type, payload) => {
    if (type === 'image') {
      const selectedFiles = Array.isArray(payload) ? payload : [payload];
      Promise.all(selectedFiles.map((file) => new Promise((res) => {
        const reader = new FileReader();
        reader.onload = (ev) => res({ src: ev.target.result, name: file.name });
        reader.readAsDataURL(file);
      }))).then((newImgs) => {
        onImagesChange([...(images || []), ...newImgs]);
        onValueChange('Image Upload');
        setUploadModalOpen(false);
        setPopupOpen(true);
      });
    } else if (payload) {
      const file = payload;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const newDoc = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          type,
          size: file.size,
          src: ev.target.result,
        };
        onFilesChange?.([...(files || []), newDoc]);
        onValueChange('File Upload');
        setUploadModalOpen(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const imageCount = images?.length || 0;
  const fileCount = files?.length || 0;
  const totalCount = imageCount + fileCount;
  const isUpload = value === 'Image Upload' || value === 'File Upload' || totalCount > 0;
  const isNA = value === 'Not Available';
  const label = isUpload
    ? `Upload${totalCount > 0 ? ` (${totalCount})` : ''}`
    : value || 'Select...';

  return (
    <div className={`relative flex flex-col items-center gap-1 ${compact ? 'min-w-0' : 'min-w-[118px]'}`}>
      {!readOnly && (
        <div className="relative w-full">
          <button type="button" onClick={() => setDropOpen((o) => !o)}
            className={`flex w-full items-center justify-between gap-1 rounded-lg border ${compact ? 'px-1 py-1 text-[9px]' : 'px-2 py-1.5 text-[11px]'} font-bold transition cursor-pointer ${
              isUpload ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
              : isNA ? 'border-slate-300 bg-slate-50 text-slate-500 hover:bg-slate-100'
              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>
            <span className="truncate">{label}</span>
            <ChevronDown className="h-3 w-3 shrink-0" />
          </button>
          {dropOpen && (
            <div className="absolute left-0 top-full mt-1 z-50 w-44 bg-white rounded-xl shadow-xl border border-slate-200 py-1 text-xs font-semibold">
              <button type="button" onClick={() => handleSelect('File Upload')}
                className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-50 hover:text-blue-700 text-slate-700 transition cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-blue-600" />Upload Evidence
              </button>
              <button type="button" onClick={() => handleSelect('Not Available')}
                className="flex w-full items-center gap-2 px-3 py-2 hover:bg-slate-100 text-slate-500 transition cursor-pointer">
                <X className="h-3.5 w-3.5 text-slate-400" />Not Available
              </button>
            </div>
          )}
        </div>
      )}
      {readOnly && totalCount === 0 && (
        <span className="text-[11px] text-slate-400">{isNA ? 'Not Available' : '-'}</span>
      )}

      {imageCount > 0 && (
        <button type="button" onClick={() => setPopupOpen(true)}
          className="relative flex w-full items-center justify-center overflow-hidden rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 transition cursor-pointer" title="Edit / view images">
          <img src={images[0].src} alt="evidence" className="h-14 w-full object-cover" />
          {imageCount > 1 && (
            <span className="absolute bottom-1 right-1 rounded-full bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.5">+{imageCount - 1}</span>
          )}
        </button>
      )}

      {fileCount > 0 && (
        <div className="w-full space-y-1">
          {files.map((f) => {
            const Icon = f.type === 'pdf' ? FileText : f.type === 'ppt' ? Presentation : FileSpreadsheet;
            const badgeCls = f.type === 'pdf'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : f.type === 'ppt'
                ? 'border-amber-200 bg-amber-50 text-amber-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700';
            return (
              <div key={f.id || f.name} className={`flex items-center justify-between gap-1 rounded-md border px-1.5 py-1 text-[10px] font-semibold ${badgeCls}`}>
                <a
                  href={f.src}
                  download={f.name}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 min-w-0 flex-1 truncate hover:underline"
                  title={f.name}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{f.name}</span>
                </a>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onFilesChange?.(files.filter((item) => (item.id || item.name) !== (f.id || f.name)))}
                    className="shrink-0 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Remove file"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!readOnly && isUpload && (
        <button type="button" onClick={() => setUploadModalOpen(true)}
          className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-blue-300 bg-blue-50/50 hover:bg-blue-100 text-blue-600 text-[10px] font-bold py-1.5 transition cursor-pointer">
          <Upload className="h-3 w-3" />{totalCount > 0 ? 'Add More' : 'Upload'}
        </button>
      )}

      <FileUploadSelectionModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onSelectType={handleUploadTypeSelect}
        columnTitle="Evidence"
        maxFileSizeMb={50}
        includeVideo={false}
      />

      {popupOpen && (
        <ImagePopup images={images || []} onClose={() => setPopupOpen(false)}
          onSave={(imgs) => { onImagesChange(imgs); setPopupOpen(false); }} />
      )}
    </div>
  );
}

function TextCell({ value, onChange, placeholder = '', centered = false, disabled = false }) {
  const textareaRef = useRef(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(28, el.scrollHeight)}px`;
  };

  useLayoutEffect(() => {
    adjustHeight();
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      value={value || ''}
      disabled={disabled}
      onChange={(e) => {
        onChange(e.target.value);
        adjustHeight();
      }}
      onInput={adjustHeight}
      placeholder={disabled ? '' : placeholder}
      rows={1}
      style={{ ...(centered ? { textAlign: 'center' } : {}), overflow: 'hidden' }}
      className="w-full resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-1 py-1 text-[11px] leading-snug text-slate-800 whitespace-pre-wrap break-words focus:border-blue-300 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-300 transition placeholder-slate-300 disabled:cursor-default"
    />
  );
}

function emptyRow(id) {
  return {
    id,
    auditDate: '',
    departments: [],
    sections: [],
    lineAreas: [],
    lineAreaName: '',
    controlPlan: '',
    controlPlanLink: null,
    pfmea: '',
    pfmeaLink: null,
    processName: '',
    observations: '',
    evidence1Value: '',
    evidence1Images: [],
    evidence1Files: [],
    preventiveActions: '',
    evidence2Value: '',
    evidence2Images: [],
    evidence2Files: [],
    targetDateCA: '',
    targetDatePA: '',
    resp: '',
    respUnits: [],
    respDeptsByUnit: {},
    respStaffByUnit: {},
    statusCA: '',
    statusPA: '',
    verification: '',
  };
}

function filterNcRowsByTab(rows = [], statusTab = 'opened') {
  return (rows || []).filter((r) => {
    const eff = computeEffectiveNcStatus(r.auditDate, r.targetDateCA, r.statusCA);
    return statusTab === 'closed' ? eff === 'Closed' : eff !== 'Closed';
  });
}

function NcStatusSubTabs({ statusTab = 'opened', onChange, rows = null }) {
  const openCount = Array.isArray(rows) ? filterNcRowsByTab(rows, 'opened').length : null;
  const closedCount = Array.isArray(rows) ? filterNcRowsByTab(rows, 'closed').length : null;
  return (
    <div className="inline-flex items-center gap-1.5 rounded-xl bg-white p-1 border border-slate-200 shadow-2xs shrink-0">
      {[
        { id: 'opened', label: 'Opened', count: openCount },
        { id: 'closed', label: 'Closed', count: closedCount },
      ].map((tab) => {
        const active = statusTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange?.(tab.id)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
              active
                ? tab.id === 'opened'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== null && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function computeEffectiveNcStatus(auditDate, targetDate, currentStatus) {
  let st = String(currentStatus || '').trim();
  if (st.toLowerCase() === 'in progress' || st.toLowerCase() === 'in-progress') {
    st = 'Delay';
  }
  if (st === 'Closed') return 'Closed';
  const todayStr = getTodayDateStr();
  if (targetDate && String(targetDate).trim() !== '' && String(targetDate).trim() < todayStr) {
    return 'Delay';
  }
  if (auditDate && String(auditDate).trim() !== '' && (!st || st === '-')) {
    return 'Open';
  }
  return st;
}

function isUserRowResponsible(user, row) {
  if (!user || !row) return false;
  const userIds = [user.id, user._id, user.employeeId, user.code]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const respIds = Array.isArray(row.responsibleUserIds) ? row.responsibleUserIds : [];
  if (respIds.some((id) => userIds.includes(String(id).trim().toLowerCase()))) {
    return true;
  }
  const userNames = [user.name, user.fullName, user.username, user.employeeId]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const staffMap = row.respStaffByUnit || {};
  const allStaff = Object.values(staffMap).flat().filter(Boolean);
  return allStaff.some((s) => {
    const sn = String(s).trim().toLowerCase();
    return userNames.some((un) => sn === un || (un.length >= 4 && (sn.includes(un) || un.includes(sn))));
  });
}

function isUserSheetCreatorOrAdmin(user, sheet, row) {
  if (!user) return false;
  if (user.isAdmin) return true;
  const uName = String(user.name || '').trim().toLowerCase();
  const uEmp = String(user.employeeId || '').trim().toLowerCase();
  const sheetCreatorName = String(sheet?.createdBy?.name || '').trim().toLowerCase();
  const sheetCreatorCode = String(sheet?.createdBy?.code || '').trim().toLowerCase();
  const rowCreator = String(row?.createdBy || '').trim().toLowerCase();
  if (uEmp && sheetCreatorCode && uEmp === sheetCreatorCode) return true;
  if (uName && sheetCreatorName && uName === sheetCreatorName) return true;
  if (uName && rowCreator && uName === rowCreator) return true;
  return false;
}

function NCDataTable({
  rows = [],
  sheet = null,
  readOnly = false,
  showMonthColumn = false,
  employees = [],
  onUpdateRow,
  onUpdateRowFields,
  onDeleteRow,
  onAddRow,
  addRowLabel = 'Add Row',
  emptyMessage = 'No NC records found.',
}) {
  const currentUser = getCurrentAuditUser();
  const [pePicker, setPePicker] = useState({ isOpen: false, rowId: null, pageId: 'control-plan', selectedModelId: '' });
  const [peViewer, setPeViewer] = useState({ pageId: 'control-plan', doc: null });
  const [peRemoveConfirm, setPeRemoveConfirm] = useState({ isOpen: false, rowId: null, pageId: 'control-plan' });
  const [staffPicker, setStaffPicker] = useState({
    isOpen: false,
    rowId: null,
    unitKey: '__default__',
    search: '',
    showCustomInput: false,
    customName: '',
  });

  const pePickerModels = useMemo(() => {
    if (!pePicker.isOpen) return [];
    return loadPeModelsByPage(pePicker.pageId);
  }, [pePicker.isOpen, pePicker.pageId]);

  const unitOptions = useMemo(() => PDCA_UNITS.map((u) => ({ value: u, label: u })), []);
  const departmentOptions = useMemo(() => PDCA_DEPARTMENTS.map((d) => ({ value: d, label: d })), []);

  const extractSectionLabel = (s) =>
    typeof s === 'string' ? s.trim() : String(s?.name || s?.section || '').trim();

  const extractLineLabel = (l) =>
    typeof l === 'string' ? l.trim() : String(l?.name || l?.lineName || '').trim();

  const getSectionOptionsForRow = (row) => {
    const depts = Array.isArray(row.departments) ? row.departments : [];
    const rawSecs = depts.length > 0
      ? depts.flatMap((d) => getSectionsForDepartment(d, VERIFIED_SECTIONS_WITH_LINES))
      : VERIFIED_SECTIONS_WITH_LINES;
    const uniqueNames = Array.from(new Set(rawSecs.map(extractSectionLabel).filter(Boolean)));
    return uniqueNames.map((s) => ({ value: s, label: s }));
  };

  const getLineAreaOptionsForRow = (row) => {
    const secs = Array.isArray(row.sections) ? row.sections : [];
    const depts = Array.isArray(row.departments) ? row.departments : [];
    let rawLines = [];
    if (secs.length > 0) {
      rawLines = secs.flatMap((s) => getLineAreasForSection(s, VERIFIED_SECTIONS_WITH_LINES));
    } else if (depts.length > 0) {
      const deptSecs = depts.flatMap((d) => getSectionsForDepartment(d, VERIFIED_SECTIONS_WITH_LINES));
      rawLines = deptSecs.flatMap((s) => (Array.isArray(s?.lines) ? s.lines : getLineAreasForSection(extractSectionLabel(s), VERIFIED_SECTIONS_WITH_LINES)));
    } else {
      rawLines = VERIFIED_SECTIONS_WITH_LINES.flatMap((s) => s.lines || []);
    }
    const uniqueNames = Array.from(new Set(rawLines.map(extractLineLabel).filter(Boolean)));
    return uniqueNames.map((l) => ({ value: l, label: l }));
  };

  const hdr = 'border border-slate-700 bg-slate-800 text-white text-[10px] font-bold uppercase tracking-wide px-1.5 py-2 text-center align-middle';
  const sub = 'border border-slate-600 bg-slate-700 text-white text-[10px] font-bold px-1.5 py-1.5 text-center align-middle';
  const dc = 'border border-slate-200 px-1.5 py-1 align-top text-center';
  const totalCols = showMonthColumn ? 21 : 20;

  const colWidths = useMemo(() => {
    const maxLineLen = (vals) =>
      vals.reduce((max, v) => {
        const lines = String(v || '').split(/\r?\n/);
        const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);
        return Math.max(max, longest);
      }, 0);
    const fit = (vals, minPx, maxPx, charPx = 6.5, padPx = 26) =>
      Math.min(maxPx, Math.max(minPx, Math.ceil(maxLineLen(vals) * charPx + padPx)));

    const list = Array.isArray(rows) ? rows : [];
    const respUnitVals = list.flatMap((r) => (Array.isArray(r.respUnits) ? r.respUnits : []));
    const respDeptVals = list.flatMap((r) => Object.values(r.respDeptsByUnit || {}).flat());
    const respStaffVals = list.flatMap((r) => [...Object.values(r.respStaffByUnit || {}).flat(), r.resp || '']);

    return {
      sNo: 44,
      month: fit(list.map((r) => r._monthLabel), 95, 140),
      auditDate: 124,
      dept: fit(list.map((r) => (r.departments || []).join(', ')), 145, 220),
      section: fit(list.map((r) => (r.sections || []).join(', ')), 155, 240),
      lineArea: fit(list.map((r) => (r.lineAreas || []).join(', ') || r.lineAreaName), 150, 240),
      controlPlan: fit(list.map((r) => r.controlPlanLink ? `${r.controlPlanLink.title} (${r.controlPlanLink.line || ''})` : r.controlPlan), 155, 250),
      pfmea: fit(list.map((r) => r.pfmeaLink ? `${r.pfmeaLink.title} (${r.pfmeaLink.line || ''})` : r.pfmea), 155, 250),
      processName: fit(list.map((r) => r.processName), 140, 260),
      observations: fit(list.map((r) => r.observations), 185, 320),
      evidence1: fit(list.map((r) => r.evidence1Value), 140, 210),
      preventiveActions: fit(list.map((r) => r.preventiveActions), 185, 320),
      evidence2: fit(list.map((r) => r.evidence2Value), 140, 210),
      targetCA: 124,
      targetPA: 124,
      respUnit: fit(respUnitVals, 115, 165),
      respDept: fit(respDeptVals, 130, 210),
      respStaff: fit(respStaffVals, 165, 260),
      statusCA: 96,
      statusPA: 96,
      verification: fit(list.map((r) => r.verification), 130, 230),
    };
  }, [rows]);

  const totalTableWidth =
    colWidths.sNo +
    (showMonthColumn ? colWidths.month : 0) +
    colWidths.auditDate +
    colWidths.dept +
    colWidths.section +
    colWidths.lineArea +
    colWidths.controlPlan +
    colWidths.pfmea +
    colWidths.processName +
    colWidths.observations +
    colWidths.evidence1 +
    colWidths.preventiveActions +
    colWidths.evidence2 +
    colWidths.targetCA +
    colWidths.targetPA +
    colWidths.respUnit +
    colWidths.respDept +
    colWidths.respStaff +
    colWidths.statusCA +
    colWidths.statusPA +
    colWidths.verification;

  return (
    <>
      <div className="h-full overflow-auto rounded-xl border border-slate-300 bg-white shadow-sm">
        <div style={{ minWidth: `${totalTableWidth}px` }}>
          <table className="w-full border-collapse table-fixed text-[11px]">
            <colgroup>
              <col style={{ width: `${colWidths.sNo}px` }} />
              {showMonthColumn && <col style={{ width: `${colWidths.month}px` }} />}
              <col style={{ width: `${colWidths.auditDate}px` }} />
              <col style={{ width: `${colWidths.dept}px` }} />
              <col style={{ width: `${colWidths.section}px` }} />
              <col style={{ width: `${colWidths.lineArea}px` }} />
              <col style={{ width: `${colWidths.controlPlan}px` }} />
              <col style={{ width: `${colWidths.pfmea}px` }} />
              <col style={{ width: `${colWidths.processName}px` }} />
              <col style={{ width: `${colWidths.observations}px` }} />
              <col style={{ width: `${colWidths.evidence1}px` }} />
              <col style={{ width: `${colWidths.preventiveActions}px` }} />
              <col style={{ width: `${colWidths.evidence2}px` }} />
              <col style={{ width: `${colWidths.targetCA}px` }} />
              <col style={{ width: `${colWidths.targetPA}px` }} />
              <col style={{ width: `${colWidths.respUnit}px` }} />
              <col style={{ width: `${colWidths.respDept}px` }} />
              <col style={{ width: `${colWidths.respStaff}px` }} />
              <col style={{ width: `${colWidths.statusCA}px` }} />
              <col style={{ width: `${colWidths.statusPA}px` }} />
              <col style={{ width: `${colWidths.verification}px` }} />
            </colgroup>
            <thead>
              <tr>
                <th className={hdr} rowSpan={2}>S No.</th>
                {showMonthColumn && <th className={hdr} rowSpan={2}>Month</th>}
                <th className={hdr} rowSpan={2}>Audit Date</th>
                <th className={hdr} rowSpan={2}>Department</th>
                <th className={hdr} rowSpan={2}>Section</th>
                <th className={hdr} rowSpan={2}>Line / Area Name</th>
                <th className={hdr} rowSpan={2}>Control Plan</th>
                <th className={hdr} rowSpan={2}>PFMEA</th>
                <th className={hdr} rowSpan={2}>Process Name</th>
                <th className={hdr} rowSpan={2}>Observations</th>
                <th className={hdr} rowSpan={2}>Evidence</th>
                <th className={hdr} rowSpan={2}>Preventive Actions</th>
                <th className={hdr} rowSpan={2}>Evidence</th>
                <th className={hdr} colSpan={2}>Target Date</th>
                <th className={hdr} colSpan={3}>Responsible Person</th>
                <th className={hdr} colSpan={3}>Status</th>
              </tr>
              <tr>
                <th className={sub}>CA</th>
                <th className={sub}>PA</th>
                <th className={sub}>Unit</th>
                <th className={sub}>Dept</th>
                <th className={sub}>Staff Name *</th>
                <th className={sub}>CA</th>
                <th className={sub}>PA</th>
                <th className={sub}>Verification</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const isSheetAdminOrCreator = isUserSheetCreatorOrAdmin(currentUser, sheet, null);
                const visibleRows = isSheetAdminOrCreator
                  ? rows
                  : rows.filter((r) => isUserSheetCreatorOrAdmin(currentUser, sheet, r) || isUserRowResponsible(currentUser, r));
                return visibleRows.map((row, idx) => {
                const respUnits = Array.isArray(row.respUnits) ? row.respUnits : [];
                const unitKeys = respUnits.length > 0 ? respUnits : ['__default__'];
                const deptsByUnit = row.respDeptsByUnit || {};
                const staffByUnit = row.respStaffByUnit || {};
                const isAdminOrCreator = isUserSheetCreatorOrAdmin(currentUser, sheet, row);
                const isResponsible = isUserRowResponsible(currentUser, row);
                const canEditGeneral = !readOnly && isAdminOrCreator;
                const canEditRespCols = !readOnly && (isAdminOrCreator || isResponsible);
                const effectiveStatusCA = computeEffectiveNcStatus(row.auditDate, row.targetDateCA, row.statusCA);
                const effectiveStatusPA = computeEffectiveNcStatus(row.auditDate, row.targetDatePA, row.statusPA);

                return (
                  <tr key={`${row._monthLabel || 'row'}-${row.id}`} className="hover:bg-blue-50/30 group/row transition">
                    <td className={`${dc} text-slate-500 font-bold`}>
                      <div className="flex flex-col items-center gap-1">
                        <span>{idx + 1}</span>
                        {canEditGeneral && onDeleteRow && (
                          <button
                            type="button"
                            onClick={() => onDeleteRow(row.id)}
                            className="opacity-0 group-hover/row:opacity-100 p-0.5 rounded text-red-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                            title="Delete row"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    {showMonthColumn && (
                      <td className={`${dc} font-bold text-blue-700 !align-middle`}>{row._monthLabel || '-'}</td>
                    )}
                    <td className={dc}>
                      <input
                        type="date"
                        disabled={!canEditGeneral}
                        value={row.auditDate || ''}
                        onChange={(e) => onUpdateRow?.(row.id, 'auditDate', e.target.value)}
                        className="w-full rounded border border-transparent bg-transparent text-[11px] text-slate-800 focus:border-blue-300 focus:bg-white focus:outline-none px-1 py-1 cursor-pointer disabled:cursor-default"
                      />
                    </td>
                    <td className={dc}>
                      <NcCheckboxMultiSelect
                        disabled={!canEditGeneral}
                        value={row.departments || []}
                        options={departmentOptions}
                        placeholder="Dept..."
                        onChange={(vals) => onUpdateRowFields?.(row.id, { departments: vals })}
                      />
                    </td>
                    <td className={dc}>
                      <NcCheckboxMultiSelect
                        disabled={!canEditGeneral}
                        value={row.sections || []}
                        options={getSectionOptionsForRow(row)}
                        placeholder="Section..."
                        onChange={(vals) => onUpdateRowFields?.(row.id, { sections: vals })}
                      />
                    </td>
                    <td className={dc}>
                      <NcCheckboxMultiSelect
                        disabled={!canEditGeneral}
                        value={row.lineAreas || (row.lineAreaName ? [row.lineAreaName] : [])}
                        options={getLineAreaOptionsForRow(row)}
                        placeholder="Line/Area..."
                        onChange={(vals) => onUpdateRowFields?.(row.id, { lineAreas: vals, lineAreaName: vals.join(', ') })}
                      />
                    </td>
                    <td className={dc}>
                      {row.controlPlanLink ? (
                        <div className="flex items-center justify-between gap-1.5 w-full min-h-[30px] px-1">
                          <button
                            type="button"
                            onClick={() => setPeViewer({ pageId: 'control-plan', doc: row.controlPlanLink })}
                            className="text-left text-[11px] font-bold text-blue-600 hover:text-blue-800 underline underline-offset-2 whitespace-normal break-words leading-snug cursor-pointer flex-1 min-w-0"
                            title={`Open ${row.controlPlanLink.title}`}
                          >
                            {row.controlPlanLink.title}
                            {row.controlPlanLink.line ? ` (${row.controlPlanLink.line})` : ''}
                          </button>
                          {canEditGeneral && (
                            <button
                              type="button"
                              onClick={() => setPeRemoveConfirm({ isOpen: true, rowId: row.id, pageId: 'control-plan' })}
                              className="shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                              title="Remove attached Control Plan"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1 w-full min-h-[30px] px-1">
                          <span className="text-[11px] text-slate-400 truncate flex-1 min-w-0">
                            {row.controlPlan || (canEditGeneral ? 'Select Control Plan' : '-')}
                          </span>
                          {canEditGeneral && (
                            <button
                              type="button"
                              onClick={() => setPePicker({ isOpen: true, rowId: row.id, pageId: 'control-plan', selectedModelId: '' })}
                              className="shrink-0 inline-flex items-center justify-center rounded border border-slate-300 bg-slate-50 hover:bg-blue-50 px-1.5 py-1 text-slate-700 cursor-pointer"
                              title="Select Control Plan from PE-Documents"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className={dc}>
                      {row.pfmeaLink ? (
                        <div className="flex items-center justify-between gap-1.5 w-full min-h-[30px] px-1">
                          <button
                            type="button"
                            onClick={() => setPeViewer({ pageId: 'pfmea', doc: row.pfmeaLink })}
                            className="text-left text-[11px] font-bold text-blue-600 hover:text-blue-800 underline underline-offset-2 whitespace-normal break-words leading-snug cursor-pointer flex-1 min-w-0"
                            title={`Open ${row.pfmeaLink.title}`}
                          >
                            {row.pfmeaLink.title}
                            {row.pfmeaLink.line ? ` (${row.pfmeaLink.line})` : ''}
                          </button>
                          {canEditGeneral && (
                            <button
                              type="button"
                              onClick={() => setPeRemoveConfirm({ isOpen: true, rowId: row.id, pageId: 'pfmea' })}
                              className="shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                              title="Remove attached PFMEA"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1 w-full min-h-[30px] px-1">
                          <span className="text-[11px] text-slate-400 truncate flex-1 min-w-0">
                            {row.pfmea || (canEditGeneral ? 'Select PFMEA' : '-')}
                          </span>
                          {canEditGeneral && (
                            <button
                              type="button"
                              onClick={() => setPePicker({ isOpen: true, rowId: row.id, pageId: 'pfmea', selectedModelId: '' })}
                              className="shrink-0 inline-flex items-center justify-center rounded border border-slate-300 bg-slate-50 hover:bg-blue-50 px-1.5 py-1 text-slate-700 cursor-pointer"
                              title="Select PFMEA from PE-Documents"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className={dc}>
                      <TextCell disabled={!canEditGeneral} value={row.processName} onChange={(v) => onUpdateRow?.(row.id, 'processName', v)} placeholder="Process..." />
                    </td>
                    <td className={dc}>
                      <TextCell disabled={!canEditGeneral} value={row.observations} onChange={(v) => onUpdateRow?.(row.id, 'observations', v)} placeholder="Describe observation..." />
                    </td>
                    <td className={dc}>
                      <EvidenceCell
                        readOnly={!canEditGeneral}
                        value={row.evidence1Value}
                        images={row.evidence1Images}
                        files={row.evidence1Files || []}
                        onValueChange={(v) => onUpdateRow?.(row.id, 'evidence1Value', v)}
                        onImagesChange={(imgs) => onUpdateRow?.(row.id, 'evidence1Images', imgs)}
                        onFilesChange={(fls) => onUpdateRow?.(row.id, 'evidence1Files', fls)}
                      />
                    </td>
                    <td className={dc}>
                      <TextCell disabled={!canEditRespCols} value={row.preventiveActions} onChange={(v) => onUpdateRow?.(row.id, 'preventiveActions', v)} placeholder="Actions taken..." />
                    </td>
                    <td className={dc}>
                      <EvidenceCell
                        readOnly={!canEditRespCols}
                        value={row.evidence2Value}
                        images={row.evidence2Images}
                        files={row.evidence2Files || []}
                        onValueChange={(v) => onUpdateRow?.(row.id, 'evidence2Value', v)}
                        onImagesChange={(imgs) => onUpdateRow?.(row.id, 'evidence2Images', imgs)}
                        onFilesChange={(fls) => onUpdateRow?.(row.id, 'evidence2Files', fls)}
                      />
                    </td>
                    <td className={dc}>
                      <input
                        type="date"
                        disabled={!canEditRespCols}
                        value={row.targetDateCA || ''}
                        onChange={(e) => onUpdateRow?.(row.id, 'targetDateCA', e.target.value)}
                        className="w-full rounded border border-transparent bg-transparent text-[11px] text-slate-800 focus:border-blue-300 focus:bg-white focus:outline-none px-1 py-1 cursor-pointer disabled:cursor-default"
                      />
                    </td>
                    <td className={dc}>
                      <input
                        type="date"
                        disabled={!canEditRespCols}
                        value={row.targetDatePA || ''}
                        onChange={(e) => onUpdateRow?.(row.id, 'targetDatePA', e.target.value)}
                        className="w-full rounded border border-transparent bg-transparent text-[11px] text-slate-800 focus:border-blue-300 focus:bg-white focus:outline-none px-1 py-1 cursor-pointer disabled:cursor-default"
                      />
                    </td>

                    {/* Responsible Person: Unit | Dept | Staff Name * (divided horizontally when multiple Units selected) */}
                    <td colSpan={3} className="border border-slate-200 p-0 align-top">
                      <div className="divide-y divide-slate-200">
                        {unitKeys.map((uKey, uIdx) => {
                          const isDefaultSlot = uKey === '__default__';
                          const rowDepts = Array.isArray(deptsByUnit[uKey]) ? deptsByUnit[uKey] : [];
                          const rowStaff = Array.isArray(staffByUnit[uKey]) ? staffByUnit[uKey] : [];
                          return (
                            <div
                              key={`${uKey}-${uIdx}`}
                              className="grid divide-x divide-slate-200"
                              style={{ gridTemplateColumns: `${colWidths.respUnit}px ${colWidths.respDept}px ${colWidths.respStaff}px` }}
                            >
                              {/* Unit */}
                              <div className="p-1 flex items-center">
                                {uIdx === 0 || isDefaultSlot ? (
                                  <NcCheckboxMultiSelect
                                    disabled={!canEditGeneral}
                                    value={respUnits}
                                    options={unitOptions}
                                    placeholder="Unit..."
                                    displayLabel={respUnits.length > 0 && !isDefaultSlot ? uKey : null}
                                    onChange={(nextUnits) => {
                                      const prevUnits = respUnits;
                                      const nextDeptsByUnit = { ...deptsByUnit };
                                      const nextStaffByUnit = { ...staffByUnit };
                                      if (prevUnits.length === 0 && nextUnits.length > 0 && nextDeptsByUnit.__default__) {
                                        nextDeptsByUnit[nextUnits[0]] = nextDeptsByUnit.__default__;
                                        delete nextDeptsByUnit.__default__;
                                      }
                                      if (prevUnits.length === 0 && nextUnits.length > 0 && nextStaffByUnit.__default__) {
                                        nextStaffByUnit[nextUnits[0]] = nextStaffByUnit.__default__;
                                        delete nextStaffByUnit.__default__;
                                      }
                                      onUpdateRowFields?.(row.id, {
                                        respUnits: nextUnits,
                                        respDeptsByUnit: nextDeptsByUnit,
                                        respStaffByUnit: nextStaffByUnit,
                                      });
                                    }}
                                  />
                                ) : (
                                  <NcCheckboxMultiSelect
                                    disabled={!canEditGeneral}
                                    value={respUnits}
                                    options={unitOptions}
                                    placeholder="Unit..."
                                    displayLabel={uKey}
                                    onChange={(nextUnits) => onUpdateRowFields?.(row.id, { respUnits: nextUnits })}
                                  />
                                )}
                              </div>
                              {/* Dept */}
                              <div className="p-1 flex items-center">
                                <NcCheckboxMultiSelect
                                  disabled={!canEditGeneral}
                                  value={rowDepts}
                                  options={departmentOptions}
                                  placeholder="Dept..."
                                  onChange={(nextDepts) => {
                                    onUpdateRowFields?.(row.id, {
                                      respDeptsByUnit: { ...deptsByUnit, [uKey]: nextDepts },
                                    });
                                  }}
                                />
                              </div>
                              {/* Staff Name * */}
                              <div className="p-1 flex flex-col justify-center gap-1 min-w-0">
                                {rowStaff.length > 0 ? (
                                  <div className="space-y-0.5">
                                    {rowStaff.map((stName) => (
                                      <div key={stName} className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-800 uppercase">
                                        <span className="whitespace-normal break-words flex-1 text-left" title={stName}>{stName}</span>
                                        {canEditGeneral && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const nextStaff = rowStaff.filter((s) => s !== stName);
                                              onUpdateRowFields?.(row.id, {
                                                respStaffByUnit: { ...staffByUnit, [uKey]: nextStaff },
                                              });
                                            }}
                                            className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                                            title="Remove staff"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : !canEditGeneral ? (
                                  <span className="text-[11px] text-slate-400">{row.resp || '-'}</span>
                                ) : null}
                                {canEditGeneral && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStaffPicker({
                                        isOpen: true,
                                        rowId: row.id,
                                        unitKey: uKey,
                                        search: '',
                                        showCustomInput: false,
                                        customName: '',
                                      })
                                    }
                                    className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline text-center cursor-pointer"
                                  >
                                    + Add Employee
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>

                    {[
                      { field: 'statusCA', effective: effectiveStatusCA },
                      { field: 'statusPA', effective: effectiveStatusPA },
                    ].map(({ field, effective }) => (
                      <td key={field} className={`${dc} !align-middle !text-center`}>
                        <select
                          disabled={!canEditGeneral}
                          value={effective || ''}
                          onChange={(e) => {
                            if (e.target.value === 'Closed' && !isAdminOrCreator) return;
                            onUpdateRow?.(row.id, field, e.target.value);
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-1 py-1.5 text-center text-[11px] text-slate-700 focus:border-blue-400 focus:outline-none cursor-pointer disabled:cursor-default disabled:bg-slate-50"
                        >
                          <option value="">-</option>
                          <option value="Open">Open</option>
                          <option value="Delay">Delay</option>
                          <option value="Closed" disabled={!isAdminOrCreator}>Closed</option>
                        </select>
                      </td>
                    ))}
                    <td className={`${dc} !align-middle !text-center`}>
                      <TextCell disabled={!canEditGeneral} centered value={row.verification} onChange={(v) => onUpdateRow?.(row.id, 'verification', v)} placeholder="Verified by..." />
                    </td>
                  </tr>
                );
              });
              })()}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={totalCols} className="py-10 text-center text-xs text-slate-400 font-semibold">
                    {emptyMessage}
                  </td>
                </tr>
              )}
              {!readOnly && onAddRow && (
                <tr>
                  <td colSpan={totalCols} className="border border-slate-200 px-3 py-2 bg-slate-50">
                    <button
                      type="button"
                      onClick={onAddRow}
                      className="flex items-center gap-1.5 rounded-lg border border-dashed border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-600 hover:border-blue-500 hover:bg-blue-50 transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{addRowLabel}</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {pePicker.isOpen && (
        <div
          className="fixed inset-0 z-[310] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPePicker({ isOpen: false, rowId: null, pageId: 'control-plan', selectedModelId: '' });
          }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Attach {pePicker.pageId === 'pfmea' ? 'PFMEA' : 'Control Plan'} (PE-Documents)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Select a Model from {pePicker.pageId === 'pfmea' ? 'PFMEA' : 'Control Plan YHB Floor'} to view all Line sheets
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPePicker({ isOpen: false, rowId: null, pageId: 'control-plan', selectedModelId: '' })}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Model</label>
                <select
                  value={pePicker.selectedModelId}
                  onChange={(e) => setPePicker((prev) => ({ ...prev, selectedModelId: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">-- Choose a Model --</option>
                  {pePickerModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.lines.length} {m.lines.length === 1 ? 'Line' : 'Lines'})
                    </option>
                  ))}
                </select>
                {pePickerModels.length === 0 && (
                  <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    No Models found under {pePicker.pageId === 'pfmea' ? 'PFMEA' : 'Control Plan YHB Floor'} in PE-Documents.
                  </p>
                )}
              </div>

              {pePicker.selectedModelId && (() => {
                const chosenModel = pePickerModels.find((m) => m.id === pePicker.selectedModelId);
                const modelSheets = chosenModel?.sheets || [];
                return (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-600">
                      Sheets across all Lines ({modelSheets.length})
                    </div>
                    {modelSheets.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-3 text-center">
                        No lines or sheets found for this Model.
                      </p>
                    ) : (
                      <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                        {modelSheets.map((sheet) => (
                          <div
                            key={sheet.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 hover:bg-blue-50/40 transition"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-slate-800 truncate">{sheet.title}</div>
                              <div className="text-[11px] text-slate-500 truncate">
                                Line: <span className="font-semibold text-slate-700">{sheet.line || '-'}</span>
                                {sheet.controlPlanNo ? ` â€¢ ${sheet.controlPlanNo}` : sheet.pfmeaNo ? ` â€¢ ${sheet.pfmeaNo}` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const label = sheet.line ? `${sheet.title} (${sheet.line})` : sheet.title;
                                if (pePicker.pageId === 'pfmea') {
                                  onUpdateRowFields?.(pePicker.rowId, { pfmeaLink: sheet, pfmea: label });
                                } else {
                                  onUpdateRowFields?.(pePicker.rowId, { controlPlanLink: sheet, controlPlan: label });
                                }
                                setPePicker({ isOpen: false, rowId: null, pageId: 'control-plan', selectedModelId: '' });
                              }}
                              className="shrink-0 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs cursor-pointer transition active:scale-95"
                            >
                              Attach
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {peRemoveConfirm.isOpen && (
        <div
          className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPeRemoveConfirm({ isOpen: false, rowId: null, pageId: 'control-plan' });
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Remove Attached {peRemoveConfirm.pageId === 'pfmea' ? 'PFMEA' : 'Control Plan'}?
              </h3>
              <button
                type="button"
                onClick={() => setPeRemoveConfirm({ isOpen: false, rowId: null, pageId: 'control-plan' })}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Are you sure you want to remove the attached {peRemoveConfirm.pageId === 'pfmea' ? 'PFMEA' : 'Control Plan'} sheet link from this row?
              </p>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPeRemoveConfirm({ isOpen: false, rowId: null, pageId: 'control-plan' })}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (peRemoveConfirm.pageId === 'pfmea') {
                    onUpdateRowFields?.(peRemoveConfirm.rowId, { pfmeaLink: null, pfmea: '' });
                  } else {
                    onUpdateRowFields?.(peRemoveConfirm.rowId, { controlPlanLink: null, controlPlan: '' });
                  }
                  setPeRemoveConfirm({ isOpen: false, rowId: null, pageId: 'control-plan' });
                }}
                className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
              >
                Remove Sheet
              </button>
            </div>
          </div>
        </div>
      )}

      {peViewer.doc && (
        <div className="fixed inset-0 z-[330] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-3 sm:p-5">
          <div className="relative flex h-[92vh] w-[96vw] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-300 [&>main]:static [&>main]:h-full [&>main]:w-full">
            {peViewer.pageId === 'pfmea' ? (
              <PfmeaSheet
                key={peViewer.doc.id}
                doc={peViewer.doc}
                readOnly={true}
                onBack={() => setPeViewer({ pageId: 'control-plan', doc: null })}
              />
            ) : (
              <ControlPlanSheet
                key={peViewer.doc.id}
                doc={peViewer.doc}
                readOnly={true}
                onBack={() => setPeViewer({ pageId: 'control-plan', doc: null })}
              />
            )}
          </div>
        </div>
      )}

      {staffPicker.isOpen && (() => {
        const targetRow = rows.find((r) => r.id === staffPicker.rowId);
        const staffMap = targetRow?.respStaffByUnit || {};
        const selectedStaff = Array.isArray(staffMap[staffPicker.unitKey]) ? staffMap[staffPicker.unitKey] : [];
        const q = staffPicker.search.trim().toLowerCase();
        const filteredEmps = employees.filter((emp) => {
          if (!q) return true;
          return [emp.name, emp.code, emp.department]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q));
        });
        const toggleStaff = (emp) => {
          const empName = typeof emp === 'string' ? emp : emp.name;
          const exists = selectedStaff.some((s) => s.toLowerCase() === empName.toLowerCase());
          const nextStaff = exists
            ? selectedStaff.filter((s) => s.toLowerCase() !== empName.toLowerCase())
            : [...selectedStaff, empName];
          const nextStaffByUnit = { ...staffMap, [staffPicker.unitKey]: nextStaff };
          const allSelectedNames = new Set(Object.values(nextStaffByUnit).flat().map((n) => String(n).trim().toLowerCase()));
          const nextResponsibleIds = Array.from(
            new Set(
              employees
                .filter((e) => allSelectedNames.has(String(e.name).trim().toLowerCase()))
                .flatMap((e) => [e.id, e.code].filter(Boolean).map(String))
            )
          );
          onUpdateRowFields?.(staffPicker.rowId, {
            respStaffByUnit: nextStaffByUnit,
            responsibleUserIds: nextResponsibleIds,
          });
        };
        return (
          <div
            className="fixed inset-0 z-[320] flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setStaffPicker({ isOpen: false, rowId: null, unitKey: '__default__', search: '', showCustomInput: false, customName: '' });
              }
            }}
          >
            <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-extrabold tracking-wide text-slate-800 uppercase">
                    Select Staff Name
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setStaffPicker({ isOpen: false, rowId: null, unitKey: '__default__', search: '', showCustomInput: false, customName: '' })}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3 space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={staffPicker.search}
                    onChange={(e) => setStaffPicker((p) => ({ ...p, search: e.target.value }))}
                    placeholder="Search staff name or ID..."
                    autoFocus
                    className="w-full rounded-xl border-2 border-blue-500 bg-white pl-9 pr-8 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                  />
                  {staffPicker.search && (
                    <button
                      type="button"
                      onClick={() => setStaffPicker((p) => ({ ...p, search: '' }))}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="max-h-[260px] overflow-y-auto space-y-1 pr-1">
                  {filteredEmps.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">No matching employees found.</div>
                  ) : (
                    filteredEmps.map((emp, idx) => {
                      const isChecked = selectedStaff.some((s) => s.toLowerCase() === emp.name.toLowerCase());
                      return (
                        <label
                          key={`${emp.id || emp.code || emp.name}-${idx}`}
                          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer transition border ${
                            isChecked ? 'bg-blue-50/80 border-blue-200' : 'bg-white border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleStaff(emp)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                          />
                          <span className="text-xs font-bold text-slate-800 uppercase truncate flex-1 min-w-0">
                            {emp.name}
                          </span>
                          {emp.code && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-mono font-semibold text-slate-600 shrink-0">
                              {emp.code}
                            </span>
                          )}
                          {emp.department && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600 shrink-0 max-w-[90px] truncate">
                              {emp.department}
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>

                {staffPicker.showCustomInput ? (
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                    <input
                      type="text"
                      value={staffPicker.customName}
                      onChange={(e) => setStaffPicker((p) => ({ ...p, customName: e.target.value }))}
                      placeholder="Enter custom staff name..."
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = staffPicker.customName.trim();
                        if (trimmed && !selectedStaff.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
                          onUpdateRowFields?.(staffPicker.rowId, {
                            respStaffByUnit: { ...staffMap, [staffPicker.unitKey]: [...selectedStaff, trimmed] },
                          });
                        }
                        setStaffPicker((p) => ({ ...p, showCustomInput: false, customName: '' }));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStaffPicker((p) => ({ ...p, showCustomInput: true }))}
                    className="w-full pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add / Enter Custom Staff Details</span>
                  </button>
                )}
              </div>
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500">{selectedStaff.length} selected</span>
                <div className="flex items-center gap-2">
                  {selectedStaff.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRowFields?.(staffPicker.rowId, {
                          respStaffByUnit: { ...staffMap, [staffPicker.unitKey]: [] },
                        })
                      }
                      className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStaffPicker({ isOpen: false, rowId: null, unitKey: '__default__', search: '', showCustomInput: false, customName: '' })}
                    className="px-3.5 py-1 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
   MONTH DATA ENTRY FORM
â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€*/
function MonthForm({ unit, year, monthIdx, onBack, onViewChange, employees = [], statusTab = 'opened', onStatusTabChange }) {
  const monthLabel = `${MONTHS[monthIdx]} ${year}`;
  const [rows, setRows] = useState(() => loadMonthRows(unit, year, monthIdx) || []);
  const filteredRows = useMemo(() => filterNcRowsByTab(rows, statusTab), [rows, statusTab]);

  useEffect(() => {
    setRows(loadMonthRows(unit, year, monthIdx) || []);
  }, [unit, year, monthIdx]);

  return (
    <main className="nc-form fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
      <header className="flex min-h-13 flex-wrap gap-2 py-2 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 md:px-5 shadow-xs z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition active:scale-95 shadow-xs cursor-pointer">
            <ArrowLeft className="h-4 w-4" />Back
          </button>
          <div className="h-4 w-px bg-slate-300 hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-slate-400 hidden md:inline">Process Audit / NC - List / Monthly /</span>
            <span className="truncate text-xs md:text-sm font-bold text-slate-800">{monthLabel}</span>
            {unit && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 border border-slate-200 shrink-0">Unit: {unit}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-700">
            Read-Only · Synced from Weekly
          </span>
        </div>
        <SubNavTabs currentView="monthly" onViewChange={onViewChange} />
        <FormZoomControls />
      </header>

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden p-2 md:p-3 gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
          <NcStatusSubTabs statusTab={statusTab} onChange={onStatusTabChange} rows={rows} />
        </div>
        <NCDataTable
          rows={filteredRows}
          readOnly={true}
          employees={employees}
          emptyMessage={`No ${statusTab} NC records found for ${monthLabel}.`}
        />
      </div>
    </main>
  );
}

/* ─────────────────────────────────────────────────────────
   YEARLY VIEW  (reads all months and shows aggregated table — Read-Only)
──────────────────────────────────────────────────────────*/
function YearlyView({ unit, index, year, onBack, onViewChange, employees = [], statusTab = 'opened', onStatusTabChange }) {
  const allRows = useMemo(() => {
    const monthEntries = (index || []).filter((e) => e.year === year);
    const seenMonths = new Set(monthEntries.map((e) => e.monthIdx));
    const entries = [...monthEntries];
    for (let m = 0; m < 12; m += 1) {
      if (!seenMonths.has(m)) {
        const saved = loadMonthRows(unit, year, m);
        if (saved && saved.length > 0) {
          entries.push({ year, monthIdx: m, label: `${MONTHS[m]} ${year}` });
        }
      }
    }
    entries.sort((a, b) => a.monthIdx - b.monthIdx);
    return entries.flatMap((entry) => {
      const rows = loadMonthRows(unit, entry.year, entry.monthIdx) || [];
      return rows.map((r) => ({ ...r, _monthLabel: entry.label, _monthIdx: entry.monthIdx }));
    });
  }, [index, unit, year]);
  const filteredRows = useMemo(() => filterNcRowsByTab(allRows, statusTab), [allRows, statusTab]);

  return (
    <main className="nc-form fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
      <header className="flex min-h-13 flex-wrap gap-2 py-2 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 md:px-5 shadow-xs z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition active:scale-95 shadow-xs cursor-pointer">
            <ArrowLeft className="h-4 w-4" />Back
          </button>
          <div className="h-4 w-px bg-slate-300 hidden sm:block" />
          <span className="text-xs text-slate-400 hidden md:inline">Process Audit / NC - List / Yearly /</span>
          <span className="text-xs md:text-sm font-bold text-slate-800">{year} Audit Records</span>
          {unit && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 border border-slate-200 shrink-0">Unit: {unit}</span>}
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-700">
            Read-Only · Synced from Monthly
          </span>
          <span className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">{year}</span>
        </div>
        <SubNavTabs currentView="yearly" onViewChange={onViewChange} />
        <FormZoomControls />
      </header>

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden p-2 md:p-3 gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
          <NcStatusSubTabs statusTab={statusTab} onChange={onStatusTabChange} rows={allRows} />
        </div>
        <NCDataTable
          rows={filteredRows}
          readOnly={true}
          showMonthColumn={true}
          employees={employees}
          emptyMessage={`No ${statusTab} NC records found for ${year}.`}
        />
      </div>
    </main>
  );
}

function YearlyFolderView({ unit, index, onBack, onOpenYear }) {
  const years = useMemo(() => {
    const dataYears = (index || []).map((entry) => Number(entry.year)).filter(Number.isFinite);
    const lastYear = Math.max(CURRENT_YEAR, ...dataYears, FIRST_YEARLY_FOLDER);
    const firstYear = Math.min(FIRST_YEARLY_FOLDER, ...dataYears);
    return Array.from({ length: lastYear - firstYear + 1 }, (_, offset) => lastYear - offset);
  }, [index]);

  return (
    <main className="flex h-full min-h-0 w-full flex-col overflow-y-auto bg-[#F4F6F9] p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onBack}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-xs">
            <ArrowLeft className="h-4 w-4" />Back
          </button>
          <div className="h-4 w-px bg-slate-300" />
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600"><FolderOpen className="h-4 w-4" /></div>
            <div>
              <h1 className="text-base font-bold text-slate-800">Yearly NC Records</h1>
              <p className="text-[11px] text-slate-500">Open a year folder to view its audit records{unit ? ` Â· ${unit} Unit` : ''}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[620px] w-full border-collapse text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>
            <th className="px-4 py-3 text-left font-bold">Year Folder</th><th className="px-4 py-3 text-left font-bold">Months</th><th className="px-4 py-3 text-left font-bold">Audit Records</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {years.map((year) => {
              const entries = (index || []).filter((entry) => Number(entry.year) === year);
              const recordCount = entries.reduce((total, entry) => total + (loadMonthRows(unit, year, entry.monthIdx) || []).length, 0);
              return <tr key={year} tabIndex={0} role="button" onClick={() => onOpenYear(year)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpenYear(year); } }} className="group cursor-pointer transition hover:bg-blue-50/60 focus:bg-blue-50/60 focus:outline-none">
                <td className="px-4 py-3"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Folder className="h-4 w-4" /></span><span className="font-semibold text-slate-800 group-hover:text-blue-700">{year}</span></div></td>
                <td className="px-4 py-3 text-sm text-slate-600">{entries.length} {entries.length === 1 ? 'month' : 'months'}</td>
                <td className="px-4 py-3 text-sm text-slate-600">{recordCount} {recordCount === 1 ? 'record' : 'records'}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function CreateMonthModal({ isOpen, existingEntries, onClose, onConfirm }) {
  const [year, setYear] = useState('');
  const [monthIdx, setMonthIdx] = useState('');

  useEffect(() => { if (isOpen) { setYear(''); setMonthIdx(''); } }, [isOpen]);
  if (!isOpen) return null;
  const alreadyExists = (existingEntries || []).some((e) => e.year === year && e.monthIdx === monthIdx);

  return (
    <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-blue-600" />
            <span className="font-bold text-slate-800 text-sm">Create Monthly NC Record</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 transition"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Select Year</label>
            <select value={year} onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-400 focus:outline-none">
              <option value="" disabled>Select year</option>
              {[CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Select Month</label>
            <select value={monthIdx} onChange={(e) => setMonthIdx(e.target.value === '' ? '' : Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-400 focus:outline-none">
              <option value="" disabled>Select month</option>
              {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
          </div>
          {alreadyExists && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-700">
              âš  A record for {MONTHS[monthIdx]} {year} already exists. Opening it will show existing data.
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 px-6 pb-5">
          <button type="button" onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition">Cancel</button>
          <button type="button" disabled={year === '' || monthIdx === ''} onClick={() => { if (year !== '' && monthIdx !== '') onConfirm(year, monthIdx); }}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95">
            <Plus className="h-3.5 w-3.5" />
            {alreadyExists ? 'Open Existing' : 'Create & Open'}
          </button>
        </div>
      </div>
    </div>
  );
}


function MonthlyFolderView({ unit, index, onBack, onOpenMonth, onCreateMonth }) {
  return (
    <main className="flex h-full min-h-0 w-full flex-col overflow-y-auto bg-[#F4F6F9] p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onBack}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-xs cursor-pointer">
            <ArrowLeft className="h-4 w-4" />Back
          </button>
          <div className="h-4 w-px bg-slate-300" />
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-800">Monthly NC Records</h1>
              <p className="text-[11px] text-slate-500">Select a month to view or create new NC entries</p>
            </div>
          </div>
        </div>
        <button type="button" onClick={onCreateMonth}
          className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95">
          <Plus className="h-4 w-4" />Create Month
        </button>
      </div>

      <div className="w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[760px] w-full border-collapse text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>
            <th className="px-4 py-3 text-left font-bold">Month Folder</th><th className="px-4 py-3 text-left font-bold">Year</th><th className="px-4 py-3 text-left font-bold">NC Records</th><th className="px-4 py-3 text-left font-bold">Open / Closed</th><th className="px-4 py-3 text-left font-bold">Created</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {(index || []).map((entry) => {
              const rows = loadMonthRows(unit, entry.year, entry.monthIdx) || [];
              const closed = rows.filter((row) => computeEffectiveNcStatus(row.auditDate, row.targetDateCA, row.statusCA) === 'Closed').length;
              const open = rows.filter((row) => computeEffectiveNcStatus(row.auditDate, row.targetDateCA, row.statusCA) === 'Open').length;
              const openMonth = () => onOpenMonth(entry.year, entry.monthIdx);
              return <tr key={`${entry.year}-${entry.monthIdx}`} tabIndex={0} role="button" onClick={openMonth} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openMonth(); } }} className="group cursor-pointer transition hover:bg-blue-50/60 focus:bg-blue-50/60 focus:outline-none">
                <td className="px-4 py-3"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Calendar className="h-4 w-4" /></span><span className="font-semibold text-slate-800 group-hover:text-blue-700">{entry.label}</span></div></td>
                <td className="px-4 py-3 text-sm text-slate-600">{entry.year}</td><td className="px-4 py-3 text-sm text-slate-600">{rows.length}</td>
                <td className="px-4 py-3 text-xs"><span className="font-semibold text-emerald-700">{closed} closed</span><span className="mx-2 text-slate-300">Â·</span><span className="font-semibold text-amber-700">{open} open</span></td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{entry.createdAt ? new Date(entry.createdAt).toLocaleDateString('en-GB') : '-'}</td>
              </tr>;
            })}
            {(index || []).length === 0 && <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">No monthly records yet. Use â€œCreate Monthâ€ to add the first folder.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function CreateWeeklySheetModal({ isOpen, onClose, onSave, editSheet = null }) {
  const isEditMode = Boolean(editSheet);
  const [formData, setFormData] = useState({
    topic: '',
    description: '',
    department: '',
    date: getTodayDateStr(),
    section: '',
    sectionId: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    if (editSheet) {
      setFormData({
        topic: editSheet.topic || '',
        description: editSheet.description || '',
        department: editSheet.department || '',
        date: editSheet.date || getTodayDateStr(),
        section: editSheet.section || '',
        sectionId: editSheet.sectionId || '',
      });
    } else {
      setFormData({
        topic: '',
        description: '',
        department: '',
        date: getTodayDateStr(),
        section: '',
        sectionId: '',
      });
    }
  }, [isOpen, editSheet]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.topic.trim() || !formData.date || !formData.section.trim()) return;
    onSave(formData);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/30 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-lg w-full overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-[#FAFAFC]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">
                {isEditMode ? 'Edit Weekly NC Sheet' : 'Create Weekly NC Sheet'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isEditMode ? 'Update Weekly NC sheet details' : 'Create a new Weekly NC sheet to log and track NCs'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span>Topic *</span>
            </label>
            <input
              type="text"
              required
              value={formData.topic}
              onChange={(e) => setFormData((prev) => ({ ...prev, topic: e.target.value }))}
              placeholder="e.g. Testing"
              className="w-full text-sm font-medium border border-slate-300 rounded-xl px-3.5 py-2.5 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none placeholder-slate-400 shadow-2xs transition-all"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <AlignLeft className="w-3.5 h-3.5 text-blue-600" />
              <span>Description</span>
              <span className="text-[11px] font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Describe the NC scope or observation..."
              className="w-full text-sm font-medium border border-slate-300 rounded-xl px-3.5 py-2.5 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none placeholder-slate-400 resize-none shadow-2xs transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="weekly-nc-department" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Department
              </label>
              <div className="relative">
                <select
                  id="weekly-nc-department"
                  value={formData.department}
                  onChange={(e) => setFormData((prev) => ({ ...prev, department: e.target.value }))}
                  className="w-full appearance-none text-sm font-medium border border-slate-300 rounded-xl px-3.5 py-2.5 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none pr-10 shadow-2xs"
                >
                  <option value="">Select Department</option>
                  {PDCA_DEPARTMENTS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label htmlFor="weekly-nc-date" className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  <span>Date *</span>
                </span>
                <span className="text-[10px] font-semibold text-blue-600 uppercase tracking-wide">Required</span>
              </label>
              <input
                type="date"
                id="weekly-nc-date"
                required
                value={formData.date}
                onChange={(e) => setFormData((prev) => ({ ...prev, date: e.target.value }))}
                className="w-full text-sm font-medium border border-slate-300 rounded-xl px-3.5 py-2.5 bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none shadow-2xs transition-all cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label htmlFor="weekly-nc-section" className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
              <span>Line / Area / Section *</span>
              <span className="text-[10px] font-semibold text-blue-600 uppercase tracking-wide">Required</span>
            </label>
            <CascadingLineAreaSelect
              id="weekly-nc-section"
              value={formData.section}
              onChange={(val, meta) => {
                setFormData((prev) => ({
                  ...prev,
                  section: val,
                  sectionId: meta?.id || meta?.sectionId || '',
                }));
              }}
              placeholder="Select Line / Area / Section"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 rounded-xl shadow-md shadow-blue-500/20 transition active:scale-95 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isEditMode ? 'Save Changes' : 'Create Sheet'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

function WeeklyFolderView({
  sheets = [],
  onOpenSheet,
  onCreateSheet,
  onEditSheet,
  onDownloadSheet,
  onCopySheet,
  onDeleteSheet,
}) {
  return (
    <div className="flex flex-col space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-800">Weekly NC Sheets</h1>
            <p className="text-[11px] text-slate-500">Create and manage your Weekly NC sheets separately</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCreateSheet}
          className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Create Sheet</span>
        </button>
      </div>

      <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse table-fixed">
            <thead>
              <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC]">
                <th className="py-3 pl-3 pr-2 w-14 text-center text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  S.No
                </th>
                <th className="py-3 px-2 min-w-[150px] text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  Topic
                </th>
                <th className="py-3 px-2 text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  Description
                </th>
                <th className="py-3 px-2 w-28 text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  Date
                </th>
                <th className="py-3 px-2 w-24 text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  Time
                </th>
                <th className="py-3 px-2 w-44 text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  Created By
                </th>
                <th className="py-3 px-2 w-48 text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  Status
                </th>
                <th className="py-3 px-2 w-16 text-center text-[13px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6] text-sm">
              {sheets.map((sheet, idx) => {
                const counts = getWeeklySheetStatusCounts(sheet.rows);
                return (
                  <tr key={sheet.id} className="hover:bg-[#F9FAFD] transition-colors group">
                    <td className="py-3 pl-3 pr-2 whitespace-nowrap text-center">
                      <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-600 text-[13px] font-bold flex items-center justify-center mx-auto">
                        {idx + 1}
                      </span>
                    </td>

                    <td className="py-3 px-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenSheet(sheet)}
                        className="text-left font-bold text-blue-600 hover:text-blue-800 hover:underline text-[16px] leading-snug line-clamp-2 cursor-pointer transition-colors"
                        title="Open Weekly NC Sheet"
                      >
                        {sheet.topic}
                      </button>
                      {(sheet.department || sheet.section) && (
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {[sheet.department, sheet.section].filter(Boolean).join(' • ')}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-2 min-w-0">
                      <p className="text-sm text-slate-600 leading-snug line-clamp-2 break-words" title={sheet.description}>
                        {sheet.description || ''}
                      </p>
                    </td>

                    <td className="py-3 px-2 whitespace-nowrap">
                      <span className="text-sm font-semibold text-slate-700">
                        {formatHumanSheetDate(sheet.date)}
                      </span>
                    </td>

                    <td className="py-3 px-2 whitespace-nowrap">
                      <span className="text-[13px] text-slate-600 bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded font-mono">
                        {sheet.time || '-'}
                      </span>
                    </td>

                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                            sheet.createdBy?.avatarBg || 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {sheet.createdBy?.initials || 'NA'}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span
                            className="text-sm font-semibold text-slate-800 truncate max-w-[115px]"
                            title={sheet.createdBy?.name || 'N/A'}
                          >
                            {sheet.createdBy?.name || 'N/A'}
                          </span>
                          <span className="text-[11px] font-mono text-blue-600 bg-blue-50 px-1 py-px rounded border border-blue-100 mt-0.5 self-start">
                            {sheet.createdBy?.code || 'EMP'}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-2 min-w-0">
                      <div className="grid grid-cols-2 gap-1 w-full">
                        <span className="inline-flex items-center justify-between gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                          <span>Open</span>
                          <span className="px-1 py-0.2 rounded bg-amber-100/80 text-amber-900 font-bold text-[11px] leading-none">
                            {counts.open}
                          </span>
                        </span>
                        <span className="inline-flex items-center justify-between gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                          <span>Closed</span>
                          <span className="px-1 py-0.2 rounded bg-emerald-100/80 text-emerald-900 font-bold text-[11px] leading-none">
                            {counts.closed}
                          </span>
                        </span>
                        <span className="inline-flex items-center justify-between gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                          <span>Delay</span>
                          <span className="px-1 py-0.2 rounded bg-rose-100/80 text-rose-900 font-bold text-[11px] leading-none">
                            {counts.delay}
                          </span>
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-2 whitespace-nowrap text-center">
                      <div className="flex flex-col items-center justify-center gap-1 w-fit mx-auto">
                        <button
                          type="button"
                          onClick={() => onEditSheet(sheet)}
                          title="Edit sheet details"
                          className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadSheet(sheet)}
                          title="Download Sheet"
                          className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onCopySheet(sheet)}
                          title="Copy reference"
                          className="p-1 rounded text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSheet(sheet.id)}
                          title="Delete sheet"
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {sheets.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-500">
                    No Weekly NC sheets yet. Click &ldquo;Create Sheet&rdquo; to create your first sheet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TodayNCView({ unit, sheet, onBack, onViewChange, employees = [], onUpdateSheetRows, statusTab = 'opened', onStatusTabChange }) {
  const sheetDateStr = sheet?.date || getTodayDateStr();
  const sheetDateHuman = formatHumanSheetDate(sheetDateStr);
  const [rows, setRows] = useState(() => (Array.isArray(sheet?.rows) ? sheet.rows : []));
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [unsavedAlert, setUnsavedAlert] = useState({ isOpen: false, onConfirmDiscard: null });
  const pendingChangesRef = useRef({
    created: new Set(),
    updated: new Map(),
    deleted: new Set(),
  });

  useEffect(() => {
    const localRows = Array.isArray(sheet?.rows) ? sheet.rows : [];
    setRows(localRows);
    setHasUnsavedChanges(false);
    setSavedNotice(false);
    pendingChangesRef.current = { created: new Set(), updated: new Map(), deleted: new Set() };
    if (!sheet?.id) return;
    let active = true;
    processAuditApi
      .getNcRows({ sheetUid: String(sheet.id), unit })
      .then((dbRows) => {
        if (!active || !Array.isArray(dbRows)) return;
        if (localRows.length === 0 && dbRows.length > 0) {
          setRows(dbRows);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [sheet?.id, unit]);

  const persistRows = (next) => {
    onUpdateSheetRows?.(sheet.id, next);
  };

  const currentAuditUser = getCurrentAuditUser();
  const closingPersonName = String(
    currentAuditUser?.name || currentAuditUser?.fullName || currentAuditUser?.username || ''
  ).trim();

  const updateRow = (id, field, value) => {
    let verificationPatch = null;
    setRows((prev) => {
      const next = prev.map((r) => {
        if (r.id !== id) return r;
        const updated = { ...r, [field]: value };
        if (field === 'auditDate' && value) {
          if (!updated.statusCA || updated.statusCA === '-') updated.statusCA = 'Open';
          if (!updated.statusPA || updated.statusPA === '-') updated.statusPA = 'Open';
        }
        updated.statusCA = computeEffectiveNcStatus(updated.auditDate, updated.targetDateCA, updated.statusCA);
        updated.statusPA = computeEffectiveNcStatus(updated.auditDate, updated.targetDatePA, updated.statusPA);
        if (
          (field === 'statusCA' || field === 'statusPA') &&
          updated.statusCA === 'Closed' &&
          updated.statusPA === 'Closed' &&
          closingPersonName
        ) {
          updated.verification = closingPersonName;
          verificationPatch = closingPersonName;
        }
        return updated;
      });
      return next;
    });
    const key = String(id);
    if (!pendingChangesRef.current.created.has(key)) {
      const existingPatch = pendingChangesRef.current.updated.get(key) || {};
      const nextPatch = { ...existingPatch, [field]: value };
      if (verificationPatch !== null) nextPatch.verification = verificationPatch;
      pendingChangesRef.current.updated.set(key, nextPatch);
    }
    setHasUnsavedChanges(true);
    setSavedNotice(false);
  };

  const updateRowFields = (id, patch) => {
    let verificationPatch = null;
    setRows((prev) => {
      const next = prev.map((r) => {
        if (r.id !== id) return r;
        const updated = { ...r, ...patch };
        if (patch.auditDate && (!updated.statusCA || updated.statusCA === '-')) updated.statusCA = 'Open';
        if (patch.auditDate && (!updated.statusPA || updated.statusPA === '-')) updated.statusPA = 'Open';
        updated.statusCA = computeEffectiveNcStatus(updated.auditDate, updated.targetDateCA, updated.statusCA);
        updated.statusPA = computeEffectiveNcStatus(updated.auditDate, updated.targetDatePA, updated.statusPA);
        if (
          (patch.statusCA !== undefined || patch.statusPA !== undefined) &&
          updated.statusCA === 'Closed' &&
          updated.statusPA === 'Closed' &&
          closingPersonName
        ) {
          updated.verification = closingPersonName;
          verificationPatch = closingPersonName;
        }
        return updated;
      });
      return next;
    });
    const key = String(id);
    if (!pendingChangesRef.current.created.has(key)) {
      const existingPatch = pendingChangesRef.current.updated.get(key) || {};
      const nextPatch = { ...existingPatch, ...patch };
      if (verificationPatch !== null) nextPatch.verification = verificationPatch;
      pendingChangesRef.current.updated.set(key, nextPatch);
    }
    setHasUnsavedChanges(true);
    setSavedNotice(false);
  };

  const addRow = () => {
    const newRow = emptyRow(Date.now());
    setRows((prev) => [newRow, ...prev]);
    pendingChangesRef.current.created.add(String(newRow.id));
    setHasUnsavedChanges(true);
    setSavedNotice(false);
  };

  const deleteRow = (id) => {
    const key = String(id);
    setRows((prev) => prev.filter((r) => r.id !== id));
    if (pendingChangesRef.current.created.has(key)) {
      pendingChangesRef.current.created.delete(key);
    } else {
      pendingChangesRef.current.updated.delete(key);
      pendingChangesRef.current.deleted.add(key);
    }
    setHasUnsavedChanges(true);
    setSavedNotice(false);
  };

  const handleSaveSheet = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      persistRows(rows);
      const { created, updated, deleted } = pendingChangesRef.current;
      const ops = [];
      for (const createdId of created) {
        const rowObj = rows.find((r) => String(r.id) === createdId);
        if (rowObj) {
          ops.push(
            processAuditApi.createNcRow({
              sheetUid: String(sheet?.id || ''),
              unit: unit || 'Bawal',
              row: rowObj,
            }).catch((err) => console.warn('NC row create DB error:', err))
          );
        }
      }
      for (const [rowId, patch] of updated.entries()) {
        const fullRow = rows.find((r) => String(r.id) === rowId);
        ops.push(
          processAuditApi.updateNcRow(rowId, patch).catch(async () => {
            if (fullRow) {
              await processAuditApi
                .createNcRow({
                  sheetUid: String(sheet?.id || ''),
                  unit: unit || 'Bawal',
                  row: fullRow,
                })
                .catch((err) => console.warn('NC row upsert DB error:', err));
            }
          })
        );
      }
      for (const delId of deleted) {
        ops.push(
          processAuditApi.deleteNcRow(delId).catch((err) => {
            console.warn('NC row delete DB error:', err);
          })
        );
      }
      await Promise.all(ops);
      pendingChangesRef.current = { created: new Set(), updated: new Map(), deleted: new Set() };
      setHasUnsavedChanges(false);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleBackRequest = () => {
    if (hasUnsavedChanges) {
      setUnsavedAlert({ isOpen: true, onConfirmDiscard: () => onBack?.() });
    } else {
      onBack?.();
    }
  };

  const handleViewChangeSafe = (nextView) => {
    if (hasUnsavedChanges) {
      setUnsavedAlert({ isOpen: true, onConfirmDiscard: () => onViewChange?.(nextView) });
    } else {
      onViewChange?.(nextView);
    }
  };

  return (
    <main className="nc-form fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
      <header className="flex min-h-13 flex-wrap gap-2 py-2 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 md:px-5 shadow-xs z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBackRequest}
            className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition active:scale-95 shadow-xs cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="h-4 w-px bg-slate-300 hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="h-4 w-4 text-orange-600 shrink-0" />
            <span className="truncate text-xs md:text-sm font-bold text-slate-800">
              {sheet?.topic || 'Weekly NC - List'} ({sheetDateHuman})
            </span>
            {unit && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 border border-slate-200 shrink-0">
                Unit: {unit}
              </span>
            )}
            {sheet?.section && (
              <span className="hidden md:inline rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200 shrink-0">
                {sheet.section}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveSheet}
            disabled={isSaving}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer ${
              hasUnsavedChanges
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/25'
                : savedNotice
                  ? 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving...' : savedNotice ? 'Saved' : hasUnsavedChanges ? 'Save*' : 'Save'}</span>
          </button>
          {isUserSheetCreatorOrAdmin(getCurrentAuditUser(), sheet, null) && (
            <button
              type="button"
              onClick={addRow}
              className="flex items-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white px-3.5 py-1.5 text-xs font-bold shadow-md shadow-orange-500/25 transition active:scale-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Log NC</span>
            </button>
          )}
        </div>
        <SubNavTabs currentView="today" onViewChange={handleViewChangeSafe} />
        <FormZoomControls />
      </header>

      {unsavedAlert.isOpen && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3 bg-amber-50/70">
              <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Unsaved Changes</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  The changes are not saved. Are you sure you want to go back?
                </p>
              </div>
            </div>
            <div className="px-5 py-4 flex items-center justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={() => setUnsavedAlert({ isOpen: false, onConfirmDiscard: null })}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const cb = unsavedAlert.onConfirmDiscard;
                  setUnsavedAlert({ isOpen: false, onConfirmDiscard: null });
                  cb?.();
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer shadow-xs"
              >
                Discard &amp; Go Back
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 flex-col overflow-hidden p-2 md:p-3 gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
          <NcStatusSubTabs statusTab={statusTab} onChange={onStatusTabChange} rows={rows} />
        </div>
        <NCDataTable
          rows={filterNcRowsByTab(rows, statusTab)}
          sheet={sheet}
          readOnly={false}
          employees={employees}
          onUpdateRow={updateRow}
          onUpdateRowFields={updateRowFields}
          onDeleteRow={deleteRow}
          onAddRow={addRow}
          addRowLabel="Add NC Row"
          emptyMessage={`No ${statusTab} NC records in this sheet yet.`}
        />
      </div>
    </main>
  );
}

export default function NCList({
  onBack,
  unit,
  isEmbedded = false,
  onFormOpenChange,
  onNavigateToPlan,
  initialSubView = 'monthly',
  prefillData = null,
  onClearPrefill = null,
  onSubViewChange,
}) {
  const [ncStatusTab, setNcStatusTab] = useState('opened');
  const [index, setIndex] = useState(() => {
    const saved = loadIndex(unit);
    if (saved && saved.length > 0) return saved;
    return buildInitialIndex(unit);
  });

  // view: 'monthly' | 'yearly' | 'yearly-records' | 'today' | 'form'
  const [view, setView] = useState(initialSubView || 'monthly');
  const [activeMonthEntry, setActiveMonthEntry] = useState(null);
  const [selectedYear, setSelectedYear] = useState(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [weeklySheets, setWeeklySheets] = useState(() => loadWeeklySheets(unit));
  const [activeWeeklySheetId, setActiveWeeklySheetId] = useState(null);
  const [weeklyModalOpen, setWeeklyModalOpen] = useState(false);
  const [editingWeeklySheet, setEditingWeeklySheet] = useState(null);
  const [allEmployees, setAllEmployees] = useState([]);

  useEffect(() => {
    let mounted = true;
    employeeApi.getAll().then((emps) => {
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
      setAllEmployees(normalized);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!unit) return;
    const saved = loadIndex(unit);
    if (saved && saved.length > 0) {
      setIndex(saved);
    } else {
      setIndex(buildInitialIndex(unit));
    }
    const localSheets = loadWeeklySheets(unit);
    setWeeklySheets(localSheets);
    setActiveWeeklySheetId(null);

    let active = true;
    Promise.all([
      processAuditApi.getNcSheets({ unit }).catch(() => null),
      processAuditApi.getNcRows({ unit }).catch(() => null),
    ]).then(([dbSheets, dbRows]) => {
      if (!active || !Array.isArray(dbSheets)) return;
      const rowsBySheet = new Map();
      if (Array.isArray(dbRows)) {
        dbRows.forEach((r) => {
          const key = String(r.sheetUid || '');
          if (!rowsBySheet.has(key)) rowsBySheet.set(key, []);
          rowsBySheet.get(key).push(r);
        });
      }
      const localMap = new Map(localSheets.map((s) => [String(s.id), s]));
      const merged = dbSheets.map((s) => {
        const uid = String(s.sheet_uid || s.id);
        const existing = localMap.get(uid);
        const creatorName = String(s.created_by || existing?.createdBy?.name || 'User').trim();
        const initials = creatorName.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).slice(0, 2).join('') || 'NA';
        return {
          ...(existing || {}),
          id: uid,
          topic: s.title || existing?.topic || 'NC Sheet',
          description: existing?.description || '',
          department: existing?.department || '',
          date: s.sheet_date || existing?.date || '',
          time: existing?.time || '',
          section: existing?.section || '',
          sectionId: existing?.sectionId || '',
          createdBy: existing?.createdBy || {
            name: creatorName,
            code: s.created_by_id || '',
            initials,
            avatarBg: 'bg-amber-100 text-amber-700',
          },
          createdAt: s.created_at || existing?.createdAt || new Date().toISOString(),
          rows: rowsBySheet.has(uid) ? rowsBySheet.get(uid) : (existing?.rows || []),
        };
      });
      const mergedIds = new Set(merged.map((s) => String(s.id)));
      const combined = [...merged, ...localSheets.filter((s) => !mergedIds.has(String(s.id)))];
      setWeeklySheets(combined);
      saveWeeklySheets(unit, combined);
    });
    return () => { active = false; };
  }, [unit]);

  useEffect(() => {
    if (initialSubView) {
      setView(initialSubView);
      setActiveWeeklySheetId(null);
    }
  }, [initialSubView]);

  useEffect(() => {
    onFormOpenChange?.(
      view === 'form' || view === 'yearly-records' || (view === 'today' && Boolean(activeWeeklySheetId))
    );
  }, [view, onFormOpenChange, activeWeeklySheetId]);

  const ensureMonthIndexed = useCallback((year, monthIdx) => {
    setIndex((prev) => {
      if (prev.some((e) => e.year === year && e.monthIdx === monthIdx)) return prev;
      const label = `${MONTHS[monthIdx]} ${year}`;
      const entry = { year, monthIdx, label, createdAt: new Date().toISOString() };
      const next = [...prev, entry].sort((a, b) => (a.year !== b.year ? b.year - a.year : b.monthIdx - a.monthIdx));
      saveIndex(unit, next);
      return next;
    });
  }, [unit]);

  const handleSubViewSwitch = (newView) => {
    setView(newView);
    setActiveMonthEntry(null);
    setSelectedYear(null);
    setActiveWeeklySheetId(null);
    onSubViewChange?.(newView);
  };

  const activeWeeklySheet = useMemo(
    () => weeklySheets.find((s) => s.id === activeWeeklySheetId) || null,
    [weeklySheets, activeWeeklySheetId]
  );

  const handleSaveWeeklySheet = (formData) => {
    const user = getCurrentAuditUser();
    const creatorName = String(user?.name || 'User').trim();
    const initials =
      creatorName
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0].toUpperCase())
        .slice(0, 2)
        .join('') || 'NA';

    if (editingWeeklySheet) {
      const next = weeklySheets.map((s) =>
        s.id === editingWeeklySheet.id
          ? {
              ...s,
              topic: formData.topic.trim(),
              description: formData.description.trim(),
              department: formData.department,
              date: formData.date,
              section: formData.section,
              sectionId: formData.sectionId,
            }
          : s
      );
      setWeeklySheets(next);
      saveWeeklySheets(unit, next);
      processAuditApi.updateNcSheet(String(editingWeeklySheet.id), {
        title: formData.topic.trim(),
        sheetDate: formData.date,
      }).catch((err) => console.warn('NC sheet update DB error:', err));
      setEditingWeeklySheet(null);
      setWeeklyModalOpen(false);
      return;
    }

    const now = new Date();
    const newSheet = {
      id: `weekly_${Date.now()}`,
      topic: formData.topic.trim(),
      description: formData.description.trim(),
      department: formData.department,
      date: formData.date,
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
      section: formData.section,
      sectionId: formData.sectionId,
      createdBy: {
        name: creatorName,
        code: user?.employeeId || 'EMP',
        initials,
        avatarBg: 'bg-amber-100 text-amber-700',
      },
      createdAt: now.toISOString(),
      rows: [],
    };
    const next = [newSheet, ...weeklySheets];
    setWeeklySheets(next);
    saveWeeklySheets(unit, next);
    const dObj = new Date(formData.date || Date.now());
    processAuditApi.createNcSheet({
      sheetUid: newSheet.id,
      unit: unit || 'Bawal',
      year: dObj.getFullYear(),
      monthIdx: dObj.getMonth(),
      title: newSheet.topic,
      sheetDate: newSheet.date,
    }).catch((err) => console.warn('NC sheet create DB error:', err));
    setWeeklyModalOpen(false);
  };

  const handleUpdateWeeklySheetRows = useCallback(
    (sheetId, nextRows) => {
      setWeeklySheets((prev) => {
        let updatedSheet = null;
        const next = prev.map((s) => {
          if (s.id === sheetId) {
            updatedSheet = { ...s, rows: nextRows };
            return updatedSheet;
          }
          return s;
        });
        saveWeeklySheets(unit, next);
        if (updatedSheet) {
          syncWeeklySheetRowsToMonthly(unit, updatedSheet, ensureMonthIndexed);
        }
        return next;
      });
    },
    [unit, ensureMonthIndexed]
  );

  const handleDeleteWeeklySheet = (sheetId) => {
    const target = weeklySheets.find((s) => s.id === sheetId);
    if (target) {
      removeWeeklySheetRowsFromMonthly(unit, target);
    }
    const next = weeklySheets.filter((s) => s.id !== sheetId);
    setWeeklySheets(next);
    saveWeeklySheets(unit, next);
    processAuditApi.deleteNcSheet(String(sheetId)).catch((err) => console.warn('NC sheet delete DB error:', err));
    if (activeWeeklySheetId === sheetId) setActiveWeeklySheetId(null);
  };

  const handleDownloadWeeklySheet = (sheet) => {
    const headers = ['S.No', 'Audit Date', 'Process Name', 'Observations', 'Evidence', 'Preventive Actions', 'Status (CA)', 'Target Date (CA)', 'Status (PA)', 'Target Date (PA)'];
    const csvRows = [
      headers.join(','),
      ...(sheet.rows || []).map((r, i) =>
        [
          i + 1,
          r.auditDate || '',
          r.processName || '',
          r.observations || '',
          r.evidence1Value || '',
          r.preventiveActions || '',
          computeEffectiveNcStatus(r.auditDate, r.targetDateCA, r.statusCA) || '',
          r.targetDateCA || '',
          computeEffectiveNcStatus(r.auditDate, r.targetDatePA, r.statusPA) || '',
          r.targetDatePA || '',
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(sheet.topic || 'weekly-nc-sheet').replace(/[^a-z0-9_-]+/gi, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyWeeklySheet = (sheet) => {
    const text = `${sheet.topic} (${formatHumanSheetDate(sheet.date)})`;
    navigator.clipboard?.writeText(text).catch(() => {});
  };

  const handleOpenMonth = (year, monthIdx) => {
    setActiveMonthEntry({ year, monthIdx });
    setView('form');
  };

  const handleCreateMonth = (year, monthIdx) => {
    const label = `${MONTHS[monthIdx]} ${year}`;
    const exists = index.some((e) => e.year === year && e.monthIdx === monthIdx);
    if (!exists) {
      const entry = { year, monthIdx, label, createdAt: new Date().toISOString() };
      const newIndex = [...index, entry].sort((a, b) =>
        a.year !== b.year ? b.year - a.year : b.monthIdx - a.monthIdx
      );
      setIndex(newIndex);
      saveIndex(unit, newIndex);
      if (!loadMonthRows(unit, year, monthIdx)) {
        saveMonthRows(unit, year, monthIdx, []);
      }
    }
    setCreateModalOpen(false);
    handleOpenMonth(year, monthIdx);
  };

  // 1. Form view (Read-Only sheet for a single month, synced from Weekly)
  if (view === 'form' && activeMonthEntry) {
    return (
      <MonthForm
        onViewChange={handleSubViewSwitch}
        unit={unit}
        year={activeMonthEntry.year}
        monthIdx={activeMonthEntry.monthIdx}
        employees={allEmployees}
        statusTab={ncStatusTab}
        onStatusTabChange={setNcStatusTab}
        onBack={() => {
          setView('monthly');
          setActiveMonthEntry(null);
        }}
      />
    );
  }

  // 2. Records inside one year folder (Read-Only, synced from Monthly)
  if (view === 'yearly-records' && selectedYear) {
    return (
      <YearlyView
        onViewChange={handleSubViewSwitch}
        unit={unit}
        index={index}
        year={selectedYear}
        employees={allEmployees}
        statusTab={ncStatusTab}
        onStatusTabChange={setNcStatusTab}
        onBack={() => setView('yearly')}
      />
    );
  }

  // 3. Weekly NC Sheet (Full-Screen, Editable when a sheet is opened)
  if (view === 'today' && activeWeeklySheet) {
    return (
      <TodayNCView
        unit={unit}
        sheet={activeWeeklySheet}
        employees={allEmployees}
        statusTab={ncStatusTab}
        onStatusTabChange={setNcStatusTab}
        onBack={() => setActiveWeeklySheetId(null)}
        onViewChange={handleSubViewSwitch}
        onUpdateSheetRows={handleUpdateWeeklySheetRows}
      />
    );
  }

  const RootContainer = isEmbedded ? 'div' : 'main';
  const containerClass = isEmbedded
    ? 'w-full space-y-4 animate-fade-in'
    : 'flex h-full min-h-0 w-full flex-col overflow-y-auto bg-[#F4F6F9] p-4 md:p-6 space-y-5';

  const currentActiveTab = view === 'today' ? 'today' : view === 'yearly' ? 'yearly' : 'monthly';

  return (
    <RootContainer className={`${containerClass} nc-root`}>
      {/* Top Header if not embedded */}
      {!isEmbedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {onBack && (
              <>
                <button
                  type="button"
                  onClick={onBack}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-xs cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>All Folders</span>
                </button>
                <div className="h-4 w-px bg-slate-300" />
              </>
            )}
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
                <FolderOpen className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-800">
                  NC - List <span className="text-xs font-normal text-slate-500">(Non Conformance List)</span>
                </h1>
                <p className="text-[11px] text-slate-500">
                  {unit && <span className="font-bold text-slate-700">{unit} Unit Â· </span>}
                  Choose a view - Monthly, Yearly, or Today's NCs
                </p>
              </div>
            </div>
          </div>
          {unit && (
            <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 border border-slate-200">
              Unit: {unit}
            </span>
          )}
        </div>
      )}

      {/* 1. Linked Top Navigation Bar: [ Monthly | Yearly | Today ] ONLY */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
      <div className="flex items-center gap-3 flex-wrap">
        <SubNavTabs
          currentView={currentActiveTab}
          onViewChange={handleSubViewSwitch}
        />
        <NcStatusSubTabs statusTab={ncStatusTab} onChange={setNcStatusTab} />
      </div>
      <FormZoomControls rootSelector=".nc-root" />
      </div>

      {/* 2. Sub-page View Rendering */}
      {view === 'monthly' && (
        <>
          <MonthlyFolderView
            unit={unit}
            index={index}
            onBack={() => setView('monthly')}
            onOpenMonth={handleOpenMonth}
            onCreateMonth={() => setCreateModalOpen(true)}
          />
          <CreateMonthModal
            isOpen={createModalOpen}
            existingEntries={index}
            onClose={() => setCreateModalOpen(false)}
            onConfirm={handleCreateMonth}
          />
        </>
      )}

      {view === 'yearly' && (
        <YearlyFolderView
          unit={unit}
          index={index}
          onBack={() => setView('monthly')}
          onOpenYear={(year) => {
            setSelectedYear(year);
            setView('yearly-records');
          }}
        />
      )}

      {view === 'today' && (
        <>
          <WeeklyFolderView
            sheets={weeklySheets}
            onOpenSheet={(sheet) => setActiveWeeklySheetId(sheet.id)}
            onCreateSheet={() => {
              setEditingWeeklySheet(null);
              setWeeklyModalOpen(true);
            }}
            onEditSheet={(sheet) => {
              setEditingWeeklySheet(sheet);
              setWeeklyModalOpen(true);
            }}
            onDownloadSheet={handleDownloadWeeklySheet}
            onCopySheet={handleCopyWeeklySheet}
            onDeleteSheet={handleDeleteWeeklySheet}
          />
          <CreateWeeklySheetModal
            isOpen={weeklyModalOpen}
            editSheet={editingWeeklySheet}
            onClose={() => {
              setWeeklyModalOpen(false);
              setEditingWeeklySheet(null);
            }}
            onSave={handleSaveWeeklySheet}
          />
        </>
      )}
    </RootContainer>
  );
}

