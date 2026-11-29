import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext } from 'react-router-dom';
import {
  FileText,
  GitBranch,
  ShieldAlert,
  ClipboardList,
  Folder,
  FolderOpen,
  Plus,
  Trash2,
  Eye,
  X,
} from 'lucide-react';
import ProcessFlowChartSheet from '../../components/process-audit/process-flow-chart/ProcessFlowChartSheet';
import { DEFAULT_PFC_DOCUMENTS } from '../../components/process-audit/process-flow-chart/processFlowChartInitialData';
import PfmeaSheet from '../../components/process-audit/pfmea/PfmeaSheet';
import { DEFAULT_PFMEA_DOCUMENTS } from '../../components/process-audit/pfmea/pfmeaInitialData';
import ControlPlanSheet from '../../components/process-audit/control-plan/ControlPlanSheet';
import { DEFAULT_CONTROL_PLAN_DOCUMENTS } from '../../components/process-audit/control-plan/controlPlanInitialData';

const STORAGE_KEY = 'pe_documents_structure_v1';

const PAGE_ITEMS = [
  {
    id: 'pfc',
    title: 'Process Flow Chart',
    subtitle: 'Process flow diagram & step sequence',
    icon: GitBranch,
    defaultDocs: DEFAULT_PFC_DOCUMENTS,
  },
  {
    id: 'pfmea',
    title: 'PFMEA',
    subtitle: 'Process Failure Mode & Effects Analysis',
    icon: ShieldAlert,
    defaultDocs: DEFAULT_PFMEA_DOCUMENTS,
  },
  {
    id: 'control-plan',
    title: 'Control Plan YHB Floor',
    subtitle: 'YHB floor control plan check sheet',
    icon: ClipboardList,
    defaultDocs: DEFAULT_CONTROL_PLAN_DOCUMENTS,
  },
];

function createDefaultStructure() {
  return {
    pfc: { models: [] },
    pfmea: { models: [] },
    'control-plan': { models: [] },
  };
}

function loadStructure() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        pfc: parsed?.pfc || { models: [] },
        pfmea: parsed?.pfmea || { models: [] },
        'control-plan': parsed?.['control-plan'] || { models: [] },
      };
    }
  } catch {
    // ignore storage errors
  }
  return createDefaultStructure();
}

export default function PDocumentsPage() {
  const outletContext = useOutletContext() || {};
  const setIsFormView = outletContext.setIsFormView;
  const [isProcessAuditOpen, setIsProcessAuditOpen] = useState(false);
  const [selectedPageId, setSelectedPageId] = useState('pfc');
  const [selectedModelId, setSelectedModelId] = useState(null);
  const [selectedLineId, setSelectedLineId] = useState(null);
  const [activeDoc, setActiveDoc] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  const [structure, setStructure] = useState(loadStructure);
  const [createModal, setCreateModal] = useState({ open: false, type: null, name: '' });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(structure));
    } catch {
      // ignore storage errors
    }
  }, [structure]);

  useEffect(() => {
    setIsFormView?.(Boolean(activeDoc));
    return () => setIsFormView?.(false);
  }, [activeDoc, setIsFormView]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const selectedPage = PAGE_ITEMS.find((p) => p.id === selectedPageId) || PAGE_ITEMS[0];
  const pageData = structure[selectedPageId] || { models: [] };
  const models = pageData.models || [];
  const selectedModel = models.find((m) => m.id === selectedModelId) || null;
  const lines = selectedModel?.lines || [];
  const selectedLine = lines.find((l) => l.id === selectedLineId) || null;

  // Auto-select first model when switching pages if none selected
  useEffect(() => {
    if (!isProcessAuditOpen) return;
    if (models.length > 0 && !models.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(models[0].id);
      setSelectedLineId(models[0].lines?.[0]?.id || null);
    } else if (models.length === 0) {
      setSelectedModelId(null);
      setSelectedLineId(null);
    }
  }, [isProcessAuditOpen, selectedPageId, models, selectedModelId]);

  // Auto-select first line when switching models if none selected
  useEffect(() => {
    if (!selectedModel) {
      setSelectedLineId(null);
      return;
    }
    if (lines.length > 0 && !lines.some((l) => l.id === selectedLineId)) {
      setSelectedLineId(lines[0].id);
    } else if (lines.length === 0) {
      setSelectedLineId(null);
    }
  }, [selectedModel, lines, selectedLineId]);

  const checkSheets = selectedLine
    ? selectedLine.checkSheets && selectedLine.checkSheets.length > 0
      ? selectedLine.checkSheets
      : (selectedPage?.defaultDocs || []).map((doc, idx) => ({
        ...doc,
        id: `${selectedPageId}_${selectedModelId}_${selectedLineId}_${doc.id || idx}`,
        title: doc.title || doc.partName || doc.model || `${selectedPage?.title} #${idx + 1}`,
        subtitle: doc.partNo || doc.docNo || doc.line || 'Check Sheet',
        createdAt: doc.createdAt || new Date().toISOString().slice(0, 10),
      }))
    : [];

  // Full-screen sheet view when a document is opened (portaled to body to avoid layout backdrop-filter/overflow clipping)
  if (activeDoc && selectedPageId === 'pfc') {
    const sheetEl = (
      <ProcessFlowChartSheet
        key={activeDoc.id}
        doc={activeDoc}
        onBack={() => setActiveDoc(null)}
        showToast={showToast}
      />
    );
    return typeof document !== 'undefined' ? createPortal(sheetEl, document.body) : sheetEl;
  }
  if (activeDoc && selectedPageId === 'pfmea') {
    const sheetEl = (
      <PfmeaSheet
        key={activeDoc.id}
        doc={activeDoc}
        onBack={() => setActiveDoc(null)}
        showToast={showToast}
      />
    );
    return typeof document !== 'undefined' ? createPortal(sheetEl, document.body) : sheetEl;
  }
  if (activeDoc && selectedPageId === 'control-plan') {
    const sheetEl = (
      <ControlPlanSheet
        key={activeDoc.id}
        doc={activeDoc}
        onBack={() => setActiveDoc(null)}
        showToast={showToast}
      />
    );
    return typeof document !== 'undefined' ? createPortal(sheetEl, document.body) : sheetEl;
  }

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const trimmed = createModal.name.trim();
    if (!trimmed) return;

    if (createModal.type === 'model' && selectedPageId) {
      const newModel = {
        id: `model-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        lines: [],
      };
      setStructure((prev) => ({
        ...prev,
        [selectedPageId]: {
          ...prev[selectedPageId],
          models: [...(prev[selectedPageId]?.models || []), newModel],
        },
      }));
      setSelectedModelId(newModel.id);
      setSelectedLineId(null);
      showToast(`✓ Model "${trimmed}" created`);
    } else if (createModal.type === 'line' && selectedPageId && selectedModelId) {
      const newLineId = `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const defaultDocs = (selectedPage?.defaultDocs || []).map((doc, idx) => ({
        ...doc,
        id: `${selectedPageId}_${selectedModelId}_${newLineId}_${doc.id || idx}`,
        title: doc.title || doc.partName || doc.model || `${selectedPage?.title} #${idx + 1}`,
        subtitle: doc.partNo || doc.docNo || trimmed,
        createdAt: new Date().toISOString().slice(0, 10),
      }));
      const newLine = {
        id: newLineId,
        name: trimmed,
        checkSheets: defaultDocs,
      };
      setStructure((prev) => ({
        ...prev,
        [selectedPageId]: {
          ...prev[selectedPageId],
          models: (prev[selectedPageId]?.models || []).map((m) =>
            m.id === selectedModelId ? { ...m, lines: [...(m.lines || []), newLine] } : m
          ),
        },
      }));
      setSelectedLineId(newLineId);
      showToast(`✓ Line "${trimmed}" created`);
    } else if (createModal.type === 'sheet' && selectedPageId && selectedModelId && selectedLineId) {
      const newSheet = {
        id: `${selectedPageId}_${selectedModelId}_${selectedLineId}_sheet-${Date.now()}`,
        title: trimmed,
        subtitle: `${selectedModel?.name || ''} • ${selectedLine?.name || ''}`,
        partName: trimmed,
        model: selectedModel?.name || '',
        line: selectedLine?.name || '',
        createdAt: new Date().toISOString().slice(0, 10),
        isCustom: true,
      };
      setStructure((prev) => ({
        ...prev,
        [selectedPageId]: {
          ...prev[selectedPageId],
          models: (prev[selectedPageId]?.models || []).map((m) =>
            m.id === selectedModelId
              ? {
                ...m,
                lines: (m.lines || []).map((l) =>
                  l.id === selectedLineId
                    ? { ...l, checkSheets: [...(l.checkSheets?.length ? l.checkSheets : checkSheets), newSheet] }
                    : l
                ),
              }
              : m
          ),
        },
      }));
      showToast(`✓ Check Sheet "${trimmed}" created`);
    }

    setCreateModal({ open: false, type: null, name: '' });
  };

  const handleDeleteSheet = (sheetId) => {
    if (!selectedPageId || !selectedModelId || !selectedLineId) return;
    setStructure((prev) => ({
      ...prev,
      [selectedPageId]: {
        ...prev[selectedPageId],
        models: (prev[selectedPageId]?.models || []).map((m) =>
          m.id === selectedModelId
            ? {
              ...m,
              lines: (m.lines || []).map((l) =>
                l.id === selectedLineId
                  ? { ...l, checkSheets: (l.checkSheets || checkSheets).filter((s) => s.id !== sheetId) }
                  : l
              ),
            }
            : m
        ),
      },
    }));
    showToast('Check Sheet deleted');
  };

  const SelectedPageIcon = selectedPage?.icon || FileText;

  return (
    <div className="p-4 md:p-6 space-y-5 min-h-[calc(100vh-80px)] bg-[#F4F6F9]">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[95] bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold">
          {toastMessage}
        </div>
      )}

      {/* Page Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
          <FileText className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 leading-tight">PE-Documents</h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Process Audit — Process Flow Chart, PFMEA, and Control Plan YHB Floor
          </p>
        </div>
      </div>

      {/* Two-Section Split Layout */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch min-h-[calc(100vh-190px)]">
        {/* Left Section — Single Folder: Process Audit (unchanged) */}
        <div className="w-full lg:w-72 shrink-0 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-bold text-slate-800">Folders (1)</span>
          </div>

          <div className="p-2.5 space-y-1.5 flex-1">
            <button
              type="button"
              onClick={() => {
                setIsProcessAuditOpen(true);
                setActiveDoc(null);
              }}
              className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer border ${isProcessAuditOpen
                ? 'bg-blue-50 border-blue-200 text-blue-700 shadow-2xs'
                : 'bg-white border-transparent text-slate-700 hover:bg-slate-50 hover:border-slate-200'
                }`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isProcessAuditOpen ? 'bg-blue-600 text-white' : 'bg-amber-50 text-amber-600 border border-amber-200'
                  }`}
              >
                {isProcessAuditOpen ? <FolderOpen className="w-4 h-4" /> : <Folder className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">Process Audit</div>
                <div className="text-[11px] text-slate-500 truncate">3 Check Sheet Pages</div>
              </div>
            </button>
          </div>
        </div>

        {/* Main Right Section (Template-Manager style) */}
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {!isProcessAuditOpen ? (
            <div className="flex-1 bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col items-center justify-center p-10 text-center">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 mb-3">
                <Folder className="w-7 h-7" />
              </div>
              <h2 className="text-base font-bold text-slate-800">Open Process Audit folder</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                Click on the Process Audit folder in the left panel to view Process Flow Chart, PFMEA, and Control Plan YHB Floor.
              </p>
            </div>
          ) : (
            <>
              {/* Row 1: Top Page Tabs Bar (Process Flow Chart | PFMEA | Control Plan YHB Floor) */}
              <div className="w-fit max-w-full bg-white rounded-2xl border border-slate-200/80 shadow-xs p-1.5 flex flex-wrap items-center gap-1">
                {PAGE_ITEMS.map((page) => {
                  const isActive = selectedPageId === page.id;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => {
                        setSelectedPageId(page.id);
                        setSelectedModelId(null);
                        setSelectedLineId(null);
                      }}
                      className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${isActive
                        ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                        }`}
                    >
                      {page.title}
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Models Pill Bar + Add Model */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                    Models:
                  </span>
                  {models.map((model) => {
                    const isActive = selectedModelId === model.id;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => {
                          setSelectedModelId(model.id);
                          setSelectedLineId(null);
                        }}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${isActive
                          ? 'bg-[#2563EB] text-white shadow-sm'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                          }`}
                      >
                        {model.name}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCreateModal({ open: true, type: 'model', name: '' })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Model</span>
                  </button>
                </div>

                {/* Lines Pill Bar (inside selected Model) */}
                {selectedModel && (
                  <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                      Lines:
                    </span>
                    {lines.map((line) => {
                      const isActive = selectedLineId === line.id;
                      return (
                        <button
                          key={line.id}
                          type="button"
                          onClick={() => setSelectedLineId(line.id)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${isActive
                            ? 'bg-[#2563EB] text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                            }`}
                        >
                          {line.name}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setCreateModal({ open: true, type: 'line', name: '' })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Line</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Row 3: Check Sheets Table Card */}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
                      <SelectedPageIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900">
                        {selectedLine
                          ? `${selectedPage.title} — ${selectedModel?.name} / ${selectedLine.name}`
                          : selectedModel
                            ? `${selectedPage.title} — ${selectedModel.name}`
                            : selectedPage.title}
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {selectedLine && (
                      <>
                        <span className="text-xs font-semibold text-slate-500">
                          {checkSheets.length} {checkSheets.length === 1 ? 'check sheet' : 'check sheets'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCreateModal({ open: true, type: 'sheet', name: '' })}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 shadow-xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Check Sheet</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {!selectedModel ? (
                  <div className="p-10 text-center text-xs sm:text-sm text-slate-500">
                    Click <strong>+ Add Model</strong> above to create a Model under <strong>{selectedPage.title}</strong>.
                  </div>
                ) : !selectedLine ? (
                  <div className="p-10 text-center text-xs sm:text-sm text-slate-500">
                    Click <strong>+ Add Line</strong> above to create a Line under <strong>{selectedModel.name}</strong>.
                  </div>
                ) : checkSheets.length === 0 ? (
                  <div className="p-10 text-center text-xs sm:text-sm text-slate-500">
                    No check sheets in this line yet. Click <strong>+ Add Check Sheet</strong> to create one.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 bg-slate-50/50">
                          <th className="py-3 px-4 w-16">S.NO</th>
                          <th className="py-3 px-4">CHECK SHEET NAME</th>
                          <th className="py-3 px-4">MODEL</th>
                          <th className="py-3 px-4">LINE</th>
                          <th className="py-3 px-4">DATE</th>
                          <th className="py-3 px-4 text-right">ACTIONS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                        {checkSheets.map((doc, idx) => (
                          <tr key={doc.id || idx} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-3.5 px-4 font-semibold text-slate-500">{idx + 1}</td>
                            <td className="py-3.5 px-4 font-bold text-slate-900">
                              <div className="flex items-center gap-2">
                                <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                                <span>{doc.title || doc.partName || doc.model || `Check Sheet #${idx + 1}`}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 font-medium">{selectedModel.name}</td>
                            <td className="py-3.5 px-4 text-slate-600 font-medium">{selectedLine.name}</td>
                            <td className="py-3.5 px-4 text-slate-500 font-mono text-xs">
                              {doc.createdAt || new Date().toISOString().slice(0, 10)}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveDoc(doc)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSheet(doc.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Model / Line / Check Sheet Modal */}
      {createModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setCreateModal({ open: false, type: null, name: '' })}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-800">
                {createModal.type === 'model'
                  ? 'Create New Model'
                  : createModal.type === 'line'
                    ? 'Create New Line'
                    : 'Create New Check Sheet'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateModal({ open: false, type: null, name: '' })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {createModal.type === 'model'
                    ? 'Model Name *'
                    : createModal.type === 'line'
                      ? 'Line Name *'
                      : 'Check Sheet Name *'}
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={createModal.name}
                  onChange={(e) => setCreateModal((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder={
                    createModal.type === 'model'
                      ? 'e.g. YHB-2026'
                      : createModal.type === 'line'
                        ? 'e.g. Line 01'
                        : 'e.g. Check Sheet #1'
                  }
                  className="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 outline-none font-medium"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateModal({ open: false, type: null, name: '' })}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 rounded-xl cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
