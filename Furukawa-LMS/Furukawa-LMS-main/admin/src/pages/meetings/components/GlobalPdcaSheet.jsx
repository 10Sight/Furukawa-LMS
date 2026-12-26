import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, FileSpreadsheet } from 'lucide-react';
import { PDCAProvider } from '@/pages/pdca/context/PDCAContext.jsx';
import {
  getPDCASheetStatusSummary,
  isActivePDCARow,
  resolvePDCASheetRows
} from '@/pages/pdca/data/pdcaConstants.js';

const PDCASheet = lazy(() => import('@/components/pdca/PDCASheet.jsx'));

const getTodayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const normalizeText = (val) => String(val ?? '').trim();

function FullScreenReadOnlyPdcaSheet({ record, currentUser, isAdmin, onBack }) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return createPortal(
    <div className="pdca-page-sheet-root fixed inset-0 z-50 h-dvh w-full bg-white text-slate-800 flex flex-col overflow-hidden p-1.5 sm:p-2 pb-0.5 sm:pb-1">
      <style>{`
        .pdca-page-sheet-root .pdca-sheet-scroll-container {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .pdca-page-sheet-root .pdca-sheet-scroll-container::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        .pdca-page-sheet-root .pdca-body-scroll-container,
        .pdca-page-sheet-root .pdca-sheet-sticky-x-scroll {
          scrollbar-width: auto;
          scrollbar-color: #334155 #cbd5e1;
        }
        .pdca-page-sheet-root .pdca-body-scroll-container::-webkit-scrollbar,
        .pdca-page-sheet-root .pdca-sheet-sticky-x-scroll::-webkit-scrollbar {
          width: 14px !important;
          height: 14px !important;
        }
        .pdca-page-sheet-root .pdca-body-scroll-container::-webkit-scrollbar-track,
        .pdca-page-sheet-root .pdca-sheet-sticky-x-scroll::-webkit-scrollbar-track {
          background: #cbd5e1 !important;
          border-radius: 6px;
        }
        .pdca-page-sheet-root .pdca-body-scroll-container::-webkit-scrollbar-thumb,
        .pdca-page-sheet-root .pdca-sheet-sticky-x-scroll::-webkit-scrollbar-thumb {
          background: #334155 !important;
          border-radius: 6px;
          border: 2px solid #cbd5e1;
        }
        .pdca-page-sheet-root .pdca-body-scroll-container::-webkit-scrollbar-thumb:hover,
        .pdca-page-sheet-root .pdca-sheet-sticky-x-scroll::-webkit-scrollbar-thumb:hover {
          background: #1e293b !important;
        }
        .pdca-page-sheet-root .pdca-body-scroll-container::-webkit-scrollbar-corner {
          background: #cbd5e1 !important;
        }
      `}</style>
      <PDCAProvider skipInitialFetch={true}>
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-sm font-medium text-slate-500">
              Loading PDCA Sheet...
            </div>
          }
        >
          <PDCASheet
            key="ALL-PDCA-GLOBAL"
            topic={record}
            readOnly={true}
            currentUser={currentUser}
            isAdmin={isAdmin}
            onBack={onBack}
          />
        </Suspense>
      </PDCAProvider>
    </div>,
    document.body
  );
}

/**
 * Global "All PDCA" Sheet for the MIS Portal "All PDCA" tab.
 * List View: Single "All PDCA" row aggregating all FME Portal PDCA sheets + LPA Graph.
 * Opened View: Full-screen View-Only PDCASheet with all FME Portal PDCA rows and PDCA Graph inside.
 */
export default function GlobalPdcaSheet({
  records = [],
  loading = false,
  currentUser = null,
  isAdmin = false,
  lpaGraphNode = null
}) {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const todayIso = useMemo(() => getTodayIso(), []);

  const { consolidatedRows, totalRowsCount, totalSheetsCount } = useMemo(() => {
    const rows = [];
    let rawTotal = 0;
    let sheetsCount = 0;

    for (const record of records) {
      if (!record || record.isDeleted) continue;

      const rawRows = resolvePDCASheetRows(record);
      const activeRows = rawRows.filter((r) => isActivePDCARow(r));
      if (activeRows.length === 0) continue;

      sheetsCount += 1;
      rawTotal += rawRows.length || activeRows.length;

      const recordId = String(record.id || record.recordId || sheetsCount);
      const recordDept = normalizeText(record.department);
      const recordUnit = normalizeText(record.plant || record.unit);

      activeRows.forEach((row, idx) => {
        const hasExplicitRowDept = Boolean(
          normalizeText(row.department) ||
          (Array.isArray(row.departments) && row.departments.length > 0)
        );

        rows.push({
          ...row,
          rowId: `${recordId}-${row.rowId || idx}`,
          department: normalizeText(row.department) || (!hasExplicitRowDept ? recordDept : ''),
          departments: Array.isArray(row.departments) && row.departments.length > 0
            ? row.departments
            : (recordDept ? [recordDept] : []),
          unit: normalizeText(row.unit) || recordUnit
        });
      });
    }

    return {
      consolidatedRows: rows,
      totalRowsCount: rawTotal,
      totalSheetsCount: sheetsCount
    };
  }, [records]);

  const globalAllPdcaTopic = useMemo(() => ({
    id: '',
    recordId: 'ALL-PDCA-GLOBAL',
    topic: 'All PDCA',
    source: 'lpa',
    scope: 'Company',
    plant: 'All Plants',
    department: 'All Departments',
    sheet: {
      headerInfo: {
        topicName: 'All PDCA (Global FME Portal)',
        preparedBy: 'FME Portal',
        attendees: '',
        auditNo: 'ALL-PDCA'
      },
      rows: consolidatedRows
    }
  }), [consolidatedRows]);

  const statusSummary = useMemo(
    () => getPDCASheetStatusSummary(consolidatedRows, todayIso),
    [consolidatedRows, todayIso]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm font-medium text-slate-500 shadow-xs">
        Loading Global PDCA sheet across FME Portal…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isSheetOpen && (
        <FullScreenReadOnlyPdcaSheet
          record={globalAllPdcaTopic}
          currentUser={currentUser}
          isAdmin={isAdmin}
          onBack={() => setIsSheetOpen(false)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-2 text-xs font-semibold text-amber-900">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-amber-700" />
          <span>All PDCA — Global FME Portal Sheet (View-Only Mode)</span>
          <span className="hidden sm:inline text-amber-700/80 font-normal">
            • Consolidated from {totalSheetsCount} {totalSheetsCount === 1 ? 'sheet' : 'sheets'}
          </span>
        </div>
      </div>

      {/* Single Global "All PDCA" Sheet Row */}
      <div className="overflow-x-auto rounded-2xl border border-[#ECEFF3] bg-white shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left w-16">S.NO.</th>
              <th className="px-4 py-3 text-left">WORKSHEET</th>
              <th className="px-4 py-3 text-left w-28">UNIT</th>
              <th className="px-4 py-3 text-left w-36">DEPARTMENT</th>
              <th className="px-4 py-3 text-left">OBSERVATIONS</th>
              <th className="px-4 py-3 text-left min-w-[230px]">STATUS</th>
              <th className="px-3 py-3 text-center w-28">ACTIONS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {consolidatedRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-sm text-slate-500">
                  <div className="flex flex-col items-center justify-center">
                    <FileSpreadsheet className="mb-2 h-8 w-8 text-slate-300" />
                    <p className="font-semibold text-slate-700">No PDCA observations found in FME Portal</p>
                  </div>
                </td>
              </tr>
            ) : (
              <tr className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-4 text-slate-500 font-medium">1</td>
                <td className="px-4 py-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => setIsSheetOpen(true)}
                    className="text-left font-semibold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition-colors"
                    title="Open All PDCA"
                  >
                    All PDCA
                  </button>
                </td>
                <td className="px-4 py-4 text-slate-700">All Units</td>
                <td className="px-4 py-4 text-slate-700">All Departments</td>
                <td className="px-4 py-4 text-slate-700">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    {consolidatedRows.length} active observation{consolidatedRows.length === 1 ? '' : 's'} ({totalRowsCount} total rows)
                  </span>
                </td>
                <td className="px-4 py-4 text-slate-700">
                  <div className="grid grid-cols-2 gap-1.5 min-w-[215px]">
                    <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                      <span>In-progress</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-900 font-bold text-[10px] leading-none">
                        {statusSummary.inProgress ?? 0}
                      </span>
                    </span>
                    <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                      <span>Done</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-900 font-bold text-[10px] leading-none">
                        {statusSummary.done ?? 0}
                      </span>
                    </span>
                    <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                      <span>Delay</span>
                      <span className="px-1.5 py-0.5 rounded bg-rose-100/80 text-rose-900 font-bold text-[10px] leading-none">
                        {statusSummary.delay ?? 0}
                      </span>
                    </span>
                    <span className="inline-flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                      <span>Not-Started</span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-100/80 text-blue-900 font-bold text-[10px] leading-none">
                        {statusSummary.notStarted ?? 0}
                      </span>
                    </span>
                  </div>
                </td>
                <td className="px-3 py-4 text-center">
                  <button
                    type="button"
                    onClick={() => setIsSheetOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 shadow-xs cursor-pointer transition-colors"
                    title="Open All PDCA"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Open</span>
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* LPA Performance Graph */}
      {lpaGraphNode}
    </div>
  );
}
