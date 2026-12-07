import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileQuestion,
  Search,
  RefreshCw,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import {
  fetchYy8FerruelRecords,
  getYy8ImageUrl,
} from '../../../services/machineStatusService';

const YY8_PROCESSES = ['Ferruel Crimping'];

const FERRUEL_COLUMNS = [
  'DATE',
  'Shift',
  'TIME',
  'Part Number',
  'Lot No.',
  'Circuit No.',
  'Wire Type',
  'Inner Ferruel',
  'Outer Ferruel',
  'Inner Ferruel Presence',
  'Outer Ferruel Presence',
  'Crimp Height Min.',
  'Crimp Height Max.',
  'Crimp Height Observed',
  'Pull Force Min.',
  'Pull Force Max.',
  'Pull Force Observe',
  'Crimping VIisual Check-1',
  'Crimping VIisual Check-2',
  'REMARK',
  'image',
];

const PAGE_SIZE = 20;

function getShiftFromTime(timeStr) {
  if (!timeStr) return '—';
  const [hh, mm] = String(timeStr).split(':').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return '—';
  const mins = hh * 60 + mm;
  if (mins >= 360 && mins < 870) return 'A';
  if (mins >= 870 && mins < 1380) return 'B';
  return 'C';
}

function formatMetricNumber(val) {
  if (val === null || val === undefined || val === '') return '—';
  const str = String(val).trim();
  const num = Number(str);
  if (!Number.isFinite(num)) return str;
  if (Number.isInteger(num)) return String(num);
  let formatted = num.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  if (formatted.includes('.') && formatted.split('.')[1].length === 1) {
    formatted += '0';
  }
  return formatted;
}

function renderStatusCell(val) {
  if (!val) return <span className="text-slate-300">—</span>;
  if (val === 'OK') {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        OK
      </span>
    );
  }
  if (val === 'NG') {
    return (
      <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
        NG
      </span>
    );
  }
  return val;
}

export default function Yy8Layout({ selectedUnitLocation = 'Gujrat' }) {
  const { unit } = useParams();
  const navigate = useNavigate();
  const currentUnit = unit || selectedUnitLocation;
  const isGujrat = currentUnit.toLowerCase() === 'gujrat';

  const [activeProcess, setActiveProcess] = useState('Ferruel Crimping');
  const [records, setRecords] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Top + Column Header Filters
  const [dateFilter, setDateFilter] = useState('');
  const [shiftFilter, setShiftFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [colFilters, setColFilters] = useState({
    partNumber: '',
    lotNo: '',
    circuitNo: '',
    wireType: '',
    innerPresence: '',
    outerPresence: '',
    visualCheck1: '',
    visualCheck2: '',
    remark: '',
  });
  const [debouncedColFilters, setDebouncedColFilters] = useState(colFilters);

  // Image modal
  const [previewRecord, setPreviewRecord] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setDebouncedColFilters(colFilters);
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, colFilters]);

  const loadRecords = useCallback(
    async (silent = false) => {
      if (!isGujrat) return;
      if (!silent) setLoading(true);
      try {
        const data = await fetchYy8FerruelRecords({
          page: currentPage,
          limit: PAGE_SIZE,
          date: dateFilter,
          shift: shiftFilter,
          status: statusFilter,
          search: debouncedSearch,
          ...debouncedColFilters,
        });
        setRecords(Array.isArray(data?.records) ? data.records : []);
        setTotalRecords(Number(data?.total || 0));
        setTodayCount(Number(data?.todayCount || 0));
        setTotalPages(Math.max(1, Number(data?.totalPages || 1)));
        setErrorMsg('');
      } catch (err) {
        setErrorMsg(err?.message || 'Failed to load YY8 Ferruel Crimping records');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isGujrat, currentPage, dateFilter, shiftFilter, statusFilter, debouncedSearch, debouncedColFilters]
  );

  useEffect(() => {
    loadRecords(false);
  }, [loadRecords]);

  // Auto-refresh every 8 seconds so newly appended CSV rows appear automatically
  useEffect(() => {
    if (!isGujrat) return undefined;
    const timer = setInterval(() => loadRecords(true), 8000);
    return () => clearInterval(timer);
  }, [isGujrat, loadRecords]);

  const startIndex = (currentPage - 1) * PAGE_SIZE;

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Top Breadcrumb & Back Bar */}
      <div className="flex flex-wrap items-center justify-between bg-white p-3 px-4 rounded-2xl border border-slate-200 shadow-sm gap-3">
        <button
          type="button"
          className="inline-flex items-center gap-2 py-2 px-4 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer hover:bg-blue-100 transition-all shadow-sm"
          onClick={() => navigate(`/cms/man-machine-interlink/${currentUnit}`)}
          title="Back to Operational Units"
        >
          <ArrowLeft size={16} />
          <span>Back to Sections</span>
        </button>

        <div className="flex items-center gap-2 bg-slate-100 py-1.5 px-3.5 rounded-full text-xs font-medium flex-wrap">
          <button
            type="button"
            className="text-slate-500 font-semibold hover:text-blue-600 bg-transparent border-none p-0 cursor-pointer"
            onClick={() => navigate('/cms/man-machine-interlink')}
            title="Change Unit"
          >
            {currentUnit} Unit
          </button>
          <span className="text-slate-400">/</span>
          <span className="text-amber-700 font-bold">YY8 Line</span>
          {isGujrat && (
            <>
              <span className="text-slate-400">/</span>
              <span className="text-slate-900 font-bold">{activeProcess}</span>
            </>
          )}
        </div>
      </div>

      {!isGujrat ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-8 sm:p-14 shadow-sm flex flex-col items-center justify-center text-center min-h-[350px]">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 text-slate-400 flex items-center justify-center mb-4">
            <FileQuestion size={32} />
          </div>
          <h3 className="text-xl font-black text-slate-800 tracking-tight m-0 mb-2">
            YY8 Line is configured for Gujrat Unit only
          </h3>
          <p className="text-sm text-slate-500 m-0 max-w-md leading-relaxed">
            No Ferruel Crimping processes are configured for the {currentUnit} Plant.
          </p>
        </div>
      ) : (
        <>
          {/* Process Filter Pill Tabs */}
          <div className="inline-flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-full max-w-full overflow-x-auto whitespace-nowrap w-max">
            {YY8_PROCESSES.map((tabName) => {
              const isActive = activeProcess === tabName;
              return (
                <button
                  key={tabName}
                  type="button"
                  className={`border-none py-2 px-4 rounded-full text-xs font-semibold cursor-pointer inline-flex items-center gap-2 whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-sm font-bold'
                      : 'bg-transparent text-slate-500 hover:text-slate-900'
                  }`}
                  onClick={() => setActiveProcess(tabName)}
                >
                  {tabName}
                </button>
              );
            })}
          </div>

          {/* Top Banner + Filters */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 m-0">
                  Ferruel Crimping — YY8 Line
                </h3>
                <p className="text-xs text-slate-500 m-0">
                  Live CSV log records &amp; OK/NG visual inspection images from Dec 2026 onwards ({currentUnit} Plant)
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 py-1 px-3 rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                  Today: {todayCount.toLocaleString()} Records
                </span>
                <span className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 py-1 px-3 rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  Total: {totalRecords.toLocaleString()} Records
                </span>
                <button
                  type="button"
                  onClick={() => loadRecords(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 cursor-pointer hover:bg-blue-100"
                >
                  <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
              <div className="relative flex items-center">
                <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search Part No / Lot / Circuit..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-blue-500 outline-none w-56"
                />
              </div>

              <input
                type="date"
                min="2026-12-01"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
              />

              <select
                value={shiftFilter}
                onChange={(e) => {
                  setShiftFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-blue-500 outline-none font-semibold text-slate-700"
              >
                <option value="">All Shifts</option>
                <option value="A">Shift A (06:00 - 14:30)</option>
                <option value="B">Shift B (14:30 - 23:00)</option>
                <option value="C">Shift C (23:00 - 06:00)</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-blue-500 outline-none font-semibold text-slate-700"
              >
                <option value="">All Results</option>
                <option value="OK">OK Only</option>
                <option value="NG">NG Only</option>
              </select>

              {(dateFilter || shiftFilter || statusFilter || searchInput || Object.values(colFilters).some(Boolean)) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFilter('');
                    setShiftFilter('');
                    setStatusFilter('');
                    setSearchInput('');
                    setColFilters({
                      partNumber: '',
                      lotNo: '',
                      circuitNo: '',
                      wireType: '',
                      innerPresence: '',
                      outerPresence: '',
                      visualCheck1: '',
                      visualCheck2: '',
                      remark: '',
                    });
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg cursor-pointer hover:bg-rose-100"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium px-4 py-2.5 rounded-xl">
              {errorMsg}
            </div>
          )}

          {/* Ferruel Crimping Data Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    {FERRUEL_COLUMNS.map((col) => (
                      <th
                        key={col}
                        className="px-2 py-2 font-bold border-r border-slate-200 last:border-r-0 whitespace-normal leading-tight align-bottom max-w-[92px]"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                  <tr className="bg-slate-100/70 border-b border-slate-200">
                    <th className="p-1 border-r border-slate-200">
                      <input
                        type="date"
                        min="2026-12-01"
                        value={dateFilter}
                        onChange={(e) => {
                          setDateFilter(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="w-[105px] px-1 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none"
                      />
                    </th>
                    <th className="p-1 border-r border-slate-200">
                      <select
                        value={shiftFilter}
                        onChange={(e) => {
                          setShiftFilter(e.target.value);
                          setCurrentPage(1);
                        }}
                        className="w-12 px-1 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none"
                      >
                        <option value="">All</option>
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="C">C</option>
                      </select>
                    </th>
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={colFilters.partNumber}
                        onChange={(e) => setColFilters((p) => ({ ...p, partNumber: e.target.value }))}
                        placeholder="Filter..."
                        className="w-24 px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none font-normal"
                      />
                    </th>
                    <th className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={colFilters.lotNo}
                        onChange={(e) => setColFilters((p) => ({ ...p, lotNo: e.target.value }))}
                        placeholder="Filter..."
                        className="w-16 px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none font-normal"
                      />
                    </th>
                    <th className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={colFilters.circuitNo}
                        onChange={(e) => setColFilters((p) => ({ ...p, circuitNo: e.target.value }))}
                        placeholder="Filter..."
                        className="w-16 px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none font-normal"
                      />
                    </th>
                    <th className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={colFilters.wireType}
                        onChange={(e) => setColFilters((p) => ({ ...p, wireType: e.target.value }))}
                        placeholder="Filter..."
                        className="w-14 px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none font-normal"
                      />
                    </th>
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200">
                      <select
                        value={colFilters.innerPresence}
                        onChange={(e) => setColFilters((p) => ({ ...p, innerPresence: e.target.value }))}
                        className="w-14 px-1 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none"
                      >
                        <option value="">All</option>
                        <option value="OK">OK</option>
                        <option value="NG">NG</option>
                      </select>
                    </th>
                    <th className="p-1 border-r border-slate-200">
                      <select
                        value={colFilters.outerPresence}
                        onChange={(e) => setColFilters((p) => ({ ...p, outerPresence: e.target.value }))}
                        className="w-14 px-1 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none"
                      >
                        <option value="">All</option>
                        <option value="OK">OK</option>
                        <option value="NG">NG</option>
                      </select>
                    </th>
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200" />
                    <th className="p-1 border-r border-slate-200">
                      <select
                        value={colFilters.visualCheck1}
                        onChange={(e) => setColFilters((p) => ({ ...p, visualCheck1: e.target.value }))}
                        className="w-14 px-1 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none"
                      >
                        <option value="">All</option>
                        <option value="OK">OK</option>
                        <option value="NG">NG</option>
                      </select>
                    </th>
                    <th className="p-1 border-r border-slate-200">
                      <select
                        value={colFilters.visualCheck2}
                        onChange={(e) => setColFilters((p) => ({ ...p, visualCheck2: e.target.value }))}
                        className="w-14 px-1 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none"
                      >
                        <option value="">All</option>
                        <option value="OK">OK</option>
                        <option value="NG">NG</option>
                      </select>
                    </th>
                    <th className="p-1 border-r border-slate-200">
                      <input
                        type="text"
                        value={colFilters.remark}
                        onChange={(e) => setColFilters((p) => ({ ...p, remark: e.target.value }))}
                        placeholder="Filter..."
                        className="w-16 px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white outline-none font-normal"
                      />
                    </th>
                    <th className="p-1" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-800 whitespace-nowrap">
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={FERRUEL_COLUMNS.length} className="px-4 py-10 text-center text-slate-400">
                        {loading ? 'Loading records...' : 'No Ferruel Crimping records found from Dec 2026 onwards.'}
                      </td>
                    </tr>
                  ) : (
                    records.map((row, idx) => {
                      const hasCheck1Img = Boolean(row.check1ImagePath);
                      const hasCheck2Img = Boolean(row.check2ImagePath);
                      return (
                        <tr key={row.id || `${row.recordDate}-${row.recordTime}-${idx}`} className="hover:bg-slate-50/80">
                          <td className="px-2 py-2 border-r border-slate-100">{row.displayDate || row.recordDate}</td>
                          <td className="px-2 py-2 border-r border-slate-100 text-center font-bold text-blue-700">
                            {row.shift || getShiftFromTime(row.recordTime)}
                          </td>
                          <td className="px-2 py-2 border-r border-slate-100 font-mono">{row.recordTime}</td>
                          <td className="px-2 py-2 border-r border-slate-100 font-semibold">{row.partNumber}</td>
                          <td className="px-2 py-2 border-r border-slate-100">{row.lotNo}</td>
                          <td className="px-2 py-2 border-r border-slate-100 text-right">{row.circuitNo}</td>
                          <td className="px-2 py-2 border-r border-slate-100">{row.wireType}</td>
                          <td className="px-2 py-2 border-r border-slate-100 font-mono">{row.innerFerruel}</td>
                          <td className="px-2 py-2 border-r border-slate-100 font-mono">{row.outerFerruel}</td>
                          <td className="px-2 py-2 border-r border-slate-100 text-center">
                            {renderStatusCell(row.innerPresence)}
                          </td>
                          <td className="px-2 py-2 border-r border-slate-100 text-center">
                            {renderStatusCell(row.outerPresence)}
                          </td>
                          <td className="px-2 py-2 border-r border-slate-100 text-right">{formatMetricNumber(row.crimpHeightMin)}</td>
                          <td className="px-2 py-2 border-r border-slate-100 text-right">{formatMetricNumber(row.crimpHeightMax)}</td>
                          <td className="px-2 py-2 border-r border-slate-100 text-right font-semibold">
                            {formatMetricNumber(row.crimpHeightObserved)}
                          </td>
                          <td className="px-2 py-2 border-r border-slate-100 text-right">{formatMetricNumber(row.pullForceMin)}</td>
                          <td className="px-2 py-2 border-r border-slate-100 text-right">{formatMetricNumber(row.pullForceMax)}</td>
                          <td className="px-2 py-2 border-r border-slate-100 text-right font-semibold">
                            {formatMetricNumber(row.pullForceObserve)}
                          </td>
                          <td className="px-2 py-2 border-r border-slate-100 text-center">
                            {renderStatusCell(row.visualCheck1)}
                          </td>
                          <td className="px-2 py-2 border-r border-slate-100 text-center">
                            {renderStatusCell(row.visualCheck2)}
                          </td>
                          <td className="px-2 py-2 border-r border-slate-100">{row.remark || '—'}</td>
                          <td className="px-2 py-2">
                            {hasCheck1Img || hasCheck2Img ? (
                              <button
                                type="button"
                                onClick={() => setPreviewRecord(row)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 cursor-pointer hover:bg-blue-100"
                              >
                                <ImageIcon size={12} />
                                <span>
                                  View ({[hasCheck1Img && `C1:${row.visualCheck1 || 'IMG'}`, hasCheck2Img && `C2:${row.visualCheck2 || 'IMG'}`].filter(Boolean).join(', ')})
                                </span>
                              </button>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar (default 20 records per page) */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
              <span>
                {totalRecords > 0 ? (
                  <>
                    Showing <strong>{startIndex + 1}</strong>–
                    <strong>{Math.min(startIndex + PAGE_SIZE, totalRecords)}</strong> of{' '}
                    <strong>{totalRecords.toLocaleString()}</strong> records
                  </>
                ) : (
                  'Showing 0 records'
                )}
              </span>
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
        </>
      )}

      {/* OK/NG Image Preview Modal */}
      {previewRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full p-5 shadow-2xl border border-slate-200 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900 m-0">
                  Ferruel Inspection Images — {previewRecord.displayDate || previewRecord.recordDate} {previewRecord.recordTime} (Shift {previewRecord.shift || getShiftFromTime(previewRecord.recordTime)})
                </h4>
                <p className="text-xs text-slate-500 m-0">
                  Part: {previewRecord.partNumber} | Lot: {previewRecord.lotNo} | Circuit: {previewRecord.circuitNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 cursor-pointer hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Visual Check-1 (Cam 000)</span>
                  {renderStatusCell(previewRecord.visualCheck1)}
                </div>
                {previewRecord.check1ImagePath ? (
                  <img
                    src={getYy8ImageUrl(previewRecord.check1ImagePath)}
                    alt="Check 1"
                    className="w-full rounded-lg border border-slate-200 object-contain max-h-[360px] bg-black"
                  />
                ) : (
                  <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                    No Check-1 image matched
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Visual Check-2 (Cam 001)</span>
                  {renderStatusCell(previewRecord.visualCheck2)}
                </div>
                {previewRecord.check2ImagePath ? (
                  <img
                    src={getYy8ImageUrl(previewRecord.check2ImagePath)}
                    alt="Check 2"
                    className="w-full rounded-lg border border-slate-200 object-contain max-h-[360px] bg-black"
                  />
                ) : (
                  <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                    No Check-2 image matched
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
