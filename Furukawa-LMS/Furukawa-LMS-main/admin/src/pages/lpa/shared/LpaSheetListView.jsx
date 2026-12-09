import React from 'react';
import { ChevronLeft, ChevronRight, Download, Mail, Plus, Search, Trash2, Upload, User } from 'lucide-react';
import { getWorksheetScoresList } from '../lpaPdcaUtils';

export default function LpaSheetListView({
  activeSection,
  selectedUnit,
  dateRangeControls,
  searchQuery,
  setSearchQuery,
  setIsSendMailOpen,
  busy,
  exportAllRecords,
  visibleRecords,
  fileInput,
  uploadSection,
  isAdmin,
  hasPermission,
  canCreateLpa,
  handleOpenCreateModal,
  paginatedSheetRows,
  safeCurrentPage,
  itemsPerPage,
  openSheet,
  formatLpaDate,
  canDeleteWorkbook,
  deleteWorkbook,
  totalSheetRows,
  totalSheetPages,
  setCurrentPage,
  primary,
  button,
}) {
  return (
              <div>
                <div className="flex flex-nowrap items-center gap-2 rounded-xl border border-slate-100 p-3 overflow-x-auto">
                  <div className="shrink-0">{dateRangeControls}</div>
                  <label className="relative min-w-[180px] flex-1">
                    <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      value={searchQuery}
                      onChange={event => setSearchQuery(event.target.value)}
                      placeholder="Search by form or worksheet nameâ€¦"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-400"
                    />
                  </label>
                  <button type="button" onClick={() => setIsSendMailOpen(true)} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-600 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"><Mail size={15} />Send Mail</button>
                  <button
                    type="button"
                    disabled={busy || !selectedUnit}
                    onClick={handleOpenCreateModal}
                    className={`${primary} shrink-0 ${!canCreateLpa ? 'hidden' : ''}`}
                    title="Create a new blank LPA check sheet"
                  >
                    <Plus size={16} />Create LPA
                  </button>
                  <button type="button" onClick={exportAllRecords} className={`${button} shrink-0`}>
                    <Download size={16} />Export Excel
                  </button>
                  {(isAdmin || hasPermission('lpa:manage') || hasPermission('lpa:upload_excel')) && (
                    <button
                      type="button"
                      disabled={busy || !selectedUnit}
                      onClick={() => { uploadSection.current = activeSection; fileInput.current?.click(); }}
                      className={`${button} shrink-0`}
                      title="Upload Excel workbook (Admin only)"
                    >
                      <Upload size={16} />Upload Excel
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm text-slate-600">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3 text-left">S.NO.</th>
                        <th className="px-4 py-3 text-left">Worksheet</th>
                        <th className="px-4 py-3 text-left">Date</th>
                        <th className="px-4 py-3 text-left">Unit</th>
                        <th className="px-4 py-3 text-left">Auditor Name</th>
                        <th className="px-4 py-3 text-left">Score</th>
                        <th className="px-4 py-3 text-left">Department</th>
                        <th className="px-4 py-3 text-left">Section</th>
                        <th className="px-4 py-3 text-left">Line</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paginatedSheetRows.map(({ record, current, index }, rowIndex) => {
                        const serialNo = (safeCurrentPage - 1) * itemsPerPage + rowIndex + 1;
                        const unitVal = record.unit || selectedUnit || 'Bawal';
                        const dateVal = formatLpaDate(current.auditDate || current.date || record.auditDate || record.date);
                        const scoresList = getWorksheetScoresList(current, record);
                        const deptVal = current.department || record.department || '-';
                        const secVal = current.sectionName || current.section || record.sectionName || record.section || '-';
                        const lineVal = current.line || record.line || '-';
                        const auditorVal = (current.auditors && current.auditors.length > 0 && current.auditors.some(Boolean))
                          ? current.auditors.filter(Boolean).join(', ')
                          : (current.auditor || (record.auditors && record.auditors.length > 0 && record.auditors.some(Boolean))
                            ? record.auditors.filter(Boolean).join(', ')
                            : record.auditor || record.createdBy || '-');

                        const levelsList = Array.isArray(record.levels) && record.levels.length > 0
                          ? record.levels
                          : (record.level ? [record.level] : ['L3']);

                        const shiftDisplay = Array.isArray(record.shifts) && record.shifts.length > 0
                          ? record.shifts.join(', ')
                          : (record.shift || current.shift || 'A');

                        return (
                          <tr key={`${record.id || 'template'}-${index}`} className="hover:bg-slate-50">
                            <td className="px-4 py-4 text-slate-500 font-medium">{serialNo}</td>
                            <td className="px-4 py-4 font-semibold">
                              <button
                                type="button"
                                onClick={() => openSheet(record, index)}
                                className="text-left font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition-colors block text-sm"
                                title={`Open ${current.name}`}
                              >
                                {current.name}
                              </button>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                {levelsList.map(lvl => (
                                  <span key={lvl} className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                    {lvl === 'L3' ? 'Level 3' : lvl === 'L2' ? 'Level 2' : lvl === 'L1' ? 'Level 1' : lvl}
                                  </span>
                                ))}
                                {shiftDisplay && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                    Shift {shiftDisplay}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-slate-700 whitespace-nowrap">{dateVal}</td>
                            <td className="px-4 py-4 text-slate-700">{unitVal}</td>
                            <td className="px-4 py-4 text-slate-700">
                              <div className="flex items-center gap-1.5 font-medium text-xs text-slate-800">
                                <User size={13} className="text-slate-400 shrink-0" />
                                <span className="truncate max-w-[170px]" title={auditorVal}>{auditorVal}</span>
                              </div>
                            </td>
                            <td className="px-4 py-4">
                              <div className="flex flex-col gap-0.5 text-xs">
                                {scoresList.map(s => (
                                  <div key={s.label} className="whitespace-nowrap leading-tight">
                                    <span className="text-slate-500 font-semibold">{s.label} - </span>
                                    <span className="font-bold text-slate-900">{s.percentage}</span>
                                  </div>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-slate-700">{deptVal}</td>
                            <td className="px-4 py-4 text-slate-700">{secVal}</td>
                            <td className="px-4 py-4 text-slate-700">{lineVal}</td>
                            <td className="px-4 py-4 text-right">
                              {record.id && canDeleteWorkbook(record) ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => deleteWorkbook(record)}
                                  className="inline-flex items-center justify-center p-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer transition-colors"
                                  title="Delete form"
                                >
                                  <Trash2 size={15} />
                                </button>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {visibleRecords.length === 0 && (
                    <p className="p-8 text-center text-sm text-slate-500">
                      No {activeSection === 'assembly' ? 'Assembly' : 'C&C'} forms for {selectedUnit}. Click "+ Create LPA" to create a check sheet.
                    </p>
                  )}
                  {totalSheetRows > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                      <span>
                        Showing{' '}
                        <span className="font-semibold text-slate-800">{(safeCurrentPage - 1) * itemsPerPage + 1}</span>
                        â€“
                        <span className="font-semibold text-slate-800">{Math.min(safeCurrentPage * itemsPerPage, totalSheetRows)}</span>
                        {' '}of{' '}
                        <span className="font-semibold text-slate-800">{totalSheetRows}</span>
                        {' '}sheets
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                          disabled={safeCurrentPage <= 1}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ChevronLeft size={14} />
                          Previous
                        </button>
                        <span className="px-2 font-semibold text-slate-700">
                          Page {safeCurrentPage} of {totalSheetPages}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCurrentPage(prev => Math.min(totalSheetPages, prev + 1))}
                          disabled={safeCurrentPage >= totalSheetPages}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Next
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
  );
}
