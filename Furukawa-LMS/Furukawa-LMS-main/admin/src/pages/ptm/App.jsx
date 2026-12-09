import React, { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import Sidebar from '../../components/ptm/PTM/Sidebar';
import TopHeader from '../../components/ptm/PTM/TopHeader';
import PlantPtmPage from './pages/plant/PlantPtmPage';
import DepartmentPtmPage from './pages/department/DepartmentPtmPage';
import SelfPtmPage from './pages/self-pdca/SelfPtmPage';
import TemplatePtmPage from './pages/template/TemplatePtmPage';
import FilterToolbar from '../../components/ptm/PTM/FilterToolbar';
import Pagination from '../../components/ptm/PTM/Pagination';
import AddPTMModal from '../../components/ptm/PTM/AddPTMModal';
import PTMTable from '../../components/ptm/PTM/PTMTable';
import PTMHeader from '../../components/ptm/PTM/PTMHeader';
import PTMGraphSection from '../../components/ptm/PTM/PTMGraphSection';
import PTMSendMailModal from '../../components/ptm/PTM/PTMSendMailModal';
import RecycleBinModal from '../../components/common/RecycleBinModal';
import LoginPage from '../../components/ptm/Auth/LoginPage';
import FormZoomControls from '../../components/shared/FormZoomControls';
import PTMTabNavigation from '../../components/ptm/PTM/PTMTabNavigation';
import PTMTemplatePickerModal from '../../components/ptm/PTM/PTMTemplatePickerModal';
import PTMAddPhaseModal from '../../components/ptm/PTM/PTMAddPhaseModal';
import {
  PTM_VALID_UNITS,
  getPTMVisibleSheets,
  filterPTMRecordsBySection,
  getPTMSectionCounts,
  canUserFullEditPtmSheet,
  isPtmRecordCreator,
} from './data/ptmRecordFilters';
import { authApi, ptmApi, sheetApi, employeeApi } from './services/api';
import { initialPTMData } from './data/mockData';
import { initialHeaderInfo, initialPTMRows } from './data/ptmData';
import { ChevronDown, Check, Plus, Download, ArrowLeft, Undo2, Redo2, Clock, CheckCircle2, Mail, Trash2 } from 'lucide-react';

const ProcessAudit = lazy(() => import('../process-audit/ProcessAudit'));
const VALID_UNITS = ['Bawal', 'Gujrat', 'All'];

function getStoredJson(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function createBlankRow(index, unit = 'Both') {
  return {
    id: `row-blank-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    addedFrom: 'filters',
    rowType: 'parent',
    parentSerialNo: index + 1,
    childrenHidden: false,
    phaseNo: '',
    phaseName: '',
    reqNo: '',
    reqName: '',
    customerEvent: '',
    rankA: '',
    rankB: '',
    rankC: '',
    rankS: '',
    critical: false,
    activity: '',
    departments: {
      FA: '',
      HR: '',
      MKT: '',
      DD: '',
      PE: '',
      PPC: '',
      PROD: '',
      SCM: '',
      Quality: '',
    },
    deliverableRequired: 'Yes',
    deliverable: '',
    duration: '',
    startDatePlan: '',
    startDateActual: '',
    endDatePlan: '',
    endDateActual: '',
    hitMiss: '',
    revisedDate: '',
    noOfTimesRevised: '',
    reasonOfFailure: '',
    actionTaken: '',
    respUnits: [],
    respUnit: '',
    respDeptsByUnit: {},
    staffEmployees: [],
    staffEmployee: '',
    staffName: '',
    staffId: '',
    responsiblePersonDept: '',
    status: 'Not-Started',
    remarks: '',
    unit: unit && unit !== 'All Units' ? unit : 'Both',
  };
}

function createDefaultBlankRows(count = 10, unit = 'Both') {
  return Array.from({ length: count }, (_, idx) => createBlankRow(idx, unit));
}

function createBlankHeaderInfo(item, user = null) {
  const autoApqpLeader = user
    ? String(user.name || user.fullName || user.username || '').trim()
    : String(item?.createdBy?.name || '').trim();
  return {
    model: '',
    rank: '',
    apqpLeader: autoApqpLeader,
    phase: '',
    projectLeader: '',
    projectLeaders: [],
    reviewDate: '',
    formTitle: 'FRM-WH-DD-006 Project Tracking Matrix Rev. 17',
    tabName: 'PTM - Final Latest Rev. 17',
    milestoneCustomerDPT: '',
    milestoneCustomerPPT: '',
    milestoneCustomerMPT: '',
    milestoneCustomerPILOT: '',
    milestoneCustomerSOP: '',
    milestoneInternalDPT: '',
    milestoneInternalPPT: '',
    milestoneInternalMPT: '',
    milestoneInternalPILOT: '',
    milestoneInternalSOP: '',
    milestoneExtraDPT: '',
    milestoneExtraPPT: '',
    milestoneExtraMPT: '',
    milestoneExtraPILOT: '',
    milestoneExtraSOP: '',
    docNo: 'FRM-WH-DD-006',
    revNo: '17',
    issueDate: '07.11.2013',
    revDate: '17.10.23',
    savedColumnSuggestions: {
      reqName: [],
      customerEvent: [],
      activity: [],
    },
  };
}

function loadUnitRows(unit) {
  const scopedRows = getStoredJson(`ptm_rows_data_${unit}`, null);
  if (Array.isArray(scopedRows)) return scopedRows;

  if (unit === 'All Units') {
    return initialPTMRows.map((row) => ({ ...row, unit: row.unit || 'Both' }));
  }

  let legacyOwner;
  try {
    legacyOwner = localStorage.getItem('ptm_legacy_data_owner');
    if (!legacyOwner) {
      legacyOwner = unit;
      localStorage.setItem('ptm_legacy_data_owner', unit);
    }
  } catch {
    legacyOwner = unit;
  }

  const sourceRows = legacyOwner === unit
    ? getStoredJson('ptm_rows_data', initialPTMRows)
    : initialPTMRows;

  return sourceRows
    .filter((row) => !row.unit || row.unit === 'Both' || row.unit === unit)
    .map((row) => ({ ...row, unit: row.unit || unit }));
}

function loadUnitHeaderInfo(unit) {
  const scopedInfo = getStoredJson(`ptm_header_info_${unit}`, null);
  if (scopedInfo) return scopedInfo;

  let legacyOwner;
  try {
    legacyOwner = localStorage.getItem('ptm_legacy_data_owner');
    if (!legacyOwner) {
      legacyOwner = unit;
      localStorage.setItem('ptm_legacy_data_owner', unit);
    }
  } catch {
    legacyOwner = unit;
  }

  return legacyOwner === unit
    ? getStoredJson('ptm_header_info', initialHeaderInfo)
    : initialHeaderInfo;
}

function isDummyPtmItem(item) {
  if (!item || !item.id) return true;
  if (/^PTM-(?:GJ|BW)-(?:101|102|103|104|105|106|107|108|109|110|111|112|246|962)$/i.test(item.id)) return true;
  const topic = (item.topic || '').trim().toLowerCase();
  return (
    topic === 'jhbi;.kjblhjb' ||
    topic.includes('die-casting cycle time') ||
    topic.includes('stamping tool changeover') ||
    topic.includes('reduction of solder bridge')
  );
}

function recoverLocalStoragePtmItems(existingItems = []) {
  const byId = new Map();
  for (const item of existingItems) {
    if (item && item.id && !isDummyPtmItem(item)) {
      byId.set(item.id, item);
    }
  }

  try {
    const candidateIds = new Set();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) || '';
      if (key.startsWith('ptm_rows_item_')) {
        candidateIds.add(key.slice('ptm_rows_item_'.length));
      } else if (key.startsWith('ptm_header_info_item_')) {
        candidateIds.add(key.slice('ptm_header_info_item_'.length));
      }
    }

    for (const id of candidateIds) {
      if (!id || byId.has(id)) continue;
      if (/^PTM-(?:GJ|BW)-(?:101|102|103|104|105|106|107|108|109|110|111|112|246|962)$/i.test(id)) continue;

      const header = getStoredJson(`ptm_header_info_item_${id}`, null);
      const rawRows = getStoredJson(`ptm_rows_item_${id}`, null);
      const rows = Array.isArray(rawRows) ? rawRows : (Array.isArray(rawRows?.rows) ? rawRows.rows : null);
      if (!header && !Array.isArray(rows)) continue;

      const inferredPlant = id.startsWith('PTM-GJ-')
        ? 'Gujrat'
        : id.startsWith('PTM-BW-')
          ? 'Bawal'
          : (Array.isArray(rows) && (rows[0]?.unit === 'Gujrat' || rows[0]?.unit === 'Bawal') ? rows[0].unit : 'Bawal');

      const ownerName = String(header?.apqpLeader || '').trim() || 'Recovered User';
      const initials = ownerName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('') || 'RU';

      const savedDate = header?.savedAt
        ? new Date(Number(header.savedAt)).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
        : (header?.reviewDate || '');

      const recoveredItem = {
        id,
        topic: String(header?.model || '').trim() || id,
        description: String(header?.phase || '').trim() || 'Recovered from local storage',
        plant: inferredPlant,
        scope: 'Company',
        department: 'Assembly',
        date: savedDate,
        time: '09:00 AM',
        createdBy: {
          name: ownerName,
          code: '',
          avatarBg: 'bg-blue-100 text-blue-700',
          initials,
        },
        isBlankPTM: true,
        isSelf: false,
        _recoveredFromLocal: true,
      };

      if (!isDummyPtmItem(recoveredItem)) {
        byId.set(id, recoveredItem);
      }
    }
  } catch { }

  return Array.from(byId.values());
}

function getPortalUser() {
  try {
    const raw = localStorage.getItem('user') || sessionStorage.getItem('user');
    if (raw) {
      const u = typeof raw === 'object' ? raw : JSON.parse(raw);
      const role = u.role || (u.isAdmin ? 'ADMIN' : 'EMPLOYEE');
      const isAdmin = Boolean(
        u.isAdmin === true ||
        u.isAdmin === 1 ||
        String(role).toUpperCase() === 'ADMIN' ||
        String(role).toUpperCase() === 'SUPERADMIN'
      );
      return {
        id: u.id || u._id || 1,
        username: u.userName || u.username || u.name || '',
        name: u.fullName || u.name || u.userName || '',
        employeeId: u.employeeId || u.empId || u.empCode || u.code || u.idCard || '',
        department: u.department?.name || (typeof u.department === 'string' ? u.department : '') || u.deptName || 'Assembly',
        role: role,
        isAdmin: isAdmin,
      };
    }
  } catch { }
  return null;
}

export default function App({ embedded = false, cmsIntegration = false, activeSection = 'ptm', onFormViewChange }) {
  /* ── 0. Authentication State ── */
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem('ptm_auth_user');
      if (stored) return JSON.parse(stored);
    } catch { }
    if (embedded || cmsIntegration) {
      const portalUser = getPortalUser();
      if (portalUser) return portalUser;
      // Default fallback user for embedded CMS mode (non-admin by default until context received)
      return {
        id: 0,
        username: '',
        name: '',
        employeeId: '',
        department: 'Assembly',
        role: 'EMPLOYEE',
        isAdmin: false,
      };
    }
    return null;
  });

  const isAdmin = Boolean(
    currentUser?.isAdmin === true ||
    String(currentUser?.role || '').toUpperCase() === 'ADMIN' ||
    String(currentUser?.role || '').toUpperCase() === 'SUPERADMIN'
  );

  useEffect(() => {
    const handleContextMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'fme-cms-user-context') {
        if (event.data?.token) {
          try {
            window.__FME_CMS_TOKEN__ = event.data.token;
            sessionStorage.setItem('token', event.data.token);
            sessionStorage.setItem('ptm_auth_token', event.data.token);
          } catch { }
        }
        if (event.data?.user) {
          const u = event.data.user;
          const role = u.role || (u.isAdmin ? 'ADMIN' : 'EMPLOYEE');
          const adminStatus = Boolean(
            u.isAdmin === true ||
            u.isAdmin === 1 ||
            String(role).toUpperCase() === 'ADMIN' ||
            String(role).toUpperCase() === 'SUPERADMIN'
          );
          const mappedUser = {
            id: u.id || 1,
            username: u.username || u.name || u.code || '',
            name: u.name || u.fullName || u.username || '',
            employeeId: u.code || u.employeeId || u.empId || '',
            department: u.department || u.deptName || 'Assembly',
            role: role,
            isAdmin: adminStatus,
          };
          try {
            localStorage.setItem('ptm_auth_user', JSON.stringify(mappedUser));
          } catch { }
          setCurrentUser(mappedUser);
        }
      }
    };
    window.addEventListener('message', handleContextMessage);
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'fme-cms-user-context-request', page: activeSection || 'ptm' }, window.location.origin);
      }
    } catch { }
    return () => window.removeEventListener('message', handleContextMessage);
  }, [activeSection]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch (e) {
      console.warn('Logout error', e);
    }
    localStorage.removeItem('ptm_auth_user');
    setCurrentUser(null);
    setCurrentView('list');
    setSelectedTopicItem(null);
    setSelectedUnit(null);
  };

  /* ── 1. Unit Selection State ── */
  const [selectedUnit, setSelectedUnit] = useState(() => {
    try {
      return sessionStorage.getItem('ptm_selected_unit') || 'Bawal';
    } catch {
      return 'Bawal';
    }
  });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [currentView, setCurrentView] = useState(activeSection === 'process-audit' ? 'process-audit' : 'list');
  const [isProcessAuditFormOpen, setIsProcessAuditFormOpen] = useState(false);
  const [isTemplateSheetOpen, setIsTemplateSheetOpen] = useState(false);
  const [selectedTopicItem, setSelectedTopicItem] = useState(null);
  const [phaseAttachmentModalPhase, setPhaseAttachmentModalPhase] = useState('');
  const [addPhaseModalRowIndex, setAddPhaseModalRowIndex] = useState(null);

  useEffect(() => {
    if (activeSection === 'process-audit') setCurrentView('process-audit');
    else if (activeSection === 'ptm' && currentView === 'process-audit') setCurrentView('list');
  }, [activeSection]);

  /* ── 2. PTM Dashboard List State (Database-backed with localStorage recovery) ── */
  const [listItems, setListItems] = useState(() =>
    recoverLocalStoragePtmItems(getStoredJson('ptm_dashboard_items', []))
  );
  const [isOpeningSheet, setIsOpeningSheet] = useState(false);

  // Sync PTM items from SQLite backend API on mount and when user context updates.
  // Any localStorage-only or newer localStorage sheets are preserved and synced up to the database.
  useEffect(() => {
    let cancelled = false;
    ptmApi.getAll().then(async (res) => {
      if (cancelled || !res || !res.success || !Array.isArray(res.data)) return;

      const dbItems = res.data;
      const dbById = new Map(dbItems.map((item) => [item.id, item]));

      let hasLocalSheetKeys = false;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          if (k.startsWith('ptm_rows_item_') || k.startsWith('ptm_header_info_item_')) {
            hasLocalSheetKeys = true;
            break;
          }
        }
      } catch { }

      const localStored = hasLocalSheetKeys ? getStoredJson('ptm_dashboard_items', []) : [];
      const localRecovered = hasLocalSheetKeys
        ? recoverLocalStoragePtmItems(Array.isArray(localStored) ? localStored : [])
        : [];
      const localOnlyItems = localRecovered.filter((item) => item?.id && !dbById.has(item.id));

      if (!cancelled) {
        setListItems(localOnlyItems.length > 0 ? [...dbItems, ...localOnlyItems] : dbItems);
      }

      if (!hasLocalSheetKeys) return;

      let syncedAny = false;

      // 1) Migrate any localStorage-only sheets to the database
      for (const localItem of localOnlyItems) {
        if (cancelled) break;
        try {
          const { _recoveredFromLocal, ...cleanItem } = localItem;
          const createRes = await ptmApi.create(cleanItem);
          if (!createRes?.success) continue;
          const rawLocalRows = getStoredJson(`ptm_rows_item_${localItem.id}`, null);
          const localRows = Array.isArray(rawLocalRows) ? rawLocalRows : (Array.isArray(rawLocalRows?.rows) ? rawLocalRows.rows : null);
          const localHeader = getStoredJson(`ptm_header_info_item_${localItem.id}`, null);
          if (localRows || localHeader) {
            await sheetApi.save(`item_${localItem.id}`, {
              headerInfo: localHeader || createBlankHeaderInfo(cleanItem, currentUser),
              rows: Array.isArray(localRows) ? localRows : [],
            });
          }
          syncedAny = true;
        } catch (syncErr) {
          console.warn(`Could not migrate local PTM sheet ${localItem.id} to database:`, syncErr);
        }
      }

      // 2) For sheets in both DB and localStorage, sync localStorage up if newer or larger
      for (const dbItem of dbItems) {
        if (cancelled || !dbItem?.id) continue;
        try {
          const rawLocalRows = getStoredJson(`ptm_rows_item_${dbItem.id}`, null);
          const localRows = Array.isArray(rawLocalRows) ? rawLocalRows : (Array.isArray(rawLocalRows?.rows) ? rawLocalRows.rows : null);
          const localHeader = getStoredJson(`ptm_header_info_item_${dbItem.id}`, null);
          if (!localRows && !localHeader) continue;

          const dbRows = Array.isArray(dbItem.sheet?.rows) ? dbItem.sheet.rows : [];
          const dbSavedAt = Number(dbItem.sheet?.headerInfo?.savedAt || 0);
          const localSavedAt = Number(localHeader?.savedAt || 0);
          const localHasMoreRows = Array.isArray(localRows) && localRows.length > dbRows.length;
          const localIsNewer = localSavedAt > 0 && localSavedAt > dbSavedAt;

          if (localHasMoreRows || localIsNewer) {
            await sheetApi.save(`item_${dbItem.id}`, {
              headerInfo: localHeader || dbItem.sheet?.headerInfo || createBlankHeaderInfo(dbItem, currentUser),
              rows: Array.isArray(localRows) ? localRows : dbRows,
            });
            syncedAny = true;
          }
        } catch (syncErr) {
          console.warn(`Could not sync newer local data for ${dbItem.id}:`, syncErr);
        }
      }

      if (syncedAny && !cancelled) {
        try {
          const refreshed = await ptmApi.getAll();
          if (!cancelled && refreshed?.success && Array.isArray(refreshed.data)) {
            const refreshedIds = new Set(refreshed.data.map((i) => i.id));
            const stillLocalOnly = localOnlyItems.filter((i) => !refreshedIds.has(i.id));
            setListItems(stillLocalOnly.length > 0 ? [...refreshed.data, ...stillLocalOnly] : refreshed.data);
          }
        } catch { }
      }
    }).catch((err) => {
      console.warn('Could not load PTM items from backend API, using localStorage recovery', err);
      if (!cancelled) {
        const localStored = getStoredJson('ptm_dashboard_items', []);
        const recovered = recoverLocalStoragePtmItems(Array.isArray(localStored) ? localStored : []);
        if (recovered.length > 0) setListItems(recovered);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const [activeTab, setActiveTab] = useState('Company'); // 'Company' (Plant) | 'Department' | 'Self PTM' | 'Template'

  useEffect(() => {
    onFormViewChange?.(
      (activeSection === 'ptm' && currentView === 'form') ||
      (activeSection === 'ptm' && currentView === 'list' && activeTab === 'Template' && isTemplateSheetOpen) ||
      (activeSection === 'process-audit' && isProcessAuditFormOpen)
    );
  }, [activeSection, currentView, activeTab, isTemplateSheetOpen, isProcessAuditFormOpen, onFormViewChange]);
  const [activePtmSection, setActivePtmSection] = useState('Ongoing'); // 'Ongoing' | 'Done'
  const [listSearch, setListSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingSheetItem, setEditingSheetItem] = useState(null);
  const [unitDropdownOpen, setUnitDropdownOpen] = useState(false);

  /* ── 3. PTM Matrix Form Data State ── */
  const [headerInfo, setHeaderInfo] = useState(() => {
    return createBlankHeaderInfo(null, null);
  });

  const [dbEmployees, setDbEmployees] = useState([]);

  useEffect(() => {
    let isMounted = true;
    employeeApi.getAll().then((employees) => {
      if (isMounted && Array.isArray(employees)) {
        setDbEmployees(employees);
      }
    }).catch((err) => {
      console.warn('Could not load employees from database API', err);
    });
    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  const projectLeaderOptions = useMemo(() => {
    const namesFromDb = dbEmployees
      .map((emp) => {
        const name = String(emp?.name || emp?.fullName || '').trim();
        const code = String(emp?.code || emp?.empId || '').trim();
        if (!name) return '';
        return code ? `${name} (${code})` : name;
      })
      .filter(Boolean);
    return [...new Set([
      ...namesFromDb,
      headerInfo.projectLeader?.trim(),
      headerInfo.apqpLeader?.trim(),
    ].filter(Boolean))];
  }, [dbEmployees, headerInfo.projectLeader, headerInfo.apqpLeader]);

  const [ptmRows, setPtmRows] = useState(() => {
    return createDefaultBlankRows(10, 'Both');
  });

  const hasFullSheetAccess = useMemo(
    () => canUserFullEditPtmSheet(selectedTopicItem, currentUser, ptmRows, headerInfo),
    [selectedTopicItem, currentUser, ptmRows, headerInfo]
  );

  const canDeleteOrMarkDone = useMemo(() => {
    if (!currentUser) return true;
    if (isAdmin) return true;
    if (selectedTopicItem && isPtmRecordCreator(selectedTopicItem, currentUser)) return true;
    return false;
  }, [currentUser, isAdmin, selectedTopicItem]);

  const formStateRef = useRef({ headerInfo, ptmRows });
  const formRevisionRef = useRef(0);
  const savedRevisionRef = useRef(0);
  const lastHistoryPushAtRef = useRef(0);
  const historyRef = useRef({ undo: [], redo: [] });
  const [, refreshHistory] = useState(0);
  const [isSendMailOpen, setIsSendMailOpen] = useState(false);
  const [isRecycleBinOpen, setIsRecycleBinOpen] = useState(false);
  const [recycleBinItems, setRecycleBinItems] = useState([]);
  const [recycleBinLoading, setRecycleBinLoading] = useState(false);

  const openRecycleBin = async () => {
    setIsRecycleBinOpen(true);
    setRecycleBinLoading(true);
    try {
      const res = await ptmApi.getRecycleBin();
      setRecycleBinItems(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      showToast?.(err?.message || 'Failed to load Recycle Bin');
      setRecycleBinItems([]);
    } finally {
      setRecycleBinLoading(false);
    }
  };

  const handleRestorePTM = async (item) => {
    try {
      await ptmApi.restore(item.id);
      setRecycleBinItems((prev) => prev.filter((r) => r.id !== item.id));
      const refreshed = await ptmApi.getAll();
      if (refreshed?.success && Array.isArray(refreshed.data)) {
        setListItems(refreshed.data);
      }
      showToast?.(`Restored "${item.topic || item.id}" from Recycle Bin`);
    } catch (err) {
      showToast?.(err?.message || 'Failed to restore PTM sheet');
    }
  };

  const handlePermanentDeletePTM = async (item) => {
    try {
      await ptmApi.permanentDelete(item.id);
      setRecycleBinItems((prev) => prev.filter((r) => r.id !== item.id));
      showToast?.(`Permanently deleted "${item.topic || item.id}"`);
    } catch (err) {
      showToast?.(err?.message || 'Failed to permanently delete PTM sheet');
    }
  };
  const bodyScrollRef = useRef(null);
  const sheetScrollRef = useRef(null);
  const stickyScrollbarRef = useRef(null);
  const zoomSurfaceRef = useRef(null);
  const isSyncingSheetScrollRef = useRef(false);
  const [sheetScrollWidth, setSheetScrollWidth] = useState(3200);
  const [hasSheetHorizontalOverflow, setHasSheetHorizontalOverflow] = useState(true);

  useEffect(() => {
    if (currentView !== 'form') return undefined;
    const bodyEl = bodyScrollRef.current;
    const sheetEl = sheetScrollRef.current;
    if (!bodyEl || !sheetEl) return undefined;

    const hasInnerDownwardScroll = (target) => {
      let node = target;
      while (node && node !== sheetEl) {
        if (node instanceof HTMLElement) {
          const style = window.getComputedStyle(node);
          const canScrollY = style.overflowY === 'auto' || style.overflowY === 'scroll';
          if (canScrollY && node.scrollHeight > node.clientHeight + 1 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) {
            return true;
          }
        }
        node = node.parentElement;
      }
      return false;
    };

    const routeDownwardScrollToGraphFirst = (deltaY, target, prevent) => {
      if (deltaY <= 0) return;
      if (hasInnerDownwardScroll(target)) return;
      const remaining = bodyEl.scrollHeight - bodyEl.clientHeight - bodyEl.scrollTop;
      if (remaining > 1) {
        prevent();
        const consume = Math.min(deltaY, remaining);
        bodyEl.scrollTop += consume;
        const leftover = deltaY - consume;
        if (leftover > 0) {
          sheetEl.scrollTop += leftover;
        }
      }
    };

    const onWheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const pixelDeltaY =
        e.deltaMode === 1
          ? e.deltaY * 16
          : e.deltaMode === 2
            ? e.deltaY * bodyEl.clientHeight
            : e.deltaY;
      routeDownwardScrollToGraphFirst(pixelDeltaY, e.target, () => e.preventDefault());
    };

    let lastTouchY = null;
    const onTouchStart = (e) => {
      lastTouchY = e.touches.length === 1 ? e.touches[0].clientY : null;
    };
    const onTouchMove = (e) => {
      if (lastTouchY === null || e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      const deltaY = lastTouchY - y;
      lastTouchY = y;
      routeDownwardScrollToGraphFirst(deltaY, e.target, () => e.preventDefault());
    };

    sheetEl.addEventListener('wheel', onWheel, { passive: false });
    sheetEl.addEventListener('touchstart', onTouchStart, { passive: true });
    sheetEl.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      sheetEl.removeEventListener('wheel', onWheel);
      sheetEl.removeEventListener('touchstart', onTouchStart);
      sheetEl.removeEventListener('touchmove', onTouchMove);
    };
  }, [currentView]);

  useEffect(() => {
    if (currentView !== 'form') return undefined;
    const sheetEl = sheetScrollRef.current;
    const stickyEl = stickyScrollbarRef.current;
    const zoomEl = zoomSurfaceRef.current;
    if (!sheetEl || !stickyEl) return undefined;

    const updateMetrics = () => {
      const nextWidth = Math.max(sheetEl.scrollWidth || 0, zoomEl?.scrollWidth || 0, 3200);
      setSheetScrollWidth(nextWidth);
      setHasSheetHorizontalOverflow(sheetEl.scrollWidth > sheetEl.clientWidth + 1);
      if (Math.abs(stickyEl.scrollLeft - sheetEl.scrollLeft) > 1) {
        stickyEl.scrollLeft = sheetEl.scrollLeft;
      }
    };

    const syncFromSheet = () => {
      if (isSyncingSheetScrollRef.current) return;
      isSyncingSheetScrollRef.current = true;
      stickyEl.scrollLeft = sheetEl.scrollLeft;
      requestAnimationFrame(() => {
        isSyncingSheetScrollRef.current = false;
      });
    };

    const syncFromSticky = () => {
      if (isSyncingSheetScrollRef.current) return;
      isSyncingSheetScrollRef.current = true;
      sheetEl.scrollLeft = stickyEl.scrollLeft;
      requestAnimationFrame(() => {
        isSyncingSheetScrollRef.current = false;
      });
    };

    updateMetrics();
    sheetEl.addEventListener('scroll', syncFromSheet, { passive: true });
    stickyEl.addEventListener('scroll', syncFromSticky, { passive: true });

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => updateMetrics())
      : null;
    if (resizeObserver) {
      resizeObserver.observe(sheetEl);
      if (zoomEl) resizeObserver.observe(zoomEl);
    }
    window.addEventListener('resize', updateMetrics);

    return () => {
      sheetEl.removeEventListener('scroll', syncFromSheet);
      stickyEl.removeEventListener('scroll', syncFromSticky);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', updateMetrics);
    };
  }, [currentView, ptmRows.length]);

  const MAX_HISTORY_ENTRIES = 30;
  const HISTORY_COALESCE_MS = 800;

  const cloneFormStateForHistory = (state) => ({
    headerInfo: state?.headerInfo ? { ...state.headerInfo } : {},
    ptmRows: Array.isArray(state?.ptmRows) ? state.ptmRows.map((row) => (row && typeof row === 'object' ? { ...row } : row)) : [],
  });

  const updateFormState = (key, setter, update) => {
    const current = formStateRef.current;
    const resolved = typeof update === 'function' ? update(current[key]) : update;
    if (Object.is(resolved, current[key])) return;
    const now = Date.now();
    const shouldPushHistory =
      historyRef.current.undo.length === 0 ||
      now - lastHistoryPushAtRef.current >= HISTORY_COALESCE_MS;
    if (shouldPushHistory) {
      if (historyRef.current.undo.length >= MAX_HISTORY_ENTRIES) {
        historyRef.current.undo.shift();
      }
      historyRef.current.undo.push(cloneFormStateForHistory(current));
      lastHistoryPushAtRef.current = now;
      if (historyRef.current.undo.length === 1) {
        refreshHistory((version) => version + 1);
      }
    }
    if (historyRef.current.redo.length > 0) {
      historyRef.current.redo = [];
    }
    const next = { ...current, [key]: resolved };
    formStateRef.current = next;
    formRevisionRef.current += 1;
    setter(resolved);
  };

  const updateHeaderInfo = (update) => updateFormState('headerInfo', setHeaderInfo, update);
  const updatePtmRows = (update) => updateFormState('ptmRows', setPtmRows, update);

  const isHeaderComplete = Boolean(
    String(headerInfo?.model || '').trim() &&
    String(headerInfo?.apqpLeader || '').trim() &&
    String(headerInfo?.projectLeader || '').trim() &&
    String(headerInfo?.reviewDate || '').trim() &&
    String(headerInfo?.rank || '').trim() &&
    String(headerInfo?.phase || '').trim()
  );

  const handleBulkFillRank = (rankKeys, symbolValue) => {
    if (!Array.isArray(rankKeys) || rankKeys.length === 0) return;
    updatePtmRows((prev) =>
      prev.map((row) => {
        const next = { ...row };
        rankKeys.forEach((key) => {
          next[key] = symbolValue;
        });
        return next;
      })
    );
  };

  const handleBulkFillPhase = (phaseValue) => {
    const val = String(phaseValue || '').trim();
    const numMatch = val.match(/^(\d+)\s*:/);
    const phaseNo = numMatch ? numMatch[1] : '';
    updatePtmRows((prev) =>
      prev.map((row) => ({
        ...row,
        phaseName: val,
        ...(phaseNo ? { phaseNo } : {}),
      }))
    );
  };

  const mapTemplateRowsToPtmRows = (templateRows, unitForRow, fallbackPhaseLabel = '', fallbackPhaseNo = '') => {
    const idMap = new Map();
    const mapped = (templateRows || []).map((tplRow, idx) => {
      const base = createBlankRow(idx, unitForRow);
      if (tplRow?.id) {
        idMap.set(tplRow.id, base.id);
      }
      return {
        ...base,
        ...tplRow,
        id: base.id,
        rowType: tplRow?.rowType === 'child' ? 'child' : 'parent',
        parentRowId: tplRow?.rowType === 'child' && tplRow?.parentRowId
          ? (idMap.get(tplRow.parentRowId) || tplRow.parentRowId)
          : undefined,
        phaseNo: tplRow.phaseNo || fallbackPhaseNo,
        phaseName: tplRow.phaseName || fallbackPhaseLabel,
        departments: {
          ...base.departments,
          ...(tplRow.departments || {}),
        },
        deliverableRequired: tplRow.deliverableRequired || 'Yes',
        deliverable: tplRow.deliverable || '',
      };
    });
    return renumberParentSerials(mapped);
  };

  const handleApplyTemplateToSheet = (template) => {
    if (!template || !Array.isArray(template.rows)) return;
    const unitForRow = selectedUnit && selectedUnit !== 'All Units' ? selectedUnit : 'Both';
    const mappedRows = mapTemplateRowsToPtmRows(template.rows, unitForRow, template.phaseLabel || '');

    updatePtmRows(mappedRows.length > 0 ? mappedRows : createDefaultBlankRows(10, unitForRow));
    setPhaseAttachmentModalPhase('');
    showToast(`✓ Loaded template "${template.templateName}" into PTM Sheet`);
    const actorName = currentUser?.name || currentUser?.userName || 'Admin';
    const sheetLabel = headerInfo?.model || selectedTopicItem?.topic || selectedUnit || 'PTM Sheet';
    ptmTemplateApi.logHistory({
      actionType: 'TEMPLATE_APPLIED',
      entityType: 'sheet',
      entityName: template.templateName,
      details: `${actorName} added template "${template.templateName}" (${template.phaseLabel || 'Phase'}) to PTM Sheet "${sheetLabel}"`,
      performedBy: actorName,
    }).catch(() => { });
  };

  const appendPhaseToHeader = (phaseLabel) => {
    const clean = String(phaseLabel || '').trim();
    if (!clean) return;
    updateHeaderInfo((prev) => {
      const existingList = Array.isArray(prev?.phases) && prev.phases.length > 0
        ? prev.phases.map((p) => String(p || '').trim()).filter(Boolean)
        : (String(prev?.phase || '').trim()
          ? String(prev.phase).split(',').map((s) => s.trim()).filter(Boolean)
          : []);
      const nextPhases = existingList.includes(clean) ? existingList : [...existingList, clean];
      return {
        ...prev,
        phases: nextPhases,
        phase: nextPhases.join(', '),
      };
    });
  };

  const computeInsertIndexAfterRow = (allRows, rowIdx) => {
    if (rowIdx === null || rowIdx === undefined || rowIdx < 0 || rowIdx >= allRows.length) {
      return allRows.length;
    }
    const anchor = allRows[rowIdx];
    const parentId = anchor?.rowType === 'child' ? anchor.parentRowId : anchor?.id;
    let insertAt = rowIdx + 1;
    if (parentId) {
      while (insertAt < allRows.length && allRows[insertAt]?.rowType === 'child' && allRows[insertAt]?.parentRowId === parentId) {
        insertAt += 1;
      }
    }
    return insertAt;
  };

  const renumberParentSerials = (allRows) => {
    let serial = 0;
    return allRows.map((r) => {
      if (r?.rowType === 'child') return r;
      serial += 1;
      return { ...r, parentSerialNo: serial };
    });
  };

  const handleInsertBlankPhaseAtRow = (phaseLabel) => {
    const cleanPhase = String(phaseLabel || '').trim();
    if (!cleanPhase) return;
    const unitForRow = selectedUnit && selectedUnit !== 'All Units' ? selectedUnit : 'Both';
    const numMatch = cleanPhase.match(/^(\d+)\s*:/);
    const phaseNo = numMatch ? numMatch[1] : '';

    updatePtmRows((prev) => {
      const insertAt = computeInsertIndexAfterRow(prev, addPhaseModalRowIndex);
      const blankRow = {
        ...createBlankRow(insertAt, unitForRow),
        phaseNo,
        phaseName: cleanPhase,
      };
      const next = [...prev];
      next.splice(insertAt, 0, blankRow);
      return renumberParentSerials(next);
    });

    appendPhaseToHeader(cleanPhase);
    setAddPhaseModalRowIndex(null);
    showToast(`✓ Added blank phase "${cleanPhase}"`);
  };

  const handleInsertTemplatePhaseAtRow = (phaseLabel, template) => {
    if (!template || !Array.isArray(template.rows)) return;
    const cleanPhase = String(phaseLabel || template.phaseLabel || '').trim();
    const unitForRow = selectedUnit && selectedUnit !== 'All Units' ? selectedUnit : 'Both';
    const numMatch = cleanPhase.match(/^(\d+)\s*:/);
    const fallbackPhaseNo = numMatch ? numMatch[1] : '';

    const mappedRows = mapTemplateRowsToPtmRows(
      template.rows,
      unitForRow,
      template.phaseLabel || cleanPhase,
      fallbackPhaseNo
    );

    const rowsToInsert = mappedRows.length > 0
      ? mappedRows
      : [{ ...createBlankRow(0, unitForRow), phaseNo: fallbackPhaseNo, phaseName: cleanPhase }];

    updatePtmRows((prev) => {
      const insertAt = computeInsertIndexAfterRow(prev, addPhaseModalRowIndex);
      const next = [...prev];
      next.splice(insertAt, 0, ...rowsToInsert);
      return renumberParentSerials(next);
    });

    appendPhaseToHeader(cleanPhase);
    setAddPhaseModalRowIndex(null);
    showToast(`✓ Added phase "${cleanPhase}" from template "${template.templateName}"`);
    const actorName = currentUser?.name || currentUser?.userName || 'Admin';
    const sheetLabel = headerInfo?.model || selectedTopicItem?.topic || selectedUnit || 'PTM Sheet';
    ptmTemplateApi.logHistory({
      actionType: 'TEMPLATE_APPLIED',
      entityType: 'sheet',
      entityName: template.templateName,
      details: `${actorName} added template "${template.templateName}" (${cleanPhase}) to PTM Sheet "${sheetLabel}"`,
      performedBy: actorName,
    }).catch(() => { });
  };

  const undoFormChange = () => {
    const previous = historyRef.current.undo.pop();
    if (!previous) return;
    if (historyRef.current.redo.length >= MAX_HISTORY_ENTRIES) {
      historyRef.current.redo.shift();
    }
    historyRef.current.redo.push(cloneFormStateForHistory(formStateRef.current));
    formStateRef.current = previous;
    formRevisionRef.current += 1;
    setHeaderInfo(previous.headerInfo);
    setPtmRows(previous.ptmRows);
    refreshHistory((version) => version + 1);
  };

  const redoFormChange = () => {
    const next = historyRef.current.redo.pop();
    if (!next) return;
    if (historyRef.current.undo.length >= MAX_HISTORY_ENTRIES) {
      historyRef.current.undo.shift();
    }
    historyRef.current.undo.push(cloneFormStateForHistory(formStateRef.current));
    formStateRef.current = next;
    formRevisionRef.current += 1;
    setHeaderInfo(next.headerInfo);
    setPtmRows(next.ptmRows);
    refreshHistory((version) => version + 1);
  };

  const validatePtmRowsForSave = (currentRows = []) => {
    for (let i = 0; i < currentRows.length; i++) {
      const r = currentRows[i];
      const hasContent = Boolean(
        r.phaseName || r.reqNo || r.customerEvent || r.activity || r.deliverable ||
        r.startDatePlan || r.endDatePlan || r.startDateActual || r.endDateActual
      );
      if (hasContent) {
        const endPlanVal = String(r.endDatePlan ?? '').trim();
        if (!endPlanVal || endPlanVal === '—' || endPlanVal === '-' || endPlanVal === 'N/A') {
          showToast(`⚠️ Row ${i + 1}: End Date (Plan) is mandatory.`);
          return false;
        }
        const hasStaff = Boolean(
          String(r.staffName ?? '').trim() ||
          String(r.staffEmployee ?? '').trim() ||
          (Array.isArray(r.staffEmployees) && r.staffEmployees.length > 0)
        );
        if (!hasStaff) {
          showToast(`⚠️ Row ${i + 1}: Staff Name is mandatory.`);
          return false;
        }
        const revVal = String(r.noOfTimesRevised ?? '').trim();
        const hasRevisions = Boolean(revVal && revVal !== '0') || (Array.isArray(r.revisions) && r.revisions.length > 0);
        if (r.status === 'Delay' || r.hitMiss === 'MISS') {
          if (!hasRevisions) {
            showToast(`⚠️ Row ${i + 1}: No. of Times Revised is mandatory when status is Delay / MISS.`);
            return false;
          }
          const failVal = String(r.reasonOfFailure ?? '').trim();
          if (!failVal) {
            showToast(`⚠️ Row ${i + 1}: Reason of Failure is mandatory when status is Delay / MISS.`);
            return false;
          }
        } else if (hasRevisions) {
          const failVal = String(r.reasonOfFailure ?? '').trim();
          if (!failVal) {
            showToast(`⚠️ Row ${i + 1}: Reason of Failure is mandatory when No. of Times Revised is taken.`);
            return false;
          }
        }
      }
    }
    return true;
  };

  const persistFormChanges = async ({ silent = true } = {}) => {
    if (!selectedUnit) return;
    const currentRows = formStateRef.current.ptmRows || [];
    const currentHeader = formStateRef.current.headerInfo || {};

    const prevSuggestions = currentHeader?.savedColumnSuggestions || {};
    const collectSavedCol = (colKey) => [
      ...new Set([
        ...(Array.isArray(prevSuggestions[colKey]) ? prevSuggestions[colKey] : []),
        ...currentRows.map((row) => String(row[colKey] ?? '').trim()).filter(Boolean),
      ]),
    ];
    const updatedHeaderInfo = {
      ...currentHeader,
      savedAt: Date.now(),
      savedColumnSuggestions: {
        reqName: collectSavedCol('reqName'),
        customerEvent: collectSavedCol('customerEvent'),
        activity: collectSavedCol('activity'),
      },
    };

    if (selectedTopicItem?.id) {
      setListItems((prev) =>
        prev.map((it) =>
          it.id === selectedTopicItem.id
            ? {
              ...it,
              projectLeaders: updatedHeaderInfo.projectLeaders || [],
              projectLeader: updatedHeaderInfo.projectLeader || '',
            }
            : it
        )
      );
    }

    try {
      const hasTopicId = Boolean(selectedTopicItem?.id);
      const sheetKey = hasTopicId ? `item_${selectedTopicItem.id}` : `unit_${selectedUnit}`;
      const revisionAtSave = formRevisionRef.current;

      const saveRes = await sheetApi.save(sheetKey, {
        headerInfo: updatedHeaderInfo,
        rows: currentRows,
        isAutoSave: silent,
      });
      if (saveRes && saveRes.success === false) {
        throw new Error(saveRes.message || 'Failed to save sheet data');
      }

      savedRevisionRef.current = revisionAtSave;
      if (!silent) showToast('Changes saved to database.');
    } catch (error) {
      console.warn('Could not save PTM form changes to database', error);
      if (!silent) showToast('❌ Failed to save changes to database.');
    }
  };

  useEffect(() => {
    if (currentView !== 'form') return undefined;
    formStateRef.current = { headerInfo, ptmRows };
    if (formRevisionRef.current === savedRevisionRef.current) return undefined;

    const timer = setTimeout(() => {
      persistFormChanges({ silent: true });
    }, 1200);

    return () => clearTimeout(timer);
  }, [ptmRows, headerInfo, currentView, selectedUnit, selectedTopicItem?.id]);

  const handleSendMailClick = async () => {
    const missingHeader = [];
    if (!String(headerInfo?.model || '').trim()) missingHeader.push('Model');
    if (!String(headerInfo?.apqpLeader || '').trim()) missingHeader.push('APQP Leader');
    if (!String(headerInfo?.projectLeader || '').trim()) missingHeader.push('Project Leader');
    if (!String(headerInfo?.reviewDate || '').trim()) missingHeader.push('Review Date');
    if (!String(headerInfo?.rank || '').trim()) missingHeader.push('Rank');
    if (!String(headerInfo?.phase || '').trim()) missingHeader.push('Phase');

    if (missingHeader.length > 0) {
      showToast(`⚠️ Please fill mandatory header fields before sending mail: ${missingHeader.join(', ')}`);
      return;
    }

    const currentRows = formStateRef.current.ptmRows || [];
    if (!validatePtmRowsForSave(currentRows)) {
      return;
    }

    await persistFormChanges({ silent: true });
    setIsSendMailOpen(true);
  };

  const handleSelectUnit = (unit) => {
    const isAll = unit === 'All' || unit === 'All Units';
    const nextUnit = isAll ? 'All' : (VALID_UNITS.includes(unit) ? unit : 'Bawal');
    try {
      sessionStorage.setItem('ptm_selected_unit', nextUnit);
    } catch { }
    const targetUnit = isAll ? 'All Units' : nextUnit;
    const nextRows = createDefaultBlankRows(10, targetUnit);
    const nextHeaderInfo = createBlankHeaderInfo(null, currentUser);
    setPtmRows(nextRows);
    setHeaderInfo(nextHeaderInfo);
    formStateRef.current = { ptmRows: nextRows, headerInfo: nextHeaderInfo };
    historyRef.current = { undo: [], redo: [] };
    setSelectedUnit(nextUnit);
    setCurrentPage(1);
    setCurrentView('list');
    setSelectedTopicItem(null);
  };

  const [ptmSearch, setPtmSearch] = useState('');
  const [ptmPhaseFilter, setPtmPhaseFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  /* ── Handlers for PTM Dashboard List ── */
  const visibleListItems = useMemo(() => {
    return getPTMVisibleSheets(listItems, selectedUnit, activeTab, {
      currentUser,
      search: listSearch,
      fromDate,
      toDate
    });
  }, [listItems, selectedUnit, activeTab, currentUser, listSearch, fromDate, toDate]);

  const ptmSectionCounts = useMemo(() => {
    return getPTMSectionCounts(visibleListItems, activeTab, {
      currentUser
    });
  }, [visibleListItems, activeTab, currentUser]);

  const filteredListItems = useMemo(() => {
    return filterPTMRecordsBySection(visibleListItems, activeTab, activePtmSection, {
      currentUser
    });
  }, [visibleListItems, activeTab, activePtmSection, currentUser]);

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredListItems.slice(start, start + itemsPerPage);
  }, [filteredListItems, currentPage, itemsPerPage]);

  const handleOpenForm = async (item) => {
    if (!selectedUnit || isOpeningSheet) return;
    setIsOpeningSheet(true);
    setSelectedTopicItem(item);
    const hasTopicId = Boolean(item?.id);
    const sheetKey = hasTopicId ? `item_${item.id}` : `unit_${selectedUnit === 'All Units' ? (item?.plant || 'All Units') : selectedUnit}`;

    let apiRows = null;
    let apiHeaderInfo = null;

    try {
      const res = await sheetApi.get(sheetKey);
      if (res && res.success && res.data) {
        if (Array.isArray(res.data.rows) && res.data.rows.length > 0) apiRows = res.data.rows;
        if (res.data.headerInfo) apiHeaderInfo = res.data.headerInfo;
      }
    } catch (e) {
      console.warn('Could not load sheet from backend API', e);
    } finally {
      setIsOpeningSheet(false);
    }

    let nextRows = Array.isArray(apiRows) && apiRows.length > 0 ? apiRows : null;
    let nextHeaderInfo = apiHeaderInfo || null;

    if (!nextRows || !nextHeaderInfo) {
      const targetUnit = selectedUnit === 'All Units' ? (item?.plant || 'All Units') : selectedUnit;
      nextRows = nextRows || createDefaultBlankRows(10, item?.plant || targetUnit);
      nextHeaderInfo = nextHeaderInfo || createBlankHeaderInfo(item, currentUser);
    }

    if (currentUser && !String(nextHeaderInfo?.apqpLeader || '').trim()) {
      const loginName = String(currentUser.name || currentUser.fullName || currentUser.username || '').trim();
      if (loginName) {
        nextHeaderInfo = { ...nextHeaderInfo, apqpLeader: loginName };
      }
    }

    setPtmRows(nextRows);
    setHeaderInfo(nextHeaderInfo);
    formStateRef.current = { ptmRows: nextRows, headerInfo: nextHeaderInfo };
    formRevisionRef.current = 0;
    savedRevisionRef.current = 0;
    lastHistoryPushAtRef.current = 0;
    historyRef.current = { undo: [], redo: [] };
    setCurrentView('form');
    showToast(`Opening PTM Form for: ${item.topic}`);
  };

  const handleAddListItem = async (newItemOrItems) => {
    const items = Array.isArray(newItemOrItems) ? newItemOrItems : [newItemOrItems];
    if (items.length === 0) return;

    const prepared = items.map((newItem) => {
      const itemWithBlankSheet = { ...newItem, isBlankPTM: true };
      const blankRows = createDefaultBlankRows(10, newItem.plant);
      const blankHeader = createBlankHeaderInfo(newItem, currentUser);
      return { newItem, itemWithBlankSheet, blankRows, blankHeader };
    });

    setListItems((prev) => [...prepared.map((p) => p.itemWithBlankSheet), ...prev]);
    showToast(
      prepared.length > 1
        ? `✓ Created ${prepared.length} PTM sheets (${prepared.map((p) => p.newItem.plant).join(' & ')})`
        : '✓ New PTM item created with 10 blank rows'
    );

    // Sync to SQLite backend API
    for (const { newItem, blankRows, blankHeader } of prepared) {
      try {
        await ptmApi.create(newItem);
        await sheetApi.save(`item_${newItem.id}`, { headerInfo: blankHeader, rows: blankRows });
      } catch (e) {
        console.warn('Could not sync created PTM item to backend API', e);
      }
    }
  };

  const handleUpdateListItem = async (updatedItem) => {
    if (!updatedItem?.id) return;
    setListItems((prev) => prev.map((it) => (it.id === updatedItem.id ? updatedItem : it)));
    try {
      await ptmApi.update(updatedItem.id, updatedItem);
      showToast('✓ PTM sheet details updated');
    } catch (e) {
      console.warn('Could not update PTM item in backend API', e);
      showToast('❌ Could not update PTM sheet details in database');
    }
  };

  const handleCopyListItem = async (item) => {
    const newId = `PTM-${item.plant === 'Gujrat' ? 'GJ' : 'BW'}-${Math.floor(100 + Math.random() * 900)}`;
    const copied = {
      ...item,
      id: newId,
      topic: `${item.topic} (Copy)`,
      isBlankPTM: true,
    };
    let sourceRows = createDefaultBlankRows(10, item.plant);
    let sourceHeader = createBlankHeaderInfo(copied, currentUser);
    try {
      const res = await sheetApi.get(`item_${item.id}`);
      if (res?.success && res?.data) {
        if (Array.isArray(res.data.rows) && res.data.rows.length > 0) sourceRows = res.data.rows;
        if (res.data.headerInfo) sourceHeader = { ...res.data.headerInfo, model: copied.topic };
      }
    } catch (e) {
      console.warn('Could not fetch source PTM sheet for copy', e);
    }

    setListItems((prev) => [copied, ...prev]);
    try {
      await ptmApi.create(copied);
      await sheetApi.save(`item_${newId}`, { headerInfo: sourceHeader, rows: sourceRows });
      showToast('✓ PTM item duplicated');
    } catch (e) {
      console.warn('Could not save duplicated PTM item to database', e);
      showToast('❌ Could not duplicate PTM item to database');
    }
  };

  const handleDeleteListItem = async (id) => {
    if (!isAdmin) {
      showToast('❌ Only Admin has permission to delete PTM sheets');
      return;
    }
    setListItems((prev) => prev.filter((it) => it.id !== id));
    showToast('✓ PTM item deleted');
    try {
      await ptmApi.delete(id);
    } catch (e) {
      console.warn('Could not delete PTM item from backend API', e);
    }
  };

  const handleExportList = () => {
    if (!selectedUnit) {
      setUnitDropdownOpen(true);
      return;
    }
    const headers = ['S.No', 'ID', 'Topic', 'Description', 'Plant', 'Scope', 'Date', 'Time', 'Created By'];
    const rows = filteredListItems.map((it, idx) => [
      idx + 1,
      it.id,
      `"${(it.topic || '').replace(/"/g, '""')}"`,
      `"${(it.description || '').replace(/"/g, '""')}"`,
      it.plant,
      it.scope,
      it.date,
      it.time,
      `"${it.createdBy?.name || ''}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PTM_${selectedUnit || 'All'}_${activeTab}_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('✓ Excel/CSV report exported');
  };

  /* ── Form Reset ── */
  const handleResetPTM = () => {
    if (window.confirm('Reset all PTM rows and headers to the default template?')) {
      setHeaderInfo(initialHeaderInfo);
      setPtmRows(initialPTMRows);
      formStateRef.current = { headerInfo: initialHeaderInfo, ptmRows: initialPTMRows };
      historyRef.current = { undo: [], redo: [] };
      showToast('✓ Reset to default template');
    }
  };

  const handleAddRowFromTop = () => {
    const newRow = {
      id: 'row-' + Date.now(),
      addedFrom: 'filters',
      rowType: 'parent',
      childrenHidden: false,
      phaseNo: '',
      phaseName: '',
      reqNo: '',
      reqName: '',
      customerEvent: '',
      rankA: '',
      rankB: '',
      rankC: '',
      rankS: '',
      critical: null,
      activity: '',
      departments: {
        FA: '',
        HR: '',
        MKT: '',
        DD: '',
        PE: '',
        PPC: '',
        PROD: '',
        SCM: '',
        Quality: '',
      },
      deliverableRequired: 'Yes',
      deliverable: '',
      duration: '',
      startDatePlan: '',
      startDateActual: '',
      endDatePlan: '',
      endDateActual: '',
      hitMiss: '',
      revisedDate: '',
      noOfTimesRevised: '',
      reasonOfFailure: '',
      actionTaken: '',
      status: 'Not-Started',
      remarks: '',
      unit: selectedUnit || 'Both',
    };
    updatePtmRows((currentRows) => {
      const parentRows = currentRows.filter((row) => !(
        row.rowType === 'child' || (row.addedFrom === 'form' && row.formGroupRole === 'child')
      ));
      const highestParentSerial = parentRows.reduce((highest, row, index) => {
        const serial = Number(row.parentSerialNo) || index + 1;
        return Math.max(highest, serial);
      }, 0);
      return [...currentRows, { ...newRow, parentSerialNo: highestParentSerial + 1 }];
    });
    showToast('✓ New parent row added at bottom');
  };

  const handleExportMatrixCSV = () => {
    const headers = [
      'Phase No. / Name',
      'AIAG Req No.',
      'AIAG Requirements',
      'Customer Event Name',
      'Rank A',
      'Rank B',
      'Rank C1 & C2',
      'Rank S',
      'Critical Activity',
      'Activity (New)',
      'F&A',
      'HR',
      'MKT',
      'D&D',
      'PE',
      'PPC',
      'PROD',
      'SCM',
      'Quality',
      'Deliverable Required Yes/No',
      'Deliverable Attachment',
      'Std. Duration in Hours',
      'Start Date (Plan)',
      'Start Date (Actual)',
      'End Date (Plan)',
      'End Date (Actual)',
      'HIT/MISS',
      'No. of Times Revised',
      'Reason of Failure',
      'Action Taken Against Failure',
      'Responsible Unit',
      'Responsible Dept',
      'Responsible Staff Name',
      'Status',
      'Remarks',
    ];

    const dataRows = ptmRows.map((r) => {
      const respUnitsStr = Array.isArray(r.respUnits) && r.respUnits.length > 0 ? r.respUnits.join(', ') : (r.respUnit || '');
      const respDeptsStr = r.responsiblePersonDept || (r.respDeptsByUnit ? Object.values(r.respDeptsByUnit).flat().join(', ') : '') || '';
      const respStaffStr = r.staffEmployee || r.staffName || '';

      return [
        `"${(r.phaseName || '').replace(/"/g, '""')}"`,
        `"${r.reqNo || ''}"`,
        `"${(r.reqName || '').replace(/"/g, '""')}"`,
        `"${(r.customerEvent || '').replace(/"/g, '""')}"`,
        `"${r.rankA || ''}"`,
        `"${r.rankB || ''}"`,
        `"${r.rankC || ''}"`,
        `"${r.rankS || ''}"`,
        `"${r.critical ? 'Yes' : 'No'}"`,
        `"${(r.activity || '').replace(/"/g, '""')}"`,
        `"${r.departments?.FA || ''}"`,
        `"${r.departments?.HR || ''}"`,
        `"${r.departments?.MKT || ''}"`,
        `"${r.departments?.DD || ''}"`,
        `"${r.departments?.PE || ''}"`,
        `"${r.departments?.PPC || ''}"`,
        `"${r.departments?.PROD || ''}"`,
        `"${r.departments?.SCM || ''}"`,
        `"${r.departments?.Quality || ''}"`,
        `"${r.deliverableRequired || 'Yes'}"`,
        `"${(r.deliverableFile?.name || r.deliverable || '').replace(/"/g, '""')}"`,
        `"${r.duration || ''}"`,
        `"${r.startDatePlan || ''}"`,
        `"${r.startDateActual || ''}"`,
        `"${r.endDatePlan || ''}"`,
        `"${r.endDateActual || ''}"`,
        `"${r.hitMiss || ''}"`,
        `"${r.noOfTimesRevised || ''}"`,
        `"${(r.reasonOfFailure || '').replace(/"/g, '""')}"`,
        `"${(r.actionTaken || '').replace(/"/g, '""')}"`,
        `"${respUnitsStr.replace(/"/g, '""')}"`,
        `"${respDeptsStr.replace(/"/g, '""')}"`,
        `"${respStaffStr.replace(/"/g, '""')}"`,
        `"${r.status || ''}"`,
        `"${(r.remarks || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...dataRows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PTM_Matrix_${selectedUnit || 'All'}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('✓ Complete PTM CSV exported');
  };

  if (!currentUser && !embedded && !cmsIntegration) {
    return <LoginPage onLoginSuccess={(user) => setCurrentUser(user)} />;
  }

  const isTemplateFullScreen = currentView === 'list' && activeTab === 'Template' && isTemplateSheetOpen;
  const isFormFullScreen = currentView === 'form' || (currentView === 'process-audit' && isProcessAuditFormOpen) || isTemplateFullScreen;

  return (
    <div className={`${isFormFullScreen ? 'h-screen min-h-0 overflow-hidden' : 'min-h-screen'} bg-[#F4F6F9] text-slate-800 flex`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[95] bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 animate-fade-in">
          <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0"></span>
          {toastMessage}
        </div>
      )}
      {isOpeningSheet && (
        <div className="fixed inset-0 z-[110] bg-slate-900/20 backdrop-blur-[1px] flex items-center justify-center">
          <div className="bg-white rounded-xl px-5 py-3 shadow-lg border border-slate-200 flex items-center gap-3 text-sm font-semibold text-slate-700">
            <span className="h-4 w-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
            <span>Opening PTM Sheet...</span>
          </div>
        </div>
      )}

      {/* Add / Edit PTM Modal */}
      <AddPTMModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingSheetItem(null);
        }}
        onAdd={handleAddListItem}
        editData={editingSheetItem}
        onUpdate={handleUpdateListItem}
        defaultUnit={selectedUnit}
        currentUser={currentUser}
      />

      {/* Left Sidebar (Only in standalone mode) */}
      {!embedded && !cmsIntegration && (
        <Sidebar
          collapsed={sidebarCollapsed}
          setCollapsed={setSidebarCollapsed}
          hidden={currentView === 'form' || isTemplateFullScreen}
          currentView={currentView}
          setCurrentView={(view) => setCurrentView(view)}
          onLogout={handleLogout}
        />
      )}

      {/* Main Layout */}
      <div
        className={`flex-1 min-w-0 flex flex-col ${isFormFullScreen ? 'h-screen min-h-0 overflow-hidden' : 'min-h-screen'} transition-all duration-300 ${embedded || cmsIntegration || currentView === 'form' || isTemplateFullScreen ? 'ml-0' : sidebarCollapsed ? 'ml-16' : 'ml-60'
          }`}
      >
        {/* Top Header (Only in standalone mode) */}
        {!embedded && !cmsIntegration && currentView !== 'form' && !isTemplateFullScreen && (
          <TopHeader
            currentView={currentView}
            currentUser={currentUser}
            onLogout={handleLogout}
            onExport={handleExportList}
            onBackToList={async () => {
              await persistFormChanges({ silent: true });
              setCurrentView('list');
            }}
          />
        )}

        {/* ── VIEW 1: PTM DASHBOARD LIST VIEW ── */}
        {currentView === 'list' && (
          <main className={`ptm-page-root ${isTemplateFullScreen ? 'p-3 md:p-4 flex-1 min-h-0 h-full w-full max-w-full flex flex-col overflow-hidden' : 'p-4 md:p-6 space-y-4 flex-1 w-full mx-auto max-w-[1600px]'}`}>
            {/* 1. Scope Tabs: Plant (with Dropdown), Department, Self PTM and Calendar Filter */}
            {!isTemplateFullScreen && (
              <div className="flex flex-wrap items-center gap-3">
                <PTMTabNavigation
                  activeTab={activeTab}
                  setActiveTab={(tab) => {
                    setActiveTab(tab);
                    setActivePtmSection('Ongoing');
                    setCurrentPage(1);
                  }}
                  selectedUnit={selectedUnit}
                  setSelectedUnit={handleSelectUnit}
                />

                {/* Calendar Filter in the Green Marked Place */}
                {activeTab !== 'Template' && (
                  <div id="ptm-date-filter-bar" className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2 px-3 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[#ECEFF3]">
                    <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-600">
                      <span className="text-xs sm:text-sm font-bold text-slate-500">From Date</span>
                      <input
                        type="date"
                        value={fromDate}
                        max={toDate || undefined}
                        onChange={e => { setFromDate(e.target.value); setCurrentPage(1); }}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-600">
                      <span className="text-xs sm:text-sm font-bold text-slate-500">To Date</span>
                      <input
                        type="date"
                        value={toDate}
                        min={fromDate || undefined}
                        onChange={e => { setToDate(e.target.value); setCurrentPage(1); }}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </label>
                    {(fromDate || toDate) && (
                      <button
                        type="button"
                        onClick={() => { setFromDate(''); setToDate(''); setCurrentPage(1); }}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Clear dates
                      </button>
                    )}
                    {fromDate && toDate && fromDate > toDate && (
                      <span role="alert" className="text-xs text-red-600 font-medium">From Date must not be later than To Date.</span>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={openRecycleBin}
                  className="ml-auto flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-rose-600 border border-rose-200 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:bg-rose-50 transition-all cursor-pointer"
                  title="Open Recycle Bin"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Recycle Bin</span>
                </button>
              </div>
            )}

            {activeTab === 'Template' ? (
              <TemplatePtmPage
                isAdmin={isAdmin}
                currentUser={currentUser}
                dbEmployees={dbEmployees}
                showToast={showToast}
                onTemplateOpenChange={setIsTemplateSheetOpen}
              />
            ) : (
              <>
                {/* 2. Section Navigation: Ongoing & Done (No sub-filter bar!) */}
                <div className="bg-white rounded-2xl p-3 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[#ECEFF3] flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActivePtmSection('Ongoing');
                        setCurrentPage(1);
                      }}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm sm:text-base font-bold transition-all cursor-pointer ${activePtmSection === 'Ongoing'
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                      <Clock className="w-4 h-4" />
                      <span>Ongoing</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${activePtmSection === 'Ongoing'
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200 text-slate-700'
                          }`}
                      >
                        {ptmSectionCounts.Ongoing}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActivePtmSection('Done');
                        setCurrentPage(1);
                      }}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm sm:text-base font-bold transition-all cursor-pointer ${activePtmSection === 'Done'
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Done</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-black ${activePtmSection === 'Done'
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200 text-slate-700'
                          }`}
                      >
                        {ptmSectionCounts.Done}
                      </span>
                    </button>
                  </div>

                  <div className="text-sm text-slate-600 font-medium">
                    Showing <strong>{filteredListItems.length}</strong> {activePtmSection.toLowerCase()} {filteredListItems.length === 1 ? 'sheet' : 'sheets'}
                  </div>
                </div>

                {/* 2. Search and Action Row: Search input + Export Excel + Add PTM */}
                <div className="sticky top-0 z-20 rounded-xl bg-[#F4F6F9] py-1">
                  <FilterToolbar
                    searchQuery={listSearch}
                    setSearchQuery={(q) => {
                      setListSearch(q);
                      setCurrentPage(1);
                    }}
                    onExport={handleExportList}
                    onOpenAddModal={() => {
                      if (selectedUnit) {
                        setEditingSheetItem(null);
                        setIsAddModalOpen(true);
                      } else {
                        setUnitDropdownOpen(true);
                      }
                    }}
                  />
                </div>

                {/* 3. Table matching user screenshot with BLUE clickable topic links */}
                <div>
                  {activeTab === 'Department' ? (
                    <DepartmentPtmPage
                      items={paginatedItems}
                      unitSelected={Boolean(selectedUnit)}
                      onOpenForm={handleOpenForm}
                      onEdit={(row) => {
                        setEditingSheetItem(row);
                        setIsAddModalOpen(true);
                      }}
                      onCopy={handleCopyListItem}
                      onDelete={handleDeleteListItem}
                      onExportRow={handleExportList}
                      pageStartIndex={(currentPage - 1) * itemsPerPage}
                      canDelete={isAdmin}
                    />
                  ) : activeTab === 'Self PTM' ? (
                    <SelfPtmPage
                      items={paginatedItems}
                      unitSelected={Boolean(selectedUnit)}
                      onOpenForm={handleOpenForm}
                      onEdit={(row) => {
                        setEditingSheetItem(row);
                        setIsAddModalOpen(true);
                      }}
                      onCopy={handleCopyListItem}
                      onDelete={handleDeleteListItem}
                      onExportRow={handleExportList}
                      pageStartIndex={(currentPage - 1) * itemsPerPage}
                      canDelete={isAdmin}
                    />
                  ) : (
                    <PlantPtmPage
                      items={paginatedItems}
                      unitSelected={Boolean(selectedUnit)}
                      onOpenForm={handleOpenForm}
                      onEdit={(row) => {
                        setEditingSheetItem(row);
                        setIsAddModalOpen(true);
                      }}
                      onCopy={handleCopyListItem}
                      onDelete={handleDeleteListItem}
                      onExportRow={handleExportList}
                      pageStartIndex={(currentPage - 1) * itemsPerPage}
                      canDelete={isAdmin}
                    />
                  )}
                </div>

                {/* 4. Pagination */}
                {selectedUnit && (
                  <div>
                    <Pagination
                      totalItems={filteredListItems.length}
                      itemsPerPage={itemsPerPage}
                      currentPage={currentPage}
                      onPageChange={(p) => setCurrentPage(p)}
                    />
                  </div>
                )}
              </>
            )}
          </main>
        )}

        {/* ── VIEW: PROCESS AUDIT ── */}
        {currentView === 'process-audit' && (
          <Suspense fallback={<div className="flex flex-1 items-center justify-center text-sm text-slate-500">Loading Process Audit…</div>}>
            <ProcessAudit
              showToast={showToast}
              onFormOpenChange={setIsProcessAuditFormOpen}
            />
          </Suspense>
        )}

        {/* ── VIEW 2: PTM FORM MATRIX VIEW ── */}
        {currentView === 'form' && (
          <main className="ptm-page-root px-2 pb-2 pt-14 sm:px-3 sm:pb-3 md:px-4 md:pb-4 md:pt-14 space-y-3.5 flex-1 min-h-0 min-w-0 w-full mx-auto max-w-full flex flex-col overflow-hidden">
            {/* Top Toolbar */}
            <div className="ptm-top-toolbar fixed inset-x-0 top-0 z-[60] flex min-h-12 w-full flex-wrap items-center gap-2 border-b border-slate-300 bg-white px-4 py-2 shadow-sm">
              <button
                type="button"
                onClick={async () => {
                  await persistFormChanges({ silent: true });
                  setCurrentView('list');
                  setSelectedTopicItem(null);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={undoFormChange}
                disabled={historyRef.current.undo.length === 0}
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                title="Go to the previous form state"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={redoFormChange}
                disabled={historyRef.current.redo.length === 0}
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                title="Go to the next form state"
              >
                <Redo2 className="h-4 w-4" />
              </button>
              {hasFullSheetAccess && (
                <button
                  type="button"
                  onClick={handleAddRowFromTop}
                  className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-sm font-bold text-white hover:bg-blue-700 cursor-pointer"
                  title="Add a new parent row at the bottom"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Row</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportMatrixCSV}
                className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="Export complete matrix to CSV"
              >
                <Download className="h-4 w-4 text-slate-500" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleSendMailClick}
                title="Send PTM report by email (Requires all mandatory header & row fields filled)"
                className="flex items-center gap-1.5 rounded-lg border border-blue-600 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer transition-colors"
              >
                <Mail className="h-4 w-4 text-blue-600" />
                <span>Send Mail</span>
              </button>
              <div className="ml-auto">
                <FormZoomControls selector=".ptm-zoom-surface" rootSelector="main" />
              </div>
            </div>

            {/* Scrollable body: graph + sheet scroll under the fixed toolbar */}
            <div ref={bodyScrollRef} className="ptm-body-scroll-container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-2.5 overflow-x-hidden overflow-y-auto">
              {/* PTM Status Analytics Graph (Data-wise) */}
              <PTMGraphSection
                rows={ptmRows}
                currentDate={headerInfo?.reviewDate}
                topic={selectedTopicItem}
              />  

              {/* MERGED PTM FORM + MATRIX TABLE AS A SINGLE UNIFIED DOCUMENT */}
              <div className="relative z-0 w-full min-w-0 shrink-0 bg-white rounded-xl border border-slate-300 shadow-sm overflow-x-clip">
                <div ref={sheetScrollRef} className="ptm-sheet-scroll-container min-w-0 overflow-auto max-h-[calc(100vh-120px)]">
                  <div ref={zoomSurfaceRef} className="min-w-[3200px] w-full ptm-zoom-surface">
                    <PTMHeader
                      headerInfo={headerInfo}
                      setHeaderInfo={updateHeaderInfo}
                      projectLeaderOptions={projectLeaderOptions}
                      isMerged={true}
                      readOnly={!hasFullSheetAccess}
                      sheetTopic={selectedTopicItem?.topic || ''}
                      sheetDescription={selectedTopicItem?.description || ''}
                      onBulkFillRank={handleBulkFillRank}
                      onBulkFillPhase={handleBulkFillPhase}
                      onOpenPhaseAttachment={(phase) => setPhaseAttachmentModalPhase(phase)}
                    />
                    <PTMTable
                      rows={ptmRows}
                      setRows={updatePtmRows}
                      onResetDefault={handleResetPTM}
                      searchQuery={ptmSearch}
                      setSearchQuery={setPtmSearch}
                      phaseFilter={ptmPhaseFilter}
                      setPhaseFilter={setPtmPhaseFilter}
                      deptFilter={deptFilter}
                      setDeptFilter={setDeptFilter}
                      showToast={showToast}
                      selectedUnit={selectedUnit}
                      onAddNewRow={handleAddRowFromTop}
                      isMerged={true}
                      isAdmin={isAdmin}
                      canDeleteRows={canDeleteOrMarkDone}
                      canMarkDone={canDeleteOrMarkDone}
                      canChangeStatus={canDeleteOrMarkDone}
                      dbEmployees={dbEmployees}
                      currentUser={currentUser}
                      hasFullSheetAccess={hasFullSheetAccess}
                      savedColumnSuggestions={headerInfo.savedColumnSuggestions}
                      isHeaderComplete={isHeaderComplete}
                      selectedHeaderRank={headerInfo?.rank || ''}
                      selectedHeaderPhase={headerInfo?.phase || ''}
                      onRequestAddPhaseAtRow={(rowIdx) => setAddPhaseModalRowIndex(rowIdx)}
                      sheetKey={selectedTopicItem?.id ? `item_${selectedTopicItem.id}` : `unit_${selectedUnit || 'Bawal'}`}
                      onEnsureSheetSaved={async () => {
                        const key = selectedTopicItem?.id ? `item_${selectedTopicItem.id}` : `unit_${selectedUnit || 'Bawal'}`;
                        await sheetApi.save(key, { headerInfo, rows: ptmRows });
                      }}
                    />
                  </div>
                </div>
                <div
                  ref={stickyScrollbarRef}
                  className={`ptm-sticky-h-scrollbar sticky bottom-0 z-30 w-full overflow-x-auto overflow-y-hidden bg-slate-100/95 border-t border-slate-300 rounded-b-xl ${hasSheetHorizontalOverflow ? '' : 'hidden'}`}
                  aria-label="PTM sheet horizontal scrollbar"
                >
                  <div style={{ width: `${sheetScrollWidth}px`, height: '1px' }} />
                </div>
              </div>
            </div>
          </main>
        )}
        {/* ── VIEW 2: PTM FORM MATRIX VIEW ── */}
        {currentView === 'form' && (
          <PTMSendMailModal
            isOpen={isSendMailOpen}
            onClose={() => setIsSendMailOpen(false)}
            onNotify={showToast}
            title={selectedTopicItem?.topic || headerInfo?.model || 'PTM Sheet'}
            ptmSheet={{
              id: selectedTopicItem?.id || '',
              sheetKey: selectedTopicItem?.id
                ? `item_${selectedTopicItem.id}`
                : `unit_${selectedUnit}`,
              topic: selectedTopicItem?.topic || '',
              title: selectedTopicItem?.topic || headerInfo?.model || 'PTM Sheet',
              unit: selectedTopicItem?.plant || selectedUnit || '',
              rows: ptmRows,
            }}
          />
        )}
        {currentView === 'form' && (
          <PTMTemplatePickerModal
            isOpen={Boolean(phaseAttachmentModalPhase)}
            selectedPhase={phaseAttachmentModalPhase}
            onClose={() => setPhaseAttachmentModalPhase('')}
            onApplyTemplate={handleApplyTemplateToSheet}
          />
        )}
        {currentView === 'form' && (
          <PTMAddPhaseModal
            isOpen={addPhaseModalRowIndex !== null}
            onClose={() => setAddPhaseModalRowIndex(null)}
            onAddBlankPhase={handleInsertBlankPhaseAtRow}
            onAddTemplatePhase={handleInsertTemplatePhaseAtRow}
          />
        )}
        <RecycleBinModal
          isOpen={isRecycleBinOpen}
          onClose={() => setIsRecycleBinOpen(false)}
          title="PTM Recycle Bin"
          subtitle="Deleted PTM sheets are stored here. Administrators can restore or permanently delete them."
          items={recycleBinItems}
          loading={recycleBinLoading}
          canPermanentDelete={isAdmin}
          onRestore={handleRestorePTM}
          onPermanentDelete={handlePermanentDeletePTM}
        />
      </div>
    </div>
  );
}
