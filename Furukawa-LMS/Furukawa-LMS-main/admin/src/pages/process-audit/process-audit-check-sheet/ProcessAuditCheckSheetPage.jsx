import React, { useState } from 'react';
import { Check, ChevronDown, FileSpreadsheet, Layers, Plus, Search, X } from 'lucide-react';
import auditSummaryChecksheets from '../auditSummaryChecksheets.json';
import sourceForms from '../formData.json';

function getAuditorPlanProcessModels() {
  const cells = sourceForms?.['Auditer Plan']?.cells;
  if (!Array.isArray(cells)) return [];

  const rowsByNum = new Map();
  for (const cell of cells) {
    const ref = cell?.[0];
    if (typeof ref !== 'string') continue;
    const match = ref.match(/^([A-Z]+)(\d+)$/);
    if (!match) continue;
    const col = match[1];
    const rowNum = Number(match[2]);
    if (col !== 'A' && col !== 'B' && col !== 'C') continue;
    if (!rowsByNum.has(rowNum)) rowsByNum.set(rowNum, {});
    rowsByNum.get(rowNum)[col] = cell[1];
  }

  const rawItems = [];
  const sortedRows = Array.from(rowsByNum.keys()).sort((a, b) => a - b);
  for (const rowNum of sortedRows) {
    const row = rowsByNum.get(rowNum);
    const srNo = String(row.A || '').trim();
    const processName = String(row.B || '').replace(/\s+/g, ' ').trim();
    const controlPlan = String(row.C || '').replace(/\s+/g, ' ').trim();
    if (!srNo || !/^\d+$/.test(srNo) || !processName) continue;
    rawItems.push({ processName, controlPlan });
  }

  const counts = new Map();
  for (const item of rawItems) {
    counts.set(item.processName, (counts.get(item.processName) || 0) + 1);
  }

  const cpMap = {};
  const list = rawItems.map((item) => {
    const label =
      counts.get(item.processName) > 1 && item.controlPlan
        ? `${item.processName} (${item.controlPlan})`
        : item.processName;
    if (item.controlPlan && !cpMap[label]) {
      cpMap[label] = item.controlPlan;
    }
    return label;
  });
  return { list, cpMap };
}

const { list: AUDITOR_PLAN_PROCESS_MODELS, cpMap: AUDITOR_PLAN_CP_MAP } = getAuditorPlanProcessModels();

export default function ProcessAuditCheckSheetPage({
  selectedUnit,
  setActiveDoc,
  checkSheetMainPage,
  setCheckSheetMainPage,
  allSheetsSubPage,
  setAllSheetsSubPage,
  checkSheetRevisionStatusTab,
  setCheckSheetRevisionStatusTab,
  checkSheetRevisions,
  oldCheckSheets = [],
  searchQuery,
  setSearchQuery,
  handleExportCurrentTab,
  handleOpenCreateModal,
  isCreateSummaryModalOpen,
  setIsCreateSummaryModalOpen,
  isProcessWiseDropdownOpen,
  setIsProcessWiseDropdownOpen,
  processWiseDropdownSearch,
  setProcessWiseDropdownSearch,
  newSummaryForm,
  setNewSummaryForm,
  handleCreateAuditSummarySheet,
  customAuditSummarySheets,
  isUnitDefault,
  userLoginDepartment,
  showToast,
  currentAuditUser,
  onApproveCheckSheetRevision,
  onRejectCheckSheetRevision,
  processWiseSheets = null,
}) {
  const availableProcessWiseSheets = Array.isArray(processWiseSheets) && processWiseSheets.length > 0
    ? processWiseSheets
    : auditSummaryChecksheets;
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [modelDropdownSearch, setModelDropdownSearch] = useState('');
  const [rejectModalState, setRejectModalState] = useState({ isOpen: false, rev: null, reason: '' });
  const [processingRevId, setProcessingRevId] = useState(null);

  return (
        <div className="space-y-4">
          {/* Top Page Switcher: Audit Summary | All Sheets */}
          <div className="bg-white rounded-2xl p-3 border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCheckSheetMainPage('summary')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                  checkSheetMainPage === 'summary'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>Audit Summary</span>
              </button>
              <button
                type="button"
                onClick={() => setCheckSheetMainPage('all-sheets')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                  checkSheetMainPage === 'all-sheets'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>All Sheets</span>
              </button>
            </div>

            <div className="flex flex-wrap flex-1 min-w-[260px] items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search check sheets by title, process, or code..."
                  className="w-full bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl pl-10 pr-14 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded bg-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportCurrentTab}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold border border-blue-200 transition-colors cursor-pointer shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                <span>Export Excel</span>
              </button>
            </div>

            {checkSheetMainPage === 'summary' && (
              <button
                type="button"
                onClick={() => {
                  setIsProcessWiseDropdownOpen(false);
                  setProcessWiseDropdownSearch('');
                  setIsModelDropdownOpen(false);
                  setModelDropdownSearch('');
                  setNewSummaryForm({
                    selectedTemplateId: '',
                    title: '',
                    code: '',
                    department: userLoginDepartment || '',
                    revNo: 'Rev.No 01',
                  });
                  setIsCreateSummaryModalOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Sheet</span>
              </button>
            )}
          </div>

          {checkSheetMainPage === 'summary' ? (
            <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[850px]">
                  <thead>
                    <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                      <th className="py-3.5 px-4 text-center w-14">S.No</th>
                      <th className="py-3.5 px-4">Check Sheet / Process Name</th>
                      <th className="py-3.5 px-4">Reference</th>
                      <th className="py-3.5 px-4">Rev. No</th>
                      <th className="py-3.5 px-4">Department</th>
                      <th className="py-3.5 px-4 text-center">Checkpoints</th>
                      <th className="py-3.5 px-4">Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5] text-sm">
                    {(() => {
                      const filteredSummarySheets = customAuditSummarySheets.filter((sheet) => {
                        const q = searchQuery.trim().toLowerCase();
                        if (!q) return true;
                        return [sheet.title, sheet.code, sheet.department, sheet.processName]
                          .filter(Boolean)
                          .some((v) => String(v).toLowerCase().includes(q));
                      });
                      if (filteredSummarySheets.length === 0) {
                        return (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                              No Audit Summary sheets created yet. Click &quot;+ Create Sheet&quot; above to select a Process Wise Sheet and create one.
                            </td>
                          </tr>
                        );
                      }
                      return filteredSummarySheets.map((sheet, idx) => (
                        <tr
                          key={sheet.id}
                          onClick={() =>
                            setActiveDoc({
                              ...sheet,
                              folderId: 'check-sheet',
                              formKey: 'Process Audit Check Sheet',
                              unit: selectedUnit || 'Bawal',
                            })
                          }
                          className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                <FileSpreadsheet className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                  {sheet.title}
                                </div>
                                {sheet.isCustom && (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                                    Custom Sheet
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{sheet.code}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">{sheet.revNo || '-'}</td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">{sheet.department || '-'}</td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                              {Array.isArray(sheet.checkpoints) ? sheet.checkpoints.length : 0}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">{selectedUnit || 'Bawal'}</td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* All Sheets Sub-Pages: Process Wise Sheet | Revision */}
              <div className="bg-white rounded-2xl p-2 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 max-w-full">
                <button
                  type="button"
                  onClick={() => setAllSheetsSubPage('process-wise')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    allSheetsSubPage === 'process-wise'
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-black/5 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <span>Process Wise Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAllSheetsSubPage('revision')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    allSheetsSubPage === 'revision'
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-black/5 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <span>Revision</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAllSheetsSubPage('old-procedures')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    allSheetsSubPage === 'old-procedures'
                      ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-black/5 font-bold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <span>Old Procedures</span>
                </button>
              </div>

              {allSheetsSubPage === 'process-wise' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveDoc({
                          id: `proc_wise_${Date.now()}`,
                          title: 'New Process Sheet',
                          code: '',
                          revNo: '',
                          department: '',
                          folderId: 'check-sheet',
                          formKey: 'Process Audit Check Sheet',
                          unit: selectedUnit || 'Bawal',
                          blankCheckSheet: true,
                          isNewProcessWiseSheet: true,
                        })
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Process Sheet</span>
                    </button>
                  </div>
                  <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[850px]">
                        <thead>
                          <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                            <th className="py-3.5 px-4 text-center w-14">S.No</th>
                            <th className="py-3.5 px-4">Check Sheet / Process Name</th>
                            <th className="py-3.5 px-4">Reference</th>
                            <th className="py-3.5 px-4">Rev. No</th>
                            <th className="py-3.5 px-4">Department</th>
                            <th className="py-3.5 px-4 text-center">Checkpoints</th>
                            <th className="py-3.5 px-4">Unit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F3F5] text-sm">
                          {(() => {
                            const filteredProcessWise = availableProcessWiseSheets.filter((sheet) => {
                            const q = searchQuery.trim().toLowerCase();
                            if (!q) return true;
                            return [sheet.title, sheet.code, sheet.department, sheet.processName]
                              .filter(Boolean)
                              .some((v) => String(v).toLowerCase().includes(q));
                          });
                          if (filteredProcessWise.length === 0) {
                            return (
                              <tr>
                                <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                                  No Process Wise check sheets found for {selectedUnit}.
                                </td>
                              </tr>
                            );
                          }
                          return filteredProcessWise.map((sheet, idx) => (
                            <tr
                              key={sheet.id}
                              onClick={() =>
                                setActiveDoc({
                                  ...sheet,
                                  folderId: 'check-sheet',
                                  formKey: 'Process Audit Check Sheet',
                                  unit: selectedUnit || 'Bawal',
                                })
                              }
                              className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                            >
                              <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                    <FileSpreadsheet className="w-4 h-4" />
                                  </div>
                                  <div className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                    {sheet.title}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{sheet.code || '-'}</td>
                              <td className="py-3.5 px-4 text-xs text-slate-600">{sheet.revNo || '-'}</td>
                              <td className="py-3.5 px-4 text-xs text-slate-700">{sheet.department || '-'}</td>
                              <td className="py-3.5 px-4 text-center">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                                  {Array.isArray(sheet.checkpoints) ? sheet.checkpoints.length : 0}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">{selectedUnit || 'Bawal'}</td>
                            </tr>
                          ));
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
                </div>
              ) : allSheetsSubPage === 'revision' ? (
                <div className="space-y-3">
                  {/* Revision 3 Status Sub-Tabs: Approved | Pending | Rejected */}
                  <div className="flex flex-wrap items-center gap-2 bg-white rounded-2xl p-2.5 border border-[#ECEFF3]">
                    {[
                      { id: 'approved', label: 'Approved', status: 'Approved', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
                      { id: 'pending', label: 'Pending', status: 'Pending', activeClass: 'bg-amber-500 text-white border-amber-500' },
                      { id: 'rejected', label: 'Rejected', status: 'Rejected', activeClass: 'bg-rose-600 text-white border-rose-600' },
                    ].map((st) => {
                      const count = checkSheetRevisions.filter(
                        (r) => (!selectedUnit || r.unit === selectedUnit) && r.status === st.status
                      ).length;
                      const active = checkSheetRevisionStatusTab === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setCheckSheetRevisionStatusTab(st.id)}
                          className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${
                            active ? st.activeClass : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span>{st.label}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const targetStatus =
                      checkSheetRevisionStatusTab === 'approved'
                        ? 'Approved'
                        : checkSheetRevisionStatusTab === 'pending'
                          ? 'Pending'
                          : 'Rejected';
                    const filteredRevs = checkSheetRevisions.filter(
                      (r) => (!selectedUnit || r.unit === selectedUnit) && r.status === targetStatus
                    );
                    return (
                      <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                        <div className="w-full overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[850px]">
                            <thead>
                              <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                                <th className="py-3.5 px-4 text-center w-14">S.No</th>
                                <th className="py-3.5 px-4">Check Sheet Title</th>
                                <th className="py-3.5 px-4">Reference</th>
                                <th className="py-3.5 px-4">Submitted By</th>
                                <th className="py-3.5 px-4">Submitted At</th>
                                <th className="py-3.5 px-4">Status</th>
                                {checkSheetRevisionStatusTab === 'pending' && currentAuditUser?.isAdmin && (
                                  <th className="py-3.5 px-4 text-right">Actions</th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F3F5] text-sm">
                              {filteredRevs.length === 0 ? (
                                <tr>
                                  <td colSpan={checkSheetRevisionStatusTab === 'pending' && currentAuditUser?.isAdmin ? 7 : 6} className="py-10 text-center text-sm text-slate-400">
                                    No {targetStatus.toLowerCase()} check sheet revisions found for {selectedUnit}.
                                  </td>
                                </tr>
                              ) : (
                                filteredRevs.map((rev, idx) => (
                                  <tr
                                    key={rev.id}
                                    onClick={() =>
                                      setActiveDoc({
                                        ...(rev.snapshotValues || {}),
                                        sheetData: rev.snapshotValues || null,
                                        id: rev.docId || rev.id,
                                        title: rev.title,
                                        code: rev.code,
                                        manufacturingProcessModel:
                                          rev.snapshotMeta?.manufacturingProcessModel ||
                                          rev.snapshotValues?.manufacturingProcessModel ||
                                          rev.title,
                                        controlPlan:
                                          rev.snapshotMeta?.controlPlan ||
                                          rev.snapshotValues?.controlPlan ||
                                          '',
                                        folderId: 'check-sheet',
                                        formKey: 'Process Audit Check Sheet',
                                        unit: rev.unit || selectedUnit || 'Bawal',
                                        isRevisionSnapshot: true,
                                        readOnly: true,
                                      })
                                    }
                                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                                  >
                                    <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                                    <td className="py-3.5 px-4 font-bold text-slate-800">{rev.title || '-'}</td>
                                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{rev.code || '-'}</td>
                                    <td className="py-3.5 px-4 text-slate-700">{rev.submittedBy || '-'}</td>
                                    <td className="py-3.5 px-4 text-xs text-slate-500">{rev.submittedAt || '-'}</td>
                                    <td className="py-3.5 px-4">
                                      <span
                                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                          rev.status === 'Approved'
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            : rev.status === 'Pending'
                                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                                        }`}
                                      >
                                        {rev.status}
                                      </span>
                                    </td>
                                    {checkSheetRevisionStatusTab === 'pending' && currentAuditUser?.isAdmin && (
                                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                                        <div className="inline-flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            disabled={processingRevId === rev.id}
                                            onClick={async () => {
                                              if (processingRevId) return;
                                              setProcessingRevId(rev.id);
                                              try {
                                                await onApproveCheckSheetRevision?.(rev);
                                              } finally {
                                                setProcessingRevId(null);
                                              }
                                            }}
                                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                                          >
                                            {processingRevId === rev.id ? 'Approving...' : 'Approve'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={processingRevId === rev.id}
                                            onClick={() => setRejectModalState({ isOpen: true, rev, reason: '' })}
                                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                                          >
                                            Reject
                                          </button>
                                        </div>
                                      </td>
                                    )}
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[780px]">
                      <thead>
                        <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                          <th className="py-3.5 px-4 text-center w-14">S.No</th>
                          <th className="py-3.5 px-4">Check Sheet / Process Name</th>
                          <th className="py-3.5 px-4">Reference</th>
                          <th className="py-3.5 px-4">Rev. No</th>
                          <th className="py-3.5 px-4">Archived By</th>
                          <th className="py-3.5 px-4">Archived At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F3F5] text-sm">
                        {oldCheckSheets.filter((o) => !o.unit || o.unit === selectedUnit).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                              No old check sheet versions found for {selectedUnit}.
                            </td>
                          </tr>
                        ) : (
                          oldCheckSheets
                            .filter((o) => !o.unit || o.unit === selectedUnit)
                            .map((oldItem, idx) => (
                              <tr
                                key={oldItem.id}
                                onClick={() =>
                                  setActiveDoc({
                                    ...(oldItem.snapshotValues || {}),
                                    id: oldItem.docId || oldItem.id,
                                    title: oldItem.title,
                                    code: oldItem.code,
                                    revNo: oldItem.revNo,
                                    manufacturingProcessModel:
                                      oldItem.snapshotMeta?.manufacturingProcessModel || oldItem.title,
                                    controlPlan: oldItem.snapshotMeta?.controlPlan || '',
                                    folderId: 'check-sheet',
                                    formKey: 'Process Audit Check Sheet',
                                    unit: oldItem.unit || selectedUnit || 'Bawal',
                                    isOldProcedure: true,
                                    readOnly: true,
                                  })
                                }
                                className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                              >
                                <td className="py-3.5 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                                <td className="py-3.5 px-4 font-bold text-slate-800">{oldItem.title || '-'}</td>
                                <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{oldItem.code || '-'}</td>
                                <td className="py-3.5 px-4 text-xs text-slate-600">{oldItem.revNo || '-'}</td>
                                <td className="py-3.5 px-4 text-slate-700">{oldItem.approvedBy || '-'}</td>
                                <td className="py-3.5 px-4 text-xs text-slate-500">{oldItem.archivedAt || '-'}</td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Create Audit Summary Sheet Modal */}
          {isCreateSummaryModalOpen && (
            <div
              className="fixed inset-0 z-[260] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setIsProcessWiseDropdownOpen(false);
                  setIsModelDropdownOpen(false);
                  setIsCreateSummaryModalOpen(false);
                }
              }}
            >
              <div
                className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-visible"
                onClick={() => {
                  if (isProcessWiseDropdownOpen) setIsProcessWiseDropdownOpen(false);
                  if (isModelDropdownOpen) setIsModelDropdownOpen(false);
                }}
              >
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 rounded-t-2xl">
                  <h3 className="text-sm font-bold text-slate-900">Create Audit Summary Sheet</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProcessWiseDropdownOpen(false);
                      setIsModelDropdownOpen(false);
                      setIsCreateSummaryModalOpen(false);
                    }}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <form onSubmit={handleCreateAuditSummarySheet} className="p-5 space-y-3.5">
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Process Wise Sheet <span className="text-rose-500">*</span>
                    </label>
                    {(() => {
                      const selectedTpl = availableProcessWiseSheets.find(
                        (s) => s.id === newSummaryForm.selectedTemplateId
                      );
                      const q = processWiseDropdownSearch.trim().toLowerCase();
                      const filteredTemplates = availableProcessWiseSheets.filter((s) => {
                        if (!q) return true;
                        return [s.title, s.code, s.department]
                          .filter(Boolean)
                          .some((v) => String(v).toLowerCase().includes(q));
                      });
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setIsModelDropdownOpen(false);
                              setIsProcessWiseDropdownOpen((o) => !o);
                            }}
                            className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                              isProcessWiseDropdownOpen
                                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white'
                                : 'border-slate-300 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                selectedTpl ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'
                              }`}>
                                <FileSpreadsheet className="w-4 h-4" />
                              </span>
                              {selectedTpl ? (
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-slate-800 truncate">
                                    {selectedTpl.title}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500 truncate">
                                    {selectedTpl.code}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-sm text-slate-400 truncate">
                                  -- Select Process Wise Sheet --
                                </span>
                              )}
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                                isProcessWiseDropdownOpen ? 'rotate-180 text-blue-600' : ''
                              }`}
                            />
                          </button>

                          {isProcessWiseDropdownOpen && (
                            <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
                              <div className="p-2 border-b border-slate-100 bg-slate-50/80">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={processWiseDropdownSearch}
                                    onChange={(e) => setProcessWiseDropdownSearch(e.target.value)}
                                    placeholder="Search sheet by name or code..."
                                    autoFocus
                                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                                  />
                                </div>
                              </div>
                              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                {filteredTemplates.length === 0 ? (
                                  <div className="px-3 py-4 text-center text-xs text-slate-400">
                                    No matching Process Wise Sheet found.
                                  </div>
                                ) : (
                                  filteredTemplates.map((sheet) => {
                                    const isSelected = sheet.id === newSummaryForm.selectedTemplateId;
                                    const cpCount = Array.isArray(sheet.checkpoints) ? sheet.checkpoints.length : 0;
                                    return (
                                      <button
                                        key={sheet.id}
                                        type="button"
                                        onClick={() => {
                                          setNewSummaryForm((prev) => ({
                                            ...prev,
                                            selectedTemplateId: sheet.id,
                                            code: sheet.code,
                                            revNo: sheet.revNo || 'Rev.No 01',
                                          }));
                                          setIsProcessWiseDropdownOpen(false);
                                          setProcessWiseDropdownSearch('');
                                        }}
                                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left transition cursor-pointer ${
                                          isSelected
                                            ? 'bg-blue-50/90 hover:bg-blue-50'
                                            : 'hover:bg-slate-50'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                          }`}>
                                            <FileSpreadsheet className="w-3.5 h-3.5" />
                                          </span>
                                          <div className="min-w-0 flex-1">
                                            <div className={`text-xs font-semibold truncate ${
                                              isSelected ? 'text-blue-700' : 'text-slate-800'
                                            }`}>
                                              {sheet.title}
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5">
                                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                                {sheet.code}
                                              </span>
                                              <span className="text-[10px] text-slate-400">
                                                {cpCount} checkpoints
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                        {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Manufacturing Process / Models <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newSummaryForm.title}
                      onChange={() => {}}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="sr-only"
                    />
                    {(() => {
                      const qModel = modelDropdownSearch.trim().toLowerCase();
                      const filteredModels = AUDITOR_PLAN_PROCESS_MODELS.filter((m) =>
                        !qModel ? true : m.toLowerCase().includes(qModel)
                      );
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setIsProcessWiseDropdownOpen(false);
                              setIsModelDropdownOpen((o) => !o);
                            }}
                            className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                              isModelDropdownOpen
                                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white'
                                : 'border-slate-300 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                newSummaryForm.title ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-500'
                              }`}>
                                <Layers className="w-4 h-4" />
                              </span>
                              {newSummaryForm.title ? (
                                <span className="text-sm font-semibold text-slate-800 truncate">
                                  {newSummaryForm.title}
                                </span>
                              ) : (
                                <span className="text-sm text-slate-400 truncate">
                                  -- Select Manufacturing Process / Models --
                                </span>
                              )}
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                                isModelDropdownOpen ? 'rotate-180 text-blue-600' : ''
                              }`}
                            />
                          </button>

                          {isModelDropdownOpen && (
                            <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
                              <div className="p-2 border-b border-slate-100 bg-slate-50/80">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={modelDropdownSearch}
                                    onChange={(e) => setModelDropdownSearch(e.target.value)}
                                    placeholder="Search manufacturing process or model..."
                                    autoFocus
                                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                                  />
                                </div>
                              </div>
                              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                {filteredModels.length === 0 ? (
                                  <div className="px-3 py-4 text-center text-xs text-slate-400">
                                    No matching Manufacturing Process / Model found.
                                  </div>
                                ) : (
                                  filteredModels.map((modelName, idx) => {
                                    const isSelected = newSummaryForm.title === modelName;
                                    return (
                                      <button
                                        key={modelName}
                                        type="button"
                                        onClick={() => {
                                          setNewSummaryForm((p) => ({
                                            ...p,
                                            title: modelName,
                                            controlPlan: AUDITOR_PLAN_CP_MAP[modelName] || p.controlPlan || '',
                                          }));
                                          setIsModelDropdownOpen(false);
                                          setModelDropdownSearch('');
                                        }}
                                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition cursor-pointer ${
                                          isSelected
                                            ? 'bg-blue-50/90 hover:bg-blue-50'
                                            : 'hover:bg-slate-50'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                          <span className={`w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                                          }`}>
                                            {idx + 1}
                                          </span>
                                          <span className={`text-xs font-semibold truncate ${
                                            isSelected ? 'text-blue-700' : 'text-slate-800'
                                          }`}>
                                            {modelName}
                                          </span>
                                        </div>
                                        {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Revision No.</label>
                      <input
                        type="text"
                        value={newSummaryForm.revNo}
                        onChange={(e) => setNewSummaryForm((p) => ({ ...p, revNo: e.target.value }))}
                        placeholder="Rev.No 01"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
                      <input
                        type="text"
                        value={newSummaryForm.department}
                        onChange={(e) => setNewSummaryForm((p) => ({ ...p, department: e.target.value }))}
                        placeholder="Fetched from login info"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsCreateSummaryModalOpen(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
                    >
                      Save Sheet
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {rejectModalState.isOpen && (
            <div className="fixed inset-0 z-[270] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
              <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
                  <h3 className="text-sm font-bold text-slate-900">Reject Check Sheet Revision</h3>
                  <button
                    type="button"
                    onClick={() => setRejectModalState({ isOpen: false, rev: null, reason: '' })}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!rejectModalState.reason.trim() || processingRevId) return;
                    const targetRev = rejectModalState.rev;
                    setProcessingRevId(targetRev?.id || 'rejecting');
                    try {
                      const ok = await onRejectCheckSheetRevision?.(targetRev, rejectModalState.reason.trim());
                      if (ok !== false) {
                        setRejectModalState({ isOpen: false, rev: null, reason: '' });
                      }
                    } finally {
                      setProcessingRevId(null);
                    }
                  }}
                  className="p-5 space-y-4"
                >
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Rejection Reason <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={rejectModalState.reason}
                      onChange={(e) => setRejectModalState((p) => ({ ...p, reason: e.target.value }))}
                      placeholder="Enter reason for rejection..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-rose-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRejectModalState({ isOpen: false, rev: null, reason: '' })}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={Boolean(processingRevId)}
                      className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl cursor-pointer"
                    >
                      {processingRevId ? 'Rejecting...' : 'Confirm Reject'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
  );
}
