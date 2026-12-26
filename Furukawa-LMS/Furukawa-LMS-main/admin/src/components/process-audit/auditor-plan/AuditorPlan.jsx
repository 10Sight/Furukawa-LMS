import FormZoomControls from '../../shared/FormZoomControls';
import processAuditApi from '../shared/processAuditApi';
import ProcessAuditSendMailModal from '../shared/ProcessAuditSendMailModal';
import { getCurrentAuditUser } from '../shared/processAuditHelpers';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  BarChart3,
  Clock,
  Plus,
  ArrowLeft,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Clock4,
  Folder,
  X,
  Search,
  Check,
  Building2,
  Trash2,
  Edit2,
  Send,
} from 'lucide-react';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const CURRENT_YEAR = new Date().getFullYear();

export function getTodayDateStr() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatHumanDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

/* ─────────────────────────────────────────────────────────────
   STORAGE UTILITIES
───────────────────────────────────────────────────────────────*/
function storageKeyPlanMonthly(unit, year, monthIdx) {
  return `auditor_plan_monthly_${unit || 'All'}_${year}_${monthIdx}`;
}

const _auditorPlanMemStore = {
  indexByUnit: {},
  monthlyByKey: {},
  revisions: [],
  yearlyStatusesByUnit: {},
  todayStatusesByKey: {},
};

function storageKeyPlanIndex(unit) {
  return `auditor_plan_index_${unit || 'All'}`;
}

function loadPlanIndex(unit) {
  return _auditorPlanMemStore.indexByUnit[storageKeyPlanIndex(unit)] || null;
}

function savePlanIndex(unit, idx) {
  _auditorPlanMemStore.indexByUnit[storageKeyPlanIndex(unit)] = idx;
  processAuditApi.upsertAuditorPlanEntry(storageKeyPlanIndex(unit), {
    unit: unit || 'Bawal',
    scope: 'index',
    title: 'Auditor Plan Index',
    rowsData: idx,
  }).catch(() => {});
}

function loadPlanMonthRows(unit, year, monthIdx) {
  return _auditorPlanMemStore.monthlyByKey[storageKeyPlanMonthly(unit, year, monthIdx)] || null;
}

function savePlanMonthRows(unit, year, monthIdx, rows) {
  const key = storageKeyPlanMonthly(unit, year, monthIdx);
  _auditorPlanMemStore.monthlyByKey[key] = rows;
  processAuditApi.upsertAuditorPlanEntry(key, {
    unit: unit || 'Bawal',
    scope: 'monthly_rows',
    year,
    monthIdx,
    title: `Monthly Rows ${year}-${monthIdx}`,
    rowsData: rows,
  }).catch(() => {});
}

export function loadAuditorPlanRevisions() {
  return _auditorPlanMemStore.revisions;
}

export function saveAuditorPlanRevisions(revs) {
  _auditorPlanMemStore.revisions = revs;
}

export function pushAuditorPlanRevision(revEntry) {
  const prev = loadAuditorPlanRevisions();
  const next = [revEntry, ...prev];
  saveAuditorPlanRevisions(next);
  const resolvedValues = revEntry.valuesSnapshot || revEntry.docSnapshot?.valuesSnapshot || {};
  processAuditApi.submitRevision({
    revUid: revEntry.id,
    pageType: 'auditor_plan',
    unit: revEntry.unit || 'Bawal',
    sourceDocKey: revEntry.docId || revEntry.docSnapshot?.id || revEntry.code || 'auditor_plan',
    title: revEntry.title || 'Auditor Plan Revision',
    code: revEntry.code || '',
    snapshotValues: resolvedValues,
    snapshotMeta: revEntry,
  }).catch(() => {});
  return next;
}

function loadYearlyStatuses(unit) {
  return _auditorPlanMemStore.yearlyStatusesByUnit[unit || 'All'] || {};
}

function saveYearlyStatuses(unit, map) {
  const uKey = unit || 'All';
  _auditorPlanMemStore.yearlyStatusesByUnit[uKey] = map;
  processAuditApi.upsertAuditorPlanEntry(`auditor_plan_yearly_status_${uKey}`, {
    unit: unit || 'Bawal',
    scope: 'yearly_status',
    title: 'Yearly Statuses',
    sheetValues: map,
  }).catch(() => {});
}

function loadTodayStatus(unit, dateStr) {
  return _auditorPlanMemStore.todayStatusesByKey[`${unit || 'All'}_${dateStr}`] || { status: 'Pending' };
}

function saveTodayStatus(unit, dateStr, obj) {
  const k = `${unit || 'All'}_${dateStr}`;
  _auditorPlanMemStore.todayStatusesByKey[k] = obj;
  processAuditApi.upsertAuditorPlanEntry(`auditor_plan_today_status_${k}`, {
    unit: unit || 'Bawal',
    scope: 'today_status',
    planDate: dateStr,
    title: `Today Status ${dateStr}`,
    sheetValues: obj,
  }).catch(() => {});
}

function PlanSheetStatusCell({ status = 'Pending', isAdmin = false, onApprove, onReject }) {
  const badgeCls =
    status === 'Approved'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'Rejected'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-amber-50 text-amber-700 border-amber-200';

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeCls}`}>
        {status}
      </span>
      {isAdmin && (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onApprove?.();
            }}
            disabled={status === 'Approved'}
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
              status === 'Approved'
                ? 'bg-emerald-100 text-emerald-400 cursor-default'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
            }`}
          >
            Approve
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReject?.();
            }}
            disabled={status === 'Rejected'}
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
              status === 'Rejected'
                ? 'bg-rose-100 text-rose-400 cursor-default'
                : 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
            }`}
          >
            Reject
          </button>
        </div>
      )}
    </div>
  );
}

function buildInitialPlanIndex(unit) {
  return [];
}

/* ─────────────────────────────────────────────────────────────
   LINKED SUB-NAVIGATION TABS (Monthly | Yearly | Today ONLY)
───────────────────────────────────────────────────────────────*/
export function SubNavTabs({ currentView, onViewChange }) {
  const tabs = [
    { id: 'yearly', label: 'Yearly', icon: BarChart3 },
    { id: 'monthly', label: 'Monthly', icon: Calendar },
    { id: 'today', label: 'Weekly', icon: Clock },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1 bg-[#F4F6F9] p-1 rounded-xl w-fit max-w-full" role="group" aria-label="Audit data view">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = currentView === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onViewChange?.(tab.id)}
            aria-pressed={isActive}
            className={`flex items-center gap-1.5 px-2 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              isActive
                ? 'bg-white text-blue-700 shadow-sm ring-1 ring-black/5'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Icon className={`h-4 w-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   ADD / EDIT AUDIT MODAL
───────────────────────────────────────────────────────────────*/
function AuditModal({ isOpen, onClose, onSave, initialData = null, defaultDate = '' }) {
  const [formData, setFormData] = useState({
    date: '',
    shift: '',
    area: '',
    processName: '',
    controlPlan: '',
    pfmea: '',
    auditor: '',
    duration: '',
    status: '',
    notes: '',
  });

  useEffect(() => {
    if (initialData) {
      setFormData(initialData);
    } else {
      setFormData({
        date: '',
        shift: '',
        area: '',
        processName: '',
        controlPlan: '',
        pfmea: '',
        auditor: '',
        duration: '',
        status: '',
        notes: '',
      });
    }
  }, [initialData, defaultDate, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.processName.trim()) return;
    onSave({ ...formData, id: initialData?.id || Date.now() });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">
                {initialData ? 'Edit Audit Schedule' : 'Schedule Process Audit'}
              </h3>
              <p className="text-xs text-slate-500">Configure audit slot in the audit schedule</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Audit Date
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Shift
              </label>
              <select
                value={formData.shift}
                onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
              >
                <option value="" disabled>Select shift</option>
                <option value="Shift A (08:00 - 16:30)">Shift A (08:00 - 16:30)</option>
                <option value="Shift B (16:30 - 01:00)">Shift B (16:30 - 01:00)</option>
                <option value="Shift C (01:00 - 08:00)">Shift C (01:00 - 08:00)</option>
                <option value="General Shift">General Shift</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Line / Area
              </label>
              <input
                type="text"
                placeholder="e.g. Assy, Weld, Paint"
                value={formData.area}
                onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
              >
                <option value="" disabled>Select status</option>
                <option value="Scheduled">Scheduled</option>
                <option value="In Progress">In Progress</option>
                <option value="Conducted">Conducted (Completed)</option>
                <option value="Delayed">Delayed / Rescheduled</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Manufacturing Process Name
            </label>
            <input
              type="text"
              placeholder="e.g. FIA, Crimping, Laser Marking, Primer"
              value={formData.processName}
              onChange={(e) => setFormData({ ...formData, processName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Control Plan Ref
              </label>
              <input
                type="text"
                value={formData.controlPlan}
                onChange={(e) => setFormData({ ...formData, controlPlan: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                PFMEA Ref
              </label>
              <input
                type="text"
                value={formData.pfmea}
                onChange={(e) => setFormData({ ...formData, pfmea: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Auditor Assigned
              </label>
              <input
                type="text"
                placeholder="Auditor Name"
                value={formData.auditor}
                onChange={(e) => setFormData({ ...formData, auditor: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Required Duration
              </label>
              <input
                type="text"
                placeholder="e.g. 1 Person / 1 hr"
                value={formData.duration}
                onChange={(e) => setFormData({ ...formData, duration: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Remarks / Notes
            </label>
            <textarea
              rows={2}
              placeholder="Audit checkpoint observations..."
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95 cursor-pointer"
            >
              <Check className="h-4 w-4" />
              <span>{initialData ? 'Save Changes' : 'Schedule Audit'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   CREATE MONTH MODAL
───────────────────────────────────────────────────────────────*/
function CreateMonthPlanModal({ isOpen, existingEntries, onClose, onConfirm }) {
  const [year, setYear] = useState('');
  const [monthIdx, setMonthIdx] = useState('');

  useEffect(() => { if (isOpen) { setYear(''); setMonthIdx(''); } }, [isOpen]);
  if (!isOpen) return null;
  const alreadyExists = (existingEntries || []).some((e) => e.year === year && e.monthIdx === monthIdx);

  return (
    <div
      className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-fade-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-blue-600" />
            <span className="font-bold text-slate-800 text-sm">Create Monthly Audit Plan</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 transition">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Select Year</label>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-400 focus:outline-hidden"
            >
              <option value="" disabled>Select year</option>
              {[CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">Select Month</label>
            <select
              value={monthIdx}
              onChange={(e) => setMonthIdx(e.target.value === '' ? '' : Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-400 focus:outline-hidden"
            >
              <option value="" disabled>Select month</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i}>{m}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 px-6 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={year === '' || monthIdx === ''} onClick={() => { if (year !== '' && monthIdx !== '') onConfirm(year, monthIdx); }}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{alreadyExists ? 'Open Existing' : 'Create & Open'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   STATUS BADGE
───────────────────────────────────────────────────────────────*/
function AuditStatusBadge({ status }) {
  if (status === 'Conducted') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
        <span>Conducted</span>
      </span>
    );
  }
  if (status === 'In Progress') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-50 text-violet-700 border border-violet-200">
        <Clock4 className="h-3 w-3 text-violet-600" />
        <span>In Progress</span>
      </span>
    );
  }
  if (status === 'Delayed') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
        <AlertCircle className="h-3 w-3 text-rose-600" />
        <span>Delayed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
      <Clock className="h-3 w-3 text-blue-600" />
      <span>Scheduled</span>
    </span>
  );
}

/* ─────────────────────────────────────────────────────────────
   VIEW 1: MONTH DETAIL VIEW (WHOLE SCREEN FORM - NO KPI CARDS)
───────────────────────────────────────────────────────────────*/
function MonthPlanDetailView({ unit, year, monthIdx, onBack, onOpenMainForm, onViewChange, sheetStatus = 'Pending', isAdmin = false, onApprove, onReject }) {
  const monthLabel = `${MONTHS[monthIdx]} ${year}`;
  const [rows, setRows] = useState(() => {
    return loadPlanMonthRows(unit, year, monthIdx) || [];
  });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAudit, setEditingAudit] = useState(null);
  const [search, setSearch] = useState('');
  const [sendMailModal, setSendMailModal] = useState({ isOpen: false, sheetMeta: null, title: '' });

  const handleSubmitAndMailMonthly = () => {
    const actor = getCurrentAuditUser();
    const actorName = String(actor?.name || 'Auditor').trim();
    const monthLabel = `${MONTHS[monthIdx]} ${year}`;
    const revEntry = {
      id: `ap_monthly_rev_${Date.now()}`,
      unit: unit || 'Bawal',
      docId: `monthly_${unit || 'All'}_${year}_${monthIdx}`,
      title: `${monthLabel} Monthly Audit Plan`,
      code: 'FRM-WH-QA-137',
      planLayout: 'monthly',
      submittedBy: actorName,
      submittedAt: new Date().toLocaleString('en-GB'),
      status: 'Pending',
      rowsSnapshot: rows,
    };
    pushAuditorPlanRevision(revEntry);
    setSendMailModal({
      isOpen: true,
      title: revEntry.title,
      sheetMeta: {
        id: revEntry.id,
        title: revEntry.title,
        code: revEntry.code,
        unit: revEntry.unit,
        formKey: 'Auditer Plan',
        submittedBy: actorName,
        submittedAt: revEntry.submittedAt,
      },
    });
  };

  const saveRows = (newRows) => {
    setRows(newRows);
    savePlanMonthRows(unit, year, monthIdx, newRows);
  };

  const handleSaveAudit = (audit) => {
    if (editingAudit) {
      saveRows(rows.map((r) => (r.id === audit.id ? audit : r)));
    } else {
      saveRows([...rows, audit]);
    }
    setEditingAudit(null);
  };

  const handleDelete = (id) => {
    saveRows(rows.filter((r) => r.id !== id));
  };

  const handleToggleStatus = (id) => {
    saveRows(
      rows.map((r) => {
        if (r.id === id) {
          const nextStatus = r.status === 'Scheduled' ? 'In Progress' : r.status === 'In Progress' ? 'Conducted' : 'Scheduled';
          return { ...r, status: nextStatus };
        }
        return r;
      })
    );
  };

  const filteredRows = useMemo(() => {
    if (!search.trim()) return rows;
    const q = search.toLowerCase();
    return rows.filter(
      (r) =>
        r.processName?.toLowerCase().includes(q) ||
        r.area?.toLowerCase().includes(q) ||
        r.auditor?.toLowerCase().includes(q) ||
        r.controlPlan?.toLowerCase().includes(q)
    );
  }, [rows, search]);

  return (
    <div className="fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
      {/* WHOLE SCREEN HEADER: ONLY BACK BUTTON & TITLE */}
      <header className="flex min-h-13 flex-wrap gap-2 py-2 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6 shadow-xs z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 transition active:scale-95 shadow-xs cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          </div>


        <div className="flex items-center gap-2">
          <PlanSheetStatusCell
            status={sheetStatus}
            isAdmin={false}
            onApprove={onApprove}
            onReject={onReject}
          />
          {onOpenMainForm && (
            <button
              type="button"
              onClick={onOpenMainForm}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3 py-1.5 text-xs font-bold shadow-2xs transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
              <span className="hidden sm:inline">Open Auditor Plan Matrix</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSubmitAndMailMonthly}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
            title="Submit Monthly Plan for Approval & Mail"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Submit &amp; Mail</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingAudit(null);
              setIsModalOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-1.5 text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Schedule Audit</span>
          </button>
        </div>
      <SubNavTabs currentView="monthly" onViewChange={onViewChange} />
      <FormZoomControls /></header>

      {/* Content: Clean Table (NO KPI CARDS) */}
      <div className="flex flex-1 min-h-0 flex-col overflow-y-auto p-3 md:p-5 space-y-3">
        {/* Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search planned audits by process, line, auditor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-hidden focus:border-blue-500"
            />
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {filteredRows.length} {filteredRows.length === 1 ? 'audit' : 'audits'} scheduled
          </span>
        </div>

        {/* Audits Table */}
        <div className="flex-1 min-h-0 overflow-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <table className="min-w-[900px] w-full border-collapse text-left text-xs">
            <thead className="bg-[#FAFAFC] border-b border-[#F1F3F5] text-[11px] uppercase tracking-wider text-slate-500 font-bold sticky top-0 z-10">
              <tr>
                <th className="py-3 px-3 text-center w-12">S.No</th>
                <th className="py-3 px-3">Date & Shift</th>
                <th className="py-3 px-3">Line / Area</th>
                <th className="py-3 px-3">Manufacturing Process</th>
                <th className="py-3 px-3">Control Plan / PFMEA</th>
                <th className="py-3 px-3">Auditor</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3">Notes</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-blue-50/40 transition group">
                  <td className="py-3 px-3 text-center font-bold text-slate-400">{idx + 1}</td>
                  <td className="py-3 px-3">
                    <span className="font-bold text-slate-800 block">{formatHumanDate(row.date)}</span>
                    <span className="text-[10px] text-slate-500">{row.shift}</span>
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-700">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[11px]">
                      {row.area}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-bold text-blue-700">{row.processName}</span>
                    <span className="text-[10px] text-slate-400 block">{row.duration || '1 hr'}</span>
                  </td>
                  <td className="py-3 px-3 text-[11px] text-slate-600">
                    <div>{row.controlPlan}</div>
                    <div className="text-[10px] text-slate-400">{row.pfmea}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-800">{row.auditor}</td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(row.id)}
                      className="cursor-pointer hover:opacity-80 transition"
                      title="Click to cycle status"
                    >
                      <AuditStatusBadge status={row.status} />
                    </button>
                  </td>
                  <td className="py-3 px-3 text-[11px] text-slate-600 max-w-xs truncate" title={row.notes}>
                    {row.notes || '—'}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAudit(row);
                          setIsModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                        title="Edit audit"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row.id)}
                        className="p-1.5 rounded-lg border border-slate-200 text-red-500 hover:text-red-700 hover:bg-red-50 transition cursor-pointer"
                        title="Delete audit"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 text-sm">
                    No scheduled audits found. Click "+ Schedule Audit" to add one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AuditModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingAudit(null);
        }}
        onSave={handleSaveAudit}
        initialData={editingAudit}
        defaultDate={`${year}-${String(monthIdx + 1).padStart(2, '0')}-01`}
      />
      <ProcessAuditSendMailModal
        isOpen={sendMailModal.isOpen}
        onClose={() => setSendMailModal({ isOpen: false, sheetMeta: null, title: '' })}
        sheetMeta={sendMailModal.sheetMeta}
        title={sendMailModal.title}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   VIEW 2: MONTHLY FOLDERS VIEW (NO KPI CARDS)
───────────────────────────────────────────────────────────────*/
function MonthlyFoldersView({ unit, index, documents = [], onOpenDoc, onOpenMonth, onCreateMonth, isAdmin = false, onUpdateMonthStatus }) {
  return (
    <div className="w-full space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-blue-600" />
            <span>Monthly Audit Plans</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select a month folder to open the monthly audit plan form
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateMonth}
          className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Create Month Plan</span>
        </button>
      </div>

      <div className="w-full overflow-x-auto rounded-2xl border border-[#ECEFF3] bg-white shadow-xs">
        <table className="min-w-[820px] w-full border-collapse text-sm">
          <thead className="bg-[#FAFAFC] border-b border-[#F1F3F5] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
            <tr>
              <th className="py-3.5 px-4 text-left">Month Folder</th>
              <th className="py-3.5 px-4 text-left">Year</th>
              <th className="py-3.5 px-4 text-left">Planned Audits</th>
              <th className="py-3.5 px-4 text-left">Progress</th>
              <th className="py-3.5 px-4 text-left">Status</th>
              <th className="py-3.5 px-4 text-left">Created Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(index || []).map((entry) => {
              const rows = loadPlanMonthRows(unit, entry.year, entry.monthIdx) || [];
              const conducted = rows.filter((r) => r.status === 'Conducted').length;
              const scheduled = rows.filter((r) => r.status === 'Scheduled').length;
              const pct = rows.length > 0 ? Math.round((conducted / rows.length) * 100) : 0;
              const matchingDoc =
                documents.find((d) => d.formKey === 'Auditer Plan' && (Number(d.year) === entry.year || !d.year)) ||
                documents.find((d) => d.formKey === 'Auditer Plan') || {
                  id: `doc_auditer_plan_${entry.year}`,
                  title: `PROCESS AUDIT PLAN - ${entry.year}`,
                  code: `PLAN-${entry.year}`,
                  year: entry.year,
                  unit: unit || 'All Units',
                  isDefault: true,
                  formKey: 'Auditer Plan',
                  folderId: 'auditer-plan',
                };
              const periodLabel = `${MONTHS[entry.monthIdx]?.slice(0, 3) || 'Mon'}-${String(entry.year).slice(-2)}`;
              const monthlyMatrixDoc = {
                ...matchingDoc,
                id: `doc_auditer_plan_monthly_${unit || 'All'}_${entry.year}_${entry.monthIdx}`,
                title: `PROCESS AUDIT PLAN - ${entry.label}`,
                planLayout: 'weekly',
                periodLabel,
                sheetStatus: entry.sheetStatus || 'Pending',
              };
              const openFolder = () => onOpenDoc ? onOpenDoc(monthlyMatrixDoc) : onOpenMonth(entry.year, entry.monthIdx);

              return (
                <tr
                  key={`${entry.year}-${entry.monthIdx}`}
                  onClick={openFolder}
                  className="group cursor-pointer hover:bg-blue-50/50 transition"
                >
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <Calendar className="h-4.5 w-4.5" />
                      </span>
                      <span className="font-bold text-slate-800 group-hover:text-blue-700 transition">
                        {entry.label}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">{entry.year}</td>
                  <td className="px-4 py-3.5 text-xs font-bold text-slate-700">
                    {rows.length} {rows.length === 1 ? 'audit' : 'audits'}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-col gap-1 w-44">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-emerald-700">{conducted} done</span>
                        <span className="text-slate-400">{scheduled} pending</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-emerald-500 h-1.5 rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <PlanSheetStatusCell
                      status={entry.sheetStatus || 'Pending'}
                      isAdmin={false}
                    />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-500">
                    {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString('en-GB') : '—'}
                  </td>
                </tr>
              );
            })}
            {(index || []).length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                  No monthly audit plans found. Click "+ Create Month Plan" to add one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   VIEW 3: YEARLY AUDIT PLAN FORM VIEW (MAIN AUDITOR PLAN FORM)
───────────────────────────────────────────────────────────────*/
function YearlyPlanView({ unit, documents = [], onOpenDoc, onCreateDoc, isAdmin = false, yearlyStatuses = {}, onUpdateYearlyStatus }) {
  const years = useMemo(() => {
    const list = [2024, 2025, 2026, 2027];
    documents.forEach((d) => {
      if (d.year && !list.includes(Number(d.year))) list.push(Number(d.year));
    });
    return list.sort((a, b) => b - a);
  }, [documents]);

  const planDocs = useMemo(() => {
    return documents.filter((d) => d.formKey === 'Auditer Plan');
  }, [documents]);

  return (
    <div className="w-full space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-indigo-600" />
            <span>Yearly Process Audit Plans</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Annual Process Audit Plan Matrix forms (Jan - Dec) with Plan vs Actual tracking
          </p>
        </div>
        {onCreateDoc && (
          <button
            type="button"
            onClick={onCreateDoc}
            className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Create Annual Plan</span>
          </button>
        )}
      </div>

      <div className="w-full overflow-x-auto rounded-2xl border border-[#ECEFF3] bg-white shadow-xs">
        <table className="min-w-[720px] w-full border-collapse text-sm">
          <thead className="bg-[#FAFAFC] border-b border-[#F1F3F5] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
            <tr>
              <th className="py-3.5 px-4 text-left">Document / Plan Form</th>
              <th className="py-3.5 px-4 text-left">Reference</th>
              <th className="py-3.5 px-4 text-left">Period</th>
              <th className="py-3.5 px-4 text-left">Plant Unit</th>
              <th className="py-3.5 px-4 text-left">Status</th>
              <th className="py-3.5 px-4 text-center">Type</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {years.map((year) => {
              const matchingDoc =
                planDocs.find((d) => Number(d.year) === year && (!unit || d.unit === 'All Units' || d.unit === unit)) ||
                planDocs.find((d) => Number(d.year) === year) || {
                  id: `doc_auditer_plan_${year}`,
                  title: `PROCESS AUDIT PLAN - ${year}`,
                  code: `PLAN-${year}`,
                  year,
                  unit: unit || 'All Units',
                  isDefault: year === 2026,
                  formKey: 'Auditer Plan',
                  folderId: 'auditer-plan',
                };
              const docStatus = yearlyStatuses[matchingDoc.id]?.status || matchingDoc.sheetStatus || 'Pending';

              return (
                <tr
                  key={year}
                  onClick={() => onOpenDoc(matchingDoc)}
                  className="group cursor-pointer hover:bg-blue-50/50 transition"
                >
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <FileSpreadsheet className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <span className="font-bold text-slate-800 group-hover:text-blue-700 transition block">
                          {matchingDoc.title || `PROCESS AUDIT PLAN - ${year}`}
                        </span>
                        <span className="text-[11px] text-slate-400">Annual Process Audit Matrix Form</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">
                    {matchingDoc.code || `PLAN-${year}`}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">Jan – Dec ({year})</td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                    <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px]">
                      {matchingDoc.unit || unit || 'All Units'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <PlanSheetStatusCell
                      status={docStatus}
                      isAdmin={false}
                    />
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        matchingDoc.isDefault
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                      }`}
                    >
                      {matchingDoc.isDefault ? 'Standard' : 'Annual Form'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   VIEW 4: TODAY AUDIT PLAN VIEW (CLEAN - NO BANNERS, NO KPI CARDS)
───────────────────────────────────────────────────────────────*/
function TodayPlanView({ unit, onOpenDoc, documents = [], isAdmin = false, onCreateNewTodaySheet, onTodayStatusChange }) {
  const todayStr = getTodayDateStr();
  const todayHuman = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const currentYear = new Date().getFullYear();
  const currentMonthIdx = new Date().getMonth();

  const [monthRows, setMonthRows] = useState(() => {
    return loadPlanMonthRows(unit, currentYear, currentMonthIdx) || [];
  });
  const [todaySheetState, setTodaySheetState] = useState(() => loadTodayStatus(unit, todayStr));

  useEffect(() => {
    setMonthRows(loadPlanMonthRows(unit, currentYear, currentMonthIdx) || []);
    setTodaySheetState(loadTodayStatus(unit, todayStr));
  }, [unit, currentYear, currentMonthIdx, todayStr]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAudit, setEditingAudit] = useState(null);

  const todayAudits = useMemo(() => {
    return monthRows.filter((r) => r.date === todayStr);
  }, [monthRows, todayStr]);

  const saveMonthData = (newRows) => {
    setMonthRows(newRows);
    savePlanMonthRows(unit, currentYear, currentMonthIdx, newRows);
  };

  const handleUpdateTodaySheetStatus = (nextStatus) => {
    const next = { ...todaySheetState, status: nextStatus, updatedAt: new Date().toISOString() };
    setTodaySheetState(next);
    saveTodayStatus(unit, todayStr, next);
    onTodayStatusChange?.({
      dateStr: todayStr,
      title: `Today's Audit Plan (${todayHuman})`,
      status: nextStatus,
      rowsSnapshot: todayAudits,
    });
  };

  const handleCreateTodaySheet = () => {
    onCreateNewTodaySheet?.({
      dateStr: todayStr,
      title: `Today's Audit Plan (${todayHuman})`,
      status: todaySheetState?.status || 'Pending',
      rowsSnapshot: todayAudits,
    });
    const remaining = monthRows.filter((r) => r.date !== todayStr);
    saveMonthData(remaining);
    const resetStatus = { status: 'Pending', updatedAt: new Date().toISOString() };
    setTodaySheetState(resetStatus);
    saveTodayStatus(unit, todayStr, resetStatus);
  };

  const handleSaveAudit = (audit) => {
    let updated;
    if (editingAudit) {
      updated = monthRows.map((r) => (r.id === audit.id ? audit : r));
    } else {
      updated = [...monthRows, { ...audit, date: todayStr }];
    }
    saveMonthData(updated);
    setEditingAudit(null);
  };

  const handleDelete = (id) => {
    saveMonthData(monthRows.filter((r) => r.id !== id));
  };

  const handleToggleStatus = (id) => {
    saveMonthData(
      monthRows.map((r) => {
        if (r.id === id) {
          const next = r.status === 'Scheduled' ? 'In Progress' : r.status === 'In Progress' ? 'Conducted' : 'Scheduled';
          return { ...r, status: next };
        }
        return r;
      })
    );
  };

  const defaultPlanDoc = documents.find((d) => d.formKey === 'Auditer Plan');
  const [weeklyMailModal, setWeeklyMailModal] = useState({ isOpen: false, sheetMeta: null, title: '' });

  const handleSubmitAndMailWeekly = () => {
    const actor = getCurrentAuditUser();
    const actorName = String(actor?.name || 'Auditor').trim();
    const revEntry = {
      id: `ap_weekly_rev_${Date.now()}`,
      unit: unit || 'Bawal',
      docId: `weekly_${unit || 'All'}_${todayStr}`,
      title: `Weekly Audit Plan (${todayHuman})`,
      code: 'FRM-WH-QA-137',
      planLayout: 'weekly',
      submittedBy: actorName,
      submittedAt: new Date().toLocaleString('en-GB'),
      status: 'Pending',
      rowsSnapshot: todayAudits,
    };
    pushAuditorPlanRevision(revEntry);
    setWeeklyMailModal({
      isOpen: true,
      title: revEntry.title,
      sheetMeta: {
        id: revEntry.id,
        title: revEntry.title,
        code: revEntry.code,
        unit: revEntry.unit,
        formKey: 'Auditer Plan',
        submittedBy: actorName,
        submittedAt: revEntry.submittedAt,
      },
    });
  };

  return (
    <div className="w-full space-y-4 animate-fade-in">
      {/* Clean Header Row: NO big banners, NO KPI cards */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-600" />
            <span>Weekly Audit Plan</span>
            <span className="text-xs font-normal text-slate-500">({todayHuman})</span>
          </h2>
          <PlanSheetStatusCell
            status={todaySheetState?.status || 'Pending'}
            isAdmin={false}
            onApprove={() => handleUpdateTodaySheetStatus('Approved')}
            onReject={() => handleUpdateTodaySheetStatus('Rejected')}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSubmitAndMailWeekly}
            className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
            title="Submit Weekly Plan for Approval & Mail"
          >
            <Send className="h-4 w-4" />
            <span>Submit &amp; Mail</span>
          </button>
          <button
            type="button"
            onClick={handleCreateTodaySheet}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Create Weekly Sheet</span>
          </button>
          {defaultPlanDoc && onOpenDoc && (
            <button
              type="button"
              onClick={() =>
                onOpenDoc({
                  ...defaultPlanDoc,
                  id: `doc_auditer_plan_weekly_${unit || 'All'}_${todayStr}`,
                  title: `WEEKLY PROCESS AUDIT PLAN (${todayHuman})`,
                  planLayout: 'weekly',
                  periodLabel: `${MONTHS[currentMonthIdx]?.slice(0, 3) || 'Mon'}-${String(currentYear).slice(-2)}`,
                  sheetStatus: todaySheetState?.status || 'Pending',
                })
              }
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs font-bold shadow-2xs transition active:scale-95 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
              <span>Open Weekly Plan Sheet</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingAudit(null);
              setIsModalOpen(true);
            }}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-bold shadow-md shadow-blue-500/25 transition active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Schedule Audit for Today</span>
          </button>
        </div>
      </div>

      {/* Today's Audit Table */}
      <div className="w-full overflow-x-auto rounded-2xl border border-[#ECEFF3] bg-white shadow-xs">
        <table className="min-w-[940px] w-full border-collapse text-left text-xs">
          <thead className="bg-[#FAFAFC] border-b border-[#F1F3F5] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
            <tr>
              <th className="py-3 px-4 text-center w-12">S.No</th>
              <th className="py-3 px-4">Shift & Time</th>
              <th className="py-3 px-4">Line / Area</th>
              <th className="py-3 px-4">Manufacturing Process</th>
              <th className="py-3 px-4">Control Plan / PFMEA</th>
              <th className="py-3 px-4">Assigned Auditor</th>
              <th className="py-3 px-4 text-center">Status</th>
              <th className="py-3 px-4">Audit Notes</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {todayAudits.map((row, idx) => (
              <tr key={row.id} className="hover:bg-blue-50/40 transition">
                <td className="py-3 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                <td className="py-3 px-4">
                  <span className="font-bold text-slate-800 block">{row.shift}</span>
                  <span className="text-[10px] text-slate-400">{row.duration || '1 Person / 1 hr'}</span>
                </td>
                <td className="py-3 px-4 font-semibold text-slate-700">
                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px]">
                    {row.area}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <span className="font-bold text-blue-700 text-sm block">{row.processName}</span>
                </td>
                <td className="py-3 px-4 text-[11px] text-slate-600">
                  <div>{row.controlPlan}</div>
                  <div className="text-[10px] text-slate-400">{row.pfmea}</div>
                </td>
                <td className="py-3 px-4 font-semibold text-slate-800">{row.auditor}</td>
                <td className="py-3 px-4 text-center">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(row.id)}
                    className="cursor-pointer hover:opacity-80 transition"
                    title="Click to change status"
                  >
                    <AuditStatusBadge status={row.status} />
                  </button>
                </td>
                <td className="py-3 px-4 text-[11px] text-slate-600 max-w-xs truncate" title={row.notes}>
                  {row.notes || '—'}
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAudit(row);
                        setIsModalOpen(true);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                      title="Edit audit"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(row.id)}
                      className="p-1.5 rounded-lg border border-slate-200 text-red-500 hover:text-red-700 hover:bg-red-50 transition cursor-pointer"
                      title="Delete audit"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {todayAudits.length === 0 && (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400 text-sm">
                  No process audits scheduled for today yet. Click "Schedule Audit for Today" to add one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <AuditModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingAudit(null);
        }}
        onSave={handleSaveAudit}
        initialData={editingAudit}
        defaultDate={todayStr}
      />
      <ProcessAuditSendMailModal
        isOpen={weeklyMailModal.isOpen}
        onClose={() => setWeeklyMailModal({ isOpen: false, sheetMeta: null, title: '' })}
        sheetMeta={weeklyMailModal.sheetMeta}
        title={weeklyMailModal.title}
      />
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   REVISION SNAPSHOT PREVIEW MODAL (Monthly / Today Read-Only)
───────────────────────────────────────────────────────────────*/
function PlanRevisionSnapshotModal({ revision, onClose, isAdmin = false, onApprove, onReject }) {
  if (!revision) return null;
  const rows = Array.isArray(revision.rowsSnapshot) ? revision.rowsSnapshot : [];
  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 bg-slate-50">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{revision.title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {revision.scope?.toUpperCase()} Snapshot · Status: <span className="font-semibold">{revision.status}</span> · Forwarded: {revision.archivedAt || '—'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PlanSheetStatusCell
              status={revision.status || 'Pending'}
              isAdmin={isAdmin}
              onApprove={() => onApprove?.(revision.id)}
              onReject={() => onReject?.(revision.id)}
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-4 max-h-[70vh] overflow-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500 font-bold">
              <tr>
                <th className="py-2.5 px-3">S.No</th>
                <th className="py-2.5 px-3">Date / Shift</th>
                <th className="py-2.5 px-3">Line / Area</th>
                <th className="py-2.5 px-3">Process</th>
                <th className="py-2.5 px-3">Auditor</th>
                <th className="py-2.5 px-3">Audit Status</th>
                <th className="py-2.5 px-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No audit rows recorded in this archived sheet.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={r.id || idx} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">{formatHumanDate(r.date)} · {r.shift || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-700">{r.area || '-'}</td>
                    <td className="py-2.5 px-3 font-semibold text-blue-700">{r.processName || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-700">{r.auditor || '-'}</td>
                    <td className="py-2.5 px-3"><AuditStatusBadge status={r.status} /></td>
                    <td className="py-2.5 px-3 text-slate-500">{r.notes || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   REVISION COMPONENT (Approved | Pending | Rejected -> Yearly | Monthly | Today)
───────────────────────────────────────────────────────────────*/
function AuditorPlanRevisionView({
  unit,
  revisions = [],
  isAdmin = false,
  onOpenRevision,
  onUpdateRevisionStatus,
  initialStatusTab = 'approved',
}) {
  const [statusTab, setStatusTab] = useState(initialStatusTab || 'approved'); // 'approved' | 'pending' | 'rejected'
  const [scopeTab, setScopeTab] = useState('yearly'); // 'yearly' | 'monthly' | 'today'

  useEffect(() => {
    if (initialStatusTab) setStatusTab(initialStatusTab);
  }, [initialStatusTab]);

  const unitRevs = useMemo(
    () => revisions.filter((r) => !unit || !r.unit || r.unit === 'All Units' || r.unit === unit),
    [revisions, unit]
  );

  const targetStatus =
    statusTab === 'approved' ? 'Approved' : statusTab === 'pending' ? 'Pending' : 'Rejected';

  const statusFiltered = useMemo(
    () => unitRevs.filter((r) => (r.status || 'Pending') === targetStatus),
    [unitRevs, targetStatus]
  );

  const scopeFiltered = useMemo(
    () => statusFiltered.filter((r) => r.scope === scopeTab),
    [statusFiltered, scopeTab]
  );

  return (
    <div className="space-y-4">
      {/* Status Tabs: Approved | Pending | Rejected */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-white rounded-2xl p-2 border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 shadow-[0_2px_6px_rgba(0,0,0,0.02)]">
          {[
            { id: 'approved', label: 'Approved', status: 'Approved' },
            { id: 'pending', label: 'Pending', status: 'Pending' },
            { id: 'rejected', label: 'Rejected', status: 'Rejected' },
          ].map((st) => {
            const count = unitRevs.filter((r) => (r.status || 'Pending') === st.status).length;
            const active = statusTab === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusTab(st.id)}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{st.label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Scope Sub-Pages: Yearly | Monthly | Weekly */}
        <div className="bg-[#F4F6F9] p-1 rounded-xl inline-flex flex-wrap items-center gap-1">
          {[
            { id: 'yearly', label: 'Yearly', Icon: BarChart3 },
            { id: 'monthly', label: 'Monthly', Icon: Calendar },
            { id: 'today', label: 'Weekly', Icon: Clock },
          ].map(({ id, label, Icon }) => {
            const count = statusFiltered.filter((r) => r.scope === id).length;
            const active = scopeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setScopeTab(id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  active ? 'bg-white text-blue-700 shadow-sm ring-1 ring-black/5' : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-blue-50 text-blue-700' : 'bg-slate-200 text-slate-600'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Revision Table */}
      <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                <th className="py-3.5 px-4 text-center w-14">S.No</th>
                <th className="py-3.5 px-4">Sheet / Folder</th>
                <th className="py-3.5 px-4">Type</th>
                <th className="py-3.5 px-4">Forwarded At</th>
                <th className="py-3.5 px-4">Reviewed By</th>
                <th className="py-3.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3F5] text-sm">
              {scopeFiltered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-sm">
                    No {targetStatus.toLowerCase()} {scopeTab} auditor plan sheets found.
                  </td>
                </tr>
              ) : (
                scopeFiltered.map((rev, idx) => (
                  <tr
                    key={rev.id}
                    onClick={() => onOpenRevision?.(rev)}
                    className="group hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 text-center text-slate-500 font-medium">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                        {rev.title}
                      </div>
                      <div className="text-xs text-slate-500">{rev.code || rev.year || '—'}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold uppercase text-slate-600">
                      {rev.scope === 'today' ? 'WEEKLY' : rev.scope}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">{rev.archivedAt || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{rev.reviewedBy || '—'}</td>
                    <td className="py-3 px-4">
                      <PlanSheetStatusCell
                        status={rev.status || 'Pending'}
                        isAdmin={false}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   MAIN AUDITOR PLAN COMPONENT (3 Linked Pages: Monthly, Yearly, Today + Revision)
───────────────────────────────────────────────────────────────*/
export default function AuditorPlan({
  unit,
  documents = [],
  onOpenDoc,
  onCreateDoc,
  initialSubView = 'yearly',
  onSubViewChange,
  onFormOpenChange,
  currentUser = { name: 'Admin', isAdmin: true },
  initialMainSection = 'live',
  initialRevisionStatusTab = 'approved',
  searchQuery = '',
  onSearchChange,
  onExportExcel,
  onAddPlan,
}) {
  const isAdmin = Boolean(currentUser?.isAdmin);
  const [mainSection, setMainSection] = useState(initialMainSection || 'live'); // 'live' | 'revision'
  const [index, setIndex] = useState(() => {
    const saved = loadPlanIndex(unit);
    if (saved && saved.length > 0) return saved;
    return buildInitialPlanIndex(unit);
  });
  const [revisions, setRevisions] = useState(() => loadAuditorPlanRevisions());
  const [yearlyStatuses, setYearlyStatuses] = useState(() => loadYearlyStatuses(unit));
  const [previewRevision, setPreviewRevision] = useState(null);

  const [subView, setSubView] = useState(initialSubView || 'yearly');
  const [activeMonthEntry, setActiveMonthEntry] = useState(null);
  const [isCreateMonthModalOpen, setIsCreateMonthModalOpen] = useState(false);

  const buildLiveRevisionEntries = (monthIdxList, yearlyStatusMap) => {
    const unitKey = unit || 'All Units';
    const entries = [];
    const nowStr = new Date().toLocaleString('en-GB');

    // 1. Monthly folders
    (monthIdxList || []).forEach((m) => {
      entries.push({
        id: `live_rev_month_${unitKey}_${m.year}_${m.monthIdx}`,
        sourceKey: `monthly:${unitKey}:${m.year}:${m.monthIdx}`,
        unit: unitKey,
        scope: 'monthly',
        title: m.label || `${MONTHS[m.monthIdx]} ${m.year}`,
        code: `PLAN-${m.year}-${String(m.monthIdx + 1).padStart(2, '0')}`,
        year: m.year,
        monthIdx: m.monthIdx,
        status: m.sheetStatus || 'Pending',
        reviewedBy: m.reviewedBy || '',
        archivedAt: m.reviewedAt || (m.createdAt ? new Date(m.createdAt).toLocaleString('en-GB') : nowStr),
        rowsSnapshot: loadPlanMonthRows(unit, m.year, m.monthIdx) || [],
      });
    });

    // 2. Yearly plans
    const yearSet = new Set([2024, 2025, 2026, 2027]);
    const planDocs = documents.filter((d) => d.formKey === 'Auditer Plan');
    planDocs.forEach((d) => {
      if (d.year) yearSet.add(Number(d.year));
    });
    Array.from(yearSet).sort((a, b) => b - a).forEach((yr) => {
      const matchingDoc =
        planDocs.find((d) => Number(d.year) === yr && (!unit || d.unit === 'All Units' || d.unit === unit)) ||
        planDocs.find((d) => Number(d.year) === yr) || {
          id: `doc_auditer_plan_${yr}`,
          title: `PROCESS AUDIT PLAN - ${yr}`,
          code: `PLAN-${yr}`,
          year: yr,
          unit: unitKey,
          isDefault: yr === 2026,
          formKey: 'Auditer Plan',
          folderId: 'auditer-plan',
        };
      const stObj = (yearlyStatusMap || {})[matchingDoc.id] || {};
      entries.push({
        id: `live_rev_yearly_${unitKey}_${matchingDoc.id}`,
        sourceKey: `yearly:${unitKey}:${matchingDoc.id}`,
        unit: unitKey,
        scope: 'yearly',
        title: matchingDoc.title || `PROCESS AUDIT PLAN - ${yr}`,
        code: matchingDoc.code || `PLAN-${yr}`,
        year: yr,
        status: stObj.status || matchingDoc.sheetStatus || 'Pending',
        reviewedBy: stObj.reviewedBy || '',
        archivedAt: stObj.reviewedAt || nowStr,
        docSnapshot: matchingDoc,
      });
    });

    // 3. Today's sheet
    const todayStr = getTodayDateStr();
    const todaySt = loadTodayStatus(unit, todayStr);
    const curYear = new Date().getFullYear();
    const curMonthIdx = new Date().getMonth();
    const todayRows = (loadPlanMonthRows(unit, curYear, curMonthIdx) || []).filter((r) => r.date === todayStr);
    entries.push({
      id: `live_rev_today_${unitKey}_${todayStr}`,
      sourceKey: `today:${unitKey}:${todayStr}`,
      unit: unitKey,
      scope: 'today',
      title: `Today's Audit Plan (${formatHumanDate(todayStr)})`,
      code: todayStr,
      status: todaySt?.status || 'Pending',
      reviewedBy: todaySt?.reviewedBy || '',
      archivedAt: todaySt?.updatedAt ? new Date(todaySt.updatedAt).toLocaleString('en-GB') : nowStr,
      rowsSnapshot: todayRows,
    });

    return entries;
  };

  const syncLiveToRevisions = (monthIdxList = index, yearlyStatusMap = yearlyStatuses) => {
    const existing = loadAuditorPlanRevisions();
    const liveEntries = buildLiveRevisionEntries(monthIdxList, yearlyStatusMap);
    const liveByKey = new Map(liveEntries.map((e) => [e.sourceKey, e]));

    const next = existing.map((rev) => {
      if (rev.sourceKey && liveByKey.has(rev.sourceKey)) {
        const fresh = liveByKey.get(rev.sourceKey);
        liveByKey.delete(rev.sourceKey);
        return { ...rev, ...fresh, id: rev.id };
      }
      return rev;
    });

    liveByKey.forEach((fresh) => {
      next.unshift(fresh);
    });

    setRevisions(next);
    saveAuditorPlanRevisions(next);
    return next;
  };

  useEffect(() => {
    const saved = unit ? loadPlanIndex(unit) : null;
    const nextIdx = saved && saved.length > 0 ? saved : buildInitialPlanIndex(unit);
    const nextYearly = loadYearlyStatuses(unit);
    setIndex(nextIdx);
    setYearlyStatuses(nextYearly);
    syncLiveToRevisions(nextIdx, nextYearly);

    let active = true;
    processAuditApi.getRevisions({ pageType: 'auditor_plan', unit: unit || 'Bawal' })
      .then((dbRevs) => {
        if (!active || !Array.isArray(dbRevs) || dbRevs.length === 0) return;
        const mapped = dbRevs.map((r) => {
          const meta = r.snapshot_meta || {};
          const snapVals =
            r.snapshot_values && Object.keys(r.snapshot_values).length > 0
              ? r.snapshot_values
              : (meta.valuesSnapshot || meta.docSnapshot?.valuesSnapshot || {});
          return {
            ...meta,
            id: r.rev_uid || meta.id || String(r.id),
            dbId: r.id,
            unit: r.unit || meta.unit || unit || 'Bawal',
            docId: r.source_doc_key || meta.docId,
            title: r.title || meta.title || 'Auditor Plan',
            code: r.code || meta.code || '',
            scope: meta.scope || (meta.planLayout === 'weekly' ? 'today' : 'yearly'),
            status: r.status || meta.status || 'Pending',
            submittedBy: r.submitted_by || meta.submittedBy || '',
            submittedAt: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-GB') : (meta.submittedAt || ''),
            reviewedBy: r.reviewed_by || meta.reviewedBy || '',
            reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toLocaleString('en-GB') : (meta.reviewedAt || ''),
            rejectionReason: r.rejection_reason || meta.rejectionReason || '',
            valuesSnapshot: snapVals,
          };
        });
        const current = loadAuditorPlanRevisions();
        const byId = new Map(current.map((item) => [String(item.id), item]));
        mapped.forEach((m) => {
          const existing = byId.get(String(m.id));
          if (existing) {
            const mergedVals =
              m.valuesSnapshot && Object.keys(m.valuesSnapshot).length > 0
                ? m.valuesSnapshot
                : (existing.valuesSnapshot || {});
            byId.set(String(m.id), { ...existing, ...m, valuesSnapshot: mergedVals });
          } else {
            byId.set(String(m.id), m);
          }
        });
        const mergedList = Array.from(byId.values());
        saveAuditorPlanRevisions(mergedList);
        setRevisions(mergedList);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [unit, documents.length]);

  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }, [initialSubView]);

  useEffect(() => {
    if (initialMainSection) {
      setMainSection(initialMainSection);
    }
  }, [initialMainSection]);

  useEffect(() => {
    onFormOpenChange?.(Boolean(activeMonthEntry));
  }, [activeMonthEntry, onFormOpenChange]);

  const handleSubViewSwitch = (newView) => {
    setMainSection('live');
    setSubView(newView);
    setActiveMonthEntry(null);
    onSubViewChange?.(newView);
  };

  const handleOpenMonth = (year, monthIdx) => {
    setActiveMonthEntry({ year, monthIdx });
  };

  const handleUpdateMonthStatus = (year, monthIdx, nextStatus) => {
    if (!isAdmin) return;
    const updated = index.map((e) =>
      e.year === year && e.monthIdx === monthIdx
        ? { ...e, sheetStatus: nextStatus, reviewedBy: currentUser?.name || 'Admin', reviewedAt: new Date().toLocaleString('en-GB') }
        : e
    );
    setIndex(updated);
    savePlanIndex(unit, updated);
    syncLiveToRevisions(updated, yearlyStatuses);
  };

  const handleUpdateYearlyStatus = (doc, nextStatus) => {
    if (!isAdmin || !doc?.id) return;
    const nextMap = {
      ...yearlyStatuses,
      [doc.id]: {
        status: nextStatus,
        reviewedBy: currentUser?.name || 'Admin',
        reviewedAt: new Date().toLocaleString('en-GB'),
      },
    };
    setYearlyStatuses(nextMap);
    saveYearlyStatuses(unit, nextMap);
    syncLiveToRevisions(index, nextMap);
  };

  const handleUpdateTodayStatusSync = ({ dateStr, status }) => {
    const next = loadTodayStatus(unit, dateStr);
    saveTodayStatus(unit, dateStr, {
      ...next,
      status,
      reviewedBy: currentUser?.name || 'Admin',
      updatedAt: new Date().toISOString(),
    });
    syncLiveToRevisions(index, yearlyStatuses);
  };

  const handleUpdateRevisionStatus = (revId, nextStatus) => {
    if (!isAdmin) return;
    const reviewer = currentUser?.name || 'Admin';
    const nowStr = new Date().toLocaleString('en-GB');
    const targetRev = revisions.find((r) => r.id === revId);

    const updated = revisions.map((r) =>
      r.id === revId
        ? { ...r, status: nextStatus, reviewedBy: reviewer, reviewedAt: nowStr }
        : r
    );
    setRevisions(updated);
    saveAuditorPlanRevisions(updated);

    // Keep Plan Live in sync if this revision corresponds to a live sheet
    if (targetRev?.sourceKey) {
      if (targetRev.scope === 'monthly' && targetRev.year != null && targetRev.monthIdx != null) {
        const nextIdx = index.map((e) =>
          e.year === targetRev.year && e.monthIdx === targetRev.monthIdx
            ? { ...e, sheetStatus: nextStatus, reviewedBy: reviewer, reviewedAt: nowStr }
            : e
        );
        setIndex(nextIdx);
        savePlanIndex(unit, nextIdx);
      } else if (targetRev.scope === 'yearly' && targetRev.docSnapshot?.id) {
        const nextMap = {
          ...yearlyStatuses,
          [targetRev.docSnapshot.id]: { status: nextStatus, reviewedBy: reviewer, reviewedAt: nowStr },
        };
        setYearlyStatuses(nextMap);
        saveYearlyStatuses(unit, nextMap);
      } else if (targetRev.scope === 'today' && targetRev.code) {
        const cur = loadTodayStatus(unit, targetRev.code);
        saveTodayStatus(unit, targetRev.code, { ...cur, status: nextStatus, reviewedBy: reviewer, updatedAt: new Date().toISOString() });
      }
    }
  };

  const handleCreateMonth = (year, monthIdx) => {
    const label = `${MONTHS[monthIdx]} ${year}`;
    const exists = index.some((e) => e.year === year && e.monthIdx === monthIdx);
    if (!exists) {
      // Detach/archive older monthly sheet(s) in Revision Page so they remain preserved
      if (index.length > 0) {
        const nowStr = new Date().toLocaleString('en-GB');
        const unitKey = unit || 'All Units';
        const oldSourceKeys = new Set(index.map((o) => `monthly:${unitKey}:${o.year}:${o.monthIdx}`));
        const existingRevs = loadAuditorPlanRevisions().map((r) =>
          oldSourceKeys.has(r.sourceKey) ? { ...r, sourceKey: undefined, isArchived: true } : r
        );
        const alreadyArchivedKeys = new Set(
          existingRevs.filter((r) => r.isArchived && r.scope === 'monthly').map((r) => `${r.year}:${r.monthIdx}`)
        );
        const forwarded = index
          .filter((oldEntry) => !alreadyArchivedKeys.has(`${oldEntry.year}:${oldEntry.monthIdx}`))
          .map((oldEntry) => ({
            id: `rev_month_${oldEntry.year}_${oldEntry.monthIdx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            unit: unitKey,
            scope: 'monthly',
            isArchived: true,
            title: oldEntry.label || `${MONTHS[oldEntry.monthIdx]} ${oldEntry.year}`,
            code: `PLAN-${oldEntry.year}-${String(oldEntry.monthIdx + 1).padStart(2, '0')}`,
            year: oldEntry.year,
            monthIdx: oldEntry.monthIdx,
            status: oldEntry.sheetStatus || 'Pending',
            reviewedBy: oldEntry.reviewedBy || '',
            archivedAt: nowStr,
            rowsSnapshot: loadPlanMonthRows(unit, oldEntry.year, oldEntry.monthIdx) || [],
          }));
        saveAuditorPlanRevisions([...forwarded, ...existingRevs]);
      }

      const entry = { year, monthIdx, label, sheetStatus: 'Pending', createdAt: new Date().toISOString() };
      const newIndex = [entry];
      setIndex(newIndex);
      savePlanIndex(unit, newIndex);
      if (!loadPlanMonthRows(unit, year, monthIdx)) {
        savePlanMonthRows(unit, year, monthIdx, []);
      }
      syncLiveToRevisions(newIndex, yearlyStatuses);
    }
    setIsCreateMonthModalOpen(false);
    handleOpenMonth(year, monthIdx);
  };

  const handleCreateNewTodaySheet = ({ dateStr, title, status, rowsSnapshot }) => {
    const unitKey = unit || 'All Units';
    const existingRevs = loadAuditorPlanRevisions().map((r) =>
      r.sourceKey === `today:${unitKey}:${dateStr}` ? { ...r, sourceKey: undefined, isArchived: true } : r
    );
    const revEntry = {
      id: `rev_today_${Date.now()}`,
      unit: unitKey,
      scope: 'today',
      isArchived: true,
      title: title || `Today's Audit Plan (${dateStr})`,
      code: dateStr,
      status: status || 'Pending',
      reviewedBy: '',
      archivedAt: new Date().toLocaleString('en-GB'),
      rowsSnapshot: rowsSnapshot || [],
    };
    saveAuditorPlanRevisions([revEntry, ...existingRevs]);
    syncLiveToRevisions(index, yearlyStatuses);
  };

  const handleOpenRevisionItem = (rev) => {
    const basePlanDoc = documents.find((d) => d.formKey === 'Auditer Plan');
    const resolvedSnapshot =
      rev.valuesSnapshot && Object.keys(rev.valuesSnapshot).length > 0
        ? rev.valuesSnapshot
        : (rev.docSnapshot?.valuesSnapshot && Object.keys(rev.docSnapshot.valuesSnapshot).length > 0
          ? rev.docSnapshot.valuesSnapshot
          : null);

    if (rev.scope === 'yearly' && (rev.docSnapshot || resolvedSnapshot) && onOpenDoc) {
      const targetDoc = rev.docSnapshot || basePlanDoc || {
        id: rev.docId || rev.id,
        title: rev.title || 'Auditor Plan',
        code: rev.code || 'FRM-WH-QA-137',
        unit: rev.unit || unit || 'Bawal',
        formKey: 'Auditer Plan',
        folderId: 'auditer-plan',
      };
      onOpenDoc({
        ...targetDoc,
        id: rev.id,
        docSnapshotId: targetDoc.id || rev.docId,
        planLayout: rev.planLayout || targetDoc.planLayout || 'yearly',
        periodLabel: rev.periodLabel || targetDoc.periodLabel || '',
        valuesSnapshot: resolvedSnapshot || undefined,
        isRevisionSnapshot: true,
        revisionStatus: rev.status,
      });
      return;
    }

    if (basePlanDoc && onOpenDoc && (rev.scope === 'monthly' || rev.scope === 'today')) {
      const unitKey = unit || 'All';
      let sourceDocId = rev.docId || '';
      let periodLabel = rev.periodLabel || '';
      let title = rev.title || basePlanDoc.title;

      if (rev.scope === 'monthly') {
        const y = rev.year ?? new Date().getFullYear();
        const mIdx = rev.monthIdx ?? 0;
        sourceDocId = sourceDocId || `doc_auditer_plan_monthly_${unitKey}_${y}_${mIdx}`;
        periodLabel = periodLabel || `${MONTHS[mIdx]?.slice(0, 3) || 'Mon'}-${String(y).slice(-2)}`;
        title = `PROCESS AUDIT PLAN - ${rev.title || `${MONTHS[mIdx]} ${y}`}`;
      } else {
        const dateCode = rev.code || getTodayDateStr();
        sourceDocId = sourceDocId || `doc_auditer_plan_weekly_${unitKey}_${dateCode}`;
        const parsedDate = new Date(dateCode);
        const mIdx = Number.isNaN(parsedDate.getTime()) ? new Date().getMonth() : parsedDate.getMonth();
        const y = Number.isNaN(parsedDate.getTime()) ? new Date().getFullYear() : parsedDate.getFullYear();
        periodLabel = periodLabel || `${MONTHS[mIdx]?.slice(0, 3) || 'Mon'}-${String(y).slice(-2)}`;
        title = rev.title || `WEEKLY PROCESS AUDIT PLAN (${dateCode})`;
      }

      onOpenDoc({
        ...basePlanDoc,
        id: rev.id,
        docSnapshotId: sourceDocId,
        title,
        planLayout: rev.planLayout || 'weekly',
        periodLabel,
        valuesSnapshot: resolvedSnapshot || undefined,
        isRevisionSnapshot: true,
        revisionStatus: rev.status,
      });
      return;
    }

    setPreviewRevision(rev);
  };

  const defaultPlanDoc = documents.find((d) => d.formKey === 'Auditer Plan');
  const [weeklyMailModal, setWeeklyMailModal] = useState({ isOpen: false, sheetMeta: null, title: '' });

  const handleSubmitAndMailWeekly = () => {
    const actor = getCurrentAuditUser();
    const actorName = String(actor?.name || 'Auditor').trim();
    const revEntry = {
      id: `ap_weekly_rev_${Date.now()}`,
      unit: unit || 'Bawal',
      docId: `weekly_${unit || 'All'}_${todayStr}`,
      title: `Weekly Audit Plan (${todayHuman})`,
      code: 'FRM-WH-QA-137',
      planLayout: 'weekly',
      submittedBy: actorName,
      submittedAt: new Date().toLocaleString('en-GB'),
      status: 'Pending',
      rowsSnapshot: todayAudits,
    };
    pushAuditorPlanRevision(revEntry);
    setWeeklyMailModal({
      isOpen: true,
      title: revEntry.title,
      sheetMeta: {
        id: revEntry.id,
        title: revEntry.title,
        code: revEntry.code,
        unit: revEntry.unit,
        formKey: 'Auditer Plan',
        submittedBy: actorName,
        submittedAt: revEntry.submittedAt,
      },
    });
  };

  // Month Detail View (whole screen form with only Back button)
  if (mainSection === 'live' && subView === 'monthly' && activeMonthEntry) {
    return (
      <MonthPlanDetailView
        unit={unit}
        year={activeMonthEntry.year}
        monthIdx={activeMonthEntry.monthIdx}
        onBack={() => setActiveMonthEntry(null)}
        onViewChange={handleSubViewSwitch}
        onOpenMainForm={() => defaultPlanDoc && onOpenDoc(defaultPlanDoc)}
        sheetStatus={
          index.find((e) => e.year === activeMonthEntry.year && e.monthIdx === activeMonthEntry.monthIdx)?.sheetStatus || 'Pending'
        }
        isAdmin={isAdmin}
        onApprove={() => handleUpdateMonthStatus(activeMonthEntry.year, activeMonthEntry.monthIdx, 'Approved')}
        onReject={() => handleUpdateMonthStatus(activeMonthEntry.year, activeMonthEntry.monthIdx, 'Rejected')}
      />
    );
  }

  return (
    <div className="auditor-plan-root w-full space-y-4 animate-fade-in">
      {/* Top Section Toggle (Plan Live vs Revision) + Linked sub-navigation tabs */}
      <div className="bg-white rounded-2xl p-3 border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMainSection('live')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
              mainSection === 'live'
                ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>Plan Live</span>
            {mainSection === 'live' && (
              <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" /></span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMainSection('revision');
              syncLiveToRevisions(index, yearlyStatuses);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
              mainSection === 'revision'
                ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>Revision</span>
          </button>
        </div>

        {onSearchChange && (
          <div className="flex flex-wrap flex-1 min-w-[260px] items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search plans by year, title, or code..."
                className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl pl-10 pr-14 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded bg-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {onExportExcel && (
              <button
                type="button"
                onClick={onExportExcel}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold border border-blue-200 transition-colors cursor-pointer shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                <span>Export Excel</span>
              </button>
            )}

            {onAddPlan && (
              <button
                type="button"
                onClick={onAddPlan}
                className="flex items-center gap-1.5 px-4 py-2 text-white rounded-xl text-xs font-semibold shadow-md bg-[#2563EB] hover:bg-blue-700 shadow-blue-500/20 transition-all cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add Plan</span>
              </button>
            )}
          </div>
        )}

        <FormZoomControls rootSelector=".auditor-plan-root" />
      </div>

      {mainSection === 'revision' ? (
        <AuditorPlanRevisionView
          unit={unit}
          revisions={revisions}
          isAdmin={isAdmin}
          onOpenRevision={handleOpenRevisionItem}
          onUpdateRevisionStatus={handleUpdateRevisionStatus}
          initialStatusTab={initialRevisionStatusTab}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 flex-wrap auditor-plan-zoom-header">
            <SubNavTabs
              currentView={subView}
              onViewChange={handleSubViewSwitch}
            />
          </div>

          {subView === 'monthly' && (
            <>
              <MonthlyFoldersView
                unit={unit}
                index={index}
                documents={documents}
                onOpenDoc={onOpenDoc}
                onOpenMonth={handleOpenMonth}
                onCreateMonth={() => setIsCreateMonthModalOpen(true)}
                isAdmin={isAdmin}
                onUpdateMonthStatus={handleUpdateMonthStatus}
              />
              <CreateMonthPlanModal
                isOpen={isCreateMonthModalOpen}
                existingEntries={index}
                onClose={() => setIsCreateMonthModalOpen(false)}
                onConfirm={handleCreateMonth}
              />
            </>
          )}

          {subView === 'yearly' && (
            <YearlyPlanView
              unit={unit}
              documents={documents}
              onOpenDoc={onOpenDoc}
              onCreateDoc={onCreateDoc}
              isAdmin={isAdmin}
              yearlyStatuses={yearlyStatuses}
              onUpdateYearlyStatus={handleUpdateYearlyStatus}
            />
          )}

          {subView === 'today' && (
            <TodayPlanView
              unit={unit}
              onOpenDoc={onOpenDoc}
              documents={documents}
              isAdmin={isAdmin}
              onCreateNewTodaySheet={handleCreateNewTodaySheet}
              onTodayStatusChange={handleUpdateTodayStatusSync}
            />
          )}
        </>
      )}

      <PlanRevisionSnapshotModal
        revision={previewRevision}
        onClose={() => setPreviewRevision(null)}
        isAdmin={isAdmin}
        onApprove={(revId) => {
          handleUpdateRevisionStatus(revId, 'Approved');
          setPreviewRevision((prev) => (prev ? { ...prev, status: 'Approved' } : null));
        }}
        onReject={(revId) => {
          handleUpdateRevisionStatus(revId, 'Rejected');
          setPreviewRevision((prev) => (prev ? { ...prev, status: 'Rejected' } : null));
        }}
      />
    </div>
  );
}
