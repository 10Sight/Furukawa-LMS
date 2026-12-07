import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation, useOutletContext } from 'react-router-dom';
import { useSelector } from 'react-redux';
import GeneralTestTable from '../../components/requisition/GeneralTestTable';
import EventTestTable from '../../components/requisition/EventTestTable';
import requisitionApi from '../../utils/requisition/requisitionApi';
import {
    loadStoredTopics,
    saveStoredTopics,
    createBlankTopicSheets,
    createEmptyFormData,
    createEmptyRows,
    createEmptyEventTestFormData,
    createEmptyEventTestRows,
    normalizeSheetRows,
    hasRequisitionAdminAuthority,
    getRequisitionCompletionStatus,
    areAllActiveRowsDone,
} from '../../utils/requisition/topicStore';
import { usePrivileges } from '../../hooks/usePrivileges.jsx';
import {
    ArrowLeft,
    CheckCircle2,
    X,
    Printer,
    Undo2,
    Redo2,
    Loader2,
    Search,
    Send,
    Mail,
    Lock
} from 'lucide-react';

export default function RequisitionSheetPage({ defaultTab }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const requisitionBasePath = location.pathname.startsWith('/portal') ? '/portal/requisition' : '/cms/requisition';
    const outletContext = useOutletContext() || {};
    const setIsFormView = outletContext.setIsFormView;

    useEffect(() => {
        setIsFormView?.(true);
        return () => setIsFormView?.(false);
    }, [setIsFormView]);

    // 1. Zoom state
    const [zoom, setZoom] = useState(100);
    const handleZoomIn = () => {
        setZoom((prev) => Math.min(prev + 10, 150));
    };
    const handleZoomOut = () => {
        setZoom((prev) => Math.max(prev - 10, 60));
    };
    const handleResetZoom = () => {
        setZoom(100);
    };

    // 2. Search query for table rows
    const [searchQuery, setSearchQuery] = useState('');

    // 3. Toast notification state
    const [toastMessage, setToastMessage] = useState('');
    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(''), 3500);
    };

    const authUser = useSelector((state) => state.auth?.user);
    const { hasPrivilege } = usePrivileges();
    const canApproveRequisition = hasRequisitionAdminAuthority(authUser) || hasPrivilege('requisition:approve');
    const sessionUserName = authUser?.fullName || authUser?.name || authUser?.userName || 'Authorized User';
    const sessionUserId = authUser?.empCode || authUser?.employeeId || authUser?.empId || authUser?.id || 'USER';

    // 4. Load topic and its sheets
    const [topics, setTopics] = useState(loadStoredTopics());
    const [loading, setLoading] = useState(false);
    const [receiverNames, setReceiverNames] = useState([]);
    const [testingMethodFiles, setTestingMethodFiles] = useState([]);
    const [supplierReportFiles, setSupplierReportFiles] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [emailModalOpen, setEmailModalOpen] = useState(false);
    const [emailTo, setEmailTo] = useState('');
    const [emailCc, setEmailCc] = useState('');
    const [emailSubject, setEmailSubject] = useState('');
    const [emailNote, setEmailNote] = useState('');
    const [sendingEmail, setSendingEmail] = useState(false);

    // Find current topic strictly by id, falling back to an editable scaffold if not yet cached
    const currentTopic = topics.find((t) => t.id === id) || {
        id: id || 'default',
        topic: location.state?.requisitionType === 'Event Test Requisition' ? 'Event Test Requisition' : 'Q.A. LAB REQUISITION',
        unit: 'Bawal',
        category: 'Plant',
        requisitionType: location.state?.requisitionType || 'General Test Requisition',
        description: '',
        date: '',
        time: '',
        createdByName: sessionUserName,
        createdById: sessionUserId,
        sheets: createBlankTopicSheets(),
    };

    // Determine requisition type (Event Test Requisition vs General Test Requisition)
    const routeReqType = location.state?.requisitionType;
    const requisitionType =
        routeReqType ||
        currentTopic.requisitionType ||
        (currentTopic.topic === 'Testing' ||
            currentTopic.topic === 'Testing 2' ||
            currentTopic.topic?.toLowerCase().includes('general') ||
            currentTopic.topic?.toLowerCase().includes('routine')
            ? 'General Test Requisition'
            : 'Event Test Requisition');

    const isEvent = requisitionType === 'Event Test Requisition';
    const isGeneral = requisitionType === 'General Test Requisition';
    const completionStatus = getRequisitionCompletionStatus(currentTopic);
    const isCompletedReadOnly = completionStatus === 'Complete';

    // Sheet selection logic:
    // Event Test Requisition -> Event Test sheet
    // General Test Requisition -> General Test sheet
    const effectiveDefaultTab = defaultTab || location.state?.defaultTab;
    const targetDefault = effectiveDefaultTab || (isEvent ? 'Event Test' : 'General Test');
    const [activeTab, setActiveTab] = useState(targetDefault);

    useEffect(() => {
        if (effectiveDefaultTab && activeTab !== effectiveDefaultTab) {
            setActiveTab(effectiveDefaultTab);
        } else if (isEvent && activeTab !== 'Event Test' && activeTab !== 'Sheet 3') {
            setActiveTab('Event Test');
        } else if (isGeneral && activeTab !== 'General Test' && activeTab !== 'Sheet 1') {
            setActiveTab('General Test');
        }
    }, [id, requisitionType, effectiveDefaultTab]);

    const isEventActive = activeTab === 'Event Test' || activeTab === 'Sheet 3';

    // Load portal receiver names + uploaded QA-LAB Testing Method & Supplier Inspection Report files
    useEffect(() => {
        let isMounted = true;
        async function loadDropdownAndAttachmentOptions() {
            const [namesRes, tmRes, srRes] = await Promise.allSettled([
                requisitionApi.getReceiverNames(),
                requisitionApi.getTestingMethods(),
                requisitionApi.getSupplierTestReports(),
            ]);
            if (!isMounted) return;
            if (namesRes.status === 'fulfilled' && Array.isArray(namesRes.value)) {
                setReceiverNames(namesRes.value);
            }
            if (tmRes.status === 'fulfilled') {
                const tmList = Array.isArray(tmRes.value) ? tmRes.value : (tmRes.value?.data || []);
                if (Array.isArray(tmList)) setTestingMethodFiles(tmList);
            }
            if (srRes.status === 'fulfilled') {
                const srList = Array.isArray(srRes.value) ? srRes.value : (srRes.value?.data || []);
                if (Array.isArray(srList)) setSupplierReportFiles(srList);
            }
        }
        loadDropdownAndAttachmentOptions();
        return () => { isMounted = false; };
    }, []);

    // Fetch record details from backend API
    useEffect(() => {
        let isMounted = true;
        async function fetchRecord() {
            if (!id || id === 'default') return;
            setLoading(true);
            try {
                let data = null;
                if (isEvent) {
                    try {
                        data = await requisitionApi.getEventTestById(id);
                    } catch {
                        data = await requisitionApi.getGeneralTestById(id);
                    }
                } else {
                    try {
                        data = await requisitionApi.getGeneralTestById(id);
                    } catch {
                        data = await requisitionApi.getEventTestById(id);
                    }
                }

                if (isMounted && data) {
                    const sheetKey = isEventActive ? 'Event Test' : 'General Test';
                    const aliasKey = isEventActive ? 'Sheet 3' : 'Sheet 1';

                    setTopics((prev) => {
                        const existingTopic = prev.find((t) => t.id === id);
                        const existingFormData =
                            existingTopic?.sheets?.[activeTab]?.formData ||
                            existingTopic?.sheets?.[sheetKey]?.formData ||
                            existingTopic?.sheets?.[aliasKey]?.formData ||
                            {};
                        const mergedFormData = {
                            ...(existingFormData || {}),
                            ...(data.formData || {}),
                            date: data.formData?.date || existingFormData.date || data.date || data.slipDate || data.slip_date || '',
                            time: data.formData?.time || existingFormData.time || data.time || data.slipTime || data.slip_time || '',
                            deptt: data.formData?.deptt || existingFormData.deptt || data.department || existingTopic?.department || '',
                            requestBy: data.formData?.requestBy || existingFormData.requestBy || data.createdByName || existingTopic?.createdByName || '',
                            requestedName: data.formData?.requestedName || existingFormData.requestedName || data.createdByName || existingTopic?.createdByName || '',
                            approvalStatus: data.formData?.approvalStatus || existingFormData.approvalStatus || '',
                            approvalName: data.formData?.approvalName || existingFormData.approvalName || '',
                            approvalDate: data.formData?.approvalDate || existingFormData.approvalDate || '',
                            rejectionReason: data.formData?.rejectionReason || existingFormData.rejectionReason || '',
                            approvedBy: data.formData?.approvedBy || existingFormData.approvedBy || '',
                        };
                        const sheetPayload = {
                            formData: mergedFormData,
                            rows: normalizeSheetRows(data.rows || [], isEventActive),
                        };

                        const exists = Boolean(existingTopic);
                        const resolvedCompletion = getRequisitionCompletionStatus({
                            completionStatus: data.completionStatus || data.formData?.completionStatus || existingTopic?.completionStatus,
                            status: data.status || existingTopic?.status,
                        });
                        const newObj = {
                            id: data.id,
                            topic: data.topic || data.requisitionName || data.requisition_name || 'Q.A. LAB REQUISITION',
                            requisitionName: data.requisitionName || data.requisition_name || 'Q.A. LAB REQUISITION',
                            unit: data.plantName || data.unit || data.plant_name || 'Bawal',
                            category: 'Plant',
                            requisitionType: (data.requisitionType || (isEvent ? 'Event Test Requisition' : 'General Test Requisition')),
                            description: data.description || '',
                            date: data.date || data.slipDate || data.slip_date || '',
                            time: data.time || data.slipTime || data.slip_time || '',
                            createdByName: data.createdByName || data.created_by || sessionUserName,
                            createdById: data.createdById || data.created_by_id || sessionUserId,
                            status: mergedFormData.approvalStatus || data.status || 'Active',
                            completionStatus: resolvedCompletion,
                            completedAt: data.completedAt || existingTopic?.completedAt || '',
                            completedBy: data.completedBy || existingTopic?.completedBy || '',
                            approvalStatus: mergedFormData.approvalStatus,
                            approvalName: mergedFormData.approvalName,
                            approvalDate: mergedFormData.approvalDate,
                            rejectionReason: mergedFormData.rejectionReason,
                            approvedBy: mergedFormData.approvedBy,
                            sheets: {
                                ...(existingTopic?.sheets || createBlankTopicSheets()),
                                [activeTab]: { ...sheetPayload, formData: { ...sheetPayload.formData, completionStatus: resolvedCompletion } },
                                [sheetKey]: { ...sheetPayload, formData: { ...sheetPayload.formData, completionStatus: resolvedCompletion } },
                                [aliasKey]: { ...sheetPayload, formData: { ...sheetPayload.formData, completionStatus: resolvedCompletion } },
                            },
                        };

                        if (exists) {
                            return prev.map((t) => t.id === id ? newObj : t);
                        } else {
                            return [newObj, ...prev];
                        }
                    });
                }
            } catch (err) {
                console.warn('[RequisitionSheetPage] API fetch failed, using local store:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        fetchRecord();
        return () => { isMounted = false; };
    }, [id, isEvent]);

    // Ensure topic has sheets object initialized
    const sheetsData = currentTopic.sheets || createBlankTopicSheets();
    const rawSheet =
        sheetsData[activeTab] ||
        (isEventActive ? (sheetsData['Event Test'] || sheetsData['Sheet 3']) : (sheetsData['General Test'] || sheetsData['Sheet 1'])) ||
        (isEventActive
            ? { formData: createEmptyEventTestFormData(), rows: createEmptyEventTestRows(5) }
            : { formData: createEmptyFormData(), rows: createEmptyRows(5) });

    const currentSheet = {
        ...rawSheet,
        rows: normalizeSheetRows(rawSheet.rows, isEventActive),
    };

    // -------------------------------------------------------------------------
    // UNDO & REDO STATE MACHINE
    // -------------------------------------------------------------------------
    const historyRef = useRef([]);
    const historyIndexRef = useRef(0);
    const pendingSnapshotRef = useRef(null);
    const debounceTimerRef = useRef(null);
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);

    // Initialize/reset history stack whenever topic or active sheet changes
    useEffect(() => {
        const initialRaw = currentTopic.sheets?.[activeTab] ||
            (isEventActive ? (currentTopic.sheets?.['Event Test'] || currentTopic.sheets?.['Sheet 3']) : (currentTopic.sheets?.['General Test'] || currentTopic.sheets?.['Sheet 1'])) ||
            (isEventActive
                ? { formData: createEmptyEventTestFormData(), rows: createEmptyEventTestRows(5) }
                : { formData: createEmptyFormData(), rows: createEmptyRows(5) });

        const initialSnapshot = {
            formData: JSON.parse(JSON.stringify(initialRaw.formData || {})),
            rows: JSON.parse(JSON.stringify(normalizeSheetRows(initialRaw.rows || [], isEventActive))),
        };

        historyRef.current = [initialSnapshot];
        historyIndexRef.current = 0;
        pendingSnapshotRef.current = null;
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
        setCanUndo(false);
        setCanRedo(false);
    }, [id, activeTab]);

    // Record changes to the history stack (immediate for row add/delete, debounced for cell typing)
    const recordChange = (newSnapshot, immediate = false) => {
        pendingSnapshotRef.current = newSnapshot;

        if (immediate) {
            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
                debounceTimerRef.current = null;
            }
            const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
            newHistory.push(JSON.parse(JSON.stringify(newSnapshot)));
            if (newHistory.length > 50) newHistory.shift();
            historyRef.current = newHistory;
            historyIndexRef.current = newHistory.length - 1;
            pendingSnapshotRef.current = null;
            setCanUndo(historyIndexRef.current > 0);
            setCanRedo(false);
        } else {
            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
            }
            debounceTimerRef.current = setTimeout(() => {
                const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
                newHistory.push(JSON.parse(JSON.stringify(pendingSnapshotRef.current)));
                if (newHistory.length > 50) newHistory.shift();
                historyRef.current = newHistory;
                historyIndexRef.current = newHistory.length - 1;
                pendingSnapshotRef.current = null;
                setCanUndo(historyIndexRef.current > 0);
                setCanRedo(false);
                debounceTimerRef.current = null;
            }, 300);
            // Even before debounce resolves, user can undo the pending action
            setCanUndo(true);
        }
    };

    // Apply restored snapshot to the master topic store without pushing back into history
    const applySheetSnapshot = (snapshot) => {
        setTopics((prevTopics) => {
            const updated = prevTopics.map((t) => {
                if (t.id === currentTopic.id) {
                    const currentSheets = t.sheets || createBlankTopicSheets();
                    const aliasKey = isEventActive
                        ? (activeTab === 'Event Test' ? 'Sheet 3' : 'Event Test')
                        : (activeTab === 'General Test' ? 'Sheet 1' : 'General Test');

                    const clonedSnapshot = {
                        formData: JSON.parse(JSON.stringify(snapshot.formData || {})),
                        rows: JSON.parse(JSON.stringify(snapshot.rows || [])),
                    };

                    return {
                        ...t,
                        sheets: {
                            ...currentSheets,
                            [activeTab]: clonedSnapshot,
                            [aliasKey]: clonedSnapshot,
                        },
                    };
                }
                return t;
            });
            saveStoredTopics(updated);
            return updated;
        });
    };

    const handleUndo = () => {
        if (isCompletedReadOnly) return;
        // If there's a pending debounced keystroke, commit it first so we can step back from it
        if (debounceTimerRef.current && pendingSnapshotRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
            const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
            newHistory.push(JSON.parse(JSON.stringify(pendingSnapshotRef.current)));
            historyRef.current = newHistory;
            historyIndexRef.current = newHistory.length - 1;
            pendingSnapshotRef.current = null;
        }

        if (historyIndexRef.current > 0) {
            const nextIdx = historyIndexRef.current - 1;
            historyIndexRef.current = nextIdx;
            const targetSnapshot = historyRef.current[nextIdx];
            applySheetSnapshot(targetSnapshot);
            setCanUndo(nextIdx > 0);
            setCanRedo(nextIdx < historyRef.current.length - 1);
            showToast('Undo');
        }
    };

    const handleRedo = () => {
        if (isCompletedReadOnly) return;
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }

        if (historyIndexRef.current < historyRef.current.length - 1) {
            const nextIdx = historyIndexRef.current + 1;
            historyIndexRef.current = nextIdx;
            const targetSnapshot = historyRef.current[nextIdx];
            applySheetSnapshot(targetSnapshot);
            setCanUndo(nextIdx > 0);
            setCanRedo(nextIdx < historyRef.current.length - 1);
            showToast('Redo');
        }
    };

    // Keyboard shortcuts: Ctrl+Z (Undo) and Ctrl+Y / Ctrl+Shift+Z (Redo)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && !e.altKey) {
                if (e.key.toLowerCase() === 'z') {
                    if (e.shiftKey) {
                        e.preventDefault();
                        handleRedo();
                    } else {
                        e.preventDefault();
                        handleUndo();
                    }
                } else if (e.key.toLowerCase() === 'y') {
                    e.preventDefault();
                    handleRedo();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // -------------------------------------------------------------------------
    // SHEET MUTATION HANDLERS
    // -------------------------------------------------------------------------
    // Shared topic mutation helper that normalizes rows, ensures fallback topic insertion, and records history
    const updateActiveTopicSheet = (mutator, immediateHistory = false) => {
        const aliasKey = isEventActive
            ? (activeTab === 'Event Test' ? 'Sheet 3' : 'Event Test')
            : (activeTab === 'General Test' ? 'Sheet 1' : 'General Test');
        const createRow = (rowIdx) =>
            isEventActive
                ? { sNo: `${rowIdx + 1}`, requiredTest: '', standardName: '', actual: '', status: '', machineName: '', remarks: '' }
                : { sNo: `${rowIdx + 1}`, characteristics: '', specified: '', actual: '', status: '', machineName: '', remarks: '' };

        setTopics((prevTopics) => {
            let nextSnapshot = null;
            const hasTarget = prevTopics.some((t) => t.id === currentTopic.id);
            const baseList = hasTarget ? prevTopics : [currentTopic, ...prevTopics];

            const updated = baseList.map((t) => {
                if (t.id !== currentTopic.id) return t;
                const currentSheets = t.sheets || createBlankTopicSheets();
                const currentSheetObj =
                    currentSheets[activeTab] ||
                    currentSheets[aliasKey] ||
                    {};
                const baseFormData = {
                    ...(isEventActive ? createEmptyEventTestFormData() : createEmptyFormData()),
                    ...(currentSheetObj.formData || {}),
                };
                const baseRows = normalizeSheetRows(currentSheetObj.rows || [], isEventActive);
                const result = mutator({ formData: baseFormData, rows: baseRows, createRow });
                const nextFormData = result.formData ?? baseFormData;
                const nextRows = result.rows ?? baseRows;

                nextSnapshot = { formData: nextFormData, rows: nextRows };
                return {
                    ...t,
                    ...(result.topicPatch || {}),
                    sheets: {
                        ...currentSheets,
                        [activeTab]: { ...currentSheetObj, formData: nextFormData, rows: nextRows },
                        [aliasKey]: { ...(currentSheets[aliasKey] || {}), formData: nextFormData, rows: nextRows },
                    },
                };
            });

            saveStoredTopics(updated);
            if (nextSnapshot) {
                recordChange(nextSnapshot, immediateHistory);
            }
            return updated;
        });
    };

    // Handler to update form data for the active sheet in this topic (supports single field or batch object)
    const handleFormChange = (fieldOrPatch, value) => {
        if (isCompletedReadOnly) return;
        const patch = (typeof fieldOrPatch === 'object' && fieldOrPatch !== null)
            ? fieldOrPatch
            : { [fieldOrPatch]: value };
        updateActiveTopicSheet(({ formData }) => {
            const newFormData = { ...formData, ...patch };
            const topicPatch = patch.approvalStatus !== undefined ? {
                status: patch.approvalStatus || 'Active',
                approvalStatus: newFormData.approvalStatus || '',
                approvalName: newFormData.approvalName || '',
                approvalDate: newFormData.approvalDate || '',
                rejectionReason: newFormData.rejectionReason || '',
                approvedBy: newFormData.approvedBy || '',
            } : {};
            return { formData: newFormData, topicPatch };
        }, false);
    };

    // Handler to update row data for the active sheet in this topic
    const handleRowChange = (index, field, value) => {
        if (isCompletedReadOnly) return;
        const isEventActive = activeTab === 'Event Test';
        const currentRows = normalizeSheetRows(currentSheet?.rows || [], isEventActive);
        const candidateRows = [...currentRows];
        while (candidateRows.length <= index) {
            candidateRows.push(
                isEventActive
                    ? { ...createEmptyEventTestRows(1)[0], sNo: `${candidateRows.length + 1}` }
                    : { ...createEmptyRows(1)[0], sNo: `${candidateRows.length + 1}` }
            );
        }
        candidateRows[index] = {
            ...candidateRows[index],
            [field]: value,
        };

        const shouldComplete =
            field === 'status' &&
            String(value || '').trim().toLowerCase() === 'done' &&
            areAllActiveRowsDone(candidateRows);

        if (shouldComplete) {
            const confirmed = window.confirm(
                'All active test rows are Done. Mark this checksheet as Complete? Once completed, it cannot be changed.'
            );
            if (!confirmed) return;
        }

        const nowIso = new Date().toISOString();
        updateActiveTopicSheet(({ rows, createRow, formData }) => {
            const nextRows = [...rows];
            while (nextRows.length <= index) {
                nextRows.push(createRow(nextRows.length));
            }
            nextRows[index] = {
                ...nextRows[index],
                [field]: value,
            };
            if (shouldComplete) {
                return {
                    formData: {
                        ...formData,
                        completionStatus: 'Complete',
                    },
                    rows: nextRows,
                    topicPatch: {
                        completionStatus: 'Complete',
                        status: 'Complete',
                        completedAt: nowIso,
                        completedBy: sessionUserName,
                    },
                };
            }
            return { rows: nextRows };
        }, shouldComplete);

        if (shouldComplete) {
            persistTopicPayload({
                rows: candidateRows,
                completionStatus: 'Complete',
                status: 'Complete',
                completedAt: nowIso,
                completedBy: sessionUserName,
                formData: {
                    ...(currentSheet?.formData || {}),
                    completionStatus: 'Complete',
                },
            });
            showToast('Checksheet marked as Complete and locked.');
        }
    };

    // Handler to insert a new blank row immediately below the specified row index
    const handleAddRow = (index) => {
        if (isCompletedReadOnly) return;
        updateActiveTopicSheet(({ rows, createRow }) => {
            const nextRows = [...rows];
            const targetIdx = nextRows.length === 0 ? 0 : (typeof index === 'number' && index >= 0 ? index + 1 : nextRows.length);
            nextRows.splice(targetIdx, 0, createRow(targetIdx));
            return {
                rows: nextRows.map((r, idx) => ({ ...r, sNo: `${idx + 1}` })),
            };
        }, true);
        showToast(typeof index === 'number' && index >= 0 ? `Inserted a new row below row ${index + 1}` : 'Added row');
    };

    // Handler to delete a specific row by index
    const handleDeleteRow = (index) => {
        if (isCompletedReadOnly) return;
        updateActiveTopicSheet(({ rows }) => {
            const nextRows = [...rows];
            nextRows.splice(index, 1);
            return {
                rows: nextRows.map((r, idx) => ({ ...r, sNo: `${idx + 1}` })),
            };
        }, true);
        showToast(`Deleted row ${index + 1}`);
    };

    // Shared server + localStorage persistence helper used by Save, Submit, Complete, and Email
    const persistTopicPayload = async (extraFields = {}) => {
        const currentData = currentSheet;
        const resolvedCompletion = extraFields.completionStatus || getRequisitionCompletionStatus(currentTopic);
        const mergedFormData = {
            ...(currentData.formData || {}),
            ...(extraFields.formData || {}),
            completionStatus: resolvedCompletion,
        };
        const resolvedStatus =
            extraFields.status ||
            (resolvedCompletion === 'Complete'
                ? 'Complete'
                : mergedFormData.approvalStatus === 'Approved'
                    ? 'Approved'
                    : mergedFormData.approvalStatus === 'Rejected'
                        ? 'Rejected'
                        : (currentTopic.status || 'Active'));

        const payload = {
            id: currentTopic.id,
            requisitionName: currentTopic.topic || currentTopic.requisitionName || currentTopic.requisition_name,
            requisition_name: currentTopic.topic || currentTopic.requisitionName || currentTopic.requisition_name,
            topic: currentTopic.topic || currentTopic.requisitionName || currentTopic.requisition_name,
            description: currentTopic.description,
            department: currentTopic.department || mergedFormData.deptt,
            section: currentTopic.section,
            plant: currentTopic.unit,
            plantName: currentTopic.unit,
            plant_name: currentTopic.unit,
            createdByName: currentTopic.createdByName || sessionUserName,
            createdById: currentTopic.createdById || sessionUserId,
            status: resolvedStatus,
            completionStatus: resolvedCompletion,
            rows: currentData.rows || [],
            ...extraFields,
            formData: mergedFormData,
        };

        const patchTopic = (t) => ({
            ...t,
            ...extraFields,
            status: resolvedStatus,
            completionStatus: resolvedCompletion,
            sheets: {
                ...(t.sheets || createBlankTopicSheets()),
                [activeTab]: {
                    ...(t.sheets?.[activeTab] || {}),
                    formData: mergedFormData,
                    rows: extraFields.rows || currentData.rows || [],
                },
            },
        });

        const updatedTopics = topics.map((t) =>
            t.id === currentTopic.id ? patchTopic(t) : t
        );
        const existsInTopics = updatedTopics.some((t) => t.id === currentTopic.id);
        const finalTopics = existsInTopics
            ? updatedTopics
            : [patchTopic(currentTopic), ...topics];

        setTopics(finalTopics);
        saveStoredTopics(finalTopics);

        try {
            if (isEventActive || isEvent) {
                try {
                    await requisitionApi.updateEventTest(currentTopic.id, payload);
                } catch (updateErr) {
                    if (updateErr?.response?.status === 404) {
                        await requisitionApi.createEventTest(payload);
                    } else {
                        throw updateErr;
                    }
                }
            } else {
                try {
                    await requisitionApi.updateGeneralTest(currentTopic.id, payload);
                } catch (updateErr) {
                    if (updateErr?.response?.status === 404) {
                        await requisitionApi.createGeneralTest(payload);
                    } else {
                        throw updateErr;
                    }
                }
            }
            return { savedToServer: true };
        } catch (err) {
            console.error('[RequisitionSheetPage] Server sync failed, kept locally:', err);
            const errorMessage = err?.response?.data?.message || err?.message || '';
            return { savedToServer: false, errorMessage };
        }
    };

    // Submit checksheet directly to Admin's Pending review queue
    const handleSubmitToAdmin = async () => {
        if (isCompletedReadOnly) {
            showToast('Completed checksheet cannot be modified.');
            return;
        }
        setSubmitting(true);
        try {
            const nowIso = new Date().toISOString();
            const currApproval = currentSheet.formData?.approvalStatus;
            const nextStatus =
                currApproval === 'Approved'
                    ? 'Approved'
                    : currApproval === 'Rejected'
                        ? 'Rejected'
                        : 'Pending';

            const { savedToServer, errorMessage } = await persistTopicPayload({
                status: nextStatus,
                submittedToAdmin: true,
                submittedBy: sessionUserName,
                submittedById: sessionUserId,
                submittedAt: nowIso,
            });
            if (savedToServer) {
                showToast('Checksheet submitted to Admin successfully!');
            } else {
                showToast(errorMessage || 'Checksheet submitted locally (server unreachable).');
            }
        } finally {
            setSubmitting(false);
        }
    };

    // Navigate back preserving checksheet & sub-page selection
    const navigateBackToDashboard = () => {
        const currApproval = currentSheet?.formData?.approvalStatus;
        const statusTab =
            currApproval === 'Approved'
                ? 'Approved'
                : currApproval === 'Rejected'
                    ? 'Reject'
                    : 'Pending';
        navigate(requisitionBasePath, {
            state: {
                activeTab: requisitionType,
                activeSubPage: location.state?.activeSubPage || 'Request',
                requestStage: isCompletedReadOnly ? 'Complete' : (location.state?.requestStage || 'Ongoing'),
                statusTab,
                openRequisitionWorkspace: true,
                showStatusPages: location.state?.showStatusPages !== undefined ? Boolean(location.state.showStatusPages) : true,
            },
        });
    };

    // Open Email modal pre-filled with Admin email recipients
    const handleOpenEmailModal = async () => {
        if (isCompletedReadOnly) return;
        setEmailSubject(`[${requisitionType}] ${currentTopic.topic || 'Requisition'} (${currentTopic.unit || 'Bawal'})`);
        setEmailNote('');
        setEmailModalOpen(true);
        if (!emailTo.trim()) {
            const admins = await requisitionApi.getAdminRecipients();
            if (Array.isArray(admins) && admins.length > 0) {
                setEmailTo(admins.join(', '));
            }
        }
    };

    // Send checksheet email to Admin and mark submitted for Admin review
    const handleSendEmail = async (e) => {
        e.preventDefault();
        if (isCompletedReadOnly) {
            showToast('Completed checksheet cannot be modified.');
            return;
        }
        const trimmedTo = emailTo.trim();
        if (!trimmedTo) {
            showToast('Please enter at least one recipient email.');
            return;
        }
        setSendingEmail(true);
        try {
            const nowIso = new Date().toISOString();
            const currApproval = currentSheet.formData?.approvalStatus;
            const nextStatus =
                currApproval === 'Approved'
                    ? 'Approved'
                    : currApproval === 'Rejected'
                        ? 'Rejected'
                        : 'Pending';

            await persistTopicPayload({
                status: nextStatus,
                submittedToAdmin: true,
                submittedBy: sessionUserName,
                submittedById: sessionUserId,
                submittedAt: nowIso,
                emailedTo: trimmedTo,
                emailedAt: nowIso,
            });

            await requisitionApi.sendRequisitionEmail({
                requisitionId: currentTopic.id,
                requisitionType,
                to: trimmedTo,
                cc: emailCc.trim(),
                subject: emailSubject.trim(),
                note: emailNote.trim(),
                topic: currentTopic.topic,
                unit: currentTopic.unit,
                department: currentTopic.department || currentSheet.formData?.deptt || '',
                section: currentTopic.section || '',
                submittedBy: sessionUserName,
                submittedById: sessionUserId,
                formData: currentSheet.formData || {},
                rows: currentSheet.rows || [],
            });

            setEmailModalOpen(false);
            showToast(`Checksheet emailed to ${trimmedTo} and sent to Admin!`);
        } catch (err) {
            showToast(err?.response?.data?.message || err?.message || 'Failed to send checksheet email.');
        } finally {
            setSendingEmail(false);
        }
    };

    // Print
    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="h-screen h-dvh overflow-y-auto bg-[#F8FAFC] text-black">
            {/* Content Area */}
            <main className="min-h-full w-full p-2.5 sm:p-5 md:p-6 bg-[#F8FAFC]">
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

                {/* Main Container Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3 sm:p-6 flex flex-col gap-4">
                    {/* Loading banner */}
                    {loading && (
                        <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-700 text-xs font-medium no-print">
                            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
                            <span>Loading requisition sheet data from server...</span>
                        </div>
                    )}

                    {/* TOP BAR: Back, Submit, Email, Print, Undo, Redo and Controls */}
                    <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-slate-300 no-print">
                        {/* Left: Back, Submit, Email, Print, Undo, Redo */}
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <button
                                type="button"
                                onClick={() => {
                                    if (!isCompletedReadOnly) {
                                        void persistTopicPayload();
                                    }
                                    navigateBackToDashboard();
                                }}
                                className="px-3 sm:px-3.5 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-all text-xs sm:text-sm font-medium shadow-2xs flex items-center gap-1.5 cursor-pointer"
                                title="Back to Records"
                            >
                                <ArrowLeft className="w-4 h-4 text-slate-600 flex-shrink-0" />
                                <span>Back</span>
                            </button>

                            {isCompletedReadOnly ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold">
                                    <Lock className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                                    <span>Complete (Read-Only)</span>
                                </span>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={handleSubmitToAdmin}
                                        disabled={submitting}
                                        className="px-3.5 sm:px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                        title="Submit Checksheet to Admin"
                                    >
                                        {submitting ? (
                                            <Loader2 className="w-4 h-4 text-white animate-spin flex-shrink-0" />
                                        ) : (
                                            <Send className="w-4 h-4 text-white flex-shrink-0" />
                                        )}
                                        <span>{submitting ? 'Submitting...' : 'Submit'}</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleOpenEmailModal}
                                        disabled={sendingEmail}
                                        className="px-3.5 sm:px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                        title="Email Checksheet to Admin"
                                    >
                                        <Mail className="w-4 h-4 text-white flex-shrink-0" />
                                        <span>Email</span>
                                    </button>
                                </>
                            )}

                            <button
                                type="button"
                                onClick={handlePrint}
                                className="px-3 sm:px-3.5 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-all text-xs sm:text-sm font-medium shadow-2xs flex items-center gap-1.5 cursor-pointer"
                                title="Print Sheet"
                            >
                                <Printer className="w-4 h-4 text-slate-600 flex-shrink-0" />
                                <span>Print</span>
                            </button>

                            {!isCompletedReadOnly && (
                                <>
                                    {/* Undo Button */}
                                    <button
                                        type="button"
                                        onClick={handleUndo}
                                        disabled={!canUndo}
                                        className={`px-3 sm:px-3.5 py-1.5 rounded-xl border transition-all text-xs sm:text-sm font-medium shadow-2xs flex items-center gap-1.5 ${canUndo
                                            ? 'border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 cursor-pointer'
                                            : 'border-slate-200/50 bg-slate-50 text-slate-300 cursor-not-allowed opacity-60'
                                            }`}
                                        title={canUndo ? 'Undo (Ctrl+Z)' : 'Nothing to undo'}
                                        aria-label="Undo last change"
                                    >
                                        <Undo2 className={`w-4 h-4 flex-shrink-0 ${canUndo ? 'text-slate-600' : 'text-slate-300'}`} />
                                        <span>Undo</span>
                                    </button>

                                    {/* Redo Button */}
                                    <button
                                        type="button"
                                        onClick={handleRedo}
                                        disabled={!canRedo}
                                        className={`px-3 sm:px-3.5 py-1.5 rounded-xl border transition-all text-xs sm:text-sm font-medium shadow-2xs flex items-center gap-1.5 ${canRedo
                                            ? 'border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 cursor-pointer'
                                            : 'border-slate-200/50 bg-slate-50 text-slate-300 cursor-not-allowed opacity-60'
                                            }`}
                                        title={canRedo ? 'Redo (Ctrl+Y)' : 'Nothing to redo'}
                                        aria-label="Redo last change"
                                    >
                                        <Redo2 className={`w-4 h-4 flex-shrink-0 ${canRedo ? 'text-slate-600' : 'text-slate-300'}`} />
                                        <span>Redo</span>
                                    </button>
                                </>
                            )}
                        </div>

                        {/* Right: Search activities + Zoom Controls */}
                        <div className="flex items-center gap-2 sm:gap-2.5 w-full lg:w-auto justify-end flex-wrap">
                            {/* Search activities input */}
                            <div className="relative flex items-center">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search activities..."
                                    className="pl-9 pr-3.5 py-1.5 rounded-xl border border-slate-200/90 bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-40 sm:w-52 text-slate-700 placeholder:text-slate-400 shadow-2xs"
                                />
                            </div>

                            {/* Zoom Controls Pill */}
                            <div className="flex items-center rounded-xl border border-slate-200/90 bg-white overflow-hidden shadow-2xs divide-x divide-slate-200/80 text-xs sm:text-sm flex-shrink-0">
                                <button
                                    type="button"
                                    onClick={handleZoomOut}
                                    className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-600 font-bold transition-colors cursor-pointer"
                                    title="Zoom Out (-10%)"
                                >
                                    −
                                </button>
                                <button
                                    type="button"
                                    onClick={handleResetZoom}
                                    className="px-2.5 py-1.5 font-semibold text-slate-700 bg-slate-50/40 hover:bg-slate-100 transition-colors cursor-pointer select-none min-w-[50px] sm:min-w-[52px] text-center"
                                    title="Reset Zoom to 100%"
                                >
                                    {zoom}%
                                </button>
                                <button
                                    type="button"
                                    onClick={handleZoomIn}
                                    className="px-2.5 py-1.5 hover:bg-slate-50 text-slate-600 font-bold transition-colors cursor-pointer"
                                    title="Zoom In (+10%)"
                                >
                                    +
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Requisition Name & submission badge at top under top bar */}
                    <div className="pt-0.5 pb-1 flex flex-wrap items-center gap-2 no-print">
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">
                            {currentTopic.topic}
                        </h2>
                        {currentTopic.submittedToAdmin && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Send className="w-3 h-3" />
                                Submitted to Admin{currentTopic.submittedBy ? ` by ${currentTopic.submittedBy}` : ''}
                            </span>
                        )}
                        {currentTopic.emailedAt && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Mail className="w-3 h-3" />
                                Emailed{currentTopic.emailedTo ? ` to ${currentTopic.emailedTo}` : ''}
                            </span>
                        )}
                    </div>

                    {/* THE CHECKSHEET: Full display width with responsive zoom & scrollbar */}
                    <div className="w-full overflow-x-auto pb-6 pt-1 touch-pan-x">
                        <div
                            className="transition-all duration-150 w-full min-w-full origin-top-left"
                            style={{
                                zoom: zoom === 100 ? undefined : `${zoom}%`,
                            }}
                        >
                            <div className="w-full min-w-[900px] bg-white border-2 border-black shadow-xs select-text text-black print:shadow-none print:border-2 print:border-black print:w-full">
                                {isEventActive ? (
                                    <EventTestTable
                                        unit={currentTopic.unit}
                                        formData={currentSheet.formData}
                                        rows={currentSheet.rows}
                                        onFormChange={handleFormChange}
                                        onRowChange={handleRowChange}
                                        onAddRow={handleAddRow}
                                        onDeleteRow={handleDeleteRow}
                                        searchQuery={searchQuery}
                                        approverName={sessionUserName}
                                        canApprove={canApproveRequisition}
                                        canAccept={!canApproveRequisition}
                                        readOnly={isCompletedReadOnly}
                                        receiverNames={receiverNames}
                                        testingMethodFiles={testingMethodFiles}
                                        supplierReportFiles={supplierReportFiles}
                                        showToast={showToast}
                                    />
                                ) : (
                                    <GeneralTestTable
                                        sheetType="General Test"
                                        unit={currentTopic.unit}
                                        formData={currentSheet.formData}
                                        rows={currentSheet.rows}
                                        onFormChange={handleFormChange}
                                        onRowChange={handleRowChange}
                                        onAddRow={handleAddRow}
                                        onDeleteRow={handleDeleteRow}
                                        searchQuery={searchQuery}
                                        hasCompanyHeader={false}
                                        approverName={sessionUserName}
                                        canApprove={canApproveRequisition}
                                        canAccept={!canApproveRequisition}
                                        readOnly={isCompletedReadOnly}
                                        receiverNames={receiverNames}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Email Checksheet Modal */}
            {emailModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4 no-print"
                    onClick={() => !sendingEmail && setEmailModalOpen(false)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden text-left"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900">
                                    Email {requisitionType} to Admin
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Sending checksheet details will also submit it to Admin&apos;s Pending review list.
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={sendingEmail}
                                onClick={() => setEmailModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleSendEmail} className="p-5 space-y-3.5">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    To (Admin Email) *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={emailTo}
                                    onChange={(e) => setEmailTo(e.target.value)}
                                    placeholder="admin@company.com"
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    CC (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={emailCc}
                                    onChange={(e) => setEmailCc(e.target.value)}
                                    placeholder="Optional CC emails separated by comma"
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Subject *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={emailSubject}
                                    onChange={(e) => setEmailSubject(e.target.value)}
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Message Note (Optional)
                                </label>
                                <textarea
                                    rows={3}
                                    value={emailNote}
                                    onChange={(e) => setEmailNote(e.target.value)}
                                    placeholder="Add a note for Admin..."
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    disabled={sendingEmail}
                                    onClick={() => setEmailModalOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs sm:text-sm font-medium cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={sendingEmail}
                                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-2xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                    {sendingEmail ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Mail className="w-4 h-4" />
                                    )}
                                    <span>{sendingEmail ? 'Sending...' : 'Send Email'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

        </div>
    );
}
