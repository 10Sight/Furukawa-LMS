import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Radio, Image as ImageIcon, X } from 'lucide-react';
import {
  fetchYy8VisualInspection,
  fetchYy8VisualInspectionOptions,
  getYy8VisualImageUrl,
} from '../../../services/machineStatusService';

const ALL_COLUMNS = [
  { key: 'Date', label: 'Date' },
  { key: 'ITEMNAME', label: 'ITEMNAME' },
  { key: 'LNO', label: 'LNO' },
  { key: 'HarnessTag', label: 'HarnessTag' },
  { key: 'Bin_No', label: 'Bin_No' },
  { key: 'pkd_yn', label: 'pkd_yn' },
  { key: 'Routing', label: 'Routing' },
  { key: 'Torque', label: 'Torque' },
  { key: 'Dimension', label: 'Dimension' },
  { key: 'ECT', label: 'ECT' },
  { key: 'HVoltage', label: 'HVoltage' },
  { key: 'Visual', label: 'Visual' },
];

const PROCESS_CONFIG = {
  'Dimension Inspection': {
    title: 'Dimension Inspection — YY8 Line (Live MIS)',
    defaultStation: 'DIMENSION',
    endColumn: 'Dimension',
  },
  'ECT Inspection': {
    title: 'ECT Inspection — YY8 Line (Live MIS)',
    defaultStation: 'ECT',
    endColumn: 'ECT',
  },
  'With Stand Voltage tester': {
    title: 'With Stand Voltage Tester — YY8 Line (Live MIS)',
    defaultStation: 'HVOLTAGE',
    endColumn: 'HVoltage',
  },
  'Visual Inspection': {
    title: 'Visual Inspection — YY8 Line (Live MIS)',
    defaultStation: 'VISUAL',
    endColumn: 'Visual',
  },
};

const PAGE_SIZE = 50;
const LIVE_POLL_MS = 5000;

function getTodayYmd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateCell(val) {
  if (!val) return '';
  const s = String(val);
  if (s.includes('T')) {
    return s.replace('T', ' ').slice(0, 19);
  }
  return s.slice(0, 19);
}

export default function Yy8VisualInspectionView({
  currentUnit = 'Gujrat',
  processName = 'Visual Inspection',
}) {
  const today = useMemo(() => getTodayYmd(), []);
  const cfg = PROCESS_CONFIG[processName] || PROCESS_CONFIG['Visual Inspection'];

  const visibleColumns = useMemo(() => {
    const endIdx = ALL_COLUMNS.findIndex((c) => c.key === cfg.endColumn);
    return endIdx >= 0 ? ALL_COLUMNS.slice(0, endIdx + 1) : ALL_COLUMNS;
  }, [cfg.endColumn]);

  const [dateFrom, setDateFrom] = useState(today);
  const [dateTo, setDateTo] = useState(today);
  const station = cfg.defaultStation;
  const [lineNo, setLineNo] = useState('LK');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [lines, setLines] = useState(['LK']);

  const [records, setRecords] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [syncWarning, setSyncWarning] = useState('');
  const [isLive, setIsLive] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [sourceInfo, setSourceInfo] = useState(null);
  const [previewRecord, setPreviewRecord] = useState(null);
  const showImagesColumn = processName === 'Visual Inspection';

  useEffect(() => {
    setCurrentPage(1);
  }, [cfg.defaultStation]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    fetchYy8VisualInspectionOptions()
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res?.lines) && res.lines.length > 0) {
          const uniqueLines = Array.from(new Set(['LK', ...res.lines]));
          setLines(uniqueLines);
        }
        if (res?.source) setSourceInfo(res.source);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetchYy8VisualInspection({
          dateFrom,
          dateTo,
          station,
          lineNo,
          search: debouncedSearch,
          page: currentPage,
          limit: PAGE_SIZE,
        });
        setRecords(Array.isArray(res?.records) ? res.records : []);
        setTotalRecords(Number(res?.totalRecords || 0));
        setTotalPages(Number(res?.totalPages || 1));
        if (res?.source) setSourceInfo(res.source);
        setSyncWarning(res?.syncWarning || '');
        setLastSyncedAt(new Date().toLocaleTimeString());
        setErrorMsg('');
      } catch (err) {
        setErrorMsg(err?.message || 'Failed to fetch live MIS records');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [dateFrom, dateTo, station, lineNo, debouncedSearch, currentPage]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (!isLive) return undefined;
    const timer = setInterval(() => {
      loadData(true);
    }, LIVE_POLL_MS);
    return () => clearInterval(timer);
  }, [isLive, loadData]);

  const startIndex = (currentPage - 1) * PAGE_SIZE;

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top Banner + Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 m-0">
              {cfg.title}
            </h3>
            <p className="text-xs text-slate-500 m-0">
              Real-time production MIS data from SQL Server{' '}
              {sourceInfo ? `(${sourceInfo.host} / ${sourceInfo.database})` : '(192.168.90.12)'} •{' '}
              {currentUnit} Plant
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
              Records: {totalRecords.toLocaleString()}
            </span>

            {lastSyncedAt && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                Synced: {lastSyncedAt}
              </span>
            )}

            <button
              type="button"
              onClick={() => setIsLive((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border transition-all ${
                isLive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
              title="Toggle 5-second live auto-refresh"
            >
              <Radio size={13} className={isLive ? 'animate-pulse' : ''} />
              <span>{isLive ? 'Live (5s)' : 'Paused'}</span>
            </button>

            <button
              type="button"
              onClick={() => loadData(false)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* MIS Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500">From:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value || today);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500">To:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value || today);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500">Line No.:</span>
            <select
              value={lineNo}
              onChange={(e) => {
                setLineNo(e.target.value);
                setCurrentPage(1);
              }}
              className="px-3 py-1.5 text-xs font-bold border border-amber-300 rounded-xl bg-amber-50 text-slate-900 focus:bg-white focus:border-blue-500 outline-none cursor-pointer"
            >
              <option value="ALL">All Lines</option>
              {lines.map((ln) => (
                <option key={ln} value={ln}>
                  {ln}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center flex-1 min-w-[210px] max-w-xs">
            <Search size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Item / HarnessTag / Bin..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
            />
          </div>
        </div>
      </div>

      {syncWarning && !errorMsg && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-2 text-xs font-semibold">
          Remote MIS sync warning (showing cached local table data): {syncWarning}
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-2.5 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Data Grid Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-x-auto max-h-[620px]">
          <table className="w-full border-collapse text-xs text-left">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold text-[11px] whitespace-nowrap">
                <th className="py-2.5 px-3 border-r border-slate-200">#</th>
                {visibleColumns.map((col) => (
                  <th key={col.key} className="py-2.5 px-3 border-r border-slate-200 last:border-r-0">
                    {col.label}
                  </th>
                ))}
                {showImagesColumn && (
                  <th className="py-2.5 px-3 border-l border-slate-200">Images</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && records.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + 1 + (showImagesColumn ? 1 : 0)} className="py-12 text-center text-slate-400 font-semibold">
                    Loading live MIS records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + 1 + (showImagesColumn ? 1 : 0)} className="py-12 text-center text-slate-400 font-semibold">
                    No records found for Station &quot;{station}&quot; and Line &quot;{lineNo}&quot; in the selected date range.
                  </td>
                </tr>
              ) : (
                records.map((rec, idx) => (
                  <tr key={`${rec.HarnessTag || idx}-${idx}`} className="hover:bg-blue-50/30 transition-colors">
                    <td className="py-2 px-3 border-r border-slate-100 text-slate-400 font-mono text-[11px]">
                      {startIndex + idx + 1}
                    </td>
                    {visibleColumns.map((col) => {
                      const raw = rec[col.key];
                      const display = col.key === 'Date' ? formatDateCell(raw) : (raw ?? '');
                      return (
                        <td
                          key={col.key}
                          className={`py-2 px-3 border-r border-slate-100 last:border-r-0 whitespace-nowrap ${
                            col.key === 'ITEMNAME' || col.key === 'LNO'
                              ? 'font-bold text-slate-900'
                              : col.key === cfg.endColumn
                              ? 'font-semibold text-emerald-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {display || <span className="text-slate-300">—</span>}
                        </td>
                      );
                    })}
                    {showImagesColumn && (
                      <td className="py-2 px-3 border-l border-slate-100 whitespace-nowrap">
                        {Array.isArray(rec.visualImages) && rec.visualImages.length > 0 ? (() => {
                          const total = rec.visualImages.length;
                          const ngCount = rec.visualImages.filter(
                            (img) => String(img.totalStatus || '').toUpperCase() === 'NG'
                          ).length;
                          const okCount = total - ngCount;
                          const badgeStyle =
                            okCount === 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                              : ngCount > 0
                              ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100';
                          const label =
                            okCount === 0
                              ? `NG (${total})`
                              : ngCount > 0
                              ? `View (${total} · ${ngCount} NG)`
                              : `OK (${total})`;
                          return (
                            <button
                              type="button"
                              onClick={() => setPreviewRecord(rec)}
                              title={`View ${total} visual inspection image(s)`}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${badgeStyle}`}
                            >
                              <ImageIcon size={12} />
                              <span>{label}</span>
                            </button>
                          );
                        })() : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600 gap-2">
          <div>
            Showing{' '}
            <strong className="text-slate-900">
              {totalRecords === 0 ? 0 : startIndex + 1}
            </strong>{' '}
            to{' '}
            <strong className="text-slate-900">
              {Math.min(startIndex + records.length, totalRecords)}
            </strong>{' '}
            of <strong className="text-slate-900">{totalRecords.toLocaleString()}</strong> records
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <span className="px-2.5 py-1 font-bold text-slate-700">
              Page {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Visual Inspection Images Preview Modal */}
      {previewRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Visual Inspection Images — {previewRecord.HarnessTag}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Item: <strong className="text-slate-700">{previewRecord.ITEMNAME}</strong> · Line:{' '}
                  <strong className="text-slate-700">{previewRecord.LNO}</strong> · Visual:{' '}
                  <strong className="text-slate-700">{previewRecord.Visual || '—'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 cursor-pointer border-none bg-transparent"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              {(previewRecord.visualImages || []).map((img) => {
                const isNg = String(img.totalStatus || '').toUpperCase() === 'NG';
                return (
                  <div
                    key={img.id || img.imagePath}
                    className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 flex flex-col"
                  >
                    <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200 bg-white text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900">{img.programNo}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 font-mono">{img.captureTime}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          isNg
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {img.totalStatus}
                      </span>
                    </div>
                    <div className="p-2 flex items-center justify-center bg-slate-900/5 min-h-[220px]">
                      <img
                        src={getYy8VisualImageUrl(img.imagePath)}
                        alt={`${img.programNo} ${img.totalStatus}`}
                        className="max-h-[340px] w-auto object-contain rounded-lg"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
