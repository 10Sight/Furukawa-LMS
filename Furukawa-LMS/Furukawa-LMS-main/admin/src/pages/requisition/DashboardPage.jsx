import { formatDisplayDate, toISODate } from '../../utils/requisition/dateUtils';
import DateRangePicker from '../../components/requisition/DateRangePicker';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Navbar from '../../components/requisition/Navbar';
import Sidebar from '../../components/requisition/Sidebar';
import requisitionApi from '../../utils/requisition/requisitionApi';
import {
    loadStoredTopics,
    saveStoredTopics,
    createBlankTopicSheets,
    getRequisitionApprovalInfo,
    hasRequisitionAdminAuthority,
    getRequisitionCompletionStatus,
} from '../../utils/requisition/topicStore';
import TestingMethodView from '../../components/requisition/TestingMethodView';
import SupplierTestReportView from '../../components/requisition/SupplierTestReportView';
import MachineLabView from '../../components/requisition/MachineLabView';
import { usePrivileges } from '../../hooks/usePrivileges.jsx';
import {
    Building2,
    Calendar,
    ChevronDown,
    ClipboardList,
    Cpu,
    Plus,
    Search,
    Check,
    CheckCircle2,
    Edit3,
    Trash2,
    X,
    ChevronLeft,
    ChevronRight,
    Loader2,
    FlaskConical,
    FileCheck2,
    Lock,
    Eye
} from 'lucide-react';

/**
 * Custom select dropdown that always opens downward (lower side) with vertical & horizontal scrollbars.
 */
function DownwardDropdown({ value, onChange, options = [], placeholder, disabled = false }) {
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const handleOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [open]);

    useEffect(() => {
        if (disabled) setOpen(false);
    }, [disabled]);

    const selected = options.find((opt) => opt.value === value);

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                disabled={disabled}
                onClick={() => !disabled && setOpen((prev) => !prev)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-800 disabled:bg-slate-50 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed flex items-center justify-between gap-2 text-left"
            >
                <span className={`truncate ${selected ? 'text-slate-800' : 'text-slate-400'}`}>
                    {selected ? selected.label : placeholder}
                </span>
                <ChevronDown
                    className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                />
            </button>

            {open && !disabled && (
                <div className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-white rounded-xl border border-slate-200 shadow-lg max-h-48 overflow-y-auto overflow-x-auto py-1">
                    {options.length === 0 ? (
                        <div className="px-3.5 py-2 text-xs text-slate-400 whitespace-nowrap">
                            {placeholder}
                        </div>
                    ) : (
                        options.map((opt) => {
                            const isSelected = opt.value === value;
                            return (
                                <button
                                    key={opt.key || opt.value}
                                    type="button"
                                    onClick={() => {
                                        onChange(opt.value);
                                        setOpen(false);
                                    }}
                                    className={`w-max min-w-full text-left px-3.5 py-2 text-sm flex items-center justify-between gap-3 whitespace-nowrap transition-colors cursor-pointer ${isSelected
                                        ? 'bg-blue-50/80 text-blue-700 font-semibold'
                                        : 'text-slate-700 hover:bg-slate-50'
                                        }`}
                                >
                                    <span>{opt.label}</span>
                                    {isSelected && <Check className="w-4 h-4 text-blue-600 flex-shrink-0" />}
                                </button>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
}

function isBrowserReload() {
    try {
        if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
            const navEntries = performance.getEntriesByType('navigation');
            if (navEntries && navEntries[0]) {
                return navEntries[0].type === 'reload';
            }
        }
        if (typeof performance !== 'undefined' && performance.navigation) {
            return performance.navigation.type === 1;
        }
    } catch {
        // Ignore fallback
    }
    return false;
}

export default function DashboardPage({ embeddedInCms = false }) {
    const navigate = useNavigate();
    const location = useLocation();
    const requisitionBasePath = location.pathname.startsWith('/portal') ? '/portal/requisition' : '/cms/requisition';

    // 1. Sidebar collapse state & mobile drawer state
    const [collapsed, setCollapsed] = useState(false);
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

    // 2. Unit Dropdown & plants master list
    const [selectedUnit, setSelectedUnit] = useState('Bawal');
    const [unitDropdownOpen, setUnitDropdownOpen] = useState(false);
    const [plants, setPlants] = useState([]);
    const [loading, setLoading] = useState(false);

    // Load active plants on mount
    useEffect(() => {
        let isMounted = true;
        async function fetchPlants() {
            try {
                const plantList = await requisitionApi.getPlants();
                if (isMounted && Array.isArray(plantList) && plantList.length > 0) {
                    setPlants(plantList);
                    const defPlant = plantList.find((p) => p.is_default);
                    if (defPlant && !location.state?.selectedUnit) {
                        setSelectedUnit(defPlant.name);
                    }
                }
            } catch (err) {
                console.warn('[DashboardPage] Failed to fetch plants list:', err);
            }
        }
        fetchPlants();
        return () => { isMounted = false; };
    }, []);

    // 3. Top QA-LAB Page Switcher ('requisition' | 'testing-method' | 'supplier-report' | 'machine-lab')
    // Requisition dashboard is always open by default and clicking Requisition keeps it open
    const [activeTopPage, setActiveTopPage] = useState('requisition');
    const [requisitionWorkspaceOpen, setRequisitionWorkspaceOpen] = useState(true);

    // Requisition Type Tabs: 'General Test Requisition' placed first on far left, 'Event Test Requisition' directly to its right
    const REQUISITION_TABS = [
        { id: 'General Test Requisition', label: 'General Test Requisition' },
        { id: 'Event Test Requisition', label: 'Event Test Requisition' },
    ];
    const [activeTab, setActiveTab] = useState(() =>
        !isBrowserReload() && location.state?.activeTab
            ? location.state.activeTab
            : 'General Test Requisition'
    );

    // 3b. Clicking either checksheet opens 2 sub-pages ('Request' | 'Status'), hidden again on browser reload
    const [showChecksheetSubPages, setShowChecksheetSubPages] = useState(() =>
        Boolean(!isBrowserReload() && (location.state?.showStatusPages || location.state?.showSubPages))
    );
    const SUB_PAGES = [
        { id: 'Request', label: 'Request' },
        { id: 'Status', label: 'Status' },
    ];
    const [subPageByTab, setSubPageByTab] = useState(() => {
        const reload = isBrowserReload();
        const stateSub = !reload && location.state?.activeSubPage ? location.state.activeSubPage : 'Request';
        return {
            'General Test Requisition':
                !reload && location.state?.activeTab === 'General Test Requisition' ? stateSub : 'Request',
            'Event Test Requisition':
                !reload && location.state?.activeTab === 'Event Test Requisition' ? stateSub : 'Request',
        };
    });
    const activeSubPage = subPageByTab[activeTab] || 'Request';
    const setActiveSubPage = (subId) => {
        if (!activeTab) return;
        setSubPageByTab((prev) => ({
            ...prev,
            [activeTab]: subId,
        }));
    };

    // 3c. Status sub-page tabs (Approved, Rejected, Pending)
    const STATUS_TABS = [
        { id: 'Approved', label: 'Approved' },
        { id: 'Reject', label: 'Rejected' },
        { id: 'Pending', label: 'Pending' },
    ];
    const [statusByTab, setStatusByTab] = useState(() => {
        const reload = isBrowserReload();
        return {
            'General Test Requisition':
                !reload && location.state?.activeTab === 'General Test Requisition' && location.state?.statusTab
                    ? location.state.statusTab
                    : 'Pending',
            'Event Test Requisition':
                !reload && location.state?.activeTab === 'Event Test Requisition' && location.state?.statusTab
                    ? location.state.statusTab
                    : 'Pending',
        };
    });
    const activeStatusTab = statusByTab[activeTab] || 'Pending';
    const activeStatusLabel =
        STATUS_TABS.find((s) => s.id === activeStatusTab)?.label || activeStatusTab || 'Pending';
    const setActiveStatusTab = (statusId) => {
        if (!activeTab) return;
        setStatusByTab((prev) => ({
            ...prev,
            [activeTab]: statusId,
        }));
    };

    // 3d. Request sub-page tabs (Ongoing & Complete)
    const REQUEST_STAGES = [
        { id: 'Ongoing', label: 'Ongoing' },
        { id: 'Complete', label: 'Complete' },
    ];
    const [requestStageByTab, setRequestStageByTab] = useState(() => {
        const reload = isBrowserReload();
        const stateStage = !reload && location.state?.requestStage ? location.state.requestStage : 'Ongoing';
        return {
            'General Test Requisition':
                !reload && location.state?.activeTab === 'General Test Requisition' ? stateStage : 'Ongoing',
            'Event Test Requisition':
                !reload && location.state?.activeTab === 'Event Test Requisition' ? stateStage : 'Ongoing',
        };
    });
    const activeRequestStage = requestStageByTab[activeTab] || 'Ongoing';
    const setActiveRequestStage = (stageId) => {
        if (!activeTab) return;
        setRequestStageByTab((prev) => ({
            ...prev,
            [activeTab]: stageId,
        }));
    };

    // Clear router state after mount so browser refresh hides (Approved, Pending, Rejected) again
    const clearedRouterStateRef = useRef(false);
    useEffect(() => {
        if (location.state && !clearedRouterStateRef.current) {
            clearedRouterStateRef.current = true;
            navigate(location.pathname, { replace: true, state: null });
        }
    }, [location.pathname, location.state, navigate]);

    // 4. Search query
    const [searchQuery, setSearchQuery] = useState('');

    // 5. Topics list
    const [topics, setTopics] = useState(loadStoredTopics());

    const resolveItemType = (t) => {
        if (t?.requisitionType) return t.requisitionType;
        const name = (t?.topic || t?.requisitionName || t?.requisition_name || '').toLowerCase();
        return (
            t?.topic === 'Testing' ||
            t?.topic === 'Testing 2' ||
            t?.requisitionName === 'Testing' ||
            t?.requisitionName === 'Testing 2' ||
            name.includes('general') ||
            name.includes('routine')
        )
            ? 'General Test Requisition'
            : 'Event Test Requisition';
    };

    // Fetch topics from backend API strictly for the clicked checksheet
    const fetchTopics = useCallback(async () => {
        if (!activeTab) {
            setTopics([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const plantParam = selectedUnit || 'All Units';
            const res = activeTab === 'General Test Requisition'
                ? await requisitionApi.getGeneralTests({
                    plant: plantParam,
                    search: searchQuery || undefined,
                })
                : await requisitionApi.getEventTests({
                    plant: plantParam,
                    search: searchQuery || undefined,
                });
            const items = res?.data || [];
            const cachedTopics = loadStoredTopics();
            const cachedById = new Map(cachedTopics.map((c) => [c.id, c]));
            const mergedItems = items.map((item) => {
                const cached = cachedById.get(item.id);
                const scopedItem = { ...item, requisitionType: activeTab };
                if (!cached) return scopedItem;
                const serverApproval = getRequisitionApprovalInfo(scopedItem);
                const cachedApproval = getRequisitionApprovalInfo(cached);
                const submissionFields = {
                    submittedToAdmin: Boolean(scopedItem.submittedToAdmin || cached.submittedToAdmin),
                    submittedBy: scopedItem.submittedBy || cached.submittedBy || '',
                    submittedAt: scopedItem.submittedAt || cached.submittedAt || '',
                    emailedTo: scopedItem.emailedTo || cached.emailedTo || '',
                    emailedAt: scopedItem.emailedAt || cached.emailedAt || '',
                };
                if (serverApproval.tabStatus === 'Pending' && cachedApproval.tabStatus !== 'Pending') {
                    return {
                        ...scopedItem,
                        ...submissionFields,
                        sheets: cached.sheets,
                        approvalStatus: cachedApproval.approvalStatus,
                        approvalName: cachedApproval.approvalName,
                        approvalDate: cachedApproval.approvalDate,
                        rejectionReason: cachedApproval.rejectionReason,
                        approvedBy: cachedApproval.approvedBy,
                    };
                }
                return {
                    ...scopedItem,
                    ...submissionFields,
                    sheets: scopedItem.sheets || cached.sheets,
                };
            });
            setTopics(mergedItems);
        } catch (err) {
            console.warn('[DashboardPage] API fetch failed, fallback to local storage:', err);
            const cached = loadStoredTopics().filter((t) => resolveItemType(t) === activeTab);
            setTopics(cached);
        } finally {
            setLoading(false);
        }
    }, [activeTab, selectedUnit, searchQuery]);

    useEffect(() => {
        fetchTopics();
    }, [fetchTopics]);

    // 6. Toast notification
    const [toastMessage, setToastMessage] = useState('');
    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(''), 3500);
    };

    // Authenticated logged-in user details & role-based approval authority
    const authUser = useSelector((state) => state.auth?.user);
    const { hasPrivilege } = usePrivileges();
    const canManageApprovals = useMemo(
        () => hasRequisitionAdminAuthority(authUser) || hasPrivilege('requisition:approve'),
        [authUser, hasPrivilege]
    );
    const effectiveActiveTopPage = activeTopPage;
    const effectiveSubPage = activeSubPage;
    const effectiveRequestStage = activeRequestStage;
    const effectiveShowStatusPages = showChecksheetSubPages && effectiveSubPage === 'Status';
    const effectiveShowRequestPages = showChecksheetSubPages && effectiveSubPage === 'Request';
    const isReadOnlyCompleteView = effectiveShowRequestPages && effectiveRequestStage === 'Complete';
    const currentUserName = useMemo(() => {
        if (authUser && (authUser.name || authUser.username)) {
            const emp = authUser.empCode || authUser.employeeId || authUser.empId || authUser.id || '';
            const name = authUser.name || authUser.username;
            return emp ? `${name} (${emp})` : name;
        }
        try {
            const raw = sessionStorage.getItem('user') || localStorage.getItem('user') || localStorage.getItem('auth_user');
            if (raw) {
                const u = JSON.parse(raw);
                const emp = u.empCode || u.employeeId || u.empId || u.id || '';
                const name = u.name || u.username || 'User';
                return emp ? `${name} (${emp})` : name;
            }
        } catch { }
        return 'Authorized User';
    }, [authUser]);

    const currentUserId = useMemo(() => {
        if (authUser) {
            return authUser.empCode || authUser.employeeId || authUser.empId || authUser.id || 'USER';
        }
        try {
            const raw = sessionStorage.getItem('user') || localStorage.getItem('user') || localStorage.getItem('auth_user');
            if (raw) {
                const u = JSON.parse(raw);
                return u.empCode || u.employeeId || u.empId || u.id || 'USER';
            }
        } catch { }
        return 'USER';
    }, [authUser]);

    // Master Departments & Sections list from backend API
    const [departmentsList, setDepartmentsList] = useState([]);
    const [sectionsList, setSectionsList] = useState([]);

    const loadMasterDepts = useCallback(async () => {
        try {
            const [deptData, secData] = await Promise.all([
                requisitionApi.getDepartments(),
                requisitionApi.getSections(),
            ]);
            if (Array.isArray(deptData) && deptData.length > 0) {
                setDepartmentsList(deptData);
            }
            if (Array.isArray(secData) && secData.length > 0) {
                setSectionsList(secData);
            }
        } catch (err) {
            console.warn('[DashboardPage] Failed to load master departments/sections:', err);
        }
    }, []);

    useEffect(() => {
        loadMasterDepts();
    }, [loadMasterDepts]);

    // 7. Add Requisition Modal state
    const [addModalOpen, setAddModalOpen] = useState(false);
    const [newTopicName, setNewTopicName] = useState('');
    const [newDescription, setNewDescription] = useState('');
    const [newDepartment, setNewDepartment] = useState('');
    const [newSection, setNewSection] = useState('');
    const newCreatedBy = currentUserName;
    const newCreatedId = currentUserId;

    // Helper to filter sections strictly by selected Department (matching ID or name)
    const getSectionsForDepartment = useCallback((departmentValue) => {
        if (!departmentValue || !departmentValue.trim()) return [];
        const deptNorm = departmentValue.trim().toLowerCase();
        const matched = departmentsList.find(
            (d) =>
                (d.name && d.name.trim().toLowerCase() === deptNorm) ||
                (d.uniCode && d.uniCode.trim().toLowerCase() === deptNorm) ||
                `${d.id}` === `${departmentValue}`
        );
        return sectionsList.filter((s) => {
            if (matched && (`${s.departmentId}` === `${matched.id}` || `${s.department_id}` === `${matched.id}`)) {
                return true;
            }
            const secDeptName = (s.departmentName || s.department || '').trim().toLowerCase();
            return secDeptName && secDeptName === deptNorm;
        });
    }, [departmentsList, sectionsList]);

    // Ensure sections are loaded from backend DB whenever a department is chosen in Add or Edit modal
    const ensureSectionsLoadedForDepartment = useCallback(async (departmentValue) => {
        if (!departmentValue || !departmentValue.trim()) return;
        const deptNorm = departmentValue.trim().toLowerCase();
        const matched = departmentsList.find(
            (d) =>
                (d.name && d.name.trim().toLowerCase() === deptNorm) ||
                (d.uniCode && d.uniCode.trim().toLowerCase() === deptNorm) ||
                `${d.id}` === `${departmentValue}`
        );
        if (!matched?.id) return;

        const alreadyHas = sectionsList.some(
            (s) => `${s.departmentId}` === `${matched.id}` || `${s.department_id}` === `${matched.id}`
        );
        if (alreadyHas) return;

        try {
            const deptSections = await requisitionApi.getSections(matched.id);
            if (Array.isArray(deptSections) && deptSections.length > 0) {
                setSectionsList((prev) => {
                    const existingKeys = new Set(prev.map((s) => `${s.id || s.name}-${s.departmentId || ''}`));
                    const additions = deptSections.filter(
                        (s) => !existingKeys.has(`${s.id || s.name}-${s.departmentId || ''}`)
                    );
                    return additions.length > 0 ? [...prev, ...additions] : prev;
                });
            }
        } catch {
            // Keep existing list on network fallback
        }
    }, [departmentsList, sectionsList]);

    // Filter sections dynamically based on selected Department for Add Modal
    const filteredNewSections = useMemo(
        () => getSectionsForDepartment(newDepartment),
        [getSectionsForDepartment, newDepartment]
    );

    // 7b. Edit Requisition Modal state
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [editTopicName, setEditTopicName] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editDepartment, setEditDepartment] = useState('');
    const [editSection, setEditSection] = useState('');

    // Retry loading Departments/Sections when Create or Edit modal opens if lists are still empty
    useEffect(() => {
        if ((addModalOpen || editModalOpen) && (departmentsList.length === 0 || sectionsList.length === 0)) {
            loadMasterDepts();
        }
    }, [addModalOpen, editModalOpen, departmentsList.length, sectionsList.length, loadMasterDepts]);

    // Filter sections dynamically based on selected Department for Edit Modal
    const filteredEditSections = useMemo(
        () => getSectionsForDepartment(editDepartment),
        [getSectionsForDepartment, editDepartment]
    );

    // 8. Date Range Selector / Filter state for Table Page
    const [startDateFilter, setStartDateFilter] = useState('');
    const [endDateFilter, setEndDateFilter] = useState('');
    const [dateRangePickerOpen, setDateRangePickerOpen] = useState(false);
    const dateFilterButtonRef = useRef(null);

    // Topics strictly scoped to the selected Unit and clicked Checksheet Type (never mixes both checksheets)
    const unitAndTypeTopics = topics.filter((t) => {
        if (!activeTab) return false;
        if (selectedUnit && selectedUnit !== 'All Units') {
            const itemUnit = t.unit || t.plantName || t.plant_name;
            if (itemUnit && itemUnit.toLowerCase() !== selectedUnit.toLowerCase()) return false;
        }
        return resolveItemType(t) === activeTab;
    });

    const statusCounts = useMemo(() => {
        const counts = { Approved: 0, Pending: 0, Reject: 0 };
        unitAndTypeTopics.forEach((item) => {
            if (getRequisitionCompletionStatus(item) === 'Complete') return;
            const { tabStatus } = getRequisitionApprovalInfo(item);
            if (counts[tabStatus] !== undefined) counts[tabStatus] += 1;
        });
        return counts;
    }, [unitAndTypeTopics]);

    const requestCounts = useMemo(() => {
        const counts = { Ongoing: 0, Complete: 0 };
        unitAndTypeTopics.forEach((item) => {
            const stage = getRequisitionCompletionStatus(item);
            if (counts[stage] !== undefined) counts[stage] += 1;
        });
        return counts;
    }, [unitAndTypeTopics]);

    // Filter topics based on selected sub-page (Request: Ongoing/Complete or Status: Approved/Pending/Rejected), date range, and searchQuery
    const filteredTopics = unitAndTypeTopics.filter((t) => {
        const completionStatus = getRequisitionCompletionStatus(t);
        const isCompletedPage = effectiveShowRequestPages && effectiveRequestStage === 'Complete';
        if (isCompletedPage) {
            if (completionStatus !== 'Complete') return false;
        } else if (completionStatus === 'Complete') {
            return false;
        }
        if (effectiveShowStatusPages && getRequisitionApprovalInfo(t).tabStatus !== activeStatusTab) return false;
        if (effectiveShowRequestPages && completionStatus !== effectiveRequestStage) return false;

        // Date Range Filter (inclusive)
        if (startDateFilter || endDateFilter) {
            const itemIso = toISODate(t.date || t.slipDate || t.slip_date || t.createdAt || t.created_at);
            if (itemIso) {
                if (startDateFilter && itemIso < startDateFilter) return false;
                if (endDateFilter && itemIso > endDateFilter) return false;
            } else {
                return false;
            }
        }

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const matchTopic = (t.topic || t.requisitionName || t.requisition_name || '').toLowerCase().includes(q);
            const matchDesc = t.description?.toLowerCase().includes(q);
            const matchId = t.id?.toLowerCase().includes(q);
            const matchUser = (t.createdByName || t.created_by || '').toLowerCase().includes(q) || (t.createdById || t.created_by_id || '').toLowerCase().includes(q);
            const matchEvent = (t.eventTrigger || '').toLowerCase().includes(q);
            const matchDept = (t.department || '').toLowerCase().includes(q);
            const matchSec = (t.section || '').toLowerCase().includes(q);
            return matchTopic || matchDesc || matchId || matchUser || matchEvent || matchDept || matchSec;
        }
        return true;
    });

    // Open sheet redirection helper
    const handleOpenTopic = (item) => {
        const reqType = item.requisitionType || activeTab;
        const targetSheet = reqType === 'Event Test Requisition' ? 'Sheet 3' : 'Sheet 1';
        const completionStage = getRequisitionCompletionStatus(item);
        navigate(`${requisitionBasePath}/topic/${item.id}`, {
            state: {
                requisitionType: reqType,
                defaultTab: targetSheet,
                openRequisitionWorkspace: true,
                showStatusPages: showChecksheetSubPages,
                showSubPages: showChecksheetSubPages,
                activeSubPage: showChecksheetSubPages ? effectiveSubPage : 'Request',
                requestStage: completionStage,
                statusTab: activeStatusTab,
            },
        });
    };

    // Handle adding a new Requisition item and opening its checksheet
    const handleCreateTopic = async (e) => {
        e.preventDefault();
        if (!newTopicName.trim()) {
            showToast('Please enter Requisition Details.');
            return;
        }
        if (!newDepartment.trim()) {
            showToast('Please select a Department.');
            return;
        }
        if (!newSection.trim()) {
            showToast('Please select a Section.');
            return;
        }

        const targetType = activeTab === 'Event Test Requisition'
            ? 'Event Test Requisition'
            : 'General Test Requisition';
        const isEventType = targetType === 'Event Test Requisition';
        const targetSheet = isEventType ? 'Sheet 3' : 'Sheet 1';

        const now = new Date();
        const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const isoDate = toISODate(now);
        const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
        const unit = (selectedUnit && selectedUnit !== 'All Units') ? selectedUnit : 'Bawal';

        const blankSheets = createBlankTopicSheets();
        const sheetKey = isEventType ? 'Event Test' : 'General Test';
        const prefilledFormData = {
            ...(blankSheets[sheetKey]?.formData || {}),
            date: isoDate,
            time: timeStr,
            deptt: newDepartment.trim(),
            requestBy: newCreatedBy,
            requestedName: newCreatedBy,
            ...(isEventType ? { newDevelopment: true } : {}),
        };
        const prefilledRows = blankSheets[sheetKey]?.rows || [];
        const initializedSheets = {
            ...blankSheets,
            [sheetKey]: { formData: prefilledFormData, rows: prefilledRows },
            [targetSheet]: { formData: prefilledFormData, rows: prefilledRows },
        };

        const payload = {
            requisitionName: newTopicName.trim(),
            requisition_name: newTopicName.trim(),
            topic: newTopicName.trim(),
            requisitionType: targetType,
            description: newDescription.trim() || newTopicName.trim(),
            department: newDepartment.trim(),
            section: newSection.trim(),
            plant: unit,
            plantName: unit,
            plant_name: unit,
            date: dateStr,
            time: timeStr,
            createdByName: newCreatedBy,
            createdById: newCreatedId,
            avatarText: (newCreatedBy || 'GT').slice(0, 2).toUpperCase(),
            avatarBg: isEventType
                ? 'bg-violet-100 text-violet-700 border-violet-200'
                : 'bg-blue-100 text-blue-700 border-blue-200',
            formData: prefilledFormData,
            rows: prefilledRows,
        };

        let createdRecord = null;
        try {
            const apiCreated = isEventType
                ? await requisitionApi.createEventTest({
                    ...payload,
                    new_development: 1,
                    newDevelopment: true,
                })
                : await requisitionApi.createGeneralTest(payload);

            createdRecord = {
                ...payload,
                ...(apiCreated && typeof apiCreated === 'object' ? apiCreated : {}),
                id: apiCreated?.id || (typeof crypto !== 'undefined' && crypto.randomUUID
                    ? crypto.randomUUID()
                    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`),
                unit: apiCreated?.plantName || apiCreated?.unit || unit,
                category: 'Plant',
                requisitionType: targetType,
                eventTrigger: apiCreated?.eventTrigger || (isEventType ? 'New Development' : ''),
                sheets: initializedSheets,
            };
            showToast(`Created new ${targetType}: "${createdRecord.topic}"`);
        } catch (err) {
            console.error('Failed to create requisition via API:', err);
            const generatedId = (typeof crypto !== 'undefined' && crypto.randomUUID)
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

            createdRecord = {
                id: generatedId,
                unit,
                category: 'Plant',
                requisitionType: targetType,
                eventTrigger: isEventType ? 'New Development' : '',
                ...payload,
                sheets: initializedSheets,
            };
            showToast(`Created new ${targetType}: "${createdRecord.topic}" (saved locally)`);
        }

        const cachedTopics = loadStoredTopics();
        const updatedCached = [createdRecord, ...cachedTopics.filter((t) => t.id !== createdRecord.id)];
        saveStoredTopics(updatedCached);
        setTopics((prev) => [createdRecord, ...prev.filter((t) => t.id !== createdRecord.id)]);

        if (targetType !== activeTab) {
            setActiveTab(targetType);
        }
        setShowChecksheetSubPages(true);
        setSubPageByTab((prev) => ({ ...prev, [targetType]: 'Request' }));
        setRequestStageByTab((prev) => ({ ...prev, [targetType]: 'Ongoing' }));
        setStatusByTab((prev) => ({ ...prev, [targetType]: 'Pending' }));

        setAddModalOpen(false);
        setNewTopicName('');
        setNewDescription('');
        setNewDepartment('');
        setNewSection('');

        navigate(`${requisitionBasePath}/topic/${createdRecord.id}`, {
            state: {
                requisitionType: targetType,
                defaultTab: targetSheet,
                openRequisitionWorkspace: true,
                showStatusPages: true,
                showSubPages: true,
                activeSubPage: 'Request',
                requestStage: 'Ongoing',
                statusTab: 'Pending',
            },
        });
    };

    // Open Edit Requisition Modal pre-filled with row data (only for Ongoing checksheets)
    const handleOpenEditModal = (item) => {
        if (getRequisitionCompletionStatus(item) === 'Complete') {
            showToast('Completed checksheet is read-only and cannot be edited.');
            return;
        }
        setEditingItem(item);
        setEditTopicName(item.topic || item.requisitionName || item.requisition_name || '');
        setEditDescription(item.description || '');
        const dept = item.department ||
            item.sheets?.['General Test']?.formData?.deptt ||
            item.sheets?.['Event Test']?.formData?.deptt ||
            item.sheets?.['Sheet 1']?.formData?.deptt ||
            item.sheets?.['Sheet 3']?.formData?.deptt || '';
        setEditDepartment(dept);
        setEditSection(item.section || '');
        setEditModalOpen(true);
    };

    // Save edited Requisition row
    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editTopicName.trim()) {
            showToast('Please enter Requisition Details.');
            return;
        }
        if (!editDepartment.trim()) {
            showToast('Please select a Department.');
            return;
        }
        if (!editSection.trim()) {
            showToast('Please select a Section.');
            return;
        }

        const payload = {
            requisitionName: editTopicName.trim(),
            requisition_name: editTopicName.trim(),
            topic: editTopicName.trim(),
            description: editDescription.trim() || editTopicName.trim(),
            department: editDepartment.trim(),
            section: editSection.trim(),
        };

        try {
            if (activeTab === 'General Test Requisition' || editingItem.requisitionType === 'General Test Requisition') {
                await requisitionApi.updateGeneralTest(editingItem.id, payload);
            } else {
                await requisitionApi.updateEventTest(editingItem.id, payload);
            }
            showToast(`Updated "${editTopicName.trim()}" successfully!`);
            fetchTopics();
        } catch (err) {
            console.error('Failed to update requisition via API:', err);
            const updated = topics.map((t) => {
                if (t.id === editingItem.id) {
                    return {
                        ...t,
                        ...payload,
                    };
                }
                return t;
            });
            setTopics(updated);
            saveStoredTopics(updated);
            showToast(`Updated "${editTopicName.trim()}" (saved locally)`);
        }

        setEditModalOpen(false);
        setEditingItem(null);
    };

    // Clone topic
    const handleCloneTopic = async (record) => {
        const cloneName = `${record.topic || record.requisitionName || record.requisition_name} (Copy)`;
        const payload = {
            requisitionName: cloneName,
            requisition_name: cloneName,
            topic: cloneName,
            description: record.description || cloneName,
            department: record.department,
            section: record.section,
            plant: record.unit || record.plantName || record.plant_name || selectedUnit || 'Bawal',
            plantName: record.unit || record.plantName || record.plant_name || selectedUnit || 'Bawal',
            plant_name: record.unit || record.plantName || record.plant_name || selectedUnit || 'Bawal',
            formData: record.formData || {},
            rows: record.rows || [],
        };

        try {
            if (activeTab === 'General Test Requisition' || record.requisitionType === 'General Test Requisition') {
                await requisitionApi.createGeneralTest(payload);
            } else {
                await requisitionApi.createEventTest(payload);
            }
            showToast(`Cloned record to "${cloneName}"`);
            fetchTopics();
        } catch (err) {
            console.error('Failed to clone via API:', err);
            const generatedId = (typeof crypto !== 'undefined' && crypto.randomUUID)
                ? crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

            const cloned = {
                ...record,
                id: generatedId,
                topic: cloneName,
                sheets: JSON.parse(JSON.stringify(record.sheets || createBlankTopicSheets())),
            };

            const updated = [cloned, ...topics];
            setTopics(updated);
            saveStoredTopics(updated);
            showToast(`Cloned record to "${cloned.topic}" (local)`);
        }
    };

    // Delete topic (Admin only; blocked if Complete)
    const handleDeleteTopic = async (itemOrId, topicName) => {
        if (!canManageApprovals) return;
        const targetItem = typeof itemOrId === 'object' && itemOrId !== null
            ? itemOrId
            : topics.find((t) => t.id === itemOrId);
        const id = typeof itemOrId === 'object' && itemOrId !== null ? itemOrId.id : itemOrId;
        const resolvedName = topicName || targetItem?.topic || targetItem?.requisitionName || 'Record';

        if (targetItem && getRequisitionCompletionStatus(targetItem) === 'Complete') {
            showToast('Completed checksheet cannot be deleted.');
            return;
        }

        if (window.confirm(`Are you sure you want to delete "${resolvedName}"?`)) {
            try {
                if ((targetItem?.requisitionType || activeTab) === 'General Test Requisition') {
                    await requisitionApi.deleteGeneralTest(id);
                } else {
                    await requisitionApi.deleteEventTest(id);
                }
                showToast(`Deleted record "${resolvedName}"`);
                fetchTopics();
            } catch (err) {
                console.error('Failed to delete requisition via API:', err);
                const updated = topics.filter((t) => t.id !== id);
                setTopics(updated);
                saveStoredTopics(updated);
                showToast(`Deleted record "${resolvedName}" (local)`);
            }
        }
    };

    return (
        <div className={`${embeddedInCms ? 'min-h-[calc(100vh-110px)]' : 'min-h-screen bg-[#F1F3F5]'} text-black`}>
            {/* Sidebar (only in standalone mode) */}
            {!embeddedInCms && (
                <Sidebar
                    collapsed={collapsed}
                    setCollapsed={setCollapsed}
                    mobileOpen={mobileSidebarOpen}
                    setMobileOpen={setMobileSidebarOpen}
                />
            )}

            {/* Main column */}
            <div
                className={`flex flex-col ${embeddedInCms ? '' : 'min-h-screen transition-all duration-300 ' + (collapsed ? 'md:ml-20' : 'md:ml-64')}`}
            >
                {/* Navbar (only in standalone mode) */}
                {!embeddedInCms && (
                    <Navbar
                        collapsed={collapsed}
                        onExport={() => window.print()}
                        activeSheetTopic="REQUISITION"
                        onBackToPDCA={() => { }}
                        onBackToRequisition={() => { }}
                        onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
                    />
                )}

                {/* Content Area with compact padding to minimize scrolling */}
                <main className="flex-1 min-w-0 p-2 sm:p-4 bg-[#F8FAFC]">
                    {/* Toast Notification */}
                    {toastMessage && (
                        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs sm:text-sm font-medium animate-in fade-in slide-in-from-bottom-2 duration-200">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                            <span>{toastMessage}</span>
                            <button
                                onClick={() => setToastMessage('')}
                                className="ml-2 text-slate-400 hover:text-white"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}

                    {/* Main Container Card fitted cleanly to viewport width */}
                    <div className="w-full max-w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3 sm:p-4 flex flex-col gap-3">

                        {/* 1. TOP CONTROL BAR: Select Plant Dropdown FIRST (hidden on Machine Lab), followed by Requisition, Testing Method, Supplier Inspection Report & Machine Lab */}
                        <div className="flex flex-wrap items-center gap-2.5 pb-3 border-b border-slate-100">
                            {/* First: Select Plant / Unit Dropdown (hidden on Machine Lab since Machine Lab has its own unit dropdown) */}
                            {effectiveActiveTopPage !== 'machine-lab' && (
                            <div className="relative">
                                <button
                                    type="button"
                                    id="select-plant-dropdown-btn"
                                    onClick={() => setUnitDropdownOpen(!unitDropdownOpen)}
                                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition-all shadow-2xs cursor-pointer"
                                    title="Select Plant / Unit"
                                >
                                    <Building2 className="w-4 h-4 text-slate-500 flex-shrink-0" />
                                    <span>
                                        <strong className={selectedUnit ? 'text-slate-900 font-semibold' : 'text-slate-400 font-normal'}>
                                            {selectedUnit || 'Select Plant / Unit'}
                                        </strong>
                                    </span>
                                    <ChevronDown
                                        className={`w-3.5 h-3.5 text-slate-400 stroke-[2.5] transition-transform duration-200 ${unitDropdownOpen ? 'rotate-180' : ''
                                            }`}
                                    />
                                </button>

                                {/* Dropdown Menu */}
                                {unitDropdownOpen && (
                                    <>
                                        <div
                                            className="fixed inset-0 z-40"
                                            onClick={() => setUnitDropdownOpen(false)}
                                        />
                                        <div className="absolute left-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-50 text-xs sm:text-sm font-medium animate-in fade-in duration-150">
                                            <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                                                Select Plant / Unit
                                            </div>
                                            {(plants.length > 0 ? Array.from(new Set([...plants.map((p) => p.name), 'All Units'])) : ['Bawal', 'Gujrat', 'All Units']).map((unit) => {
                                                const isSelected = selectedUnit === unit;
                                                return (
                                                    <button
                                                        key={unit}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedUnit(unit);
                                                            setUnitDropdownOpen(false);
                                                            showToast(unit === 'All Units' ? 'Showing records for All Units' : `Switched to Unit: ${unit}`);
                                                        }}
                                                        className={`w-full text-left px-3.5 py-2 flex items-center justify-between transition-colors cursor-pointer ${isSelected
                                                            ? 'bg-blue-50/80 text-blue-700 font-semibold'
                                                            : 'text-slate-700 hover:bg-slate-50'
                                                            }`}
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <span
                                                                className={`w-2 h-2 rounded-full ${isSelected ? 'bg-blue-600' : 'bg-slate-300'
                                                                    }`}
                                                            />
                                                            <span>{unit}</span>
                                                        </div>
                                                        {isSelected && (
                                                            <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />
                                                        )}
                                                    </button>
                                                );
                                            })}

                                            <div className="my-1 border-t border-slate-100"></div>

                                            {/* Clear selection to test empty state */}
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedUnit('');
                                                    setUnitDropdownOpen(false);
                                                }}
                                                className="w-full text-left px-3.5 py-1.5 text-xs text-slate-500 hover:bg-slate-50 hover:text-slate-700 flex items-center gap-2 cursor-pointer"
                                            >
                                                <span>None (Clear selection)</span>
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                            )}

                            {/* After Select Plant: Requisition, Testing Method, Supplier Inspection Report & Machine Lab */}
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    id="toggle-requisition-workspace-btn"
                                    aria-expanded={effectiveActiveTopPage === 'requisition' && requisitionWorkspaceOpen}
                                    onClick={() => {
                                        setActiveTopPage('requisition');
                                        setRequisitionWorkspaceOpen(true);
                                        fetchTopics();
                                        showToast('Requisition dashboard open');
                                    }}
                                    className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${effectiveActiveTopPage === 'requisition'
                                        ? 'bg-[#2563EB] border-blue-600 text-white shadow-sm shadow-blue-500/25 hover:bg-blue-700'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                        }`}
                                    title="Requisition Dashboard Always Open"
                                >
                                    <ClipboardList className="w-4 h-4 flex-shrink-0" />
                                    <span>Requisition</span>
                                </button>

                                <button
                                    type="button"
                                    id="nav-testing-method-btn"
                                    onClick={() => {
                                        setActiveTopPage('testing-method');
                                        showToast('Showing: Testing Method');
                                    }}
                                    className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${effectiveActiveTopPage === 'testing-method'
                                        ? 'bg-[#2563EB] border-blue-600 text-white shadow-sm shadow-blue-500/25 hover:bg-blue-700'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                        }`}
                                    title="Open Testing Method Page"
                                >
                                    <FlaskConical className="w-4 h-4 flex-shrink-0" />
                                    <span>Testing Method</span>
                                </button>

                                <button
                                    type="button"
                                    id="nav-supplier-report-btn"
                                    onClick={() => {
                                        setActiveTopPage('supplier-report');
                                        showToast('Showing: Supplier Inspection Report');
                                    }}
                                    className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${effectiveActiveTopPage === 'supplier-report'
                                        ? 'bg-[#2563EB] border-blue-600 text-white shadow-sm shadow-blue-500/25 hover:bg-blue-700'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                        }`}
                                    title="Open Supplier Inspection Report Page"
                                >
                                    <FileCheck2 className="w-4 h-4 flex-shrink-0" />
                                    <span>Supplier Inspection Report</span>
                                </button>

                                <button
                                    type="button"
                                    id="nav-machine-lab-btn"
                                    onClick={() => {
                                        setActiveTopPage('machine-lab');
                                        showToast('Showing: Machine Lab');
                                    }}
                                    className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${effectiveActiveTopPage === 'machine-lab'
                                        ? 'bg-[#2563EB] border-blue-600 text-white shadow-sm shadow-blue-500/25 hover:bg-blue-700'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                                        }`}
                                    title="Open Machine Lab Page"
                                >
                                    <Cpu className="w-4 h-4 flex-shrink-0" />
                                    <span>Machine Lab</span>
                                </button>
                            </div>
                        </div>

                        {effectiveActiveTopPage === 'testing-method' ? (
                            <TestingMethodView
                                selectedUnit={selectedUnit}
                                onSelectUnit={setSelectedUnit}
                                departmentsList={departmentsList}
                                currentUserName={currentUserName}
                                currentUserId={currentUserId}
                                showToast={showToast}
                            />
                        ) : effectiveActiveTopPage === 'supplier-report' ? (
                            <SupplierTestReportView
                                selectedUnit={selectedUnit}
                                onSelectUnit={setSelectedUnit}
                                currentUserName={currentUserName}
                                currentUserId={currentUserId}
                                showToast={showToast}
                            />
                        ) : effectiveActiveTopPage === 'machine-lab' ? (
                            <MachineLabView
                                showToast={showToast}
                            />
                        ) : !requisitionWorkspaceOpen ? (
                            <div className="border border-slate-200/80 rounded-2xl bg-slate-50/50 py-14 sm:py-16 px-6 flex flex-col items-center justify-center text-center my-1">
                                <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200/80 flex items-center justify-center text-blue-600 mb-3.5 shadow-2xs">
                                    <ClipboardList className="w-7 h-7 stroke-[1.7]" />
                                </div>
                                <h3 className="text-sm sm:text-base font-bold text-slate-800">
                                    Click Requisition to Open QA-LAB Requisitions
                                </h3>
                                <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md">
                                    Select a Plant / Unit and click the <strong>Requisition</strong> button next to it to open General Test &amp; Event Test Requisitions.
                                </p>
                            </div>
                        ) : (
                            <>

                                {/* 2. REQUISITION TABS: 'General Test Requisition' first on far left, 'Event Test Requisition' directly to its right */}
                                <div className="flex flex-col gap-2.5 no-print max-w-full">
                                    <div className="flex items-center max-w-full overflow-x-auto scrollbar-none pb-0.5">
                                        <div
                                            role="tablist"
                                            aria-label="Requisition Type Tabs"
                                            className="bg-[#F8FAFC] sm:bg-slate-50/80 border border-slate-200/90 rounded-2xl p-1 inline-flex items-center gap-1 sm:gap-1.5 shadow-2xs flex-nowrap"
                                        >
                                            {REQUISITION_TABS.map((tab) => {
                                                const isActive = activeTab === tab.id;
                                                return (
                                                    <button
                                                        key={tab.id}
                                                        role="tab"
                                                        aria-selected={isActive}
                                                        id={`tab-${tab.id.toLowerCase().replace(/\s+/g, '-')}`}
                                                        type="button"
                                                        onClick={() => {
                                                            if (activeTab !== tab.id) {
                                                                setTopics([]);
                                                            }
                                                            setActiveTab(tab.id);
                                                            setShowChecksheetSubPages(true);
                                                            showToast(`Showing: ${tab.label}`);
                                                        }}
                                                        className={`px-3.5 sm:px-6 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap select-none flex-shrink-0 ${isActive
                                                            ? 'bg-white text-slate-900 font-bold border border-slate-200/90 shadow-xs ring-1 ring-slate-900/5'
                                                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent font-medium'
                                                            }`}
                                                    >
                                                        {tab.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* 2b. SUB-PAGES ON CHECKSHEET CLICK: 'Request' & 'Status' */}
                                    {showChecksheetSubPages && (
                                        <div className="flex flex-col gap-2.5">
                                            <div>
                                                <div
                                                    role="tablist"
                                                    aria-label={`${activeTab} Sub-Pages`}
                                                    className="bg-slate-100/90 border border-slate-200/90 rounded-xl p-1 inline-flex items-center gap-1 shadow-2xs flex-nowrap"
                                                >
                                                    {SUB_PAGES.map((sp) => {
                                                        const isSelected = activeSubPage === sp.id;
                                                        return (
                                                            <button
                                                                key={`${activeTab}-sub-${sp.id}`}
                                                                role="tab"
                                                                aria-selected={isSelected}
                                                                id={`subpage-tab-${sp.id.toLowerCase()}`}
                                                                type="button"
                                                                onClick={() => {
                                                                    setActiveSubPage(sp.id);
                                                                    showToast(`${activeTab} — ${sp.label}`);
                                                                }}
                                                                className={`px-4 sm:px-5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap select-none flex-shrink-0 ${isSelected
                                                                    ? 'bg-[#2563EB] text-white shadow-xs'
                                                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                                                                    }`}
                                                            >
                                                                {sp.label}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {/* 2c. INSIDE REQUEST PAGE: Ongoing & Complete Pages */}
                                            {effectiveShowRequestPages && (
                                                <div
                                                    id="request-page-controls"
                                                    className="flex flex-wrap items-center justify-between gap-2.5"
                                                >
                                                    <div
                                                        role="tablist"
                                                        aria-label={`${activeTab} Request Pages`}
                                                        className="bg-slate-100/80 border border-slate-200/90 rounded-xl p-1 inline-flex items-center gap-1 shadow-2xs flex-nowrap"
                                                    >
                                                        {REQUEST_STAGES.map((stage) => {
                                                            const isSelected = activeRequestStage === stage.id;
                                                            const count = requestCounts[stage.id] ?? 0;
                                                            const activeStyle =
                                                                stage.id === 'Complete'
                                                                    ? 'bg-emerald-600 text-white shadow-xs'
                                                                    : 'bg-sky-600 text-white shadow-xs';
                                                            const countPillStyle = isSelected
                                                                ? 'bg-white/20 text-white'
                                                                : stage.id === 'Complete'
                                                                    ? 'bg-emerald-100 text-emerald-700'
                                                                    : 'bg-sky-100 text-sky-700';
                                                            return (
                                                                <button
                                                                    key={`${activeTab}-stage-${stage.id}`}
                                                                    role="tab"
                                                                    aria-selected={isSelected}
                                                                    id={`request-stage-${stage.id.toLowerCase()}`}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setActiveRequestStage(stage.id);
                                                                        showToast(`${activeTab} Request — ${stage.label}`);
                                                                    }}
                                                                    className={`px-3.5 sm:px-5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap select-none flex-shrink-0 inline-flex items-center gap-1.5 ${isSelected
                                                                        ? activeStyle
                                                                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                                                                        }`}
                                                                >
                                                                    {stage.id === 'Complete' && (
                                                                        <Lock className="w-3.5 h-3.5 flex-shrink-0" />
                                                                    )}
                                                                    <span>{stage.label}</span>
                                                                    <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold ${countPillStyle}`}>
                                                                        {count}
                                                                    </span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>

                                                    {activeRequestStage === 'Complete' ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                                                            <Lock className="w-3.5 h-3.5 flex-shrink-0" />
                                                            <span>Complete Checksheet (Read-Only)</span>
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold">
                                                            <span>{canManageApprovals ? 'Ongoing Checksheet (Add, Update & Delete)' : 'Ongoing Checksheet (Add & Update)'}</span>
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            {/* 2d. INSIDE STATUS PAGE: Approved, Rejected, and Pending Status */}
                                            {effectiveShowStatusPages && (
                                                <div
                                                    id="status-page-controls"
                                                    className="flex flex-wrap items-center gap-2.5"
                                                >
                                                    <div
                                                        role="tablist"
                                                        aria-label={`${activeTab} Status Pages`}
                                                        className="bg-slate-100/80 border border-slate-200/90 rounded-xl p-1 inline-flex items-center gap-1 shadow-2xs flex-nowrap"
                                                    >
                                                        {STATUS_TABS.map((st) => {
                                                            const isSelected = activeStatusTab === st.id;
                                                            const count = statusCounts[st.id] ?? 0;
                                                            const activeStyle =
                                                                st.id === 'Approved'
                                                                    ? 'bg-emerald-600 text-white shadow-xs'
                                                                    : st.id === 'Reject'
                                                                        ? 'bg-rose-600 text-white shadow-xs'
                                                                        : 'bg-amber-500 text-white shadow-xs';
                                                            const countPillStyle = isSelected
                                                                ? 'bg-white/20 text-white'
                                                                : st.id === 'Approved'
                                                                    ? 'bg-emerald-100 text-emerald-700'
                                                                    : st.id === 'Reject'
                                                                        ? 'bg-rose-100 text-rose-700'
                                                                        : 'bg-amber-100 text-amber-800';
                                                            return (
                                                                <button
                                                                    key={`${activeTab}-${st.id}`}
                                                                    role="tab"
                                                                    aria-selected={isSelected}
                                                                    id={`status-tab-${st.id.toLowerCase()}`}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setActiveStatusTab(st.id);
                                                                        showToast(`${activeTab} Status — ${st.label}`);
                                                                    }}
                                                                    className={`px-3.5 sm:px-5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap select-none flex-shrink-0 inline-flex items-center gap-1.5 ${isSelected
                                                                        ? activeStyle
                                                                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                                                                        }`}
                                                                >
                                                                    <span>{st.label}</span>
                                                                    <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold ${countPillStyle}`}>
                                                                        {count}
                                                                    </span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* 3. SEARCH & ACTION BUTTON BAR */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                                    {/* Search bar matching reference screenshot */}
                                    <div className="relative flex-1 min-w-0 w-full sm:max-w-xl">
                                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Search by requisition name, description, created by..."
                                            className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-xs sm:text-sm text-slate-800 transition-all placeholder:text-slate-400"
                                        />
                                        {searchQuery && (
                                            <button
                                                type="button"
                                                onClick={() => setSearchQuery('')}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs px-1"
                                                title="Clear search"
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>

                                    {/* Action Buttons: Date Selector + Export Excel + Add Requisition */}
                                    <div className="flex items-center gap-2 w-full sm:w-auto">
                                        {/* Dual-Calendar Date Range Picker Button */}
                                        <div className="relative flex-1 sm:flex-initial">
                                            <button
                                                ref={dateFilterButtonRef}
                                                type="button"
                                                onClick={() => setDateRangePickerOpen(true)}
                                                className={`flex items-center justify-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl border transition-all shadow-2xs cursor-pointer select-none text-xs sm:text-sm font-medium ${startDateFilter || endDateFilter
                                                    ? 'border-blue-300 bg-blue-50/80 text-blue-800 font-semibold'
                                                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                                                    }`}
                                                title="Filter Records by Date"
                                            >
                                                <Calendar
                                                    className={`w-4 h-4 flex-shrink-0 ${startDateFilter || endDateFilter ? 'text-blue-600' : 'text-slate-500'
                                                        }`}
                                                />
                                                <span className="whitespace-nowrap">
                                                    {startDateFilter && endDateFilter
                                                        ? `${formatDisplayDate(startDateFilter)} - ${formatDisplayDate(endDateFilter)}`
                                                        : startDateFilter
                                                            ? `From ${formatDisplayDate(startDateFilter)}`
                                                            : endDateFilter
                                                                ? `Until ${formatDisplayDate(endDateFilter)}`
                                                                : 'Date'}
                                                </span>
                                                {(startDateFilter || endDateFilter) && (
                                                    <span
                                                        role="button"
                                                        tabIndex={0}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setStartDateFilter('');
                                                            setEndDateFilter('');
                                                            showToast('Date filter cleared');
                                                        }}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter' || e.key === ' ') {
                                                                e.stopPropagation();
                                                                setStartDateFilter('');
                                                                setEndDateFilter('');
                                                                showToast('Date filter cleared');
                                                            }
                                                        }}
                                                        className="relative z-10 p-0.5 text-slate-400 hover:text-slate-600 hover:bg-blue-100 rounded-full cursor-pointer ml-0.5"
                                                        title="Clear date filter"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </span>
                                                )}
                                            </button>
                                        </div>

                                        {!isReadOnlyCompleteView && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setNewTopicName('');
                                                    setNewDescription('');
                                                    setNewDepartment('');
                                                    setNewSection('');
                                                    setAddModalOpen(true);
                                                }}
                                                className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-blue-500/25 cursor-pointer"
                                                title="Add New Requisition"
                                            >
                                                <Plus className="w-4 h-4 stroke-[2.5] flex-shrink-0" />
                                                <span>Add Requisition</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* 4. CONDITIONAL CONTENT AREA: Empty state OR Table matching original layout */}
                                {!selectedUnit ? (
                                    /* Empty state when no unit is selected */
                                    <div className="border border-slate-200/80 rounded-2xl bg-white/70 py-16 sm:py-20 px-6 flex flex-col items-center justify-center text-center shadow-2xs my-2">
                                        <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 mb-4 shadow-2xs">
                                            <Building2 className="w-8 h-8 text-slate-300 stroke-[1.6]" />
                                        </div>
                                        <h3 className="text-base sm:text-lg font-bold text-slate-800">
                                            Please Select a Unit
                                        </h3>
                                        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-sm">
                                            Select Gujrat or Bawal from the Unit dropdown above to display the records for that unit.
                                        </p>
                                        <div className="flex items-center gap-2.5 mt-5">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedUnit('Bawal');
                                                    showToast('Unit selected: Bawal');
                                                }}
                                                className="px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 text-xs font-semibold transition-all cursor-pointer"
                                            >
                                                Select Bawal
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedUnit('Gujrat');
                                                    showToast('Unit selected: Gujrat');
                                                }}
                                                className="px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 text-xs font-semibold transition-all cursor-pointer"
                                            >
                                                Select Gujrat
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedUnit('All Units');
                                                    showToast('Showing records for All Units');
                                                }}
                                                className="px-4 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold transition-all cursor-pointer"
                                            >
                                                All Units
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    /* TABLE: Matching the screenshot exactly */
                                    <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white mt-1 shadow-2xs">

                                        <div className="overflow-x-auto touch-pan-x">
                                            <table className="w-full text-left border-collapse lg:table-fixed">
                                                <thead>
                                                    <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                                        <th className="py-3 px-2 text-center w-[52px]">S.NO</th>
                                                        <th className="py-3 px-3 w-[18%]">REQUISITION NAME</th>
                                                        <th className="py-3 px-3 w-[16%]">DESCRIPTION</th>
                                                        <th className="py-3 px-3 w-[17%]">STATUS</th>
                                                        <th className="py-3 px-3 w-[17%]">REVIEW BY</th>
                                                        <th className="py-3 px-2.5 w-[11%]">
                                                            <button
                                                                type="button"
                                                                onClick={() => setDateRangePickerOpen(true)}
                                                                className={`flex items-center gap-1 uppercase font-bold tracking-wider text-[11px] transition-colors cursor-pointer group select-none ${startDateFilter || endDateFilter
                                                                    ? 'text-blue-600 font-extrabold'
                                                                    : 'text-slate-500 hover:text-slate-800'
                                                                    }`}
                                                                title="Click to filter by date range"
                                                            >
                                                                <span>DATE</span>
                                                                <Calendar
                                                                    className={`w-3.5 h-3.5 transition-colors ${startDateFilter || endDateFilter
                                                                        ? 'text-blue-600 fill-blue-50'
                                                                        : 'text-slate-400 group-hover:text-slate-600'
                                                                        }`}
                                                                />
                                                                {(startDateFilter || endDateFilter) && (
                                                                    <span
                                                                        className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse"
                                                                        title="Date filter is active"
                                                                    />
                                                                )}
                                                            </button>
                                                        </th>
                                                        <th className="py-3 px-3 w-[14%]">CREATED BY</th>
                                                        <th className="py-3 px-2 text-center w-[108px]">ACTIONS</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                                                    {loading ? (
                                                        <tr>
                                                            <td colSpan={8} className="py-12 text-center text-slate-400">
                                                                <div className="flex items-center justify-center gap-2">
                                                                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                                                                    <span>Loading {activeTab} records...</span>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ) : filteredTopics.length === 0 ? (
                                                        <tr>
                                                            <td colSpan={8} className="py-12 text-center text-slate-400">
                                                                {effectiveShowStatusPages
                                                                    ? `No ${activeStatusLabel} ${activeTab} items found for ${selectedUnit || 'all units'}.`
                                                                    : effectiveShowRequestPages
                                                                        ? `No ${effectiveRequestStage} ${activeTab} items found for ${selectedUnit || 'all units'}.${effectiveRequestStage === 'Ongoing' ? ' Click "+ Add Requisition" to create one.' : ''}`
                                                                        : `No ${activeTab} items found for ${selectedUnit || 'all units'}. Click "+ Add Requisition" to create one.`}
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        filteredTopics.map((item, index) => {
                                                            const approvalInfo = getRequisitionApprovalInfo(item);
                                                            const completionStage = getRequisitionCompletionStatus(item);
                                                            const isCompletedItem = completionStage === 'Complete';
                                                            const statusBadgeClass =
                                                                approvalInfo.tabStatus === 'Approved'
                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                                                                    : approvalInfo.tabStatus === 'Reject'
                                                                        ? 'bg-rose-50 text-rose-700 border-rose-200/70'
                                                                        : 'bg-amber-50 text-amber-700 border-amber-200/70';
                                                            return (
                                                                <tr
                                                                    key={item.id}
                                                                    className="hover:bg-blue-50/30 transition-colors group"
                                                                >
                                                                    {/* S.NO Badge */}
                                                                    <td className="py-2.5 px-2 text-center align-top">
                                                                        <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-[11px] flex items-center justify-center font-medium mx-auto">
                                                                            {index + 1}
                                                                        </div>
                                                                    </td>

                                                                    {/* Requisition Name with Clickable link & Event/Unit/Completion tag */}
                                                                    <td className="py-2.5 px-3 align-top break-words">
                                                                        <div className="flex flex-col sm:flex-row sm:items-center gap-1 flex-wrap">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleOpenTopic(item)}
                                                                                className="font-bold text-blue-600 hover:text-blue-800 hover:underline text-left cursor-pointer transition-colors block text-xs sm:text-sm break-words"
                                                                                title={isCompletedItem ? 'View completed checksheet (read-only)' : 'Open checksheets for this requisition'}
                                                                            >
                                                                                {item.topic}
                                                                            </button>
                                                                            {selectedUnit === 'All Units' && item.unit && (
                                                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 w-fit">
                                                                                    {item.unit}
                                                                                </span>
                                                                            )}
                                                                            {item.eventTrigger && (
                                                                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/60 w-fit">
                                                                                    {item.eventTrigger}
                                                                                </span>
                                                                            )}
                                                                            <span
                                                                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border w-fit ${isCompletedItem
                                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                                                                                    : 'bg-sky-50 text-sky-700 border-sky-200/80'
                                                                                    }`}
                                                                            >
                                                                                {isCompletedItem && <Lock className="w-2.5 h-2.5" />}
                                                                                <span>{completionStage}</span>
                                                                            </span>
                                                                        </div>
                                                                    </td>

                                                                    {/* DESCRIPTION */}
                                                                    <td className="py-2.5 px-3 text-slate-700 align-top break-words text-xs">
                                                                        {item.description || '-'}
                                                                    </td>

                                                                    {/* STATUS (includes Reason when Rejected) */}
                                                                    <td className="py-2.5 px-3 align-top break-words">
                                                                        <div className="flex flex-col gap-1">
                                                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border w-fit ${statusBadgeClass}`}>
                                                                                {approvalInfo.approvalStatus}
                                                                            </span>
                                                                            {approvalInfo.tabStatus === 'Reject' && approvalInfo.rejectionReason && (
                                                                                <span className="text-[11px] text-rose-600 break-words leading-snug">
                                                                                    Reason: {approvalInfo.rejectionReason}
                                                                                </span>
                                                                            )}
                                                                            {item.emailedAt && (
                                                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-sky-50 text-sky-700 border border-sky-200/60 w-fit">
                                                                                    Emailed
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </td>

                                                                    {/* REVIEW BY */}
                                                                    <td className="py-2.5 px-3 align-top break-words">
                                                                        {approvalInfo.tabStatus === 'Approved' ? (
                                                                            <div className="flex flex-col gap-0.5">
                                                                                <span className="text-xs font-semibold text-emerald-700 break-words">
                                                                                    {approvalInfo.approvalName || 'Approved'}
                                                                                </span>
                                                                                {approvalInfo.approvalDate && (
                                                                                    <span className="text-[11px] text-slate-500">
                                                                                        {approvalInfo.approvalDate}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        ) : approvalInfo.tabStatus === 'Reject' ? (
                                                                            <div className="flex flex-col gap-0.5">
                                                                                <span className="text-xs font-semibold text-rose-700 break-words">
                                                                                    {approvalInfo.approvalName || 'Rejected'}
                                                                                </span>
                                                                                {approvalInfo.approvalDate && (
                                                                                    <span className="text-[11px] text-slate-500">
                                                                                        {approvalInfo.approvalDate}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        ) : item.submittedToAdmin && item.submittedBy ? (
                                                                            <div className="flex flex-col gap-0.5">
                                                                                <span className="text-xs font-medium text-amber-800 break-words">
                                                                                    Submitted by {item.submittedBy}
                                                                                </span>
                                                                                {item.submittedAt && (
                                                                                    <span className="text-[11px] text-slate-500">
                                                                                        {formatDisplayDate(item.submittedAt)}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        ) : (
                                                                            <span className="text-xs text-slate-400">Pending Review</span>
                                                                        )}
                                                                    </td>

                                                                    {/* DATE */}
                                                                    <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap font-normal align-top text-xs">
                                                                        {item.date}
                                                                    </td>

                                                                    {/* CREATED BY */}
                                                                    <td className="py-2.5 px-3 align-top">
                                                                        <div className="flex items-center gap-2 min-w-0">
                                                                            <div
                                                                                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border flex-shrink-0 ${item.avatarBg || 'bg-rose-100 text-rose-700 border-rose-200'}`}
                                                                            >
                                                                                {item.avatarText || 'JD'}
                                                                            </div>
                                                                            <div className="flex flex-col min-w-0">
                                                                                <span className="text-xs font-semibold text-slate-800 truncate">
                                                                                    {item.createdByName}
                                                                                </span>
                                                                                <span className="text-[10px] font-medium text-blue-700 bg-blue-50 px-1 py-0.2 rounded border border-blue-200/50 w-fit truncate max-w-full">
                                                                                    {item.createdById}
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                    </td>

                                                                    {/* ACTIONS */}
                                                                    <td className="py-2.5 px-2 text-center align-top">
                                                                        {isCompletedItem ? (
                                                                            <div className="flex items-center justify-center gap-1 text-emerald-700">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleOpenTopic(item)}
                                                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                                                                                    title="Complete Checksheet (Read-Only)"
                                                                                >
                                                                                    <Eye className="w-3.5 h-3.5" />
                                                                                    <span>View</span>
                                                                                </button>
                                                                            </div>
                                                                        ) : (
                                                                            <div className="flex items-center justify-center gap-1 text-slate-400">
                                                                                {/* Edit / Update Requisition */}
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleOpenEditModal(item)}
                                                                                    className="p-1.5 rounded-lg hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                                                                    title="Update Requisition Details"
                                                                                >
                                                                                    <Edit3 className="w-4 h-4" />
                                                                                </button>

                                                                                {/* Delete Ongoing Checksheet (Admin only) */}
                                                                                {canManageApprovals && (
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleDeleteTopic(item, item.topic)}
                                                                                        className="p-1.5 rounded-lg hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                                                                        title="Delete Record"
                                                                                    >
                                                                                        <Trash2 className="w-4 h-4" />
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Pagination matching screenshot */}
                                        <div className="px-4 sm:px-5 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 bg-white">
                                            <span className="text-center sm:text-left">
                                                Showing{' '}
                                                <strong className="text-slate-800">
                                                    {filteredTopics.length > 0 ? 1 : 0}
                                                </strong>{' '}
                                                to{' '}
                                                <strong className="text-slate-800">
                                                    {filteredTopics.length}
                                                </strong>{' '}
                                                of{' '}
                                                <strong className="text-slate-800">
                                                    {filteredTopics.length}
                                                </strong>{' '}
                                                {effectiveShowStatusPages
                                                    ? `${activeTab} — Status (${activeStatusLabel})`
                                                    : effectiveShowRequestPages
                                                        ? `${activeTab} — Request (${effectiveRequestStage})`
                                                        : activeTab}{' '}
                                                items
                                            </span>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    disabled
                                                    className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-300 cursor-not-allowed"
                                                >
                                                    <ChevronLeft className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="w-7 h-7 rounded-full bg-blue-600 text-white font-semibold text-xs flex items-center justify-center shadow-xs"
                                                >
                                                    1
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled
                                                    className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-300 cursor-not-allowed"
                                                >
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </main>
            </div>

            {/* Edit Requisition Modal */}
            {editModalOpen && editingItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
                    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-visible my-auto">
                        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900">
                                    Edit Requisition
                                </h3>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Update details for record: <span className="font-semibold text-slate-700">{editingItem.topic}</span>
                                </p>
                            </div>
                            <button
                                onClick={() => {
                                    setEditModalOpen(false);
                                    setEditingItem(null);
                                }}
                                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Requisition Details *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={editTopicName}
                                    onChange={(e) => setEditTopicName(e.target.value)}
                                    placeholder="Enter Requisition Details"
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                        Department *
                                    </label>
                                    <DownwardDropdown
                                        value={editDepartment}
                                        onChange={(val) => {
                                            setEditDepartment(val);
                                            setEditSection('');
                                            ensureSectionsLoadedForDepartment(val);
                                        }}
                                        placeholder="-- Select Department --"
                                        options={[
                                            ...(editDepartment && !departmentsList.some((d) => d.name === editDepartment)
                                                ? [{ key: `legacy-dept-${editDepartment}`, value: editDepartment, label: editDepartment }]
                                                : []),
                                            ...departmentsList.map((dept) => ({
                                                key: dept.id || dept._id || dept.name,
                                                value: dept.name,
                                                label: dept.uniCode ? `${dept.name} (${dept.uniCode})` : dept.name,
                                            })),
                                        ]}
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                        Section *
                                    </label>
                                    <DownwardDropdown
                                        value={editSection}
                                        onChange={(val) => setEditSection(val)}
                                        disabled={!editDepartment}
                                        placeholder={
                                            !editDepartment
                                                ? '-- Select Department first --'
                                                : filteredEditSections.length === 0
                                                    ? '-- No sections available --'
                                                    : '-- Select Section --'
                                        }
                                        options={[
                                            ...(editSection && !filteredEditSections.some((s) => s.name === editSection)
                                                ? [{ key: `legacy-sec-${editSection}`, value: editSection, label: editSection }]
                                                : []),
                                            ...filteredEditSections.map((sec) => ({
                                                key: sec.id || sec._id || sec.name,
                                                value: sec.name,
                                                label: sec.name,
                                            })),
                                        ]}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Description
                                </label>
                                <textarea
                                    value={editDescription}
                                    onChange={(e) => setEditDescription(e.target.value)}
                                    rows={3}
                                    placeholder="Enter description or testing objectives..."
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditModalOpen(false);
                                        setEditingItem(null);
                                    }}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors shadow-sm shadow-blue-500/25 cursor-pointer"
                                >
                                    Save Changes
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* + Add Requisition Modal */}
            {addModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
                    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-visible my-auto">
                        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900">
                                    Add New Requisition
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {activeTab || 'General Test Requisition'}
                                </p>
                            </div>
                            <button
                                onClick={() => setAddModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 p-1"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleCreateTopic} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Requisition Details *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={newTopicName}
                                    onChange={(e) => setNewTopicName(e.target.value)}
                                    placeholder="Enter Requisition Details"
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                        Department *
                                    </label>
                                    <DownwardDropdown
                                        value={newDepartment}
                                        onChange={(val) => {
                                            setNewDepartment(val);
                                            setNewSection('');
                                            ensureSectionsLoadedForDepartment(val);
                                        }}
                                        placeholder="-- Select Department --"
                                        options={departmentsList.map((dept) => ({
                                            key: dept.id || dept._id || dept.name,
                                            value: dept.name,
                                            label: dept.uniCode ? `${dept.name} (${dept.uniCode})` : dept.name,
                                        }))}
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                        Section *
                                    </label>
                                    <DownwardDropdown
                                        value={newSection}
                                        onChange={(val) => setNewSection(val)}
                                        disabled={!newDepartment}
                                        placeholder={
                                            !newDepartment
                                                ? '-- Select Department first --'
                                                : filteredNewSections.length === 0
                                                    ? '-- No sections available --'
                                                    : '-- Select Section --'
                                        }
                                        options={filteredNewSections.map((sec) => ({
                                            key: sec.id || sec._id || sec.name,
                                            value: sec.name,
                                            label: sec.name,
                                        }))}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Description
                                </label>
                                <textarea
                                    value={newDescription}
                                    onChange={(e) => setNewDescription(e.target.value)}
                                    rows={3}
                                    placeholder="Enter description or testing objectives..."
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setAddModalOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors shadow-sm shadow-blue-500/25 cursor-pointer"
                                >
                                    Create &amp; Open Checksheet
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Dual-Calendar Date Range Picker Modal */}
            <DateRangePicker
                isOpen={dateRangePickerOpen}
                startDate={startDateFilter}
                endDate={endDateFilter}
                anchorRef={dateFilterButtonRef}
                onApply={({ startDate, endDate }) => {
                    setStartDateFilter(startDate);
                    setEndDateFilter(endDate);
                    if (startDate && endDate) {
                        showToast(`Filtered: ${formatDisplayDate(startDate)} to ${formatDisplayDate(endDate)}`);
                    } else if (startDate) {
                        showToast(`Filtered: From ${formatDisplayDate(startDate)}`);
                    } else if (endDate) {
                        showToast(`Filtered: Until ${formatDisplayDate(endDate)}`);
                    } else {
                        showToast('Date filter cleared');
                    }
                }}
                onClose={() => setDateRangePickerOpen(false)}
            />
        </div>
    );
}
