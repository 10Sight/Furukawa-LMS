import { confirmFormDeletion } from '../../components/shared/confirmFormDeletion';
import FormZoomControls from '../../components/shared/FormZoomControls';
import ExcelClone from '@/components/tables/spreadsheet/ExcelClone.jsx';
import { Provider, ReactReduxContext } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { departmentApi } from '@/services/api/DepartmentApi.js';
import ProcessAuditSendMailModal from '../../components/process-audit/shared/ProcessAuditSendMailModal';
import processAuditApi from '../../components/process-audit/shared/processAuditApi';
import auditSummaryChecksheets from './auditSummaryChecksheets.json';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  ArrowLeft,
  Trash2,
  Search,
  ChevronRight,
  Check,
  FileSpreadsheet,
  X,
  ChevronDown,
  Building2,
  Square,
  RectangleHorizontal,
  Circle,
  Diamond,
  MoveRight,
  MoveDown,
  Minus,
  Type,
  Edit3,
  Send,
  CheckCircle2,
  Palette,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
  Undo2,
  Redo2,
  RemoveFormatting,
  Highlighter,
} from 'lucide-react';
import { employeeApi } from '../ptm/services/api';
import sourceForms from './formData.json';
import '../../components/process-audit/shared/ProcessAudit.css';
import AuditorPlan, { SubNavTabs, pushAuditorPlanRevision, loadAuditorPlanRevisions, saveAuditorPlanRevisions } from '../../components/process-audit/auditor-plan/AuditorPlan';
import ProcessAuditCheckSheet from '../../components/process-audit/process-audit-check-sheet/ProcessAuditCheckSheet';
import PfmeaSheet from '../../components/process-audit/pfmea/PfmeaSheet';
import CreatePfmeaModal from '../../components/process-audit/pfmea/CreatePfmeaModal';
import { DEFAULT_PFMEA_DOCUMENTS } from '../../components/process-audit/pfmea/pfmeaInitialData';
import ControlPlanSheet from '../../components/process-audit/control-plan/ControlPlanSheet';
import CreateControlPlanModal from '../../components/process-audit/control-plan/CreateControlPlanModal';
import { DEFAULT_CONTROL_PLAN_DOCUMENTS } from '../../components/process-audit/control-plan/controlPlanInitialData';
import { saveControlPlanSheet, loadControlPlanSheet } from '../../components/process-audit/control-plan/controlPlanStorage';
import ProcessFlowChartSheet from '../../components/process-audit/process-flow-chart/ProcessFlowChartSheet';
import CreateProcessFlowChartModal from '../../components/process-audit/process-flow-chart/CreateProcessFlowChartModal';
import { DEFAULT_PFC_DOCUMENTS } from '../../components/process-audit/process-flow-chart/processFlowChartInitialData';
import { saveProcessFlowChartSheet, loadProcessFlowChartSheet } from '../../components/process-audit/process-flow-chart/processFlowChartStorage';
import { applySelectionFormat } from '../../components/process-audit/procedure-audit/ProcedureRichTextCell';
import EditableSheet from '../../components/process-audit/procedure-audit/EditableSheet';
import {
  buildProcedureWorkbookBuffer,
  extractProcedureValuesFromBuffer,
  saveProcExcelDraft,
  loadProcExcelResult,
  clearProcExcelEntries,
} from '../../components/process-audit/procedure-audit/procedureExcelBridge';
import CreatePlanModal from '../../components/process-audit/auditor-plan/CreatePlanModal';
import {
  FORM_NAMES,
  FOLDERS,
  UNITS,
  PROC_REVISIONS_KEY,
  PROC_OLD_KEY,
  AUDITOR_REVISIONS_KEY,
  AUDITOR_OLD_KEY,
  AUDITOR_DYN_REVS_KEY,
  loadPeDocumentSheets,
  mergeDocsWithPe,
  getCurrentAuditUser,
  buildWeeklyAuditPlanForm,
  readSavedValues,
  readDocValues,
} from '../../components/process-audit/shared/processAuditHelpers';
import ProcedureAuditPage from './procedure-audit/ProcedureAuditPage';
import AuditorListPage from './auditor-list/AuditorListPage';
import AuditorPlanPage from './auditor-plan/AuditorPlanPage';
import ProcessAuditCheckSheetPage from './process-audit-check-sheet/ProcessAuditCheckSheetPage';
import NcListPage from './nc-list/NcListPage';
import PfmeaPage from './pfmea/PfmeaPage';
import ControlPlanYhbFloorPage from './control-plan-yhb-floor/ControlPlanYhbFloorPage';
import ProcessFlowChartPage from './process-flow-chart/ProcessFlowChartPage';
let fallbackProcExcelStore = null;
function getFallbackProcExcelStore() {
  if (!fallbackProcExcelStore) {
    fallbackProcExcelStore = configureStore({
      reducer: {
        [departmentApi.reducerPath]: departmentApi.reducer,
        auth: (state = { user: getCurrentAuditUser() }) => state,
      },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(departmentApi.middleware),
    });
  }
  return fallbackProcExcelStore;
}

function InlineExcelClone(props) {
  const reduxCtx = useContext(ReactReduxContext);
  if (reduxCtx?.store) {
    return <ExcelClone {...props} />;
  }
  return (
    <Provider store={getFallbackProcExcelStore()}>
      <ExcelClone {...props} />
    </Provider>
  );
}

export default function ProcessAudit({ showToast, onFormOpenChange }) {
  const [documents, setDocuments] = useState(() => {
    try {
      const saved = localStorage.getItem('process_audit_documents');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((d) => !d.isDefault && !String(d.id || '').startsWith('doc_'));
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [selectedUnit, setSelectedUnit] = useState(() => {
    try {
      // sessionStorage persists within the tab session (survives page navigation)
      // but clears on a real browser reload â€“ exactly the desired behavior.
      return sessionStorage.getItem('process_audit_selected_unit') || 'Bawal';
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState('procedure');
  const [procedureMainSection, setProcedureMainSection] = useState('audit'); // 'audit' | 'revision'
  const [procedureSubView, setProcedureSubView] = useState('live'); // 'live' | 'old'
  const [revisionStatusTab, setRevisionStatusTab] = useState('approved'); // 'approved' | 'pending' | 'rejected'
  const [procedureLiveMenuOpen, setProcedureLiveMenuOpen] = useState(false);
  const [procedureRevisions, setProcedureRevisions] = useState([]);
  const [oldProcedures, setOldProcedures] = useState([]);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [procRejectTargetRev, setProcRejectTargetRev] = useState(null);
  const [isProcEditOpen, setIsProcEditOpen] = useState(false);
  const [hodOptions, setHodOptions] = useState([]);
  const [procDynamicRevisionsByUnit, setProcDynamicRevisionsByUnit] = useState({});
  const [liveDocumentsByKey, setLiveDocumentsByKey] = useState({});
  const [procPendingRevision, setProcPendingRevision] = useState(null);
  const [sendMailModalState, setSendMailModalState] = useState({ isOpen: false, sheetMeta: null, title: '' });
  const [yearlyMonthlyPopup, setYearlyMonthlyPopup] = useState({
    isOpen: false,
    monthIdx: 0,
    year: new Date().getFullYear(),
    unit: 'Bawal',
    docId: '',
    periodLabel: '',
    title: '',
    values: {},
  });

  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const openMonthlyPopupFromYearlyStar = (monthIdx) => {
    const unit = activeDoc?.unit || selectedUnit || 'Bawal';
    const yearMatch = String(docValues?.['G2'] || activeDoc?.title || '').match(/\b(20\d{2})\b/);
    const year = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();
    const docId = `doc_auditer_plan_monthly_${unit}_${year}_${monthIdx}`;
    const periodLabel = `${MONTH_SHORT[monthIdx] || 'Mon'}-${String(year).slice(-2)}`;
    const title = `PROCESS AUDIT PLAN - ${MONTH_NAMES[monthIdx] || ''} ${year}`;
    const savedValues = liveDocumentsByKey[docId]?.sheetValues || {};
    setYearlyMonthlyPopup({
      isOpen: true,
      monthIdx,
      year,
      unit,
      docId,
      periodLabel,
      title,
      values: savedValues,
    });
  };

  const handleMonthlyPopupCellChange = (address, value) => {
    setYearlyMonthlyPopup((prev) => {
      const nextValues = { ...prev.values, [address]: value };
      setLiveDocumentsByKey((cur) => ({
        ...cur,
        [prev.docId]: { ...(cur[prev.docId] || {}), sheetValues: nextValues },
      }));
      processAuditApi.upsertAuditorPlanEntry(prev.docId, {
        unit: prev.unit,
        scope: 'monthly',
        year: prev.year,
        monthIdx: prev.monthIdx,
        title: prev.title,
        sheetValues: nextValues,
      }).catch((err) => console.warn('Monthly popup save error:', err));
      return { ...prev, values: nextValues };
    });
  };
  const procBaselineValuesRef = useRef(null);
  const [auditorMainSection, setAuditorMainSection] = useState('audit'); // 'audit' | 'revision'
  const [auditorSubView, setAuditorSubView] = useState('live'); // 'live' | 'old'
  const [auditorRevisionStatusTab, setAuditorRevisionStatusTab] = useState('approved'); // 'approved' | 'pending' | 'rejected'
  const [auditorLiveMenuOpen, setAuditorLiveMenuOpen] = useState(false);
  const [auditorRevisions, setAuditorRevisions] = useState([]);
  const [oldAuditorLists, setOldAuditorLists] = useState([]);
  const [auditorEditMode, setAuditorEditMode] = useState(null); // null | 'user' | 'sheet'
  const [auditorEditMenuOpen, setAuditorEditMenuOpen] = useState(false);
  const [auditorDynamicRevisionsByUnit, setAuditorDynamicRevisionsByUnit] = useState({});
  const [auditorPendingRevision, setAuditorPendingRevision] = useState(null);
  const auditorBaselineValuesRef = useRef(null);
  const auditorBaselineExtraRowsRef = useRef(null);
  const [auditorPlanEditMode, setAuditorPlanEditMode] = useState(null); // null | 'create-plan' | 'edit-sheet'
  const [auditorPlanEditMenuOpen, setAuditorPlanEditMenuOpen] = useState(false);
  const [auditorPlanPendingRevision, setAuditorPlanPendingRevision] = useState(null);
  const [auditorPlanDynamicRevisionsByUnit, setAuditorPlanDynamicRevisionsByUnit] = useState({});
  const auditorPlanBaselineValuesRef = useRef(null);
  const auditorPlanAutoSaveTimerRef = useRef(null);
  const auditorPlanPendingSaveRef = useRef(null);
  const flushAuditorPlanAutoSave = () => {
    if (auditorPlanAutoSaveTimerRef.current) {
      clearTimeout(auditorPlanAutoSaveTimerRef.current);
      auditorPlanAutoSaveTimerRef.current = null;
    }
    const pending = auditorPlanPendingSaveRef.current;
    if (pending) {
      auditorPlanPendingSaveRef.current = null;
      processAuditApi.upsertAuditorPlanEntry(pending.docId, pending.payload)
        .catch((err) => console.warn('Auditor Plan auto-save error:', err));
    }
  };
  const [unsavedBackModalOpen, setUnsavedBackModalOpen] = useState(false);
  const currentAuditUser = getCurrentAuditUser();
  const [userLoginDepartment, setUserLoginDepartment] = useState(currentAuditUser.department || '');
  const [allEmployees, setAllEmployees] = useState([]);

  useEffect(() => {
    let mounted = true;
    employeeApi.getAll().then((employees) => {
      if (!mounted || !Array.isArray(employees)) return;
      const normalizedEmps = employees
        .map((emp, idx) => {
          const empName = String(emp?.name || emp?.fullName || emp?.username || '').trim();
          if (!empName) return null;
          const empCode = String(emp?.employeeId || emp?.empId || emp?.code || '').trim();
          const rawDept = emp?.department || emp?.dept || emp?.departmentName || emp?.section || '';
          const empDept =
            typeof rawDept === 'object' && rawDept !== null
              ? String(rawDept.name || rawDept.title || '').trim()
              : String(rawDept || '').trim();
          return {
            id: emp?.id || emp?._id || `${empName}-${idx}`,
            name: empName,
            code: empCode,
            department: empDept,
            plant: String(emp?.plant || emp?.unit || '').trim(),
            joiningDate: emp?.joiningDate || emp?.dateOfJoining || emp?.doj || null,
          };
        })
        .filter(Boolean);
      setAllEmployees(normalizedEmps);
      if (!currentAuditUser.department) {
        const matched = employees.find((emp) => {
          const eId = String(emp?.employeeId || emp?.empId || emp?.code || '').trim();
          const eName = String(emp?.name || emp?.fullName || emp?.username || '').trim().toLowerCase();
          return (
            (currentAuditUser.employeeId && eId && eId === currentAuditUser.employeeId) ||
            (currentAuditUser.name && eName && eName === currentAuditUser.name.toLowerCase())
          );
        });
        if (matched) {
          const rawDept = matched?.department || matched?.dept || matched?.departmentName || matched?.section || '';
          const resolvedDept =
            typeof rawDept === 'object' && rawDept !== null
              ? String(rawDept.name || rawDept.title || '').trim()
              : String(rawDept || '').trim();
          if (resolvedDept) setUserLoginDepartment(resolvedDept);
        }
      }
      const mapped = [];
      const seen = new Set();
      employees.forEach((emp, idx) => {
        const name = String(emp?.name || emp?.fullName || emp?.username || '').trim();
        if (!name) return;
        const empId = String(emp?.employeeId || emp?.empId || emp?.code || '').trim();
        const roleStr = String(emp?.role || emp?.designation || emp?.position || '').trim();
        const isHod = /\bhod\b|head\s*of\s*dept|head\s*of\s*department/i.test(roleStr);
        const label = empId ? `${name} (${empId})` : name;
        if (seen.has(label)) return;
        seen.add(label);
        mapped.push({
          key: emp?.id || emp?._id || `${label}-${idx}`,
          label,
          displayLabel: isHod ? `${label} â€” HOD` : label,
          isHod,
        });
      });
      mapped.sort((a, b) => Number(b.isHod) - Number(a.isHod) || a.label.localeCompare(b.label));
      setHodOptions(mapped);
    }).catch(() => { });
    return () => { mounted = false; };
  }, []);

  // Hydrate Procedure, Auditor List, and Check Sheet data from MSSQL backend
  useEffect(() => {
    let active = true;
    const unit = selectedUnit || 'Bawal';
    Promise.all([
      processAuditApi.getRevisions({ pageType: 'procedure', unit }).catch(() => null),
      processAuditApi.getDocuments({ pageType: 'procedure', unit }).catch(() => null),
      processAuditApi.getRevisions({ pageType: 'auditor_list', unit }).catch(() => null),
      processAuditApi.getDocuments({ pageType: 'auditor_list', unit }).catch(() => null),
      processAuditApi.getRevisions({ pageType: 'check_sheet', unit }).catch(() => null),
      processAuditApi.getDocuments({ pageType: 'check_sheet', unit }).catch(() => null),
      processAuditApi.getCheckSheets({ unit }).catch(() => null),
    ]).then(([procRevs, procDocs, audRevs, audDocs, chkRevs, chkDocs, chkSheets]) => {
      if (!active) return;
      if (Array.isArray(procRevs)) {
        setProcedureRevisions(
          procRevs.map((r) => ({
            id: r.rev_uid || String(r.id),
            dbId: r.id,
            unit: r.unit,
            docId: r.source_doc_key,
            title: r.title,
            code: r.code,
            submittedBy: r.submitted_by,
            submittedAt: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-GB') : '',
            status: r.status,
            approvedByName: r.reviewed_by || '',
            reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toLocaleString('en-GB') : '',
            rejectionReason: r.rejection_reason || '',
            pendingRevisionRecord: r.revision_record_row || null,
            dynamicRevisionsSnapshot: r.snapshot_meta?.dynamicRevisionsSnapshot || [],
            valuesSnapshot: r.snapshot_values || {},
            overlaysSnapshot: r.snapshot_overlays || [],
          }))
        );
      }
      if (procDocs?.liveDocs?.length > 0) {
        const liveProc = procDocs.liveDocs.find((d) => d.doc_key === `proc_live_${unit}`) || procDocs.liveDocs[0];
        if (liveProc?.sheet_values && Object.keys(liveProc.sheet_values).length > 0) {
          const vals = { ...liveProc.sheet_values };
          if (vals.__procOverlays === undefined && Array.isArray(liveProc.overlays) && liveProc.overlays.length > 0) {
            vals.__procOverlays = JSON.stringify(liveProc.overlays);
          }
          setLiveDocumentsByKey((prev) => ({
            ...prev,
            [`proc_live_${unit}`]: {
              sheetValues: vals,
              overlays: Array.isArray(liveProc.overlays) ? liveProc.overlays : [],
              extraConfig: liveProc.extra_config || {},
            },
          }));
        }
        if (Array.isArray(liveProc?.extra_config?.dynamicRevisionsSnapshot)) {
          setProcDynamicRevisionsByUnit((prev) => ({
            ...prev,
            [unit]: liveProc.extra_config.dynamicRevisionsSnapshot,
          }));
        }
      }
      if (procDocs?.oldArchives) {
        setOldProcedures(
          procDocs.oldArchives.map((a) => ({
            id: a.archive_uid || String(a.id),
            unit: a.unit,
            title: a.title,
            code: a.code,
            approvedBy: a.archived_by || '',
            archivedAt: a.archived_at ? new Date(a.archived_at).toLocaleString('en-GB') : '',
            dynamicRevisionsSnapshot: a.snapshot_meta?.dynamicRevisionsSnapshot || [],
            valuesSnapshot: a.snapshot_values || {},
          }))
        );
      }
      if (Array.isArray(audRevs)) {
        setAuditorRevisions(
          audRevs.map((r) => ({
            id: r.rev_uid || String(r.id),
            dbId: r.id,
            unit: r.unit,
            docId: r.source_doc_key,
            title: r.title,
            code: r.code,
            submittedBy: r.submitted_by,
            submittedAt: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-GB') : '',
            status: r.status,
            approvedByName: r.reviewed_by || '',
            reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toLocaleString('en-GB') : '',
            rejectionReason: r.rejection_reason || '',
            pendingRevisionRecord: r.revision_record_row || null,
            dynamicRevisionsSnapshot: r.snapshot_meta?.dynamicRevisionsSnapshot || [],
            valuesSnapshot: r.snapshot_values || {},
            extraRowsSnapshot: r.snapshot_meta?.extraRowsSnapshot || null,
          }))
        );
      }
      if (audDocs?.liveDocs?.length > 0) {
        const liveAud = audDocs.liveDocs.find((d) => d.doc_key === `auditer_live_${unit}`) || audDocs.liveDocs[0];
        setLiveDocumentsByKey((prev) => ({
          ...prev,
          [`auditer_live_${unit}`]: {
            sheetValues: liveAud?.sheet_values || {},
            overlays: [],
            extraConfig: liveAud?.extra_config || {},
          },
        }));
        if (Array.isArray(liveAud?.extra_config?.dynamicRevisionsSnapshot)) {
          setAuditorDynamicRevisionsByUnit((prev) => ({
            ...prev,
            [unit]: liveAud.extra_config.dynamicRevisionsSnapshot,
          }));
        }
      }
      if (audDocs?.oldArchives) {
        setOldAuditorLists(
          audDocs.oldArchives.map((a) => ({
            id: a.archive_uid || String(a.id),
            unit: a.unit,
            title: a.title,
            code: a.code,
            approvedBy: a.archived_by || '',
            archivedAt: a.archived_at ? new Date(a.archived_at).toLocaleString('en-GB') : '',
            dynamicRevisionsSnapshot: a.snapshot_meta?.dynamicRevisionsSnapshot || [],
            valuesSnapshot: a.snapshot_values || {},
            extraRowsSnapshot: a.snapshot_meta?.extraRowsSnapshot || null,
          }))
        );
      }
      if (Array.isArray(chkRevs)) {
        const mapped = chkRevs.map((r) => ({
          id: r.rev_uid || String(r.id),
          dbId: r.id,
          unit: r.unit,
          docId: r.source_doc_key,
          title: r.title,
          code: r.code,
          submittedBy: r.submitted_by,
          submittedAt: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-GB') : '',
          status: r.status,
          approvedByName: r.reviewed_by || '',
          reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toLocaleString('en-GB') : '',
          rejectionReason: r.rejection_reason || '',
          snapshotValues: r.snapshot_values || {},
          snapshotMeta: r.snapshot_meta || {},
        }));
        setCheckSheetRevisions(mapped);
      }
      if (chkDocs?.oldArchives) {
        setOldCheckSheets(
          chkDocs.oldArchives.map((a) => ({
            id: a.archive_uid || String(a.id),
            unit: a.unit,
            docId: a.source_doc_key,
            title: a.title,
            code: a.code,
            revNo: a.rev_no,
            approvedBy: a.archived_by || '',
            archivedAt: a.archived_at ? new Date(a.archived_at).toLocaleString('en-GB') : '',
            snapshotValues: a.snapshot_values || {},
            snapshotMeta: a.snapshot_meta || {},
          }))
        );
      }
      if (Array.isArray(chkSheets) && chkSheets.length > 0) {
        const mappedSheets = chkSheets.map((s) => ({
          id: s.sheet_uid || s.id,
          title: s.title,
          processName: s.manufacturing_process_model || s.title,
          manufacturingProcessModel: s.manufacturing_process_model || s.title,
          controlPlan: s.control_plan || '',
          auditorName: s.auditor_name || '',
          code: s.code,
          department: s.department,
          revNo: s.rev_no,
          checkpoints: s.sheetData?.checkpoints || [],
          sheetData: s.sheetData || {},
          sourceTemplateId: s.template_id,
          approvalStatus: s.approval_status,
          submittedAt: s.submitted_at,
          isCustom: true,
          createdAt: s.created_at,
        }));
        setCustomAuditSummarySheets(mappedSheets);
      }
    });
    return () => { active = false; };
  }, [selectedUnit]);
  const [auditorPlanView, setAuditorPlanView] = useState('yearly');
  const [auditorPlanSection, setAuditorPlanSection] = useState('live');
  const [auditorPlanRevisionStatusTab, setAuditorPlanRevisionStatusTab] = useState('approved');
  const [checkSheetMainPage, setCheckSheetMainPage] = useState('summary'); // 'summary' | 'all-sheets'
  const [allSheetsSubPage, setAllSheetsSubPage] = useState('process-wise'); // 'process-wise' | 'revision'
  const [checkSheetRevisionStatusTab, setCheckSheetRevisionStatusTab] = useState('approved'); // 'approved' | 'pending' | 'rejected'
  const [checkSheetRevisions, setCheckSheetRevisions] = useState([]);
  const [oldCheckSheets, setOldCheckSheets] = useState([]);
  const [customAuditSummarySheets, setCustomAuditSummarySheets] = useState([]);
  const [isCreateSummaryModalOpen, setIsCreateSummaryModalOpen] = useState(false);
  const [isProcessWiseDropdownOpen, setIsProcessWiseDropdownOpen] = useState(false);
  const [processWiseDropdownSearch, setProcessWiseDropdownSearch] = useState('');
  const [newSummaryForm, setNewSummaryForm] = useState({
    selectedTemplateId: '',
    title: '',
    code: '',
    department: currentAuditUser.department || '',
    revNo: 'Rev.No 01',
  });

  const [customProcessWiseSheets, setCustomProcessWiseSheets] = useState(() => {
    try {
      const saved = localStorage.getItem('process_audit_custom_process_wise_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('process_audit_custom_process_wise_sheets', JSON.stringify(customProcessWiseSheets));
    } catch { }
  }, [customProcessWiseSheets]);

  const allProcessWiseSheets = useMemo(() => {
    const map = new Map();
    for (const s of auditSummaryChecksheets) {
      if (s?.id) map.set(s.id, s);
    }
    for (const s of customProcessWiseSheets) {
      if (s?.id) map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [customProcessWiseSheets]);

  const handleCreateAuditSummarySheet = (e) => {
    e.preventDefault();
    const selectedTemplate = allProcessWiseSheets.find(
      (s) => s.id === newSummaryForm.selectedTemplateId
    );
    if (!selectedTemplate) {
      showToast?.('Please select a Process Wise Sheet first');
      return;
    }
    const title = String(newSummaryForm.title || selectedTemplate.title || '').trim();
    if (!title) return;
    const clonedCheckpoints = Array.isArray(selectedTemplate.checkpoints) && selectedTemplate.checkpoints.length > 0
      ? JSON.parse(JSON.stringify(selectedTemplate.checkpoints))
      : [];
    const newSheet = {
      id: `audit_summary_custom_${Date.now()}`,
      title,
      processName: title,
      manufacturingProcessModel: title,
      controlPlan: String(newSummaryForm.controlPlan || '').trim(),
      code: String(newSummaryForm.code || selectedTemplate.code || '').trim() || `CHK-${Date.now().toString().slice(-4)}`,
      department: String(newSummaryForm.department || userLoginDepartment || selectedTemplate.department || '').trim(),
      revNo: String(newSummaryForm.revNo || selectedTemplate.revNo || '').trim() || 'Rev.No 01',
      checkpoints: clonedCheckpoints,
      sourceTemplateId: selectedTemplate.id,
      isCustom: true,
      createdAt: new Date().toISOString(),
    };
    processAuditApi.createCheckSheet({
      sheetUid: newSheet.id,
      unit: selectedUnit || 'Bawal',
      templateId: selectedTemplate.id,
      title: newSheet.title,
      code: newSheet.code,
      revNo: newSheet.revNo,
      department: newSheet.department,
      manufacturingProcessModel: title,
      controlPlan: newSheet.controlPlan || '',
      sheetData: { checkpoints: clonedCheckpoints, controlPlan: newSheet.controlPlan || '' },
    }).catch((err) => console.warn('Check sheet DB create warning:', err));
    setCustomAuditSummarySheets((prev) => [newSheet, ...prev]);
    setNewSummaryForm({
      selectedTemplateId: '',
      title: '',
      controlPlan: '',
      code: '',
      department: userLoginDepartment || '',
      revNo: 'Rev.No 01',
    });
    setIsCreateSummaryModalOpen(false);
    setActiveDoc({
      ...newSheet,
      folderId: 'check-sheet',
      formKey: 'Process Audit Check Sheet',
      unit: selectedUnit || 'Bawal',
    });
    showToast?.(`âœ“ Created check sheet "${title}"`);
  };
  const [isAuditorPlanFormOpen, setIsAuditorPlanFormOpen] = useState(false);
  const [isNCListFormOpen, setIsNCListFormOpen] = useState(false);
  const [activeDoc, setActiveDoc] = useState(null);
  const [procShapesMenuOpen, setProcShapesMenuOpen] = useState(false);
  const [procDrawTool, setProcDrawTool] = useState(null);
  const [procInsertShape, setProcInsertShape] = useState(null);
  const [procTextColor, setProcTextColor] = useState('#DC2626');
  const [procHighlightColor, setProcHighlightColor] = useState('#FEF08A');
  const [procFontFamily, setProcFontFamily] = useState('Calibri');
  const [procTextSize, setProcTextSize] = useState('12');
  const [procRowAction, setProcRowAction] = useState(null);
  const [docValues, setDocValues] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createFolderId, setCreateFolderId] = useState('auditer-plan');
  const [pfmeaDocs, setPfmeaDocs] = useState(() => {
    const peDocs = loadPeDocumentSheets('pfmea');
    try {
      const saved = localStorage.getItem('pfmea_custom_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return mergeDocsWithPe(parsed, peDocs);
      }
    } catch (e) { }
    return mergeDocsWithPe(DEFAULT_PFMEA_DOCUMENTS, peDocs);
  });
  const [activePfmeaDoc, setActivePfmeaDoc] = useState(null);
  const [isCreatePfmeaModalOpen, setIsCreatePfmeaModalOpen] = useState(false);
  const [controlPlanDocs, setControlPlanDocs] = useState(() => {
    const peDocs = loadPeDocumentSheets('control-plan');
    try {
      const saved = localStorage.getItem('control_plan_custom_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeDocsWithPe(parsed.map(({ rows, ...meta }) => meta), peDocs);
        }
      }
    } catch (e) { }
    return mergeDocsWithPe(DEFAULT_CONTROL_PLAN_DOCUMENTS, peDocs);
  });
  const [activeControlPlanDoc, setActiveControlPlanDoc] = useState(null);
  const [isCreateControlPlanModalOpen, setIsCreateControlPlanModalOpen] = useState(false);
  const [processFlowChartDocs, setProcessFlowChartDocs] = useState(() => {
    const peDocs = loadPeDocumentSheets('pfc');
    try {
      const saved = localStorage.getItem('process_flow_chart_custom_sheets');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeDocsWithPe(parsed.map(({ rows, ...meta }) => meta), peDocs);
        }
      }
    } catch (e) { }
    return mergeDocsWithPe(DEFAULT_PFC_DOCUMENTS, peDocs);
  });
  const [activeProcessFlowChartDoc, setActiveProcessFlowChartDoc] = useState(null);
  const [isCreateProcessFlowChartModalOpen, setIsCreateProcessFlowChartModalOpen] = useState(false);

  useEffect(() => {
    const syncFromPeDocuments = () => {
      const pePfmea = loadPeDocumentSheets('pfmea');
      const peCp = loadPeDocumentSheets('control-plan');
      const pePfc = loadPeDocumentSheets('pfc');
      if (pePfmea.length > 0) {
        setPfmeaDocs((prev) => mergeDocsWithPe(prev, pePfmea));
      }
      if (peCp.length > 0) {
        setControlPlanDocs((prev) => mergeDocsWithPe(prev, peCp));
      }
      if (pePfc.length > 0) {
        setProcessFlowChartDocs((prev) => mergeDocsWithPe(prev, pePfc));
      }
    };
    syncFromPeDocuments();
    window.addEventListener('focus', syncFromPeDocuments);
    window.addEventListener('storage', syncFromPeDocuments);
    return () => {
      window.removeEventListener('focus', syncFromPeDocuments);
      window.removeEventListener('storage', syncFromPeDocuments);
    };
  }, [activeTab]);

  useEffect(() => {
    try {
      const cleanDocs = processFlowChartDocs.map(({ rows, ...meta }) => meta);
      localStorage.setItem('process_flow_chart_custom_sheets', JSON.stringify(cleanDocs));
    } catch (e) { }
  }, [processFlowChartDocs]);

  useEffect(() => {
    try {
      const cleanDocs = controlPlanDocs.map(({ rows, ...meta }) => meta);
      localStorage.setItem('control_plan_custom_sheets', JSON.stringify(cleanDocs));
    } catch (e) { }
  }, [controlPlanDocs]);

  useEffect(() => {
    try {
      localStorage.setItem('pfmea_custom_sheets', JSON.stringify(pfmeaDocs));
    } catch (e) { }
  }, [pfmeaDocs]);

  const handleSelectUnit = (unit) => {
    setSelectedUnit(unit);
    try {
      if (unit) sessionStorage.setItem('process_audit_selected_unit', unit);
      else sessionStorage.removeItem('process_audit_selected_unit');
    } catch { /* ignore */ }
    if (unit) {
      showToast?.(`Selected Unit: ${unit}`);
    }
  };

  // Persist documents list
  useEffect(() => {
    try {
      localStorage.setItem('process_audit_documents', JSON.stringify(documents));
    } catch (e) { }
  }, [documents]);

  // Sync full-screen status to parent (hides sidebar & navbar!)
  useEffect(() => {
    onFormOpenChange?.(Boolean(activeDoc) || isNCListFormOpen || isAuditorPlanFormOpen || Boolean(activePfmeaDoc) || Boolean(activeControlPlanDoc) || Boolean(activeProcessFlowChartDoc));
    return () => {
      onFormOpenChange?.(false);
    };
  }, [activeDoc, isNCListFormOpen, isAuditorPlanFormOpen, activePfmeaDoc, activeControlPlanDoc, activeProcessFlowChartDoc, onFormOpenChange]);

  // Load values when activeDoc or inline Procedure Live sheet changes
  useEffect(() => {
    setIsProcEditOpen(false);
    setProcPendingRevision(null);
    setAuditorEditMode(null);
    setAuditorEditMenuOpen(false);
    setAuditorPendingRevision(null);
    setAuditorPlanEditMode(null);
    setAuditorPlanEditMenuOpen(false);
    setAuditorPlanPendingRevision(null);
    setUnsavedBackModalOpen(false);
    if (activeDoc) {
      const liveEntry = liveDocumentsByKey[activeDoc.id];
      const loaded = activeDoc.valuesSnapshot
        ? activeDoc.valuesSnapshot
        : (liveEntry?.sheetValues && Object.keys(liveEntry.sheetValues).length > 0
          ? liveEntry.sheetValues
          : readDocValues(activeDoc));
      if (activeDoc.formKey === 'Procedure' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
        const rawName = String(currentAuditUser.name || '').trim();
        const empId = String(currentAuditUser.employeeId || '').trim();
        const loginLabel = empId && !rawName.toLowerCase().includes(empId.toLowerCase())
          ? `${rawName} (${empId})`
          : rawName;
        const withPreparedBy = loginLabel ? { ...loaded, A9: loginLabel } : loaded;
        procBaselineValuesRef.current = { ...withPreparedBy };
        auditorBaselineValuesRef.current = null;
        auditorBaselineExtraRowsRef.current = null;
        setDocValues(withPreparedBy);
      } else if (activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
        auditorBaselineValuesRef.current = { ...loaded };
        auditorBaselineExtraRowsRef.current =
          liveDocumentsByKey[activeDoc.id]?.extraConfig?.extraRowsSnapshot || { active: [], left: [] };
        procBaselineValuesRef.current = null;
        auditorPlanBaselineValuesRef.current = null;
        setDocValues(loaded);
      } else if (activeDoc.formKey === 'Auditer Plan' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
        const rawName = String(currentAuditUser.name || '').trim();
        const empId = String(currentAuditUser.employeeId || '').trim();
        const loginLabel = empId && !rawName.toLowerCase().includes(empId.toLowerCase())
          ? `${rawName} (${empId})`
          : rawName;
        const prepAddr = activeDoc.planLayout === 'weekly' ? 'A58' : 'A57';
        const withPreparedBy = loginLabel ? { ...loaded, [prepAddr]: `Prepared By: ${loginLabel}` } : loaded;
        procBaselineValuesRef.current = null;
        auditorBaselineValuesRef.current = null;
        auditorBaselineExtraRowsRef.current = null;
        auditorPlanBaselineValuesRef.current = { ...withPreparedBy };
        setDocValues(withPreparedBy);
      } else {
        procBaselineValuesRef.current = null;
        auditorBaselineValuesRef.current = null;
        auditorBaselineExtraRowsRef.current = null;
        setDocValues(loaded);
      }
    } else if (activeTab === 'procedure' && selectedUnit && selectedUnit !== 'Unit') {
      const loaded = readDocValues(getSingleProcedureDoc());
      procBaselineValuesRef.current = { ...loaded };
      auditorBaselineValuesRef.current = null;
      auditorBaselineExtraRowsRef.current = null;
      setDocValues(loaded);
    } else {
      procBaselineValuesRef.current = null;
      auditorBaselineValuesRef.current = null;
      auditorBaselineExtraRowsRef.current = null;
      setDocValues({});
    }
  }, [activeDoc?.id, activeTab, selectedUnit]);

  const getNextRevMeta = (existingDyn, baseRev = 10) => {
    const maxDyn = (existingDyn || []).reduce((mx, r) => Math.max(mx, parseInt(r.revNo, 10) || 0), baseRev);
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return {
      revNo: String(maxDyn + 1),
      revDate: `${dd}.${mm}.${yyyy}`,
      affectedSection: '',
      changeDetails: '',
    };
  };

  const getNextProcedureRevMeta = (unit) =>
    getNextRevMeta(procDynamicRevisionsByUnit[unit || 'Bawal'], 10);

  const getNextAuditorRevMeta = (unit) =>
    getNextRevMeta(auditorDynamicRevisionsByUnit[unit || 'Bawal'], 7);

  const handleCellChange = (address, value) => {
    const targetDoc = activeDoc || (activeTab === 'procedure' ? getSingleProcedureDoc() : null);
    if (!targetDoc) return;
    if (
      targetDoc.formKey === 'Procedure' &&
      !targetDoc.isRevisionSnapshot &&
      !targetDoc.isOldProcedure &&
      procBaselineValuesRef.current &&
      String(procBaselineValuesRef.current[address] ?? '') !== String(value ?? '')
    ) {
      setProcPendingRevision((prev) => prev || getNextProcedureRevMeta(targetDoc.unit || selectedUnit || 'Bawal'));
    }
    if (
      targetDoc.formKey === 'Auditer List' &&
      !targetDoc.isRevisionSnapshot &&
      !targetDoc.isOldProcedure &&
      auditorEditMode === 'sheet' &&
      auditorBaselineValuesRef.current &&
      String(auditorBaselineValuesRef.current[address] ?? '') !== String(value ?? '')
    ) {
      setAuditorPendingRevision((prev) => prev || getNextAuditorRevMeta(targetDoc.unit || selectedUnit || 'Bawal'));
    }
    if (
      targetDoc.formKey === 'Auditer Plan' &&
      !targetDoc.isRevisionSnapshot &&
      !targetDoc.isOldProcedure &&
      auditorPlanEditMode === 'edit-sheet' &&
      auditorPlanBaselineValuesRef.current &&
      String(auditorPlanBaselineValuesRef.current[address] ?? '') !== String(value ?? '')
    ) {
      setAuditorPlanPendingRevision((prev) => prev || getNextRevMeta(auditorPlanDynamicRevisionsByUnit[targetDoc.unit || selectedUnit || 'Bawal'], 0));
    }
    setDocValues((current) => {
      const next = { ...current, [address]: value };
      if (
        targetDoc.formKey === 'Auditer Plan' &&
        !targetDoc.isRevisionSnapshot &&
        !targetDoc.isOldProcedure
      ) {
        const docId = String(targetDoc.id);
        setLiveDocumentsByKey((cur) => ({
          ...cur,
          [docId]: { ...(cur[docId] || {}), sheetValues: next },
        }));
        auditorPlanPendingSaveRef.current = {
          docId,
          payload: {
            unit: targetDoc.unit || selectedUnit || 'Bawal',
            scope: targetDoc.planLayout || 'yearly',
            title: targetDoc.title || 'PROCESS AUDIT PLAN',
            code: targetDoc.code || '',
            sheetValues: next,
          },
        };
        if (auditorPlanAutoSaveTimerRef.current) {
          clearTimeout(auditorPlanAutoSaveTimerRef.current);
        }
        auditorPlanAutoSaveTimerRef.current = setTimeout(() => {
          flushAuditorPlanAutoSave();
        }, 500);
      }
      return next;
    });
  };

  const handleOpenCreateModal = (folderId = null) => {
    const targetFolderId = folderId || activeTab || 'auditer-plan';
    setCreateFolderId(targetFolderId);
    setIsCreateModalOpen(true);
  };


  const getSingleProcedureDoc = () => ({
    id: `proc_live_${selectedUnit || 'Bawal'}`,
    folderId: 'procedure',
    formKey: 'Procedure',
    title: 'Standard Operating Procedure (PRC-WH-QA-009)',
    code: 'PRC-WH-QA-009',
    revDate: docValues['J3'] || 'Current',
    unit: selectedUnit || 'Bawal',
    isDefault: true,
    description: 'Standard Operating Procedure (PRC-WH-QA-009), audit workflow flowchart, instructions, guidelines',
  });

  const handleOpenSingleProcedure = () => {
    const procDoc = getSingleProcedureDoc();
    setActiveDoc(procDoc);
  };

  const canSubmitProcedure = Boolean(
    procPendingRevision &&
    String(procPendingRevision.revNo || '').trim() &&
    String(procPendingRevision.revDate || '').trim() &&
    String(procPendingRevision.affectedSection || '').trim() &&
    String(procPendingRevision.changeDetails || '').trim()
  );

  const handleDirectSubmitAndMail = () => {
    const doc = activeDoc || getSingleProcedureDoc();
    const unit = doc.unit || selectedUnit || 'Bawal';

    if (!canSubmitProcedure) {
      showToast?.('âš ï¸ Please edit the sheet and fill mandatory Revision Records fields (Affected Sr. No. / page and Change Details) before submitting.');
      return;
    }

    const assignedApprover = String(docValues['G9'] || '').trim() || 'Assigned HOD Approver';
    const currentDynRevs = procDynamicRevisionsByUnit[unit] || [];
    const revEntry = {
      id: `rev_${Date.now()}`,
      unit,
      docId: doc.id,
      title: doc.title,
      code: doc.code || 'PRC-WH-QA-009',
      submittedBy: String(docValues['A9'] || '').trim() || currentAuditUser.name,
      submittedAt: new Date().toLocaleString('en-GB'),
      assignedApprover,
      checkedBy: String(docValues['D9'] || '').trim(),
      verifiedBy: String(docValues['E9'] || '').trim(),
      status: 'Pending',
      approvedByName: '',
      rejectionReason: '',
      pendingRevisionRecord: procPendingRevision ? { ...procPendingRevision } : null,
      dynamicRevisionsSnapshot: currentDynRevs,
      valuesSnapshot: { ...docValues },
    };
    setProcedureRevisions((prev) => [revEntry, ...prev]);
    let parsedOverlays = [];
    try {
      parsedOverlays = docValues.__procOverlays ? JSON.parse(docValues.__procOverlays) : [];
    } catch { parsedOverlays = []; }
    processAuditApi.submitRevision({
      revUid: revEntry.id,
      pageType: 'procedure',
      unit,
      sourceDocKey: doc.id,
      title: revEntry.title,
      code: revEntry.code,
      revNo: procPendingRevision?.revNo || '',
      revDate: procPendingRevision?.revDate || '',
      snapshotValues: revEntry.valuesSnapshot,
      snapshotOverlays: parsedOverlays,
      snapshotMeta: { dynamicRevisionsSnapshot: currentDynRevs },
      revisionRecordRow: procPendingRevision ? { ...procPendingRevision } : null,
    }).catch((err) => console.warn('Procedure revision submit DB error:', err));
    setProcPendingRevision(null);
    setIsProcEditOpen(false);
    // Restore Live sheet view to baseline until approver approves
    if (procBaselineValuesRef.current) {
      setDocValues({ ...procBaselineValuesRef.current });
    }
    showToast?.(`âœ“ Procedure submitted & forwarded to ${assignedApprover} (Pending)`);
    setSendMailModalState({
      isOpen: true,
      title: doc.title || 'Procedure Audit Sheet',
      sheetMeta: {
        id: revEntry.id,
        title: doc.title,
        code: revEntry.code,
        unit,
        formKey: 'Procedure',
        submittedBy: revEntry.submittedBy,
        status: 'Pending',
      },
    });
  };

  const getLoggedInActorLabel = () => {
    const rawName = String(currentAuditUser.name || 'Approver').trim();
    const empId = String(currentAuditUser.employeeId || '').trim();
    return empId && !rawName.toLowerCase().includes(empId.toLowerCase())
      ? `${rawName} (${empId})`
      : rawName;
  };

  const isStampedVal = (val) => {
    const s = String(val ?? '');
    return s.startsWith('Approved | ') || s.startsWith('Rejected | ');
  };

  const [procEffectiveModal, setProcEffectiveModal] = useState({
    isOpen: false,
    targetRev: null,
    effectedOn: '',
    effectedFrom: '',
    effectedBy: '',
  });

  const formatEffectedDate = (rawDate) => {
    const s = String(rawDate || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      const [y, m, d] = s.split('-');
      return `${d}.${m}.${y}`;
    }
    return s;
  };

  const handleApproveProcedure = (targetRev = null, stepAddress = 'G9', effectedDetails = null) => {
    if (!currentAuditUser.isAdmin) return;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const approverName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['D9', 'E9', 'G9'].includes(stepAddress) ? stepAddress : 'G9';
    const currentVals = targetRev?.valuesSnapshot || docValues;
    if (isStampedVal(currentVals?.[addr])) return;
    if (addr === 'E9' && !String(currentVals?.D9 || '').startsWith('Approved | ')) return;
    if (addr === 'G9' && (!String(currentVals?.D9 || '').startsWith('Approved | ') || !String(currentVals?.E9 || '').startsWith('Approved | '))) return;
    if (addr === 'G9' && !effectedDetails) {
      const now = new Date();
      setProcEffectiveModal({
        isOpen: true,
        targetRev,
        effectedOn: now.toISOString().slice(0, 10),
        effectedFrom: now.toTimeString().slice(0, 5),
        effectedBy: approverName,
      });
      return;
    }
    const stampValue = `Approved | ${approverName} | ${actionDateTime}`;

    // Step 1 (D9 Checked By) or Step 2 (E9 Verified By): stamp cell, keep Pending
    if (addr !== 'G9') {
      const nextSnapValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };
      setDocValues(nextSnapValues);
      if (targetRev?.id) {
        processAuditApi.updateRevisionStep(targetRev.id, { snapshotValues: nextSnapValues }).catch(() => { });
      }
      setProcedureRevisions((prev) =>
        prev.map((r) =>
          r.id === targetRev?.id
            ? {
              ...r,
              valuesSnapshot: nextSnapValues,
              ...(addr === 'D9' ? { checkedByApprovedBy: approverName, checkedByApprovedAt: actionDateTime } : {}),
              ...(addr === 'E9' ? { verifiedByApprovedBy: approverName, verifiedByApprovedAt: actionDateTime } : {}),
            }
            : r
        )
      );
      setActiveDoc((prev) =>
        prev
          ? {
            ...prev,
            revisionRecord: prev.revisionRecord
              ? { ...prev.revisionRecord, valuesSnapshot: nextSnapValues }
              : prev.revisionRecord,
          }
          : prev
      );
      showToast?.(
        addr === 'D9'
          ? `âœ“ Checked By Approved by ${approverName} â€” awaiting Verified By`
          : `âœ“ Verified By Approved by ${approverName} â€” awaiting Approved By`
      );
      return;
    }

    // Step 3 (G9 Approved By): all 3 steps verified -> finalize Approved
    const liveDoc = getSingleProcedureDoc();
    const currentLiveValues = readDocValues(liveDoc);

    // 1. Archive previous Live procedure into Old Procedures
    const archivedEntry = {
      id: `old_${Date.now()}`,
      unit,
      title: liveDoc.title || 'Standard Operating Procedure (PRC-WH-QA-009)',
      code: liveDoc.code || 'PRC-WH-QA-009',
      approvedBy: approverName,
      archivedAt: actionDateTime,
      dynamicRevisionsSnapshot: procDynamicRevisionsByUnit[unit] || [],
      valuesSnapshot: { ...currentLiveValues },
    };
    setOldProcedures((prev) => [archivedEntry, ...prev]);

    // 2. Update Live (Default) sheet with the newly approved changes & Revision Record (WITHOUT approval stamps)
    const approvedBaseValues = { ...(targetRev?.valuesSnapshot || docValues) };
    if (String(approvedBaseValues.D9 || '').startsWith('Approved | ') || String(approvedBaseValues.D9 || '').startsWith('Rejected | ')) {
      approvedBaseValues.D9 = targetRev?.checkedBy || '';
    }
    if (String(approvedBaseValues.E9 || '').startsWith('Approved | ') || String(approvedBaseValues.E9 || '').startsWith('Rejected | ')) {
      approvedBaseValues.E9 = targetRev?.verifiedBy || '';
    }
    if (String(approvedBaseValues.G9 || '').startsWith('Approved | ') || String(approvedBaseValues.G9 || '').startsWith('Rejected | ')) {
      approvedBaseValues.G9 = targetRev?.assignedApprover || '';
    }
    const nextDynRevs = [
      ...(targetRev?.dynamicRevisionsSnapshot || procDynamicRevisionsByUnit[unit] || []),
      ...(targetRev?.pendingRevisionRecord ? [targetRev.pendingRevisionRecord] : []),
    ];
    if (targetRev?.pendingRevisionRecord?.revNo) {
      approvedBaseValues.J2 = `REVISION NO.: ${targetRev.pendingRevisionRecord.revNo}`;
    }
    if (targetRev?.pendingRevisionRecord?.revDate) {
      approvedBaseValues.J3 = `REVISION DATE: ${targetRev.pendingRevisionRecord.revDate}`;
    }
    const effectedOnVal = formatEffectedDate(effectedDetails?.effectedOn || '');
    const effectedFromVal = String(effectedDetails?.effectedFrom || '').trim();
    const effectedByVal = String(effectedDetails?.effectedBy || approverName).trim();
    approvedBaseValues.__effectedOn = effectedOnVal;
    approvedBaseValues.__effectedFrom = effectedFromVal;
    approvedBaseValues.__effectedBy = effectedByVal;
    setProcDynamicRevisionsByUnit((prev) => ({ ...prev, [unit]: nextDynRevs }));
    setLiveDocumentsByKey((prev) => ({
      ...prev,
      [liveDoc.id]: {
        ...(prev[liveDoc.id] || {}),
        sheetValues: approvedBaseValues,
        overlays: (() => {
          try { return JSON.parse(approvedBaseValues.__procOverlays || '[]'); } catch { return []; }
        })(),
        extraConfig: { dynamicRevisionsSnapshot: nextDynRevs },
      },
    }));
    procBaselineValuesRef.current = { ...approvedBaseValues };
    setDocValues(approvedBaseValues);

    // 3. Preserve D9/E9 stamps & stamp green Approved on G9 in the Revision Status -> Approved snapshot
    const approvedSnapshotValues = {
      ...(targetRev?.valuesSnapshot || docValues),
      G9: stampValue,
      __effectedOn: effectedOnVal,
      __effectedFrom: effectedFromVal,
      __effectedBy: effectedByVal,
    };

    setProcedureRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Approved',
              approvedByName: approverName,
              reviewedAt: actionDateTime,
              dynamicRevisionsSnapshot: nextDynRevs,
              valuesSnapshot: approvedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `rev_${Date.now()}`,
        unit,
        docId: liveDoc.id,
        title: liveDoc.title,
        code: 'PRC-WH-QA-009',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Approved',
        approvedByName: approverName,
        reviewedAt: actionDateTime,
        rejectionReason: '',
        dynamicRevisionsSnapshot: nextDynRevs,
        valuesSnapshot: approvedSnapshotValues,
      }, ...prev];
    });

    setActiveDoc(null);
    setActiveTab('procedure');
    setProcedureMainSection('revision');
    setRevisionStatusTab('approved');
    if (targetRev?.id) {
      processAuditApi.approveRevision(targetRev.id).catch((err) => console.warn('Procedure approve DB error:', err));
    }
    showToast?.(`âœ“ Approved by ${approverName}. Live sheet updated & old sheet moved to Old Procedures.`);
  };

  const handleRejectProcedureWithReason = (rawReason, targetRevOverride = null, stepAddress = 'G9') => {
    if (!currentAuditUser.isAdmin) return;
    const reason = String(rawReason || '').trim();
    if (!reason) return;
    const targetRev = targetRevOverride || procRejectTargetRev;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const rejectorName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['D9', 'E9', 'G9'].includes(stepAddress) ? stepAddress : 'G9';
    if (isStampedVal((targetRev?.valuesSnapshot || docValues)?.[addr])) return;
    const stampValue = `Rejected | ${rejectorName} | ${actionDateTime}\nReason : ${reason}`;
    const rejectedSnapshotValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };

    setProcedureRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Rejected',
              rejectionReason: reason,
              approvedByName: rejectorName,
              reviewedAt: actionDateTime,
              valuesSnapshot: rejectedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `rev_${Date.now()}`,
        unit,
        docId: getSingleProcedureDoc().id,
        title: 'Standard Operating Procedure (PRC-WH-QA-009)',
        code: 'PRC-WH-QA-009',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Rejected',
        approvedByName: rejectorName,
        reviewedAt: actionDateTime,
        rejectionReason: reason,
        valuesSnapshot: rejectedSnapshotValues,
      }, ...prev];
    });

    setProcRejectTargetRev(null);
    setIsRejectModalOpen(false);
    setRejectReasonText('');
    setActiveDoc(null);
    setActiveTab('procedure');
    setProcedureMainSection('revision');
    setRevisionStatusTab('rejected');
    if (targetRev?.id) {
      processAuditApi.rejectRevision(targetRev.id, reason).catch((err) => console.warn('Procedure reject DB error:', err));
    }
    showToast?.(`Rejected by ${rejectorName}`);
  };

  const handleConfirmRejectProcedure = (e) => {
    e.preventDefault();
    handleRejectProcedureWithReason(rejectReasonText);
  };

  const getSingleAuditorListDoc = () => {
    const unit = selectedUnit || 'Bawal';
    const dynRevs = auditorDynamicRevisionsByUnit[unit] || [];
    const latestRev = dynRevs[dynRevs.length - 1];
    return {
      id: `auditer_live_${unit}`,
      folderId: 'auditer-list',
      formKey: 'Auditer List',
      title: 'List of Qualified Process Auditors (Annexure - 1)',
      code: 'Annexure - 1',
      revDate: latestRev?.revDate || '09.01.26',
      unit,
      isDefault: true,
      description: 'Qualified process auditors directory, competence levels, training records, internal certified auditors & sign-offs.',
    };
  };

  const handleOpenSingleAuditorList = () => {
    setActiveDoc(getSingleAuditorListDoc());
  };

  const auditorDraftExtraRowsRef = useRef(null);
  const readExtraAuditorRows = (docId) => {
    return (
      auditorDraftExtraRowsRef.current ||
      liveDocumentsByKey[docId]?.extraConfig?.extraRowsSnapshot ||
      { active: [], left: [] }
    );
  };

  const hasAuditorUnsavedChanges = Boolean(
    activeDoc?.formKey === 'Auditer List' &&
    !activeDoc.isRevisionSnapshot &&
    !activeDoc.isOldProcedure &&
    auditorBaselineValuesRef.current &&
    (JSON.stringify(docValues) !== JSON.stringify(auditorBaselineValuesRef.current) ||
      (auditorDraftExtraRowsRef.current &&
        JSON.stringify(auditorDraftExtraRowsRef.current) !== JSON.stringify(auditorBaselineExtraRowsRef.current || { active: [], left: [] })))
  );

  const hasAuditorPlanUnsavedChanges = Boolean(
    activeDoc?.formKey === 'Auditer Plan' &&
    !activeDoc.isRevisionSnapshot &&
    !activeDoc.isOldProcedure &&
    auditorPlanBaselineValuesRef.current &&
    JSON.stringify(docValues) !== JSON.stringify(auditorPlanBaselineValuesRef.current)
  );

  const canSubmitAuditorList =
    auditorEditMode === 'user'
      ? hasAuditorUnsavedChanges
      : auditorEditMode === 'sheet'
        ? Boolean(
            auditorPendingRevision &&
            String(auditorPendingRevision.revNo || '').trim() &&
            String(auditorPendingRevision.revDate || '').trim() &&
            String(auditorPendingRevision.affectedSection || '').trim() &&
            String(auditorPendingRevision.changeDetails || '').trim()
          )
        : false;

  const handleAuditorDirectSubmitAndMail = () => {
    const doc = activeDoc || getSingleAuditorListDoc();
    const unit = doc.unit || selectedUnit || 'Bawal';

    if (!canSubmitAuditorList) {
      showToast?.('âš ï¸ Please edit the sheet and fill mandatory Revision Records fields (Affected Sr. No. / page and Change Details) before submitting.');
      return;
    }

    const rawApprover = String(docValues['G50'] || '').replace(/^Approved By:\s*/i, '').trim();
    const assignedApprover = rawApprover || 'Assigned HOD Approver';
    const currentDynRevs = auditorDynamicRevisionsByUnit[unit] || [];
    const currentExtraRows = readExtraAuditorRows(doc.id);
    const revId = `aud_rev_${Date.now()}`;
    const revEntry = {
      id: revId,
      unit,
      docId: doc.id,
      title: doc.title,
      code: doc.code || 'Annexure - 1',
      submittedBy: String(docValues['A50'] || '').replace(/^Prepared By:\s*/i, '').trim() || currentAuditUser.name,
      submittedAt: new Date().toLocaleString('en-GB'),
      assignedApprover,
      checkedBy: String(docValues['C50'] || '').replace(/^Checked By:\s*/i, '').trim(),
      reviewedBy: String(docValues['E50'] || '').replace(/^Reviewed By:\s*/i, '').trim(),
      status: 'Pending',
      approvedByName: '',
      rejectionReason: '',
      pendingRevisionRecord: auditorPendingRevision ? { ...auditorPendingRevision } : null,
      dynamicRevisionsSnapshot: currentDynRevs,
      valuesSnapshot: { ...docValues },
      extraRowsSnapshot: currentExtraRows,
    };
    setAuditorRevisions((prev) => [revEntry, ...prev]);
    auditorDraftExtraRowsRef.current = null;
    processAuditApi.submitRevision({
      revUid: revEntry.id,
      pageType: 'auditor_list',
      unit,
      sourceDocKey: doc.id,
      title: revEntry.title,
      code: revEntry.code,
      revNo: auditorPendingRevision?.revNo || '',
      revDate: auditorPendingRevision?.revDate || '',
      snapshotValues: revEntry.valuesSnapshot,
      snapshotOverlays: [],
      snapshotMeta: { dynamicRevisionsSnapshot: currentDynRevs, extraRowsSnapshot: currentExtraRows },
      revisionRecordRow: auditorPendingRevision ? { ...auditorPendingRevision } : null,
    }).catch((err) => console.warn('Auditor list revision submit DB error:', err));
    setAuditorPendingRevision(null);
    setAuditorEditMode(null);
    setAuditorEditMenuOpen(false);
    if (auditorBaselineValuesRef.current) {
      setDocValues({ ...auditorBaselineValuesRef.current });
    }
    auditorDraftExtraRowsRef.current = auditorBaselineExtraRowsRef.current || null;
    showToast?.(`âœ“ Auditor List submitted & forwarded to ${assignedApprover} (Pending)`);
    setSendMailModalState({
      isOpen: true,
      title: doc.title || 'Auditor List Sheet',
      sheetMeta: {
        id: revEntry.id,
        title: doc.title,
        code: revEntry.code,
        unit,
        formKey: 'Auditer List',
        submittedBy: revEntry.submittedBy,
        status: 'Pending',
      },
    });
  };

  const handleApproveAuditorList = (targetRev = null, stepAddress = 'G50') => {
    if (!currentAuditUser.isAdmin) return;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const approverName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['C50', 'E50', 'G50'].includes(stepAddress) ? stepAddress : 'G50';
    const currentVals = targetRev?.valuesSnapshot || docValues;
    if (isStampedVal(currentVals?.[addr])) return;
    if (addr === 'E50' && !String(currentVals?.C50 || '').startsWith('Approved | ')) return;
    if (addr === 'G50' && (!String(currentVals?.C50 || '').startsWith('Approved | ') || !String(currentVals?.E50 || '').startsWith('Approved | '))) return;
    const stampValue = `Approved | ${approverName} | ${actionDateTime}`;

    // Step 1 (C50 Checked By) or Step 2 (E50 Reviewed By): stamp cell, keep Pending
    if (addr !== 'G50') {
      const nextSnapValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };
      setDocValues(nextSnapValues);
      if (targetRev?.id) {
        processAuditApi.updateRevisionStep(targetRev.id, { snapshotValues: nextSnapValues }).catch(() => { });
      }
      setAuditorRevisions((prev) =>
        prev.map((r) =>
          r.id === targetRev?.id
            ? { ...r, valuesSnapshot: nextSnapValues }
            : r
        )
      );
      setActiveDoc((prev) =>
        prev
          ? {
            ...prev,
            revisionRecord: prev.revisionRecord
              ? { ...prev.revisionRecord, valuesSnapshot: nextSnapValues }
              : prev.revisionRecord,
          }
          : prev
      );
      showToast?.(
        addr === 'C50'
          ? `âœ“ Checked By Approved by ${approverName} â€” awaiting Reviewed By`
          : `âœ“ Reviewed By Approved by ${approverName} â€” awaiting Approved By`
      );
      return;
    }

    // Step 3 (G50 Approved By): all 3 steps verified -> finalize Approved
    const liveDoc = getSingleAuditorListDoc();
    const currentLiveValues = readDocValues(liveDoc);
    const currentLiveExtraRows = readExtraAuditorRows(liveDoc.id);
    const oldId = `aud_old_${Date.now()}`;

    // 1. Archive previous Live Auditor List into Old Auditor Lists
    const archivedEntry = {
      id: oldId,
      unit,
      title: liveDoc.title,
      code: liveDoc.code || 'Annexure - 1',
      approvedBy: approverName,
      archivedAt: actionDateTime,
      dynamicRevisionsSnapshot: auditorDynamicRevisionsByUnit[unit] || [],
      valuesSnapshot: { ...currentLiveValues },
      extraRowsSnapshot: currentLiveExtraRows,
    };
    try {
      localStorage.setItem(`process_audit_extra_auditors_${oldId}`, JSON.stringify(currentLiveExtraRows));
    } catch { }
    setOldAuditorLists((prev) => [archivedEntry, ...prev]);

    // 2. Update Live (Default) sheet with newly approved changes & Revision Record (WITHOUT approval stamps)
    const approvedBaseValues = { ...(targetRev?.valuesSnapshot || docValues) };
    if (String(approvedBaseValues.C50 || '').startsWith('Approved | ') || String(approvedBaseValues.C50 || '').startsWith('Rejected | ')) {
      approvedBaseValues.C50 = targetRev?.checkedBy ? `Checked By: ${targetRev.checkedBy}` : 'Checked By:';
    }
    if (String(approvedBaseValues.E50 || '').startsWith('Approved | ') || String(approvedBaseValues.E50 || '').startsWith('Rejected | ')) {
      approvedBaseValues.E50 = targetRev?.reviewedBy ? `Reviewed By: ${targetRev.reviewedBy}` : 'Reviewed By:';
    }
    if (String(approvedBaseValues.G50 || '').startsWith('Approved | ') || String(approvedBaseValues.G50 || '').startsWith('Rejected | ')) {
      approvedBaseValues.G50 = targetRev?.assignedApprover ? `Approved By: ${targetRev.assignedApprover}` : 'Approved By:';
    }
    const nextDynRevs = [
      ...(targetRev?.dynamicRevisionsSnapshot || auditorDynamicRevisionsByUnit[unit] || []),
      ...(targetRev?.pendingRevisionRecord ? [targetRev.pendingRevisionRecord] : []),
    ];
    if (targetRev?.pendingRevisionRecord?.revNo) {
      approvedBaseValues.C51 = `Rev:${String(targetRev.pendingRevisionRecord.revNo).padStart(2, '0')}`;
    }
    setAuditorDynamicRevisionsByUnit((prev) => ({ ...prev, [unit]: nextDynRevs }));
    const approvedExtraRows = targetRev?.extraRowsSnapshot || currentLiveExtraRows;
    setLiveDocumentsByKey((prev) => ({
      ...prev,
      [liveDoc.id]: {
        ...(prev[liveDoc.id] || {}),
        sheetValues: approvedBaseValues,
        extraConfig: { dynamicRevisionsSnapshot: nextDynRevs, extraRowsSnapshot: approvedExtraRows },
      },
    }));
    auditorBaselineValuesRef.current = { ...approvedBaseValues };
    auditorBaselineExtraRowsRef.current = approvedExtraRows;
    setDocValues(approvedBaseValues);

    // 3. Preserve C50/E50 stamps & stamp green Approved on G50 in the Revision Status -> Approved snapshot
    const approvedSnapshotValues = {
      ...(targetRev?.valuesSnapshot || docValues),
      G50: stampValue,
    };

    setAuditorRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Approved',
              approvedByName: approverName,
              reviewedAt: actionDateTime,
              dynamicRevisionsSnapshot: nextDynRevs,
              valuesSnapshot: approvedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `aud_rev_${Date.now()}`,
        unit,
        docId: liveDoc.id,
        title: liveDoc.title,
        code: 'Annexure - 1',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Approved',
        approvedByName: approverName,
        reviewedAt: actionDateTime,
        rejectionReason: '',
        dynamicRevisionsSnapshot: nextDynRevs,
        valuesSnapshot: approvedSnapshotValues,
        extraRowsSnapshot: approvedExtraRows,
      }, ...prev];
    });

    setActiveDoc(null);
    setActiveTab('auditer-list');
    setAuditorMainSection('revision');
    setAuditorRevisionStatusTab('approved');
    if (targetRev?.id) {
      processAuditApi.approveRevision(targetRev.id).catch((err) => console.warn('Auditor list approve DB error:', err));
    }
    showToast?.(`âœ“ Approved by ${approverName}. Live Auditor List updated & previous version moved to Old Auditor Lists.`);
  };

  const handleRejectAuditorListWithReason = (rawReason, targetRevOverride = null, stepAddress = 'G50') => {
    if (!currentAuditUser.isAdmin) return;
    const reason = String(rawReason || '').trim();
    if (!reason) return;
    const targetRev = targetRevOverride;
    const unit = targetRev?.unit || selectedUnit || 'Bawal';
    const rejectorName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = ['C50', 'E50', 'G50'].includes(stepAddress) ? stepAddress : 'G50';
    if (isStampedVal((targetRev?.valuesSnapshot || docValues)?.[addr])) return;
    const stampValue = `Rejected | ${rejectorName} | ${actionDateTime}\nReason : ${reason}`;
    const rejectedSnapshotValues = { ...(targetRev?.valuesSnapshot || docValues), [addr]: stampValue };

    setAuditorRevisions((prev) => {
      const targetId = targetRev?.id;
      const pendingIdx = targetId
        ? prev.findIndex((r) => r.id === targetId)
        : prev.findIndex((r) => r.status === 'Pending' && (r.unit || 'Bawal') === unit);
      if (pendingIdx >= 0) {
        return prev.map((r, idx) =>
          idx === pendingIdx
            ? {
              ...r,
              status: 'Rejected',
              rejectionReason: reason,
              approvedByName: rejectorName,
              reviewedAt: actionDateTime,
              valuesSnapshot: rejectedSnapshotValues,
            }
            : r
        );
      }
      return [{
        id: `aud_rev_${Date.now()}`,
        unit,
        docId: getSingleAuditorListDoc().id,
        title: getSingleAuditorListDoc().title,
        code: 'Annexure - 1',
        submittedBy: currentAuditUser.name,
        submittedAt: actionDateTime,
        status: 'Rejected',
        approvedByName: rejectorName,
        reviewedAt: actionDateTime,
        rejectionReason: reason,
        valuesSnapshot: rejectedSnapshotValues,
      }, ...prev];
    });

    setActiveDoc(null);
    setActiveTab('auditer-list');
    setAuditorMainSection('revision');
    setAuditorRevisionStatusTab('rejected');
    if (targetRev?.id) {
      processAuditApi.rejectRevision(targetRev.id, reason).catch((err) => console.warn('Auditor list reject DB error:', err));
    }
    showToast?.(`Rejected by ${rejectorName}`);
  };

  const refreshCheckSheetRevisions = async (unitOverride) => {
    const unit = unitOverride || selectedUnit || 'Bawal';
    try {
      const chkRevs = await processAuditApi.getRevisions({ pageType: 'check_sheet', unit });
      if (Array.isArray(chkRevs)) {
        const mapped = chkRevs.map((r) => ({
          id: r.rev_uid || String(r.id),
          dbId: r.id,
          unit: r.unit,
          docId: r.source_doc_key,
          title: r.title,
          code: r.code,
          submittedBy: r.submitted_by,
          submittedAt: r.submitted_at ? new Date(r.submitted_at).toLocaleString('en-GB') : '',
          status: r.status,
          approvedByName: r.reviewed_by || '',
          reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toLocaleString('en-GB') : '',
          rejectionReason: r.rejection_reason || '',
          snapshotValues: r.snapshot_values || {},
          snapshotMeta: r.snapshot_meta || {},
        }));
        setCheckSheetRevisions(mapped);
      }
      if (chkDocs?.oldArchives) {
        setOldCheckSheets(
          chkDocs.oldArchives.map((a) => ({
            id: a.archive_uid || String(a.id),
            unit: a.unit,
            docId: a.source_doc_key,
            title: a.title,
            code: a.code,
            revNo: a.rev_no,
            approvedBy: a.archived_by || '',
            archivedAt: a.archived_at ? new Date(a.archived_at).toLocaleString('en-GB') : '',
            snapshotValues: a.snapshot_values || {},
            snapshotMeta: a.snapshot_meta || {},
          }))
        );
      }
    } catch { }
  };

  const handleCheckSheetSubmitted = async (payload) => {
    const unit = payload?.unit || selectedUnit || 'Bawal';
    const revUid = payload?.revUid || `chk_rev_${Date.now()}`;
    const createdRev = await processAuditApi.submitRevision({
      revUid,
      pageType: 'check_sheet',
      unit,
      sourceDocKey: payload?.docId || '',
      title: payload?.title || 'Process Audit Check Sheet',
      code: payload?.code || '',
      revNo: payload?.revNo || '',
      revDate: payload?.revDate || '',
      snapshotValues: payload?.snapshotValues || {},
      snapshotOverlays: [],
      snapshotMeta: payload?.snapshotMeta || {},
    });
    const revEntry = {
      id: createdRev?.rev_uid || revUid,
      dbId: createdRev?.id,
      unit,
      docId: payload?.docId || '',
      title: payload?.title || 'Process Audit Check Sheet',
      code: payload?.code || '',
      submittedBy: createdRev?.submitted_by || payload?.submittedBy || currentAuditUser.name,
      submittedAt: createdRev?.submitted_at ? new Date(createdRev.submitted_at).toLocaleString('en-GB') : new Date().toLocaleString('en-GB'),
      status: createdRev?.status || 'Pending',
      snapshotValues: payload?.snapshotValues || {},
      snapshotMeta: payload?.snapshotMeta || {},
    };
    setCheckSheetRevisions((prev) => [revEntry, ...prev.filter((r) => r.id !== revEntry.id)]);
    return revEntry;
  };

  const forwardApprovedCheckSheetNcsToWeekly = async (rev) => {
    const snap = rev?.snapshotValues || {};
    const checkPoints = Array.isArray(snap.checkPoints)
      ? snap.checkPoints
      : (Array.isArray(snap.checkpoints) ? snap.checkpoints : []);
    const ncTargets = checkPoints.filter(
      (cp) =>
        ['Major', 'Minor', 'Improvement'].includes(cp?.ncrStatus) &&
        String(cp?.checkPoint || '').trim().length > 0
    );
    if (ncTargets.length === 0) return 0;

    const unit = rev?.unit || selectedUnit || 'Bawal';
    const sheetUid = `nc_weekly_forwarded_${unit}`;
    const sheetTitle = 'Process Audit Check Sheet - Forwarded NCs';
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const existingSheets = await processAuditApi.getNcSheets({ unit }).catch(() => []);
    const foundSheet = Array.isArray(existingSheets)
      ? existingSheets.find(
          (s) => (s.sheet_uid || s.id) === sheetUid || s.title === sheetTitle
        )
      : null;

    let targetSheetUid = foundSheet ? (foundSheet.sheet_uid || foundSheet.id) : sheetUid;
    if (!foundSheet) {
      await processAuditApi.createNcSheet({
        sheetUid,
        unit,
        year: now.getFullYear(),
        monthIdx: now.getMonth(),
        title: sheetTitle,
        sheetDate: todayStr,
      });
    }

    const existingRows = await processAuditApi.getNcRows({ sheetUid: targetSheetUid, unit }).catch(() => []);
    const existingRowIds = new Set(Array.isArray(existingRows) ? existingRows.map((r) => String(r.id)) : []);
    const sourceCheckSheetId = String(rev?.docId || 'default_check_sheet');

    let addedCount = 0;
    for (const cp of ncTargets) {
      const checkPointText = String(cp.checkPoint || '').trim();
      const rowUid = `nc_fwd_${unit}_${sourceCheckSheetId}_${String(cp.id)}`;
      if (existingRowIds.has(rowUid)) continue;
      await processAuditApi.createNcRow({
        sheetUid: targetSheetUid,
        unit,
        row: {
          id: rowUid,
          auditDate: todayStr,
          observations: checkPointText,
        },
      });
      existingRowIds.add(rowUid);
      addedCount += 1;
    }
    return addedCount;
  };

  const handleApproveCheckSheetRevision = async (rev) => {
    if (!currentAuditUser.isAdmin || !rev) return false;
    const revKey = rev.id || rev.dbId;
    if (!revKey) return false;
    const approverName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    try {
      await processAuditApi.approveRevision(revKey);
      let forwardedNcCount = 0;
      try {
        forwardedNcCount = await forwardApprovedCheckSheetNcsToWeekly(rev);
      } catch (fwdErr) {
        console.warn('NC-List forwarding warning on Check Sheet approval:', fwdErr);
      }
      // Archive previous live check sheet & replace live check sheet in local state
      const existingLive = customAuditSummarySheets.find((s) => s.id === rev.docId);
      if (existingLive) {
        setOldCheckSheets((prev) => [
          {
            id: `old_chk_${Date.now()}`,
            unit: rev.unit || selectedUnit || 'Bawal',
            docId: existingLive.id,
            title: existingLive.title,
            code: existingLive.code,
            revNo: existingLive.revNo,
            approvedBy: approverName,
            archivedAt: actionDateTime,
            snapshotValues: existingLive,
            snapshotMeta: {
              manufacturingProcessModel: existingLive.manufacturingProcessModel || '',
              controlPlan: existingLive.controlPlan || '',
            },
          },
          ...prev,
        ]);
      }
      setCustomAuditSummarySheets((prev) =>
        prev.map((s) =>
          s.id === rev.docId
            ? {
              ...s,
              title: rev.title || s.title,
              code: rev.code || s.code,
              revNo: rev.snapshotValues?.revNo || s.revNo,
              checkpoints: rev.snapshotValues?.checkpoints || s.checkpoints,
              approvalStatus: 'Approved',
            }
            : s
        )
      );
      if (rev?.snapshotMeta?.isNewProcessWiseSheet) {
        const snap = rev.snapshotValues || {};
        const newProcessSheet = {
          id: rev.docId || `proc_wise_${Date.now()}`,
          title: String(snap.processName || rev.title || 'Process Sheet').trim(),
          processName: String(snap.processName || rev.title || '').trim(),
          code: String(snap.refCode || rev.code || '').trim(),
          revNo: String(snap.revNo || rev.revNo || '01').trim(),
          department: String(snap.department || '').trim(),
          checkpoints: Array.isArray(snap.checkPoints) ? snap.checkPoints : [],
          sheetData: snap,
          unit: rev.unit || selectedUnit || 'Bawal',
          approvalStatus: 'Approved',
        };
        setCustomProcessWiseSheets((prev) => [
          newProcessSheet,
          ...prev.filter((s) => s.id !== newProcessSheet.id),
        ]);
      }
      setCheckSheetRevisions((prev) =>
        prev.map((r) =>
          r.id === rev.id ? { ...r, status: 'Approved', approvedByName: approverName, reviewedAt: actionDateTime } : r
        )
      );
      setCheckSheetRevisionStatusTab('approved');
      showToast?.(
        forwardedNcCount > 0
          ? `✓ Check Sheet Revision Approved by ${approverName} — ${forwardedNcCount} NC observation(s) forwarded to NC-List → Weekly`
          : `✓ Check Sheet Revision Approved by ${approverName} — Live sheet updated & previous moved to Old Procedures`
      );
      return true;
    } catch (err) {
      if (err?.status === 404) {
        await refreshCheckSheetRevisions(rev.unit);
      }
      showToast?.(err?.message || 'Failed to approve Check Sheet revision');
      return false;
    }
  };

  const handleRejectCheckSheetRevision = async (rev, reason) => {
    if (!currentAuditUser.isAdmin || !rev || !String(reason || '').trim()) return false;
    const revKey = rev.id || rev.dbId;
    if (!revKey) return false;
    const rejectorName = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    try {
      await processAuditApi.rejectRevision(revKey, reason);
      if (rev?.snapshotMeta?.isNewProcessWiseSheet) {
        const snap = rev.snapshotValues || {};
        const newProcessSheet = {
          id: rev.docId || `proc_wise_${Date.now()}`,
          title: String(snap.processName || rev.title || 'Process Sheet').trim(),
          processName: String(snap.processName || rev.title || '').trim(),
          code: String(snap.refCode || rev.code || '').trim(),
          revNo: String(snap.revNo || rev.revNo || '01').trim(),
          department: String(snap.department || '').trim(),
          checkpoints: Array.isArray(snap.checkPoints) ? snap.checkPoints : [],
          sheetData: snap,
          unit: rev.unit || selectedUnit || 'Bawal',
          approvalStatus: 'Approved',
        };
        setCustomProcessWiseSheets((prev) => [
          newProcessSheet,
          ...prev.filter((s) => s.id !== newProcessSheet.id),
        ]);
      }
      setCheckSheetRevisions((prev) =>
        prev.map((r) =>
          r.id === rev.id
            ? { ...r, status: 'Rejected', approvedByName: rejectorName, reviewedAt: actionDateTime, rejectionReason: reason }
            : r
        )
      );
      setCheckSheetRevisionStatusTab('rejected');
      showToast?.(`Check Sheet Revision Rejected by ${rejectorName}`);
      return true;
    } catch (err) {
      if (err?.status === 404) {
        await refreshCheckSheetRevisions(rev.unit);
      }
      showToast?.(err?.message || 'Failed to reject Check Sheet revision');
      return false;
    }
  };

  const getAuditorPlanDocStatus = (doc) => {
    if (!doc) return 'Pending';
    if (doc.isRevisionSnapshot) return doc.revisionStatus || 'Pending';
    const unitKey = doc.unit || selectedUnit || 'All';
    try {
      const map = JSON.parse(localStorage.getItem(`auditor_plan_yearly_status_${unitKey}`)) || {};
      if (map[doc.id]?.status) return map[doc.id].status;
    } catch { }
    return doc.sheetStatus || 'Pending';
  };

  const updateAuditorPlanSheetDecision = (doc, nextStatus, reason = '', stepAddress = null) => {
    if (!doc || !currentAuditUser.isAdmin) return;
    const isWeekly = doc.planLayout === 'weekly';
    const checkedAddr = isWeekly ? 'F58' : 'F57';
    const approvedAddr = isWeekly ? 'L58' : 'P57';
    const unitKey = doc.unit || selectedUnit || 'All';
    const reviewer = getLoggedInActorLabel();
    const actionDateTime = new Date().toLocaleString('en-GB');
    const addr = [checkedAddr, approvedAddr].includes(stepAddress) ? stepAddress : approvedAddr;
    if (isStampedVal(docValues?.[addr])) return;
    if (nextStatus === 'Approved' && addr === approvedAddr && !String(docValues?.[checkedAddr] || '').startsWith('Approved | ')) return;
    const stampValue =
      nextStatus === 'Approved'
        ? `Approved | ${reviewer} | ${actionDateTime}`
        : `Rejected | ${reviewer} | ${actionDateTime}\nReason : ${String(reason || '').trim()}`;

    const nextValues = { ...docValues, [addr]: stampValue };
    setDocValues(nextValues);
    const targetDocId = doc.docSnapshotId || doc.id;
    try {
      localStorage.setItem(`process_audit_doc_v3_${doc.id}`, JSON.stringify(nextValues));
      if (targetDocId !== doc.id) {
        localStorage.setItem(`process_audit_doc_v3_${targetDocId}`, JSON.stringify(nextValues));
      }
      if (doc.isDefault) {
        localStorage.setItem(`process_audit_${doc.formKey}`, JSON.stringify(nextValues));
      }
    } catch { }

    // Step 1 (Checked By) Approved: stay Pending until Step 2 (Approved By) is also Approved
    if (nextStatus === 'Approved' && addr === checkedAddr) {
      showToast?.(`âœ“ Checked By Approved by ${reviewer} â€” awaiting Approved By`);
      return;
    }

    // Finalize Approved (after F57 + P57) or Rejected (from either F57 or P57)
    try {
      const key = `auditor_plan_yearly_status_${unitKey}`;
      const map = JSON.parse(localStorage.getItem(key)) || {};
      map[targetDocId] = { status: nextStatus, reviewedBy: reviewer, reviewedAt: actionDateTime, rejectionReason: reason };
      localStorage.setItem(key, JSON.stringify(map));
    } catch { }

    const revs = loadAuditorPlanRevisions();
    const matchedRev = revs.find(
      (r) =>
        r.id === doc.id ||
        (r.scope === 'yearly' && (r.docSnapshot?.id === targetDocId || r.sourceKey === `yearly:${unitKey}:${targetDocId}`))
    );
    const updatedRevs = revs.map((r) => {
      const isMatch =
        r.id === doc.id ||
        (r.scope === 'yearly' && (r.docSnapshot?.id === targetDocId || r.sourceKey === `yearly:${unitKey}:${targetDocId}`));
      return isMatch
        ? {
            ...r,
            status: nextStatus,
            reviewedBy: reviewer,
            reviewedAt: actionDateTime,
            rejectionReason: reason,
            valuesSnapshot: nextValues,
          }
        : r;
    });
    saveAuditorPlanRevisions(updatedRevs);

    const revApiKey = matchedRev?.dbId || matchedRev?.id || doc.id;
    if (nextStatus === 'Approved') {
      processAuditApi.approveRevision(revApiKey, { snapshotValues: nextValues }).catch(() => {});
    } else if (nextStatus === 'Rejected') {
      processAuditApi.rejectRevision(revApiKey, reason, { snapshotValues: nextValues }).catch(() => {});
    }

    setActiveDoc(null);
    setActiveTab('auditer-plan');
    setAuditorPlanSection('revision');
    setAuditorPlanRevisionStatusTab(nextStatus === 'Approved' ? 'approved' : 'rejected');

    showToast?.(
      nextStatus === 'Approved'
        ? `âœ“ Auditor Plan Approved by ${reviewer}`
        : `Auditor Plan Rejected by ${reviewer}`
    );
  };

  const handleCreateDocument = (newDocData) => {
    const id = `doc_${newDocData.formKey.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
    const newDoc = {
      ...newDocData,
      blankCheckSheet: newDocData.formKey === 'Process Audit Check Sheet',
      id,
      unit: newDocData.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Prepare initial cells
    const initialCells = {};
    if (newDoc.formKey === 'Auditer Plan') {
      initialCells['E1'] = newDoc.title || `PROCESS AUDIT PLAN - ${newDoc.year}`;
      initialCells['G2'] = String(newDoc.year || 2026);
      initialCells['A1'] = `Updation Date: ${newDoc.revDate || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    } else if (newDoc.formKey === 'Auditer List') {
      initialCells['A5'] = newDoc.title || `List for Process Auditors - ${newDoc.year || 2026}`;
      initialCells['R4'] = `Rev Date: ${newDoc.revDate || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
    }

    try {
      localStorage.setItem(`process_audit_doc_v3_${id}`, JSON.stringify(initialCells));
    } catch (e) { }

    if (newDoc.formKey === 'Auditer Plan') {
      const targetUnit = newDoc.unit;
      let yearlyStatuses = {};
      try {
        yearlyStatuses = JSON.parse(localStorage.getItem(`auditor_plan_yearly_status_${targetUnit || 'All'}`)) || {};
      } catch { }
      const olderYearlyDocs = documents.filter(
        (d) => d.formKey === 'Auditer Plan' && (d.unit === targetUnit || d.unit === 'All Units')
      );
      olderYearlyDocs.forEach((oldDoc) => {
        const stObj = yearlyStatuses[oldDoc.id] || {};
        const revId = `rev_yearly_${oldDoc.id}_${Date.now()}`;
        const oldValues = readDocValues(oldDoc);
        try {
          localStorage.setItem(`process_audit_doc_v3_${revId}`, JSON.stringify(oldValues));
        } catch { }
        pushAuditorPlanRevision({
          id: revId,
          unit: targetUnit,
          scope: 'yearly',
          title: oldDoc.title || `PROCESS AUDIT PLAN - ${oldDoc.year || 2026}`,
          code: oldDoc.code || `PLAN-${oldDoc.year || 2026}`,
          year: oldDoc.year || 2026,
          status: stObj.status || oldDoc.sheetStatus || 'Pending',
          reviewedBy: stObj.reviewedBy || '',
          archivedAt: new Date().toLocaleString('en-GB'),
          docSnapshot: oldDoc,
        });
      });
      setDocuments((prev) => [
        { ...newDoc, sheetStatus: 'Pending' },
        ...prev.filter((d) => !(d.formKey === 'Auditer Plan' && d.unit === targetUnit)),
      ]);
    } else {
      setDocuments((prev) => [newDoc, ...prev]);
    }
    setIsCreateModalOpen(false);
    setActiveDoc(newDoc); // Immediately open the created plan in full-screen!
    showToast?.(`Created ${newDoc.title}`);
  };

  const handleDuplicateDocument = (docToCopy) => {
    const nextYear = docToCopy.year ? Number(docToCopy.year) + 1 : 2027;
    const title = docToCopy.formKey === 'Auditer Plan'
      ? `PROCESS AUDIT PLAN - ${nextYear}`
      : `${docToCopy.title} (Copy)`;
    const id = `doc_${docToCopy.formKey.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}`;
    const newDoc = {
      ...docToCopy,
      blankCheckSheet: docToCopy.formKey === 'Process Audit Check Sheet',
      id,
      title,
      year: nextYear,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      code: `PLAN-${nextYear}`,
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sourceValues = readDocValues(docToCopy);
    const newValues = { ...sourceValues };
    if (newDoc.formKey === 'Auditer Plan') {
      newValues['E1'] = title;
      newValues['G2'] = String(nextYear);
    }

    try {
      localStorage.setItem(`process_audit_doc_${id}`, JSON.stringify(newValues));
    } catch (e) { }

    setDocuments((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated as ${newDoc.title}`);
  };

  const handleDuplicatePfmea = (docToCopy) => {
    const newDoc = {
      ...docToCopy,
      id: `pfmea_${Date.now()}`,
      title: `${docToCopy.title} (Copy)`,
      code: `${docToCopy.code || 'PFMEA'}-COPY`,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setPfmeaDocs((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated ${docToCopy.title}`);
  };

  const handleDeletePfmea = (docId) => {
    const docToDelete = pfmeaDocs.find((d) => d.id === docId);
    if (!docToDelete) return;
    if (window.confirm(`Are you sure you want to delete "${docToDelete.title}"?`)) {
      setPfmeaDocs((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`pfmea_sheet_${docId}`);
      } catch (e) { }
      if (activePfmeaDoc?.id === docId) {
        setActivePfmeaDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const handleDuplicateControlPlan = (docToCopy) => {
    const newDocId = `cp_sheet_${Date.now()}`;
    const newDoc = {
      ...docToCopy,
      id: newDocId,
      title: `${docToCopy.title} (Copy)`,
      code: `${docToCopy.code || docToCopy.controlPlanNo || 'CP'}-COPY`,
      controlPlanNo: `${docToCopy.controlPlanNo || 'CP'}-COPY`,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    loadControlPlanSheet(docToCopy.id).then((sourceData) => {
      if (sourceData) {
        saveControlPlanSheet(newDocId, {
          ...sourceData,
          id: newDocId,
        }).catch(console.warn);
      }
    });
    setControlPlanDocs((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated ${docToCopy.title}`);
  };

  const handleDeleteControlPlan = (docId) => {
    const docToDelete = controlPlanDocs.find((d) => d.id === docId);
    if (!docToDelete) return;
    if (window.confirm(`Are you sure you want to delete "${docToDelete.title}"?`)) {
      setControlPlanDocs((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`control_plan_sheet_${docId}`);
      } catch (e) { }
      if (activeControlPlanDoc?.id === docId) {
        setActiveControlPlanDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const handleDuplicateProcessFlowChart = (docToCopy) => {
    const newDocId = `pfc_sheet_${Date.now()}`;
    const newDoc = {
      ...docToCopy,
      id: newDocId,
      title: `${docToCopy.title} (Copy)`,
      code: `${docToCopy.code || docToCopy.pfcNo || 'PFC'}-COPY`,
      pfcNo: `${docToCopy.pfcNo || 'PFC'}-COPY`,
      unit: docToCopy.unit || selectedUnit || 'Bawal',
      isDefault: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    loadProcessFlowChartSheet(docToCopy.id).then((sourceData) => {
      if (sourceData) {
        saveProcessFlowChartSheet(newDocId, {
          ...sourceData,
          id: newDocId,
        }).catch(console.warn);
      }
    });
    setProcessFlowChartDocs((prev) => [newDoc, ...prev]);
    showToast?.(`Duplicated ${docToCopy.title}`);
  };

  const handleDeleteProcessFlowChart = (docId) => {
    const docToDelete = processFlowChartDocs.find((d) => d.id === docId);
    if (!docToDelete) return;
    if (window.confirm(`Are you sure you want to delete "${docToDelete.title}"?`)) {
      setProcessFlowChartDocs((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`pfc_sheet_${docId}`);
      } catch (e) { }
      if (activeProcessFlowChartDoc?.id === docId) {
        setActiveProcessFlowChartDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const handleDeleteDocument = (docId) => {
    const docToDelete = documents.find((d) => d.id === docId);
    if (!docToDelete || docToDelete.isDefault) return;
    if (confirmFormDeletion(docToDelete.title)) {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      try {
        localStorage.removeItem(`process_audit_doc_${docId}`);
      } catch (e) { }
      if (activeDoc?.id === docId) {
        setActiveDoc(null);
      }
      showToast?.(`Deleted ${docToDelete.title}`);
    }
  };

  const PROCESS_AUDIT_TABS = [
    { id: 'procedure', label: 'Procedure Audit' },
    { id: 'auditer-list', label: 'Auditor List' },
    { id: 'auditer-plan', label: 'Auditor Plan' },
    { id: 'check-sheet', label: 'Process Audit Check Sheet' },
    { id: 'nc-list', label: 'NC - List' },
    { id: 'pfmea', label: 'PFMEA' },
    { id: 'control-plan', label: 'Control Plan YHB Floor' },
    { id: 'process-flow-chart', label: 'Process Flow Chart' },
  ];

  // Filtered documents for current tab
  const currentTabDocuments = useMemo(() => {
    if (activeTab === 'process-flow-chart') {
      let list = processFlowChartDocs;
      if (selectedUnit) {
        list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(
          (d) =>
            d.title?.toLowerCase().includes(q) ||
            d.code?.toLowerCase().includes(q) ||
            d.pfcNo?.toLowerCase().includes(q) ||
            d.partNumber?.toLowerCase().includes(q) ||
            d.partName?.toLowerCase().includes(q) ||
            d.description?.toLowerCase().includes(q)
        );
      }
      return list;
    }
    if (activeTab === 'control-plan') {
      let list = controlPlanDocs;
      if (selectedUnit) {
        list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(
          (d) =>
            d.title?.toLowerCase().includes(q) ||
            d.code?.toLowerCase().includes(q) ||
            d.controlPlanNo?.toLowerCase().includes(q) ||
            d.partNumber?.toLowerCase().includes(q) ||
            d.partName?.toLowerCase().includes(q) ||
            d.description?.toLowerCase().includes(q)
        );
      }
      return list;
    }
    if (activeTab === 'pfmea') {
      let list = pfmeaDocs;
      if (selectedUnit) {
        list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(
          (d) =>
            d.title?.toLowerCase().includes(q) ||
            d.code?.toLowerCase().includes(q) ||
            d.description?.toLowerCase().includes(q) ||
            d.metadata?.modelYearPlatform?.toLowerCase().includes(q)
        );
      }
      return list;
    }
    let list = documents.filter((d) => d.folderId === activeTab);
    if (selectedUnit) {
      list = list.filter((d) => !d.unit || d.unit === 'All Units' || d.unit === selectedUnit);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (d) =>
          d.title?.toLowerCase().includes(q) ||
          d.code?.toLowerCase().includes(q) ||
          String(d.year || '').includes(q) ||
          d.description?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [documents, pfmeaDocs, controlPlanDocs, activeTab, selectedUnit, searchQuery]);

  // Export current tab data
  const handleExportCurrentTab = () => {
    if (!selectedUnit) {
      showToast?.('Please select a unit first');
      return;
    }
    const tabItem = PROCESS_AUDIT_TABS.find((t) => t.id === activeTab);
    const tabName = tabItem?.label || 'Audit';

    if (activeTab === 'nc-list') {
      showToast?.(`âœ“ Exported NC List data for ${selectedUnit}`);
      return;
    }

    if (currentTabDocuments.length === 0) {
      showToast?.('No records to export');
      return;
    }

    const headers = ['S.No', 'Document Title', 'Reference Code', 'Revision Date', 'Year', 'Unit', 'Type'];
    const rows = currentTabDocuments.map((doc, idx) => [
      idx + 1,
      `"${(doc.title || '').replace(/"/g, '""')}"`,
      `"${(doc.code || '').replace(/"/g, '""')}"`,
      `"${doc.revDate || ''}"`,
      `"${doc.year || ''}"`,
      `"${doc.unit || selectedUnit}"`,
      `"${doc.isDefault ? 'Standard' : 'Custom'}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ProcessAudit_${tabName.replace(/\s+/g, '_')}_${selectedUnit}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast?.(`âœ“ Exported ${tabName} to CSV`);
  };

  // PFMEA full-screen sheet view
  if (activePfmeaDoc) {
    return (
      <PfmeaSheet
        key={activePfmeaDoc.id}
        doc={activePfmeaDoc}
        onBack={() => setActivePfmeaDoc(null)}
        showToast={showToast}
      />
    );
  }

  // Control Plan YHB Floor full-screen sheet view
  // Process Flow Chart full-screen sheet view
  if (activeProcessFlowChartDoc) {
    return (
      <ProcessFlowChartSheet
        key={activeProcessFlowChartDoc.id}
        doc={activeProcessFlowChartDoc}
        readOnly={true}
        onBack={() => setActiveProcessFlowChartDoc(null)}
        showToast={showToast}
      />
    );
  }

  // Control Plan YHB Floor full-screen sheet view
  if (activeControlPlanDoc) {
    return (
      <ControlPlanSheet
        key={activeControlPlanDoc.id}
        doc={activeControlPlanDoc}
        onBack={() => setActiveControlPlanDoc(null)}
        showToast={showToast}
      />
    );
  }

  // Full-screen form view: only back button helps to navigate, navbar & sidebar hidden
  const procExcelDraftKeyRef = useRef('');

  const applySavedProcExcel = async (draftKey) => {
    if (!draftKey) return;
    try {
      const savedBuffer = await loadProcExcelResult(draftKey);
      if (!savedBuffer) return;
      const form = sourceForms['Procedure'];
      if (!form) return;
      setDocValues((prevVals) => {
        const { nextValues } = extractProcedureValuesFromBuffer(savedBuffer, form, prevVals);
        if (activeDoc?.id) {
          setLiveDocumentsByKey((prevDocs) => ({
            ...prevDocs,
            [activeDoc.id]: {
              ...(prevDocs[activeDoc.id] || {}),
              sheetValues: nextValues,
            },
          }));
        }
        return nextValues;
      });
      const unit = activeDoc?.unit || selectedUnit || 'Bawal';
      setProcPendingRevision((prev) => prev || getNextProcedureRevMeta(unit));
      setIsProcEditOpen(true);
      await clearProcExcelEntries(draftKey);
      procExcelDraftKeyRef.current = '';
      showToast?.('✓ Saved Excel changes to Procedure Audit. Fill mandatory Revision fields to Submit & Mail.');
    } catch (err) {
      console.error('Failed to apply saved Excel changes to Procedure Audit:', err);
    }
  };

  useEffect(() => {
    const onStorage = (e) => {
      const key = procExcelDraftKeyRef.current;
      if (key && e.key === `proc_audit_excel_saved_${key}`) {
        applySavedProcExcel(key);
      }
    };
    const onFocus = () => {
      const key = procExcelDraftKeyRef.current;
      if (key) applySavedProcExcel(key);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
    };
  }, [activeDoc?.id, activeDoc?.unit, selectedUnit]);

  const [procExcelEditor, setProcExcelEditor] = useState({ isOpen: false, buffer: null, isSaving: false });

  const handleOpenProcExcelEditor = async () => {
    const form = sourceForms['Procedure'];
    if (!form) return;
    try {
      const buffer = await buildProcedureWorkbookBuffer(form, docValues);
      setProcExcelEditor({ isOpen: true, buffer, isSaving: false });
    } catch (err) {
      console.error('Failed to open Procedure Excel Editor:', err);
      showToast?.('Failed to open Real Excel Editor');
    }
  };

  const handleSaveInlineProcExcel = async (editedBuffer) => {
    const form = sourceForms['Procedure'];
    if (!form || !editedBuffer) return;
    setProcExcelEditor((prev) => ({ ...prev, isSaving: true }));
    try {
      setDocValues((prevVals) => {
        const { nextValues } = extractProcedureValuesFromBuffer(editedBuffer, form, prevVals);
        if (activeDoc?.id) {
          setLiveDocumentsByKey((prevDocs) => ({
            ...prevDocs,
            [activeDoc.id]: {
              ...(prevDocs[activeDoc.id] || {}),
              sheetValues: nextValues,
            },
          }));
        }
        return nextValues;
      });
      const unit = activeDoc?.unit || selectedUnit || 'Bawal';
      setProcPendingRevision((prev) => prev || getNextProcedureRevMeta(unit));
      setIsProcEditOpen(true);
      setProcExcelEditor({ isOpen: false, buffer: null, isSaving: false });
      showToast?.('✓ Saved Excel changes to Procedure Audit. Fill mandatory Revision fields to Submit & Mail.');
    } catch (err) {
      console.error('Failed to apply saved Excel changes to Procedure Audit:', err);
      setProcExcelEditor((prev) => ({ ...prev, isSaving: false }));
      showToast?.(err?.message || 'Failed to save changes to Procedure Audit.');
    }
  };

  const handleSubmitAuditorPlanDoc = () => {
    if (!activeDoc) return;
    const unit = activeDoc.unit || selectedUnit || 'Bawal';
    if (auditorPlanEditMode === 'edit-sheet') {
      const hasRev = Boolean(
        auditorPlanPendingRevision &&
        String(auditorPlanPendingRevision.revNo || '').trim() &&
        String(auditorPlanPendingRevision.revDate || '').trim() &&
        String(auditorPlanPendingRevision.affectedSection || '').trim() &&
        String(auditorPlanPendingRevision.changeDetails || '').trim()
      );
      if (!hasRev) {
        showToast?.('⚠ Please fill mandatory Revision Records fields (Affected Sr. No. / page and Change Details) before submitting.');
        return;
      }
    }

    setLiveDocumentsByKey((prev) => ({
      ...prev,
      [activeDoc.id]: { ...(prev[activeDoc.id] || {}), sheetValues: { ...docValues } },
    }));
    processAuditApi.upsertAuditorPlanEntry(String(activeDoc.id), {
      unit,
      scope: activeDoc.planLayout || 'yearly',
      title: activeDoc.title || 'PROCESS AUDIT PLAN',
      code: activeDoc.code || '',
      sheetValues: { ...docValues },
    }).catch((err) => console.warn('Auditor plan DB save warning:', err));

    if (auditorPlanEditMode === 'edit-sheet' && auditorPlanPendingRevision) {
      setAuditorPlanDynamicRevisionsByUnit((prev) => ({
        ...prev,
        [unit]: [...(prev[unit] || []), { ...auditorPlanPendingRevision }],
      }));
    }

    const actorName = getLoggedInActorLabel();
    const layout = activeDoc.planLayout || 'yearly';
    const scope = layout === 'weekly' ? 'today' : 'yearly';
    const snapshotCopy = { ...docValues };
    const revEntry = {
      id: `ap_rev_${Date.now()}`,
      unit,
      docId: activeDoc.id,
      scope,
      title: activeDoc.title || 'Auditor Plan',
      code: activeDoc.code || 'FRM-WH-QA-137',
      planLayout: layout,
      periodLabel: activeDoc.periodLabel || '',
      submittedBy: actorName,
      submittedAt: new Date().toLocaleString('en-GB'),
      status: 'Pending',
      pendingRevisionRecord: auditorPlanEditMode === 'edit-sheet' && auditorPlanPendingRevision ? { ...auditorPlanPendingRevision } : null,
      valuesSnapshot: snapshotCopy,
      docSnapshot: {
        ...activeDoc,
        planLayout: layout,
        periodLabel: activeDoc.periodLabel || '',
        valuesSnapshot: snapshotCopy,
      },
    };
    pushAuditorPlanRevision(revEntry);
    auditorPlanBaselineValuesRef.current = { ...docValues };
    setAuditorPlanPendingRevision(null);
    setAuditorPlanEditMode(null);
    setAuditorPlanEditMenuOpen(false);
    showToast?.('✓ Auditor Plan submitted to Revision -> Pending');
    setSendMailModalState({
      isOpen: true,
      title: activeDoc.title || 'Auditor Plan',
      sheetMeta: {
        id: revEntry.id,
        title: revEntry.title,
        code: revEntry.code,
        unit,
        formKey: 'Auditer Plan',
        submittedBy: actorName,
        submittedAt: revEntry.submittedAt,
      },
    });
  };

  const renderProcEffectiveModal = () => (
    <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div>
            <h3 className="text-base font-bold text-slate-900">Procedure Approval Effective Details</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Fill the effective date, time, and approver name for this approved Procedure Audit sheet.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setProcEffectiveModal({ isOpen: false, targetRev: null, effectedOn: '', effectedFrom: '', effectedBy: '' })}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const target = procEffectiveModal.targetRev;
            const details = {
              effectedOn: procEffectiveModal.effectedOn,
              effectedFrom: procEffectiveModal.effectedFrom,
              effectedBy: procEffectiveModal.effectedBy,
            };
            setProcEffectiveModal({ isOpen: false, targetRev: null, effectedOn: '', effectedFrom: '', effectedBy: '' });
            handleApproveProcedure(target, 'G9', details);
          }}
          className="p-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Effected on (Approved Date) <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={procEffectiveModal.effectedOn}
              onChange={(e) => setProcEffectiveModal((p) => ({ ...p, effectedOn: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Effected from (Approved Time) <span className="text-rose-500">*</span>
            </label>
            <input
              type="time"
              required
              value={procEffectiveModal.effectedFrom}
              onChange={(e) => setProcEffectiveModal((p) => ({ ...p, effectedFrom: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Effected by (Approved By Name) <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={procEffectiveModal.effectedBy}
              onChange={(e) => setProcEffectiveModal((p) => ({ ...p, effectedBy: e.target.value }))}
              placeholder="Enter Approver Name"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProcEffectiveModal({ isOpen: false, targetRev: null, effectedOn: '', effectedFrom: '', effectedBy: '' })}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer shadow-xs"
            >
              Confirm &amp; Approve
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (activeDoc) {
    if (activeDoc.folderId === 'check-sheet' || activeDoc.formKey === 'Process Audit Check Sheet') {
      return (
        <ProcessAuditCheckSheet
          key={activeDoc.id}
          doc={activeDoc}
          onBack={() => setActiveDoc(null)}
          selectedUnit={selectedUnit}
          showToast={showToast}
          onCheckSheetSubmitted={handleCheckSheetSubmitted}
        />
      );
    }

    if (procExcelEditor.isOpen && activeDoc.formKey === 'Procedure') {
      return (
        <main className="fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-50">
          <header className="bg-[#217346] text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setProcExcelEditor({ isOpen: false, buffer: null, isSaving: false })}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
                title="Return to Procedure Audit"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Procedure Audit</span>
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <h1 className="text-sm font-bold truncate">
                    {activeDoc?.title || 'Procedure Audit Sheet'}
                  </h1>
                  <p className="text-[11px] text-emerald-100">
                    Real Excel Editor — Click &quot;Save to Procedure Audit&quot; on the top right after editing
                  </p>
                </div>
              </div>
            </div>
          </header>
          <div className="flex-1 p-3 flex flex-col min-h-0">
            <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <InlineExcelClone
                initialWorkbookBuffer={procExcelEditor.buffer}
                readOnly={false}
                onSaveToPtm={handleSaveInlineProcExcel}
                isSavingToPtm={procExcelEditor.isSaving}
                saveToPtmLabel="Save to Procedure Audit"
              />
            </div>
          </div>
        </main>
      );
    }

    const activeFolder = FOLDERS.find((f) => f.id === activeDoc.folderId) || FOLDERS[2];
    const formConfig =
      activeDoc.formKey === 'Auditer Plan' && activeDoc.planLayout === 'weekly'
        ? buildWeeklyAuditPlanForm(sourceForms[activeDoc.formKey], activeDoc.periodLabel || 'May-26')
        : sourceForms[activeDoc.formKey];

    return (
      <main className="fixed inset-0 z-[200] flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
        <header className="flex min-h-13 flex-wrap gap-2 py-2 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 md:px-5 shadow-xs z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                const shouldConfirmUnsaved =
                  (activeDoc.formKey === 'Auditer List' && auditorEditMode === 'user' && hasAuditorUnsavedChanges) ||
                  (activeDoc.formKey === 'Auditer Plan' && auditorPlanEditMode === 'create-plan' && hasAuditorPlanUnsavedChanges);
                if (shouldConfirmUnsaved) {
                  flushAuditorPlanAutoSave();
                  setUnsavedBackModalOpen(true);
                  return;
                }
                flushAuditorPlanAutoSave();
                setActiveDoc(null);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 hover:text-slate-900 transition active:scale-95 cursor-pointer shadow-xs"
              title="Back"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
          </div>

          {activeDoc.formKey !== 'Procedure' && activeDoc.formKey !== 'Auditer List' && (
            <div className="flex items-center gap-2">
              <div className="hidden lg:flex items-center gap-1 text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-1 rounded-md border border-emerald-200">
                <CheckCircle2 className="h-3 w-3" />
                <span>Auto-saved</span>
              </div>
            </div>
          )}
          {activeDoc.formKey === 'Procedure' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenProcExcelEditor}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shadow-xs ${isProcEditOpen
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                title="Open Real Excel Editor to edit Procedure Audit sheet"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>

              {isProcEditOpen && (
                <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200 bg-slate-50/90 shadow-xs">
                  {/* Shapes Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setProcShapesMenuOpen((v) => !v)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      title="Add Shapes"
                    >
                      <Square className="h-3.5 w-3.5 text-blue-600" />
                      <span>Shapes</span>
                      <ChevronDown className="h-3 w-3 text-slate-400" />
                    </button>
                    {procShapesMenuOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-44 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-50">
                        {[
                          { type: 'square', label: 'Square', Icon: Square },
                          { type: 'rectangle', label: 'Rectangle', Icon: RectangleHorizontal },
                          { type: 'rounded', label: 'Rounded Box', Icon: RectangleHorizontal },
                          { type: 'diamond', label: 'Diamond', Icon: Diamond },
                          { type: 'circle', label: 'Circle', Icon: Circle },
                          { type: 'arrow-right', label: 'Arrow (Right)', Icon: MoveRight },
                          { type: 'arrow-down', label: 'Arrow (Down)', Icon: MoveDown },
                          { type: 'line', label: 'Line', Icon: Minus },
                        ].map(({ type, label, Icon }) => (
                          <button
                            key={type}
                            type="button"
                            onClick={() => {
                              setProcInsertShape({ type, nonce: Date.now() });
                              setProcShapesMenuOpen(false);
                              setProcDrawTool(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Text Box (Select & Drag-to-Draw) */}
                  <button
                    type="button"
                    onClick={() => {
                      setProcDrawTool((prev) => (prev === 'textbox' ? null : 'textbox'));
                      setProcShapesMenuOpen(false);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${procDrawTool === 'textbox'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    title="Click then drag on the sheet to draw a movable Text Box"
                  >
                    <Type className="h-3.5 w-3.5" />
                    <span>{procDrawTool === 'textbox' ? 'Drag on Sheet...' : 'Text Box'}</span>
                  </button>

                  <div className="h-5 w-px bg-slate-200 mx-0.5" />

                  {/* Text Colour Changer (applies to selected text) */}
                  <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5">
                    <Palette className="h-3.5 w-3.5 text-slate-500 mr-0.5" />
                    {['#000000', '#DC2626', '#2563EB', '#16A34A', '#D97706', '#7C3AED'].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setProcTextColor(col);
                          applySelectionFormat('foreColor', col);
                        }}
                        title={`Colour selected text (${col})`}
                        className={`w-4 h-4 rounded-full border cursor-pointer transition-transform hover:scale-110 ${procTextColor === col ? 'border-slate-900 ring-1 ring-slate-400' : 'border-slate-300'
                          }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                    <label
                      onMouseDown={(e) => e.preventDefault()}
                      title="Custom Text Colour"
                      className="relative flex items-center justify-center w-5 h-5 rounded cursor-pointer hover:bg-slate-100 text-[11px] font-bold text-slate-700"
                    >
                      <span style={{ borderBottom: `2.5px solid ${procTextColor}`, lineHeight: 1 }}>A</span>
                      <input
                        type="color"
                        value={procTextColor}
                        onChange={(e) => {
                          setProcTextColor(e.target.value);
                          applySelectionFormat('foreColor', e.target.value);
                        }}
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Font Family */}
                  <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5">
                    <select
                      value={procFontFamily}
                      onMouseDown={() => {
                        const sel = window.getSelection();
                        if (sel && sel.rangeCount > 0) {
                          window.__procSavedRange = sel.getRangeAt(0).cloneRange();
                        }
                      }}
                      onChange={(e) => {
                        const nextFont = e.target.value;
                        setProcFontFamily(nextFont);
                        applySelectionFormat('fontName', nextFont);
                      }}
                      className="text-xs font-semibold text-slate-700 bg-transparent outline-none cursor-pointer max-w-[105px]"
                      title="Font family"
                    >
                      {['Calibri', 'Arial', 'Times New Roman', 'Georgia', 'Verdana', 'Courier New'].map((fn) => (
                        <option key={fn} value={fn}>{fn}</option>
                      ))}
                    </select>
                  </div>

                  {/* Text Size Adjuster */}
                  <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 py-0.5">
                    <span className="text-[11px] font-semibold text-slate-500">Size</span>
                    <select
                      value={procTextSize}
                      onMouseDown={() => {
                        const sel = window.getSelection();
                        if (sel && sel.rangeCount > 0) {
                          window.__procSavedRange = sel.getRangeAt(0).cloneRange();
                        }
                      }}
                      onChange={(e) => {
                        const nextSize = e.target.value;
                        setProcTextSize(nextSize);
                        if (window.__procSavedRange) {
                          const sel = window.getSelection();
                          sel?.removeAllRanges();
                          sel?.addRange(window.__procSavedRange);
                        }
                        applySelectionFormat('fontSizePx', nextSize);
                      }}
                      className="text-xs font-semibold text-slate-700 bg-transparent outline-none cursor-pointer"
                      title="Adjust selected text size"
                    >
                      {['10', '11', '12', '14', '16', '18', '20', '24', '28'].map((sz) => (
                        <option key={sz} value={sz}>{sz}px</option>
                      ))}
                    </select>
                  </div>

                  {/* Bold, Italic, Underline, Strikethrough */}
                  <div className="flex items-center gap-0.5">
                    {[
                      { cmd: 'bold', title: 'Bold (Ctrl+B)', Icon: Bold },
                      { cmd: 'italic', title: 'Italic (Ctrl+I)', Icon: Italic },
                      { cmd: 'underline', title: 'Underline (Ctrl+U)', Icon: Underline },
                      { cmd: 'strikeThrough', title: 'Strikethrough', Icon: Strikethrough },
                    ].map(({ cmd, title, Icon }) => (
                      <button
                        key={cmd}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applySelectionFormat(cmd, null)}
                        className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        title={title}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>

                  {/* Highlight Colour */}
                  <label
                    onMouseDown={(e) => e.preventDefault()}
                    title="Text Highlight Colour"
                    className="relative flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Highlighter className="h-3.5 w-3.5" style={{ color: procHighlightColor === '#FEF08A' ? '#CA8A04' : procHighlightColor }} />
                    <input
                      type="color"
                      value={procHighlightColor}
                      onChange={(e) => {
                        setProcHighlightColor(e.target.value);
                        applySelectionFormat('hiliteColor', e.target.value);
                      }}
                      className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                    />
                  </label>

                  <div className="h-5 w-px bg-slate-200 mx-0.5" />

                  {/* Alignment */}
                  <div className="flex items-center gap-0.5">
                    {[
                      { cmd: 'justifyLeft', title: 'Align Left', Icon: AlignLeft },
                      { cmd: 'justifyCenter', title: 'Align Center', Icon: AlignCenter },
                      { cmd: 'justifyRight', title: 'Align Right', Icon: AlignRight },
                      { cmd: 'justifyFull', title: 'Justify', Icon: AlignJustify },
                    ].map(({ cmd, title, Icon }) => (
                      <button
                        key={cmd}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applySelectionFormat(cmd, null)}
                        className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        title={title}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>

                  {/* Lists & Indentation */}
                  <div className="flex items-center gap-0.5">
                    {[
                      { cmd: 'insertUnorderedList', title: 'Bulleted List', Icon: List },
                      { cmd: 'insertOrderedList', title: 'Numbered List', Icon: ListOrdered },
                      { cmd: 'indent', title: 'Increase Indent', Icon: IndentIncrease },
                      { cmd: 'outdent', title: 'Decrease Indent', Icon: IndentDecrease },
                    ].map(({ cmd, title, Icon }) => (
                      <button
                        key={cmd}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applySelectionFormat(cmd, null)}
                        className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        title={title}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>

                  {/* Undo, Redo, Clear Formatting */}
                  <div className="flex items-center gap-0.5">
                    {[
                      { cmd: 'undo', title: 'Undo', Icon: Undo2 },
                      { cmd: 'redo', title: 'Redo', Icon: Redo2 },
                      { cmd: 'removeFormat', title: 'Clear Formatting', Icon: RemoveFormatting },
                    ].map(({ cmd, title, Icon }) => (
                      <button
                        key={cmd}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => applySelectionFormat(cmd, null)}
                        className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        title={title}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    ))}
                  </div>

                  <div className="h-5 w-px bg-slate-200 mx-0.5" />

                  {/* Word Table Row Controls */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setProcRowAction({ type: 'insert-above', nonce: Date.now() })}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                      title="Insert new row above active row"
                    >
                      <Plus className="h-3 w-3 text-blue-600" />
                      <span>Row Above</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setProcRowAction({ type: 'insert-below', nonce: Date.now() })}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                      title="Insert new row below active row"
                    >
                      <Plus className="h-3 w-3 text-blue-600" />
                      <span>Row Below</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setProcRowAction({ type: 'delete', nonce: Date.now() })}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete active body row"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete Row</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleDirectSubmitAndMail}
                disabled={!canSubmitProcedure}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition ${canSubmitProcedure
                  ? 'bg-[#2563EB] hover:bg-blue-700 text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                title={
                  canSubmitProcedure
                    ? 'Submit Procedure for Approval'
                    : 'Click Edit, make changes, and fill mandatory Revision Records fields to unlock Submit & Mail'
                }
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit &amp; Mail</span>
              </button>
            </div>
          )}
          {activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAuditorEditMenuOpen((prev) => !prev)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shadow-xs ${auditorEditMode
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  title="Select editing mode"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{auditorEditMode === 'user' ? 'Edit: User' : auditorEditMode === 'sheet' ? 'Edit: Sheet' : 'Edit'}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {auditorEditMenuOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-40 rounded-xl border border-slate-200 bg-white shadow-lg py-1 z-50">
                    <button
                      type="button"
                      onClick={() => {
                        setAuditorEditMode('user');
                        setAuditorEditMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorEditMode === 'user' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}
                    >
                      <span>User</span>
                      {auditorEditMode === 'user' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuditorEditMode('sheet');
                        setAuditorEditMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorEditMode === 'sheet' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}
                    >
                      <span>Sheet</span>
                      {auditorEditMode === 'sheet' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleAuditorDirectSubmitAndMail}
                disabled={!canSubmitAuditorList}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition ${canSubmitAuditorList
                  ? 'bg-[#2563EB] hover:bg-blue-700 text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                title={
                  canSubmitAuditorList
                    ? 'Submit Sheet'
                    : auditorEditMode === 'user'
                      ? 'Make changes in User sections to enable Submit Sheet'
                      : 'Select Edit -> User or Sheet, make changes, and fill required fields'
                }
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit Sheet</span>
              </button>
            </div>
          )}
          {activeDoc.formKey === 'Auditer Plan' && (
            <div className="flex flex-wrap items-center gap-2">
              {!activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && (
                <>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setAuditorPlanEditMenuOpen((prev) => !prev)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shadow-xs ${auditorPlanEditMode
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      title="Select Auditor Plan editing mode"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>
                        {auditorPlanEditMode === 'create-plan'
                          ? 'Edit: Create Plan'
                          : auditorPlanEditMode === 'edit-sheet'
                            ? 'Edit: Edit Sheet'
                            : 'Edit'}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                    {auditorPlanEditMenuOpen && (
                      <div className="absolute left-0 top-full mt-1.5 w-44 rounded-xl border border-slate-200 bg-white shadow-lg py-1 z-50">
                        <button
                          type="button"
                          onClick={() => {
                            setAuditorPlanEditMode('create-plan');
                            setAuditorPlanEditMenuOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorPlanEditMode === 'create-plan' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}
                        >
                          <span>Create Plan</span>
                          {auditorPlanEditMode === 'create-plan' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAuditorPlanEditMode('edit-sheet');
                            setAuditorPlanEditMenuOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorPlanEditMode === 'edit-sheet' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}
                        >
                          <span>Edit Sheet</span>
                          {auditorPlanEditMode === 'edit-sheet' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSubmitAuditorPlanDoc}
                    disabled={
                      !auditorPlanEditMode ||
                      (auditorPlanEditMode === 'edit-sheet' &&
                        !(
                          auditorPlanPendingRevision &&
                          String(auditorPlanPendingRevision.revNo || '').trim() &&
                          String(auditorPlanPendingRevision.revDate || '').trim() &&
                          String(auditorPlanPendingRevision.affectedSection || '').trim() &&
                          String(auditorPlanPendingRevision.changeDetails || '').trim()
                        ))
                    }
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-xs transition ${
                      auditorPlanEditMode &&
                      (auditorPlanEditMode === 'create-plan' ||
                        (auditorPlanPendingRevision &&
                          String(auditorPlanPendingRevision.revNo || '').trim() &&
                          String(auditorPlanPendingRevision.revDate || '').trim() &&
                          String(auditorPlanPendingRevision.affectedSection || '').trim() &&
                          String(auditorPlanPendingRevision.changeDetails || '').trim()))
                        ? 'bg-[#2563EB] hover:bg-blue-700 text-white active:scale-95 cursor-pointer'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                    title="Submit Sheet"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit Sheet</span>
                  </button>
                </>
              )}
              <SubNavTabs currentView={activeDoc.planLayout === 'weekly' ? 'today' : 'yearly'} onViewChange={view => {
                setAuditorPlanView(view);
                setActiveTab('auditer-plan');
                setActiveDoc(null);
              }} />
            </div>
          )}
          <FormZoomControls propertyOnly /></header>

        <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden p-2 md:p-3">
          <EditableSheet
            key={activeDoc.id}
            name={activeDoc.formKey}
            form={formConfig}
            documentId={activeDoc.id}
            values={docValues}
            onCellChange={handleCellChange}
            readOnly={
              activeDoc.formKey === 'Procedure'
                ? Boolean(activeDoc.isRevisionSnapshot || activeDoc.isOldProcedure || !isProcEditOpen)
                : activeDoc.formKey === 'Auditer List'
                  ? Boolean(activeDoc.isRevisionSnapshot || activeDoc.isOldProcedure || !auditorEditMode)
                  : activeDoc.formKey === 'Auditer Plan'
                    ? Boolean(activeDoc.isRevisionSnapshot || activeDoc.isOldProcedure || !auditorPlanEditMode)
                    : Boolean(activeDoc.isRevisionSnapshot || activeDoc.isOldProcedure)
            }
            editMode={
              activeDoc.formKey === 'Auditer List'
                ? auditorEditMode
                : activeDoc.formKey === 'Auditer Plan'
                  ? auditorPlanEditMode
                  : null
            }
            employees={allEmployees}
            isRevisionSnapshot={Boolean(activeDoc.isRevisionSnapshot)}
            canApprovePendingRevision={
              activeDoc.formKey === 'Auditer Plan'
                ? (() => {
                  if (!activeDoc.isRevisionSnapshot || activeDoc.revisionStatus !== 'Pending') return false;
                  const cAddr = activeDoc.planLayout === 'weekly' ? 'F58' : 'F57';
                  const aAddr = activeDoc.planLayout === 'weekly' ? 'L58' : 'P57';
                  return Boolean(
                    currentAuditUser.isAdmin &&
                    !String(docValues?.[cAddr] || '').startsWith('Rejected | ') &&
                    !String(docValues?.[aAddr] || '').startsWith('Rejected | ') &&
                    (!String(docValues?.[aAddr] || '').startsWith('Approved | ') ||
                      !String(docValues?.[cAddr] || '').startsWith('Approved | '))
                  );
                })()
                : Boolean(currentAuditUser.isAdmin && activeDoc.isRevisionSnapshot && activeDoc.revisionStatus === 'Pending')
            }
            onApproveProcedure={(stepAddress) =>
              activeDoc.formKey === 'Auditer Plan'
                ? updateAuditorPlanSheetDecision(activeDoc, 'Approved', '', stepAddress)
                : activeDoc.formKey === 'Auditer List'
                  ? handleApproveAuditorList(activeDoc.revisionRecord, stepAddress)
                  : handleApproveProcedure(activeDoc.revisionRecord, stepAddress)
            }
            onRejectProcedure={(reason, stepAddress) =>
              activeDoc.formKey === 'Auditer Plan'
                ? updateAuditorPlanSheetDecision(activeDoc, 'Rejected', reason, stepAddress)
                : activeDoc.formKey === 'Auditer List'
                  ? handleRejectAuditorListWithReason(reason, activeDoc.revisionRecord, stepAddress)
                  : handleRejectProcedureWithReason(reason, activeDoc.revisionRecord, stepAddress)
            }
            hodOptions={hodOptions}
            approvedDynamicRevisions={
              activeDoc.dynamicRevisionsSnapshot ||
              (activeDoc.formKey === 'Auditer List'
                ? auditorDynamicRevisionsByUnit[activeDoc.unit || selectedUnit || 'Bawal']
                : activeDoc.formKey === 'Auditer Plan'
                  ? auditorPlanDynamicRevisionsByUnit[activeDoc.unit || selectedUnit || 'Bawal']
                  : procDynamicRevisionsByUnit[activeDoc.unit || selectedUnit || 'Bawal']) ||
              []
            }
            pendingRevisionRow={
              activeDoc.formKey === 'Procedure' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && isProcEditOpen
                ? procPendingRevision
                : activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && auditorEditMode === 'sheet'
                  ? auditorPendingRevision
                  : activeDoc.formKey === 'Auditer Plan' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure && auditorPlanEditMode === 'edit-sheet'
                    ? auditorPlanPendingRevision
                    : null
            }
            onPendingRevisionChange={(field, val) =>
              activeDoc.formKey === 'Auditer List'
                ? setAuditorPendingRevision((prev) => (prev ? { ...prev, [field]: val } : prev))
                : activeDoc.formKey === 'Auditer Plan'
                  ? setAuditorPlanPendingRevision((prev) => (prev ? { ...prev, [field]: val } : prev))
                  : setProcPendingRevision((prev) => (prev ? { ...prev, [field]: val } : prev))
            }
            initialExtraRows={
              activeDoc.extraRowsSnapshot ||
              liveDocumentsByKey[activeDoc.id]?.extraConfig?.extraRowsSnapshot ||
              null
            }
            initialOverlays={
              activeDoc.overlaysSnapshot ||
              liveDocumentsByKey[activeDoc.id]?.overlays ||
              null
            }
            onExtraRowsChange={(nextExtra) => {
              if (activeDoc.formKey === 'Auditer List' && !activeDoc.isRevisionSnapshot && !activeDoc.isOldProcedure) {
                auditorDraftExtraRowsRef.current = nextExtra;
                if (auditorEditMode === 'sheet') {
                  setAuditorPendingRevision((prev) => prev || getNextAuditorRevMeta(activeDoc.unit || selectedUnit || 'Bawal'));
                }
              }
            }}
            procDrawTool={procDrawTool}
            onClearProcDrawTool={() => setProcDrawTool(null)}
            procInsertShape={procInsertShape}
            procRowAction={procRowAction}
            onOpenMonthlyPlanFromStar={
              activeDoc.formKey === 'Auditer Plan' && activeDoc.planLayout !== 'weekly' && !activeDoc.isRevisionSnapshot
                ? (monthIdx) => openMonthlyPopupFromYearlyStar(monthIdx)
                : null
            }
            isWeeklyDatePickerEnabled={activeDoc.formKey === 'Auditer Plan' && activeDoc.planLayout === 'weekly'}
          />
        </div>

        {procEffectiveModal.isOpen && renderProcEffectiveModal()}

        {yearlyMonthlyPopup.isOpen && (
          <div className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5">
            <div className="flex h-[92vh] w-[96vw] flex-col overflow-hidden rounded-2xl bg-slate-100 shadow-2xl border border-slate-300">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 shrink-0">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">{yearlyMonthlyPopup.title}</h2>
                    <p className="text-[11px] text-slate-500">
                      Click a week cell in the Plan row to select the date &amp; save it.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <FormZoomControls propertyOnly />
                  <button
                    type="button"
                    onClick={() => setYearlyMonthlyPopup((prev) => ({ ...prev, isOpen: false }))}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    <span>Close</span>
                  </button>
                </div>
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-2 sm:p-3">
                <EditableSheet
                  key={yearlyMonthlyPopup.docId}
                  name="Auditer Plan"
                  form={buildWeeklyAuditPlanForm(sourceForms['Auditer Plan'], yearlyMonthlyPopup.periodLabel || 'May-26')}
                  documentId={yearlyMonthlyPopup.docId}
                  values={yearlyMonthlyPopup.values}
                  onCellChange={handleMonthlyPopupCellChange}
                  readOnly={false}
                  isWeeklyDatePickerEnabled
                  employees={allEmployees}
                />
              </div>
            </div>
          </div>
        )}

        {unsavedBackModalOpen && (
          <div className="fixed inset-0 z-[350] flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900">Unsaved Changes</h3>
              </div>
              <div className="p-5">
                <p className="text-sm font-semibold text-slate-700">
                  You have not submitted the sheet yet.
                </p>
              </div>
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (activeDoc.formKey === 'Auditer List' && auditorBaselineValuesRef.current) {
                      setDocValues({ ...auditorBaselineValuesRef.current });
                      auditorDraftExtraRowsRef.current = auditorBaselineExtraRowsRef.current || null;
                    } else if (activeDoc.formKey === 'Auditer Plan') {
                      flushAuditorPlanAutoSave();
                    }
                    setAuditorEditMode(null);
                    setAuditorPlanEditMode(null);
                    setUnsavedBackModalOpen(false);
                    setActiveDoc(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer"
                >
                  {activeDoc.formKey === 'Auditer Plan' ? 'Save Draft & Go Back' : 'Discard Changes and Go Back'}
                </button>
                <button
                  type="button"
                  onClick={() => setUnsavedBackModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 transition cursor-pointer"
                >
                  Stay on Sheet
                </button>
              </div>
            </div>
          </div>
        )}

        <CreatePlanModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          folderId={createFolderId}
          defaultUnit={selectedUnit || 'Bawal'}
          onConfirm={handleCreateDocument}
        />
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

  // Dashboard Main View (exactly matching user screenshot)
  const isUnitDefault = !selectedUnit || selectedUnit === 'Unit';

  return (
    <main className="w-full max-w-[1280px] mx-auto p-3 sm:p-4 md:p-6 space-y-5 flex-1 min-w-0 overflow-y-auto">
      {/* 1. Unit Selector Pill Dropdown + Tabs (Unit placed inline before Procedure Audit) */}
      <div className="bg-white rounded-2xl p-2 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 max-w-full">
        <div className="relative inline-block pr-1.5 mr-0.5 border-r border-slate-200">
          <select
            value={selectedUnit || 'Unit'}
            onChange={(e) => {
              const val = e.target.value;
              handleSelectUnit(val === 'Unit' ? null : val);
            }}
            className="appearance-none bg-[#F8FAFC] border border-[#D1D5DB] text-slate-700 text-xs sm:text-sm font-semibold rounded-xl pl-3.5 pr-9 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 cursor-pointer hover:border-slate-400 transition-colors"
            id="process-audit-unit-select"
          >
            <option value="Unit">Unit</option>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
        {PROCESS_AUDIT_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setSearchQuery('');
              }}
              className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-6 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer ${isActive
                ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-black/5 font-bold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Search Bar + Action Buttons (hidden on Procedure Audit, Auditor List, Auditor Plan, and Process Audit Check Sheet) */}
      {activeTab !== 'procedure' && activeTab !== 'auditer-list' && activeTab !== 'auditer-plan' && activeTab !== 'check-sheet' && (
        <div className="w-full min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-3.5 rounded-2xl border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)]">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'procedure'
                  ? 'Search by document title, code, or revision...'
                  : activeTab === 'auditer-list'
                    ? 'Search auditor list by year, code, or title...'
                    : activeTab === 'check-sheet'
                      ? 'Search check sheets by title, process, or code...'
                      : activeTab === 'pfmea'
                        ? 'Search PFMEA sheets by title, model, or code...'
                        : activeTab === 'control-plan'
                          ? 'Search Control Plan sheets by title, part, or code...'
                          : activeTab === 'process-flow-chart'
                            ? 'Search Process Flow Chart sheets by title, part, or code...'
                            : activeTab === 'auditer-plan'
                              ? 'Search plans by year, title, or code...'
                              : 'Search NC list records or month...'
              }
              className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl pl-11 pr-14 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded bg-slate-200 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <button
              onClick={handleExportCurrentTab}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold border border-blue-200 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              <span>Export Excel</span>
            </button>

            {activeTab !== 'nc-list' && activeTab !== 'procedure' && activeTab !== 'pfmea' && activeTab !== 'control-plan' && activeTab !== 'process-flow-chart' && (
              <button
                onClick={() => {
                  if (isUnitDefault) {
                    showToast?.('Please select a unit first');
                    return;
                  }
                  if (activeTab === 'pfmea') {
                    setIsCreatePfmeaModalOpen(true);
                    return;
                  }
                  if (activeTab === 'control-plan') {
                    setIsCreateControlPlanModalOpen(true);
                    return;
                  }
                  if (activeTab === 'process-flow-chart') {
                    setIsCreateProcessFlowChartModalOpen(true);
                    return;
                  }
                  handleOpenCreateModal(activeTab);
                }}
                className="flex items-center gap-1.5 px-4 py-2 text-white rounded-xl text-xs font-semibold shadow-md bg-[#2563EB] hover:bg-blue-700 shadow-blue-500/20 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {activeTab === 'procedure'
                    ? 'Add Procedure'
                    : activeTab === 'auditer-list'
                      ? 'Add Auditor List'
                      : activeTab === 'check-sheet'
                        ? 'Add Check Sheet'
                        : activeTab === 'pfmea' || activeTab === 'control-plan' || activeTab === 'process-flow-chart'
                          ? 'Create'
                          : 'Add Plan'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4. Content Area: Either "Please Select a Unit" OR Data Table / NC-List */}
      {isUnitDefault ? (
        <div className="bg-white rounded-2xl border border-[#ECEFF3] p-6 sm:p-14 text-center shadow-sm">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800">
            Please Select a Unit
          </h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            Select Gujrat or Bawal from the Unit dropdown above to display the records for that unit.
          </p>
        </div>
      ) : activeTab === 'nc-list' ? (
        <NcListPage
          unit={selectedUnit}
          isEmbedded={true}
          onFormOpenChange={(isOpen) => {
            setIsNCListFormOpen(isOpen);
            onFormOpenChange?.(isOpen);
          }}
        />
      ) : activeTab === 'procedure' ? (
        <ProcedureAuditPage
          procedureMainSection={procedureMainSection}
          setProcedureMainSection={setProcedureMainSection}
          procedureLiveMenuOpen={procedureLiveMenuOpen}
          setProcedureLiveMenuOpen={setProcedureLiveMenuOpen}
          procedureSubView={procedureSubView}
          setProcedureSubView={setProcedureSubView}
          revisionStatusTab={revisionStatusTab}
          setRevisionStatusTab={setRevisionStatusTab}
          procedureRevisions={procedureRevisions}
          oldProcedures={oldProcedures}
          handleOpenSingleProcedure={handleOpenSingleProcedure}
          getSingleProcedureDoc={getSingleProcedureDoc}
          selectedUnit={selectedUnit}
          setActiveDoc={setActiveDoc}
        />
      ) : activeTab === 'auditer-list' ? (
        <AuditorListPage
          auditorMainSection={auditorMainSection}
          setAuditorMainSection={setAuditorMainSection}
          auditorLiveMenuOpen={auditorLiveMenuOpen}
          setAuditorLiveMenuOpen={setAuditorLiveMenuOpen}
          auditorSubView={auditorSubView}
          setAuditorSubView={setAuditorSubView}
          auditorRevisionStatusTab={auditorRevisionStatusTab}
          setAuditorRevisionStatusTab={setAuditorRevisionStatusTab}
          auditorRevisions={auditorRevisions}
          oldAuditorLists={oldAuditorLists}
          handleOpenSingleAuditorList={handleOpenSingleAuditorList}
          getSingleAuditorListDoc={getSingleAuditorListDoc}
          selectedUnit={selectedUnit}
          setActiveDoc={setActiveDoc}
        />
      ) : activeTab === 'check-sheet' ? (
        <ProcessAuditCheckSheetPage
          selectedUnit={selectedUnit}
          setActiveDoc={setActiveDoc}
          checkSheetMainPage={checkSheetMainPage}
          setCheckSheetMainPage={setCheckSheetMainPage}
          allSheetsSubPage={allSheetsSubPage}
          setAllSheetsSubPage={setAllSheetsSubPage}
          checkSheetRevisionStatusTab={checkSheetRevisionStatusTab}
          setCheckSheetRevisionStatusTab={setCheckSheetRevisionStatusTab}
          checkSheetRevisions={checkSheetRevisions}
          oldCheckSheets={oldCheckSheets}
          currentAuditUser={currentAuditUser}
          onApproveCheckSheetRevision={handleApproveCheckSheetRevision}
          onRejectCheckSheetRevision={handleRejectCheckSheetRevision}
          processWiseSheets={allProcessWiseSheets}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          handleExportCurrentTab={handleExportCurrentTab}
          handleOpenCreateModal={handleOpenCreateModal}
          isCreateSummaryModalOpen={isCreateSummaryModalOpen}
          setIsCreateSummaryModalOpen={setIsCreateSummaryModalOpen}
          isProcessWiseDropdownOpen={isProcessWiseDropdownOpen}
          setIsProcessWiseDropdownOpen={setIsProcessWiseDropdownOpen}
          processWiseDropdownSearch={processWiseDropdownSearch}
          setProcessWiseDropdownSearch={setProcessWiseDropdownSearch}
          newSummaryForm={newSummaryForm}
          setNewSummaryForm={setNewSummaryForm}
          handleCreateAuditSummarySheet={handleCreateAuditSummarySheet}
          customAuditSummarySheets={customAuditSummarySheets}
          isUnitDefault={isUnitDefault}
          userLoginDepartment={userLoginDepartment}
          showToast={showToast}
        />
      ) : activeTab === 'auditer-plan' ? (
        <AuditorPlanPage
          initialSubView={auditorPlanView}
          onSubViewChange={setAuditorPlanView}
          initialMainSection={auditorPlanSection}
          initialRevisionStatusTab={auditorPlanRevisionStatusTab}
          unit={selectedUnit}
          documents={documents}
          currentUser={currentAuditUser}
          onOpenDoc={(doc) => setActiveDoc(doc)}
          onCreateDoc={() => handleOpenCreateModal('auditer-plan')}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onExportExcel={handleExportCurrentTab}
          onAddPlan={() => {
            if (isUnitDefault) {
              showToast?.('Please select a unit first');
              return;
            }
            handleOpenCreateModal('auditer-plan');
          }}
          onFormOpenChange={(isOpen) => {
            setIsAuditorPlanFormOpen(isOpen);
            onFormOpenChange?.(isOpen);
          }}
        />
      ) : activeTab === 'pfmea' ? (
        <PfmeaPage
          documents={currentTabDocuments}
          selectedUnit={selectedUnit}
          onSelectDoc={(doc) => setActivePfmeaDoc(doc)}
        />
      ) : activeTab === 'control-plan' ? (
        <ControlPlanYhbFloorPage
          documents={currentTabDocuments}
          selectedUnit={selectedUnit}
          onSelectDoc={(doc) => setActiveControlPlanDoc(doc)}
        />
      ) : activeTab === 'process-flow-chart' ? (
        <ProcessFlowChartPage
          documents={currentTabDocuments}
          selectedUnit={selectedUnit}
          onSelectDoc={(doc) => setActiveProcessFlowChartDoc(doc)}
        />
      ) : (
        <PfmeaPage
          documents={currentTabDocuments}
          selectedUnit={selectedUnit}
          onSelectDoc={(doc) => setActiveDoc(doc)}
        />
      )}

      {/* Create PFMEA Modal */}
      <CreatePfmeaModal
        isOpen={isCreatePfmeaModalOpen}
        onClose={() => setIsCreatePfmeaModalOpen(false)}
        currentUnit={selectedUnit}
        onCreate={(newDoc) => {
          setPfmeaDocs((prev) => [newDoc, ...prev]);
          setIsCreatePfmeaModalOpen(false);
          setActivePfmeaDoc(newDoc);
          showToast?.(`Created ${newDoc.title}`);
        }}
      />

      {/* Create Control Plan Modal */}
      <CreateControlPlanModal
        isOpen={isCreateControlPlanModalOpen}
        onClose={() => setIsCreateControlPlanModalOpen(false)}
        currentUnit={selectedUnit}
        onCreate={(newDoc) => {
          setControlPlanDocs((prev) => [newDoc, ...prev]);
          setIsCreateControlPlanModalOpen(false);
          setActiveControlPlanDoc(newDoc);
          showToast?.(`Created ${newDoc.title}`);
        }}
      />

      {/* Create Process Flow Chart Modal */}
      <CreateProcessFlowChartModal
        isOpen={isCreateProcessFlowChartModalOpen}
        onClose={() => setIsCreateProcessFlowChartModalOpen(false)}
        currentUnit={selectedUnit}
        onCreate={(newDoc) => {
          setProcessFlowChartDocs((prev) => [newDoc, ...prev]);
          setIsCreateProcessFlowChartModalOpen(false);
          setActiveProcessFlowChartDoc(newDoc);
          showToast?.(`Created ${newDoc.title}`);
        }}
      />

      {/* Create Plan / Document Modal */}
      <CreatePlanModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        folderId={createFolderId}
        defaultUnit={selectedUnit || 'Bawal'}
        onConfirm={handleCreateDocument}
      />

      {/* Procedure Effective Date / Time / Approver Popup */}
      {procEffectiveModal.isOpen && renderProcEffectiveModal()}

      {/* Procedure Rejection Reason Modal */}
      {isRejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Reject Procedure</h3>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectProcedure} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Rejection Reason (will be placed in Approved By / Reason cell)
                </label>
                <textarea
                  rows={3}
                  value={rejectReasonText}
                  onChange={(e) => setRejectReasonText(e.target.value)}
                  placeholder="Enter reason for rejection..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  required
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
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
    </main>
  );
}
