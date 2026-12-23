import React, { useMemo, useState } from 'react';
import { CalendarDays, Eye, Filter, Plus, Search, Trash2 } from 'lucide-react';
import { resolvePDCASheetRows, getPDCASheetStatusSummary, getUserPrimaryDepartment } from '@pages/pdca/data/recordFilters.js';
import { PDCA_DEPARTMENTS } from '@pages/pdca/data/pdcaConstants.js';

function LpaObservationPdcaView({
  activeSection,
  selectedUnit,
  searchQuery,
  setSearchQuery,
  pdcaDate,
  setPdcaDate,
  todayIso,
  canCreatePdca,
  setNewPdcaForm,
  setIsCreatePdcaModalOpen,
  visiblePdcaSheets,
  dateRangeControls,
  effectiveAuthUser,
  pdcaTopic,
  handleOpenSpecificPdcaSheet,
  canDeletePdcaSheet,
  handleDeletePdcaSheet,
  tableOnly = false,
  isPdcaLoading = false,
}) {
  const [departmentFilter, setDepartmentFilter] = useState('all');

  const departmentOptions = useMemo(() => {
    const set = new Set(PDCA_DEPARTMENTS);
    visiblePdcaSheets.forEach((sh) => {
      const dept = (sh.department || '').trim();
      if (dept) set.add(dept);
    });
    return Array.from(set);
  }, [visiblePdcaSheets]);

  return (
              <div className="space-y-4">
                {!tableOnly && (
                <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 bg-white shadow-xs">
                  <div className="flex flex-wrap items-center gap-3 flex-1">
                    {dateRangeControls}
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
                      <CalendarDays size={17} />
                      <span>Audit date</span>
                      <input
                        type="date"
                        value={pdcaDate}
                        onChange={event => setPdcaDate(event.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
                      <Filter size={16} className="text-slate-500" />
                      <span>Department</span>
                      <select
                        value={departmentFilter}
                        onChange={event => setDepartmentFilter(event.target.value)}
                        aria-label="Filter by department"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
                      >
                        <option value="all">All Departments</option>
                        {departmentOptions.map((dept) => (
                          <option key={dept} value={dept}>{dept}</option>
                        ))}
                      </select>
                    </label>
                    <label className="relative min-w-[240px] flex-1 max-w-md">
                      <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        value={searchQuery}
                        onChange={event => setSearchQuery(event.target.value)}
                        placeholder="Search by worksheet or departmentâ€¦"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-400"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {/* Create PDCA Option - Available to all users */}
                    <button
                      type="button"
                      onClick={() => {
                        const userDept = (effectiveAuthUser && getUserPrimaryDepartment(effectiveAuthUser)) ||
                          (typeof effectiveAuthUser?.department === 'string' ? effectiveAuthUser.department : effectiveAuthUser?.department?.name) ||
                          effectiveAuthUser?.deptName ||
                          (activeSection === 'assembly' ? 'Assembly' : 'C&C');
                        setNewPdcaForm({
                          title: '',
                          date: pdcaDate || todayIso,
                          unit: selectedUnit || 'Bawal',
                          department: userDept
                        });
                        setIsCreatePdcaModalOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-all cursor-pointer shadow-xs active:scale-98 ${!canCreatePdca ? 'hidden' : ''}`}
                      title="Create new PDCA Sheet"
                    >
                      <Plus size={15} />
                      <span>Create PDCA</span>
                    </button>
                  </div>
                </div>
                )}

                <div className="overflow-x-auto rounded-2xl border border-[#ECEFF3] bg-white shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3 text-left w-16">S.NO.</th>
                        <th className="px-4 py-3 text-left">Worksheet</th>
                        <th className="px-4 py-3 text-left w-24">Unit</th>
                        <th className="px-4 py-3 text-left w-28">department</th>
                        <th className="px-4 py-3 text-left">Observations</th>
                        <th className="px-4 py-3 text-left min-w-[230px]">Status</th>
                        <th className="px-3 py-3 text-center w-28">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const query = searchQuery.trim().toLowerCase();
                        const selectedDept = departmentFilter.trim().toLowerCase();
                        const filteredSheets = visiblePdcaSheets.filter(sh => {
                          const sheetDept = (sh.department || (activeSection === 'assembly' ? 'Assembly' : 'C&C')).trim().toLowerCase();
                          if (selectedDept && selectedDept !== 'all' && sheetDept !== selectedDept) {
                            return false;
                          }
                          if (!query) return true;
                          return (
                            sh.title.toLowerCase().includes(query) ||
                            (sh.unit || '').toLowerCase().includes(query) ||
                            (sh.department || '').toLowerCase().includes(query)
                          );
                        });

                        if (filteredSheets.length === 0) {
                          return (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-sm text-slate-500">
                                {isPdcaLoading ? 'Fetching LPA Observation sheets...' : 'No PDCA sheets matching current filters.'}
                              </td>
                            </tr>
                          );
                        }

                        return filteredSheets.map((sh, idx) => {
                          let rows = [];
                          try {
                            if (sh.sheet?.rows && sh.sheet.rows.length > 0) {
                              rows = sh.sheet.rows;
                            } else {
                              const saved = localStorage.getItem(`lpa_pdca_saved_${sh.id}`);
                              if (saved) {
                                rows = JSON.parse(saved)?.rows || [];
                              } else if (sh.isDefault) {
                                rows = pdcaTopic?.sheet?.rows || [];
                              }
                            }
                          } catch { }

                          const isRowsLoaded = rows.length > 0;
                          const serverSummary = sh.summary || null;
                          const hasServerSummary = Boolean(serverSummary && typeof serverSummary.totalRows === 'number');
                          const isStatusLoading = Boolean(sh.isPendingLoad || (isPdcaLoading && !isRowsLoaded && !hasServerSummary));
                          const activeCount = isRowsLoaded
                            ? rows.filter(r =>
                                Boolean(
                                  r.observation?.trim() ||
                                  r.lineArea?.trim() ||
                                  (Array.isArray(r.lineAreas) && r.lineAreas.some(l => l?.lineArea?.trim())) ||
                                  r.rootCause?.trim() ||
                                  r.counterMeasure?.trim()
                                )
                              ).length
                            : (serverSummary?.activeCount ?? 0);
                          const displayTotalRows = isRowsLoaded ? rows.length : (serverSummary?.totalRows ?? 0);

                          return (
                            <tr key={sh.id} className="hover:bg-slate-50 transition-colors">
                              <td className="px-4 py-4 text-slate-500 font-medium">{idx + 1}</td>
                              <td className="px-4 py-4 font-semibold">
                                <button
                                  type="button"
                                  onClick={() => handleOpenSpecificPdcaSheet(sh)}
                                  className="text-left font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition-colors"
                                  title={`Open ${sh.title}`}
                                >
                                  {sh.title}
                                </button>
                              </td>
                              <td className="px-4 py-4 text-slate-700">{sh.unit || selectedUnit || 'Bawal'}</td>
                              <td className="px-4 py-4 text-slate-700">{sh.department || (activeSection === 'assembly' ? 'Assembly' : 'C&C')}</td>
                              <td className="px-4 py-4 text-slate-700">
                                {isRowsLoaded || hasServerSummary ? (
                                  activeCount > 0 ? (
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                      {activeCount} active observation{activeCount === 1 ? '' : 's'} ({displayTotalRows} total rows)
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200">
                                      {displayTotalRows || 10} rows (Click to add observations)
                                    </span>
                                  )
                                ) : isStatusLoading ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 animate-pulse">
                                    Loading observations...
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200">
                                    Click Open to load observations
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-4 text-slate-700">
                                <div className="grid grid-cols-2 gap-1.5 min-w-[215px]">
                                  {isStatusLoading ? (
                                    <>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap animate-pulse">
                                        <span>In-progress</span>
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-900 font-bold text-[10px] leading-none">...</span>
                                      </span>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap animate-pulse">
                                        <span>Done</span>
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-900 font-bold text-[10px] leading-none">...</span>
                                      </span>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap animate-pulse">
                                        <span>Delay</span>
                                        <span className="px-1.5 py-0.5 rounded bg-rose-100/80 text-rose-900 font-bold text-[10px] leading-none">...</span>
                                      </span>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap animate-pulse">
                                        <span>Not-Started</span>
                                        <span className="px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-900 font-bold text-[10px] leading-none">...</span>
                                      </span>
                                    </>
                                  ) : (!isRowsLoaded && !hasServerSummary) ? (
                                    <>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                                        <span>In-progress</span>
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-900 font-bold text-[10px] leading-none">—</span>
                                      </span>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                                        <span>Done</span>
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-900 font-bold text-[10px] leading-none">—</span>
                                      </span>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                                        <span>Delay</span>
                                        <span className="px-1.5 py-0.5 rounded bg-rose-100/80 text-rose-900 font-bold text-[10px] leading-none">—</span>
                                      </span>
                                      <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                                        <span>Not-Started</span>
                                        <span className="px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-900 font-bold text-[10px] leading-none">—</span>
                                      </span>
                                    </>
                                  ) : (() => {
                                    let statusSummary = serverSummary?.statusSummary;
                                    if (isRowsLoaded) {
                                      const sourceRows = rows.length > 0
                                        ? rows
                                        : resolvePDCASheetRows(sh, sh.isDefault ? (pdcaTopic?.sheet?.rows || []) : []);
                                      const activeRows = (sourceRows || []).filter((r) =>
                                        Boolean(
                                          r?.observation?.trim() ||
                                          r?.lineArea?.trim() ||
                                          (Array.isArray(r?.lineAreas) && r.lineAreas.some((l) => l?.lineArea?.trim())) ||
                                          r?.rootCause?.trim() ||
                                          r?.counterMeasure?.trim() ||
                                          r?.department?.trim() ||
                                          r?.staffEmployee?.trim() ||
                                          r?.date?.trim()
                                        )
                                      );
                                      statusSummary = getPDCASheetStatusSummary(activeRows, pdcaDate);
                                    }
                                    return (
                                      <>
                                        <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                                          <span>In-progress</span>
                                          <span className="px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-900 font-bold text-[10px] leading-none">{statusSummary?.inProgress ?? 0}</span>
                                        </span>
                                        <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                                          <span>Done</span>
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-900 font-bold text-[10px] leading-none">{statusSummary?.done ?? 0}</span>
                                        </span>
                                        <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                                          <span>Delay</span>
                                          <span className="px-1.5 py-0.5 rounded bg-rose-100/80 text-rose-900 font-bold text-[10px] leading-none">{statusSummary?.delay ?? 0}</span>
                                        </span>
                                        <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                                          <span>Not-Started</span>
                                          <span className="px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-900 font-bold text-[10px] leading-none">{statusSummary?.notStarted ?? 0}</span>
                                        </span>
                                      </>
                                    );
                                  })()}
                                </div>
                              </td>
                              <td className="px-3 py-3 text-center whitespace-nowrap">
                                <div className="flex flex-col items-center justify-center gap-1 w-fit mx-auto">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSpecificPdcaSheet(sh)}
                                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg border border-blue-600 bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold cursor-pointer transition-colors shadow-xs w-full"
                                    title="Open PDCA Sheet"
                                  >
                                    <Eye size={13} /> Open
                                  </button>
                                  {canDeletePdcaSheet(sh) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePdcaSheet(sh)}
                                      className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer transition-colors w-full"
                                      title="Delete PDCA Sheet"
                                    >
                                      <Trash2 size={12} /> Delete
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
  );
}

export default React.memo(LpaObservationPdcaView);
