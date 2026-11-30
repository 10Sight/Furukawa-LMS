import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation, useOutletContext } from 'react-router-dom';
import GeneralTestTable from '../../components/requisition/GeneralTestTable';
import EventTestTable from '../../components/requisition/EventTestTable';
import {
    loadStoredTopics,
    saveStoredTopics,
    createBlankTopicSheets,
    createEmptyFormData,
    createEmptyRows,
    createEmptyEventTestFormData,
    createEmptyEventTestRows,
    normalizeSheetRows,
} from '../../utils/requisition/topicStore';
import {
    ArrowLeft,
    Save,
    CheckCircle2,
    X,
    Printer,
    Undo2,
    Redo2
} from 'lucide-react';

export default function RequisitionSheetPage({ defaultTab }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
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

    // 3. Toast notification
    const [toastMessage, setToastMessage] = useState('');
    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(''), 3500);
    };

    // 4. Load topic and its sheets
    const [topics, setTopics] = useState(loadStoredTopics());

    // Find current topic or create a fallback
    const currentTopic = topics.find((t) => t.id === id) || topics[0] || {
        id: id || 'default',
        topic: 'Q.A. LAB REQUISITION',
        unit: 'Bawal',
        category: 'Plant',
        requisitionType: 'General Test Requisition',
        description: '',
        date: '14 Oct 2026',
        time: '12:00 PM',
        createdByName: 'JOY DASTIDAR',
        createdById: 'ST080014',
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
    // Handler to update form data for the active sheet in this topic
    const handleFormChange = (field, value) => {
        setTopics((prevTopics) => {
            let nextSnapshot = null;
            const updated = prevTopics.map((t) => {
                if (t.id === currentTopic.id) {
                    const currentSheets = t.sheets || createBlankTopicSheets();
                    const newFormData = {
                        ...(currentSheets[activeTab]?.formData || (isEventActive ? createEmptyEventTestFormData() : createEmptyFormData())),
                        [field]: value,
                    };
                    const aliasKey = isEventActive
                        ? (activeTab === 'Event Test' ? 'Sheet 3' : 'Event Test')
                        : (activeTab === 'General Test' ? 'Sheet 1' : 'General Test');

                    nextSnapshot = {
                        formData: newFormData,
                        rows: currentSheets[activeTab]?.rows || (isEventActive ? createEmptyEventTestRows(5) : createEmptyRows(5)),
                    };

                    return {
                        ...t,
                        sheets: {
                            ...currentSheets,
                            [activeTab]: {
                                ...currentSheets[activeTab],
                                formData: newFormData,
                            },
                            [aliasKey]: {
                                ...currentSheets[aliasKey],
                                formData: newFormData,
                            },
                        },
                    };
                }
                return t;
            });
            saveStoredTopics(updated);
            if (nextSnapshot) {
                recordChange(nextSnapshot, false);
            }
            return updated;
        });
    };

    // Handler to update row data for the active sheet in this topic
    const handleRowChange = (index, field, value) => {
        setTopics((prevTopics) => {
            let nextSnapshot = null;
            const updated = prevTopics.map((t) => {
                if (t.id === currentTopic.id) {
                    const currentSheets = t.sheets || createBlankTopicSheets();
                    const existing = currentSheets[activeTab]?.rows || (isEventActive ? createEmptyEventTestRows(5) : createEmptyRows(5));
                    const currentRows = [...existing];
                    if (currentRows[index]) {
                        currentRows[index] = {
                            ...currentRows[index],
                            [field]: value,
                        };
                    }
                    const aliasKey = isEventActive
                        ? (activeTab === 'Event Test' ? 'Sheet 3' : 'Event Test')
                        : (activeTab === 'General Test' ? 'Sheet 1' : 'General Test');

                    nextSnapshot = {
                        formData: currentSheets[activeTab]?.formData || (isEventActive ? createEmptyEventTestFormData() : createEmptyFormData()),
                        rows: currentRows,
                    };

                    return {
                        ...t,
                        sheets: {
                            ...currentSheets,
                            [activeTab]: {
                                ...currentSheets[activeTab],
                                rows: currentRows,
                            },
                            [aliasKey]: {
                                ...currentSheets[aliasKey],
                                rows: currentRows,
                            },
                        },
                    };
                }
                return t;
            });
            saveStoredTopics(updated);
            if (nextSnapshot) {
                recordChange(nextSnapshot, false);
            }
            return updated;
        });
    };

    // Handler to insert a new blank row immediately below the specified row index
    const handleAddRow = (index) => {
        setTopics((prevTopics) => {
            let nextSnapshot = null;
            const updated = prevTopics.map((t) => {
                if (t.id === currentTopic.id) {
                    const currentSheets = t.sheets || createBlankTopicSheets();
                    const existing = currentSheets[activeTab]?.rows || (isEventActive ? createEmptyEventTestRows(5) : createEmptyRows(5));
                    const currentRows = [...existing];
                    // Insert directly below the clicked row (at index + 1), or at 0 if table is empty
                    const targetIdx = currentRows.length === 0 ? 0 : (typeof index === 'number' && index >= 0 ? index + 1 : currentRows.length);
                    const newRow = isEventActive
                        ? {
                            sNo: `${targetIdx + 1}`,
                            requiredTest: '',
                            standardName: '',
                            actual: '',
                            status: '',
                            remarks: '',
                        }
                        : {
                            sNo: `${targetIdx + 1}`,
                            characteristics: '',
                            specified: '',
                            actual: '',
                            status: '',
                            remarks: '',
                        };

                    currentRows.splice(targetIdx, 0, newRow);
                    const reindexed = currentRows.map((r, idx) => ({
                        ...r,
                        sNo: `${idx + 1}`,
                    }));

                    const aliasKey = isEventActive
                        ? (activeTab === 'Event Test' ? 'Sheet 3' : 'Event Test')
                        : (activeTab === 'General Test' ? 'Sheet 1' : 'General Test');

                    nextSnapshot = {
                        formData: currentSheets[activeTab]?.formData || (isEventActive ? createEmptyEventTestFormData() : createEmptyFormData()),
                        rows: reindexed,
                    };

                    return {
                        ...t,
                        sheets: {
                            ...currentSheets,
                            [activeTab]: {
                                ...currentSheets[activeTab],
                                rows: reindexed,
                            },
                            [aliasKey]: {
                                ...currentSheets[aliasKey],
                                rows: reindexed,
                            },
                        },
                    };
                }
                return t;
            });
            saveStoredTopics(updated);
            if (nextSnapshot) {
                recordChange(nextSnapshot, true);
            }
            return updated;
        });
        showToast(typeof index === 'number' && index >= 0 ? `Inserted a new row below row ${index + 1}` : 'Added row');
    };

    // Handler to delete a specific row by index
    const handleDeleteRow = (index) => {
        setTopics((prevTopics) => {
            let nextSnapshot = null;
            const updated = prevTopics.map((t) => {
                if (t.id === currentTopic.id) {
                    const currentSheets = t.sheets || createBlankTopicSheets();
                    const existing = currentSheets[activeTab]?.rows || (isEventActive ? createEmptyEventTestRows(5) : createEmptyRows(5));
                    const currentRows = [...existing];

                    // Completely remove the target row from array
                    currentRows.splice(index, 1);

                    // Re-index remaining rows sequentially so sNo reflects new order
                    const reindexed = currentRows.map((r, idx) => ({
                        ...r,
                        sNo: `${idx + 1}`,
                    }));

                    const aliasKey = isEventActive
                        ? (activeTab === 'Event Test' ? 'Sheet 3' : 'Event Test')
                        : (activeTab === 'General Test' ? 'Sheet 1' : 'General Test');

                    nextSnapshot = {
                        formData: currentSheets[activeTab]?.formData || (isEventActive ? createEmptyEventTestFormData() : createEmptyFormData()),
                        rows: reindexed,
                    };

                    return {
                        ...t,
                        sheets: {
                            ...currentSheets,
                            [activeTab]: {
                                ...currentSheets[activeTab],
                                rows: reindexed,
                            },
                            [aliasKey]: {
                                ...currentSheets[aliasKey],
                                rows: reindexed,
                            },
                        },
                    };
                }
                return t;
            });
            saveStoredTopics(updated);
            if (nextSnapshot) {
                recordChange(nextSnapshot, true);
            }
            return updated;
        });
        showToast(`Deleted row ${index + 1}`);
    };

    // Save changes
    const handleSave = () => {
        saveStoredTopics(topics);
        showToast('Changes saved successfully!');
    };

    // Print
    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="min-h-screen bg-[#F8FAFC] text-black">
            {/* Content Area */}
            <main className="min-h-screen w-full p-2.5 sm:p-5 md:p-6 bg-[#F8FAFC]">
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
                    {/* TOP BAR: Back, Save, Print, Undo, Redo and Controls */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-slate-300 no-print">
                        {/* Left: Back, Save, Print, Undo, Redo */}
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                            <button
                                type="button"
                                onClick={() => navigate('/cms/requisition', { state: { activeTab: requisitionType } })}
                                className="px-3 sm:px-3.5 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-all text-xs sm:text-sm font-medium shadow-2xs flex items-center gap-1.5 cursor-pointer"
                                title="Back to Records"
                            >
                                <ArrowLeft className="w-4 h-4 text-slate-600 flex-shrink-0" />
                                <span>Back</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleSave}
                                className="px-3.5 sm:px-4 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                                title="Save Changes"
                            >
                                <Save className="w-4 h-4 text-white flex-shrink-0" />
                                <span>Save</span>
                            </button>

                            <button
                                type="button"
                                onClick={handlePrint}
                                className="px-3 sm:px-3.5 py-1.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-all text-xs sm:text-sm font-medium shadow-2xs flex items-center gap-1.5 cursor-pointer"
                                title="Print Sheet"
                            >
                                <Printer className="w-4 h-4 text-slate-600 flex-shrink-0" />
                                <span>Print</span>
                            </button>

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
                        </div>

                        {/* Right: Zoom Controls */}
                        <div className="flex items-center gap-2 sm:gap-2.5 w-full lg:w-auto justify-end">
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

                    {/* Requisition Name at top under top bar */}
                    <div className="pt-0.5 pb-1 no-print">
                        <h2 className="text-base sm:text-lg font-bold text-slate-900">
                            {currentTopic.topic}
                        </h2>
                    </div>

                    {/* THE CHECKSHEET: Rendered with dynamic zoom scaling */}
                    <div className="w-full overflow-x-auto pb-4 pt-1 touch-pan-x">
                        <div
                            className="transition-transform duration-150 origin-top"
                            style={{
                                transform: zoom === 100 ? 'none' : `scale(${zoom / 100})`,
                                transformOrigin: 'top left',
                                width: zoom === 100 ? '100%' : `${(100 / zoom) * 100}%`,
                            }}
                        >
                            <div className="w-full min-w-[760px] bg-white border-2 border-black shadow-md select-text text-black print:shadow-none print:border-2 print:border-black print:w-full">
                                {isEventActive ? (
                                    <EventTestTable
                                        unit={currentTopic.unit}
                                        formData={currentSheet.formData}
                                        rows={currentSheet.rows}
                                        onFormChange={handleFormChange}
                                        onRowChange={handleRowChange}
                                        onAddRow={handleAddRow}
                                        onDeleteRow={handleDeleteRow}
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
                                        hasCompanyHeader={false}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
