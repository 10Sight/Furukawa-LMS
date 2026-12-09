import React from 'react';
import { Check, ChevronDown, FileSpreadsheet } from 'lucide-react';

export default function AuditorListPage({
  auditorMainSection,
  setAuditorMainSection,
  auditorLiveMenuOpen,
  setAuditorLiveMenuOpen,
  auditorSubView,
  setAuditorSubView,
  auditorRevisionStatusTab,
  setAuditorRevisionStatusTab,
  auditorRevisions,
  oldAuditorLists,
  handleOpenSingleAuditorList,
  getSingleAuditorListDoc,
  selectedUnit,
  setActiveDoc,
}) {
  return (
        <div className="space-y-4">
          {/* Auditor List Page Structure: Auditor List Live (Live (Default) / Old Auditor Lists) & Revision Status (Approved / Pending / Rejected) */}
          <div className="bg-white rounded-2xl p-3 border border-[#ECEFF3] shadow-[0_2px_6px_rgba(0,0,0,0.02)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (auditorMainSection !== 'audit') {
                      setAuditorMainSection('audit');
                      setAuditorLiveMenuOpen(false);
                    } else {
                      setAuditorLiveMenuOpen((prev) => !prev);
                    }
                  }}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${auditorMainSection === 'audit'
                    ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>Auditor List Live</span>
                    {auditorMainSection === 'audit' && auditorSubView === 'live' && (
                      <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" /></span>
                    )}
                    {auditorMainSection === 'audit' && auditorSubView === 'old' && (
                      <span>â€” Old Auditor Lists</span>
                    )}
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>

                {auditorLiveMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        setAuditorMainSection('audit');
                        setAuditorSubView('live');
                        setAuditorLiveMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorMainSection === 'audit' && auditorSubView === 'live'
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span className="inline-flex items-center gap-1.5"><span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]" /></span><span>Live (Default)</span></span>
                      {auditorMainSection === 'audit' && auditorSubView === 'live' && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuditorMainSection('audit');
                        setAuditorSubView('old');
                        setAuditorLiveMenuOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between cursor-pointer ${auditorMainSection === 'audit' && auditorSubView === 'old'
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      <span>Old Auditor Lists</span>
                      {auditorMainSection === 'audit' && auditorSubView === 'old' && <Check className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setAuditorMainSection('revision');
                  setAuditorLiveMenuOpen(false);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer border ${auditorMainSection === 'revision'
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
              >
                <span>Revision Status</span>
              </button>
            </div>
          </div>

          {auditorMainSection === 'revision' && (
            <div className="bg-white rounded-2xl p-2 border border-[#ECEFF3] inline-flex flex-wrap items-center gap-1.5 shadow-[0_2px_6px_rgba(0,0,0,0.02)]">
              {[
                { id: 'approved', label: 'Approved', status: 'Approved' },
                { id: 'pending', label: 'Pending', status: 'Pending' },
                { id: 'rejected', label: 'Rejected', status: 'Rejected' },
              ].map((st) => {
                const count = auditorRevisions.filter(
                  (r) => (r.unit || 'Bawal') === selectedUnit && r.status === st.status
                ).length;
                const active = auditorRevisionStatusTab === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setAuditorRevisionStatusTab(st.id)}
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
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
          )}

          {/* View 1: Live (Default) */}
          {auditorMainSection === 'audit' && auditorSubView === 'live' && (() => {
            const liveAuditorDoc = getSingleAuditorListDoc();
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[780px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Auditor Directory</th>
                        <th className="py-3.5 px-4">Reference</th>
                        <th className="py-3.5 px-4">Revision Date</th>
                        <th className="py-3.5 px-4">Unit</th>
                        <th className="py-3.5 px-4 text-center">Type</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      <tr
                        onClick={handleOpenSingleAuditorList}
                        className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 text-center text-xs font-semibold text-slate-400">1</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                              <FileSpreadsheet className="h-4.5 w-4.5" />
                            </span>
                            <div className="min-w-0">
                              <span className="block font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                {liveAuditorDoc.title}
                              </span>
                              <span className="block text-xs text-slate-400 truncate max-w-md">
                                {liveAuditorDoc.description}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">{liveAuditorDoc.code || 'â€”'}</td>
                        <td className="py-3.5 px-4 text-xs text-slate-500">{liveAuditorDoc.revDate || 'Current'}</td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {liveAuditorDoc.unit || selectedUnit}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Standard
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* View 2: Old Auditor Lists */}
          {auditorMainSection === 'audit' && auditorSubView === 'old' && (() => {
            const unitOldLists = oldAuditorLists.filter((item) => (item.unit || 'Bawal') === selectedUnit);
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[720px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Document Title</th>
                        <th className="py-3.5 px-4">Code</th>
                        <th className="py-3.5 px-4">Approved By</th>
                        <th className="py-3.5 px-4">Archived Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      {unitOldLists.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400 text-sm">
                            No old auditor lists archived yet for {selectedUnit}.
                          </td>
                        </tr>
                      ) : (
                        unitOldLists.map((item, idx) => {
                          const openOldAuditorList = () => {
                            const snapDoc = {
                              ...getSingleAuditorListDoc(),
                              id: item.id,
                              title: item.title,
                              isOldProcedure: true,
                              dynamicRevisionsSnapshot: item.dynamicRevisionsSnapshot || [],
                            };
                            try {
                              localStorage.setItem(`process_audit_doc_v3_${snapDoc.id}`, JSON.stringify(item.valuesSnapshot || {}));
                              if (item.extraRowsSnapshot) {
                                localStorage.setItem(`process_audit_extra_auditors_${snapDoc.id}`, JSON.stringify(item.extraRowsSnapshot));
                              }
                            } catch { }
                            setActiveDoc(snapDoc);
                          };
                          return (
                            <tr
                              key={item.id}
                              onClick={openOldAuditorList}
                              className="group hover:bg-slate-50/70 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 text-center text-slate-500 font-medium">{idx + 1}</td>
                              <td className="py-3 px-4 font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                                {item.title}
                              </td>
                              <td className="py-3 px-4 text-slate-600">{item.code}</td>
                              <td className="py-3 px-4 text-slate-700 font-medium">{item.approvedBy || '-'}</td>
                              <td className="py-3 px-4 text-slate-500 text-xs">{item.archivedAt}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* View 3: Revision Status (Approved / Pending / Rejected) */}
          {auditorMainSection === 'revision' && (() => {
            const targetStatus =
              auditorRevisionStatusTab === 'approved'
                ? 'Approved'
                : auditorRevisionStatusTab === 'pending'
                  ? 'Pending'
                  : 'Rejected';
            const filteredRevs = auditorRevisions.filter(
              (r) => (r.unit || 'Bawal') === selectedUnit && r.status === targetStatus
            );
            return (
              <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
                        <th className="py-3.5 px-4 text-center w-14">S.No</th>
                        <th className="py-3.5 px-4">Document</th>
                        <th className="py-3.5 px-4">Submitted By</th>
                        <th className="py-3.5 px-4">Submitted At</th>
                        <th className="py-3.5 px-4">Assigned Approver</th>
                        <th className="py-3.5 px-4">
                          {targetStatus === 'Rejected' ? 'Rejection Reason' : 'Approved / Reviewed By'}
                        </th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F3F5] text-sm">
                      {filteredRevs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                            No {targetStatus.toLowerCase()} auditor list revisions found for {selectedUnit}.
                          </td>
                        </tr>
                      ) : (
                        filteredRevs.map((rev, idx) => {
                          const openRevisionSnapshot = () => {
                            const combinedDynRevs = [
                              ...(rev.dynamicRevisionsSnapshot || []),
                              ...(rev.status === 'Pending' && rev.pendingRevisionRecord ? [rev.pendingRevisionRecord] : []),
                            ];
                            const snapDoc = {
                              ...getSingleAuditorListDoc(),
                              id: rev.id,
                              title: rev.title,
                              isRevisionSnapshot: true,
                              revisionStatus: rev.status,
                              revisionRecord: rev,
                              dynamicRevisionsSnapshot: combinedDynRevs,
                            };
                            try {
                              localStorage.setItem(`process_audit_doc_v3_${snapDoc.id}`, JSON.stringify(rev.valuesSnapshot || {}));
                              if (rev.extraRowsSnapshot) {
                                localStorage.setItem(`process_audit_extra_auditors_${snapDoc.id}`, JSON.stringify(rev.extraRowsSnapshot));
                              }
                            } catch { }
                            setActiveDoc(snapDoc);
                          };
                          return (
                            <tr
                              key={rev.id}
                              onClick={openRevisionSnapshot}
                              className="group hover:bg-slate-50/70 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 text-center text-slate-500 font-medium">{idx + 1}</td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">{rev.title}</div>
                                <div className="text-xs text-slate-500">{rev.code}</div>
                              </td>
                              <td className="py-3 px-4 text-slate-700">{rev.submittedBy || '-'}</td>
                              <td className="py-3 px-4 text-slate-500 text-xs">{rev.submittedAt || '-'}</td>
                              <td className="py-3 px-4 text-slate-700">{rev.assignedApprover || '-'}</td>
                              <td className="py-3 px-4 text-slate-700">
                                {targetStatus === 'Rejected'
                                  ? rev.rejectionReason || '-'
                                  : rev.approvedByName || '-'}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${rev.status === 'Approved'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : rev.status === 'Pending'
                                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}
                                >
                                  {rev.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
  );
}
