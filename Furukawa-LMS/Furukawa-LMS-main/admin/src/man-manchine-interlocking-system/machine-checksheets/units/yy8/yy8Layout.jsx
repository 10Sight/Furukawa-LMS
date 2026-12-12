import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileQuestion,
  Search,
  RefreshCw,
  Image as ImageIcon,
  X,
  BarChart3,
  Filter,
  ArrowUpAZ,
  ArrowDownZA,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import {
  fetchYy8FerruelRecords,
  fetchYy8FilterOptions,
  getYy8ImageUrl,
} from '../../../services/machineStatusService';
import Yy8VisualInspectionView from './Yy8VisualInspectionView';

const YY8_PROCESSES = [
  'Power strip',
  'Part Insertion',
  'PVC Sheath Removing Station',
  'Core and Braid wire Cut & Seperation',
  'Striping Core wire & Folding Braid wire',
  'Shield Ring Crimping',
  'Manual Crimping',
  'Ferruel Crimping',
  'Enlarge Terminal Check machine',
  'Joint Crimping',
  'Joint Taping',
  'Heat Shrinking',
  'Dummy Seal Insertion',
  'HV Station No.1',
  'Final Assembly Board',
  'Torque',
  'Dimension Inspection',
  'ECT Inspection',
  'With Stand Voltage tester',
  'Visual Inspection',
  '200% Voltage',
];

const FERRUEL_COLUMNS = [
  { label: 'DATE', filterKey: 'recordDate' },
  { label: 'Shift', filterKey: 'shift' },
  { label: 'TIME', filterKey: 'recordTime' },
  { label: 'Part Number', filterKey: 'partNumber' },
  { label: 'Lot No.', filterKey: 'lotNo' },
  { label: 'Circuit No.', filterKey: 'circuitNo' },
  { label: 'Wire Type', filterKey: 'wireType' },
  { label: 'Inner Ferruel', filterKey: 'innerFerruel' },
  { label: 'Outer Ferruel', filterKey: 'outerFerruel' },
  { label: 'Inner Ferruel Presence', filterKey: 'innerPresence' },
  { label: 'Outer Ferruel Presence', filterKey: 'outerPresence' },
  { label: 'Crimp Height Min.', filterKey: 'crimpHeightMin' },
  { label: 'Crimp Height Max.', filterKey: 'crimpHeightMax' },
  { label: 'Crimp Height Observed', filterKey: 'crimpHeightObserved' },
  { label: 'Pull Force Min.', filterKey: 'pullForceMin' },
  { label: 'Pull Force Max.', filterKey: 'pullForceMax' },
  { label: 'Pull Force Observe', filterKey: 'pullForceObserve' },
  { label: 'Crimping VIisual Check-1', filterKey: 'visualCheck1' },
  { label: 'Crimping VIisual Check-2', filterKey: 'visualCheck2' },
  { label: 'REMARK', filterKey: 'remark' },
  { label: 'image', filterKey: null },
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
  const [dailySummary, setDailySummary] = useState({ month: '', total: 0, ok: 0, ng: 0 });
  const [monthlyDailySeries, setMonthlyDailySeries] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Top + Excel-style Column Filters
  const defaultMonth = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const [monthFilter, setMonthFilter] = useState(defaultMonth);
  const [shiftFilter, setShiftFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [excelFilters, setExcelFilters] = useState({});
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState('DESC');

  // Active Excel Popover state
  const [openFilterCol, setOpenFilterCol] = useState(null); // { filterKey, label, top, left }
  const [filterOptions, setFilterOptions] = useState([]);
  const [filterOptionsLoading, setFilterOptionsLoading] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const [pendingSelected, setPendingSelected] = useState(new Set());
  const [selectAllMode, setSelectAllMode] = useState(true);
  const popoverRef = useRef(null);

  // Image modal
  const [previewRecord, setPreviewRecord] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!openFilterCol) return undefined;
    const onDocClick = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setOpenFilterCol(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openFilterCol]);

  useEffect(() => {
    if (!openFilterCol?.filterKey) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setFilterOptionsLoading(true);
      try {
        const res = await fetchYy8FilterOptions({
          column: openFilterCol.filterKey,
          q: filterSearch.trim(),
        });
        if (cancelled) return;
        const vals = Array.isArray(res?.values) ? res.values : [];
        setFilterOptions(vals);
        const activeArr = excelFilters[openFilterCol.filterKey];
        if (Array.isArray(activeArr) && activeArr.length > 0) {
          setSelectAllMode(false);
          setPendingSelected(new Set(activeArr));
        } else {
          setSelectAllMode(true);
          setPendingSelected(new Set(vals));
        }
      } catch {
        if (!cancelled) setFilterOptions([]);
      } finally {
        if (!cancelled) setFilterOptionsLoading(false);
      }
    }, filterSearch ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [openFilterCol?.filterKey, filterSearch, excelFilters]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('cms-sidebar-hide', { detail: true }));
    return () => {
      window.dispatchEvent(new CustomEvent('cms-sidebar-hide', { detail: false }));
    };
  }, []);

  const handleOpenExcelFilter = (col, e) => {
    e.stopPropagation();
    if (openFilterCol?.filterKey === col.filterKey) {
      setOpenFilterCol(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const popWidth = 250;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - popWidth - 12);
    const top = Math.min(rect.bottom + 6, window.innerHeight - 360);
    setFilterSearch('');
    setOpenFilterCol({ filterKey: col.filterKey, label: col.label, top, left });
  };

  const handleToggleOption = (val) => {
    setSelectAllMode(false);
    setPendingSelected((prev) => {
      const next = new Set(prev);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectAllMode || pendingSelected.size === filterOptions.length) {
      setSelectAllMode(false);
      setPendingSelected(new Set());
    } else {
      setSelectAllMode(true);
      setPendingSelected(new Set(filterOptions));
    }
  };

  const handleApplyExcelFilter = () => {
    if (!openFilterCol?.filterKey) return;
    const key = openFilterCol.filterKey;
    setExcelFilters((prev) => {
      const next = { ...prev };
      if (selectAllMode || pendingSelected.size === filterOptions.length) {
        delete next[key];
      } else if (pendingSelected.size === 0) {
        next[key] = ['__NONE__'];
      } else {
        next[key] = Array.from(pendingSelected);
      }
      return next;
    });
    setCurrentPage(1);
    setOpenFilterCol(null);
  };

  const handleClearColumnFilter = () => {
    if (!openFilterCol?.filterKey) return;
    const key = openFilterCol.filterKey;
    setExcelFilters((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (sortBy === key) {
      setSortBy('');
    }
    setCurrentPage(1);
    setOpenFilterCol(null);
  };

  const loadRecords = useCallback(
    async (silent = false) => {
      if (!isGujrat) return;
      if (!silent) setLoading(true);
      try {
        const data = await fetchYy8FerruelRecords({
          page: currentPage,
          limit: PAGE_SIZE,
          month: monthFilter,
          shift: shiftFilter,
          status: statusFilter,
          search: debouncedSearch,
          columnFilters: excelFilters,
          sortBy,
          sortDir,
        });
        setRecords(Array.isArray(data?.records) ? data.records : []);
        setTotalRecords(Number(data?.total || 0));
        setTodayCount(Number(data?.todayCount || 0));
        if (data?.dailySummary) {
          setDailySummary({
            month: data.dailySummary.month || '',
            total: Number(data.dailySummary.total || 0),
            ok: Number(data.dailySummary.ok || 0),
            ng: Number(data.dailySummary.ng || 0),
          });
        }
        if (Array.isArray(data?.monthlyDailySeries)) {
          setMonthlyDailySeries(data.monthlyDailySeries);
        }
        setTotalPages(Math.max(1, Number(data?.totalPages || 1)));
        setErrorMsg('');
      } catch (err) {
        setErrorMsg(err?.message || 'Failed to load YY8 Ferruel Crimping records');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isGujrat, currentPage, monthFilter, shiftFilter, statusFilter, debouncedSearch, excelFilters, sortBy, sortDir]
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

  const monthlyChartData = useMemo(() => {
    const formatDayMonthLabel = (dateStr, fallbackDay) => {
      if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        const [yr, mo, dy] = dateStr.split('-').map(Number);
        const mon = new Date(yr, mo - 1, 1).toLocaleString('en-US', { month: 'short' });
        return `${String(dy).padStart(2, '0')}-${mon}`;
      }
      return String(fallbackDay || '');
    };

    if (Array.isArray(monthlyDailySeries) && monthlyDailySeries.length > 0) {
      return monthlyDailySeries.map((item) => ({
        ...item,
        displayLabel: formatDayMonthLabel(item.date, item.label),
      }));
    }
    const [yr, mo] = (monthFilter && /^\d{4}-\d{2}$/.test(monthFilter) ? monthFilter : defaultMonth)
      .split('-')
      .map(Number);
    const days = new Date(yr, mo, 0).getDate();
    return Array.from({ length: days }, (_, idx) => {
      const d = String(idx + 1).padStart(2, '0');
      const dateStr = `${yr}-${String(mo).padStart(2, '0')}-${d}`;
      return {
        date: dateStr,
        label: d,
        displayLabel: formatDayMonthLabel(dateStr, d),
        total: 0,
        ok: 0,
        ng: 0,
      };
    });
  }, [monthlyDailySeries, monthFilter, defaultMonth]);

  const monthlyChartTitle = useMemo(() => {
    if (dailySummary.month) {
      const [yr, mo] = dailySummary.month.split('-').map(Number);
      if (yr && mo) {
        return new Date(yr, mo - 1, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' });
      }
      return dailySummary.month;
    }
    return new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' });
  }, [dailySummary.month]);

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
          <div className="bg-slate-100/80 border border-slate-200 rounded-2xl p-1.5 flex flex-wrap items-center gap-1.5">
            {YY8_PROCESSES.map((tabName) => {
              const isActive = activeProcess === tabName;
              return (
                <button
                  key={tabName}
                  type="button"
                  className={`py-2 px-3.5 rounded-xl text-xs cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-sm font-bold border border-slate-200/70'
                      : 'bg-transparent text-slate-600 font-medium hover:text-slate-900 hover:bg-white/50 border border-transparent'
                  }`}
                  onClick={() => setActiveProcess(tabName)}
                >
                  {tabName}
                </button>
              );
            })}
          </div>

          {activeProcess === 'Ferruel Crimping' ? (
            <>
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
                type="month"
                min="2026-12"
                value={monthFilter}
                onChange={(e) => {
                  setMonthFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-blue-500 outline-none font-semibold text-slate-700"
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

              {(monthFilter !== defaultMonth || shiftFilter || statusFilter || searchInput || Object.keys(excelFilters).length > 0 || sortBy) && (
                <button
                  type="button"
                  onClick={() => {
                    setMonthFilter(defaultMonth);
                    setShiftFilter('');
                    setStatusFilter('');
                    setSearchInput('');
                    setExcelFilters({});
                    setSortBy('');
                    setSortDir('DESC');
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg cursor-pointer hover:bg-rose-100"
                >
                  Clear All Filters
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium px-4 py-2.5 rounded-xl">
              {errorMsg}
            </div>
          )}

          {/* Monthly Day-wise Process Graph (Total in Blue, OK in Green, NG in Red) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <BarChart3 size={17} />
                </div>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 m-0">
                    Monthly Ferruel Crimping Summary {monthlyChartTitle ? `— ${monthlyChartTitle}` : ''}
                  </h4>
                  <p className="text-xs text-slate-500 m-0">
                    Day-wise Total Process vs. OK &amp; NG inspection counts for the month
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-blue-700">
                  <span className="w-3 h-3 rounded-sm bg-[#2563eb] inline-block" />
                  Total Process ({dailySummary.total.toLocaleString()})
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <span className="w-3 h-3 rounded-sm bg-[#10b981] inline-block" />
                  OK ({dailySummary.ok.toLocaleString()})
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-600">
                  <span className="w-3 h-3 rounded-sm bg-[#ef4444] inline-block" />
                  NG ({dailySummary.ng.toLocaleString()})
                </span>
              </div>
            </div>

            <div className="overflow-x-auto overflow-y-hidden min-w-0 border border-slate-200 rounded-xl p-3 bg-slate-50/40">
              <div
                className="h-72"
                style={{ minWidth: `${Math.max(1400, monthlyChartData.length * 175)}px` }}
              >
                <ResponsiveContainer width="100%" height={280} debounce={50}>
                  <BarChart
                    data={monthlyChartData}
                    barGap={4}
                    barCategoryGap="28%"
                    margin={{ top: 26, right: 20, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="displayLabel"
                      tick={{ fontSize: 13, fontWeight: 700, fill: "#1e293b" }}
                      axisLine={{ stroke: "#cbd5e1" }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#475569" }} />
                    <Tooltip
                      labelFormatter={(lbl) => `Date: ${lbl}`}
                    />
                    <Bar dataKey="total" name="Total Process" fill="#2563eb" barSize={38} maxBarSize={44} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                      <LabelList
                        dataKey="total"
                        position="top"
                        formatter={(v) => (v > 0 ? v : '')}
                        style={{ fontSize: 12, fontWeight: 800, fill: "#1d4ed8" }}
                      />
                    </Bar>
                    <Bar dataKey="ok" name="OK" fill="#10b981" barSize={38} maxBarSize={44} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                      <LabelList
                        dataKey="ok"
                        position="top"
                        formatter={(v) => (v > 0 ? v : '')}
                        style={{ fontSize: 12, fontWeight: 800, fill: "#047857" }}
                      />
                    </Bar>
                    <Bar dataKey="ng" name="NG" fill="#ef4444" barSize={38} maxBarSize={44} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                      <LabelList
                        dataKey="ng"
                        position="top"
                        formatter={(v) => (v > 0 ? v : '')}
                        style={{ fontSize: 12, fontWeight: 800, fill: "#dc2626" }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Ferruel Crimping Data Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    {FERRUEL_COLUMNS.map((col) => {
                      const isFiltered = col.filterKey && Array.isArray(excelFilters[col.filterKey]) && excelFilters[col.filterKey].length > 0;
                      const isSorted = col.filterKey && sortBy === col.filterKey;
                      const isOpen = col.filterKey && openFilterCol?.filterKey === col.filterKey;
                      return (
                        <th
                          key={col.label}
                          className="px-2 py-2.5 font-bold border-r border-slate-200 last:border-r-0 whitespace-normal leading-tight align-middle max-w-[115px]"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span>{col.label}</span>
                            {col.filterKey && (
                              <button
                                type="button"
                                onClick={(e) => handleOpenExcelFilter(col, e)}
                                title={`Filter ${col.label}`}
                                className={`inline-flex items-center justify-center w-5 h-5 rounded border shrink-0 cursor-pointer transition-colors ${
                                  isFiltered || isSorted || isOpen
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-white text-slate-500 border-slate-300 hover:bg-slate-100 hover:text-slate-800'
                                }`}
                              >
                                <Filter size={11} />
                              </button>
                            )}
                          </div>
                        </th>
                      );
                    })}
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
          ) : activeProcess === 'Dimension Inspection' ||
            activeProcess === 'ECT Inspection' ||
            activeProcess === 'With Stand Voltage tester' ||
            activeProcess === 'Visual Inspection' ? (
            <Yy8VisualInspectionView currentUnit={currentUnit} processName={activeProcess} />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl px-6 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight m-0">
                    {activeProcess} Process Overview
                  </h2>
                  <p className="text-xs text-slate-500 m-0">
                    Real-time status, health, and operational logs for {activeProcess} ({currentUnit} Plant)
                  </p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                    0 Active Machines
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                    Setup Pending
                  </span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl p-10 sm:p-16 shadow-sm flex flex-col items-center justify-center text-center min-h-[340px]">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-400 mb-4">
                  <FileQuestion size={26} />
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 mb-3">
                  {activeProcess} Process
                </span>
                <h3 className="text-xl font-extrabold text-slate-900 tracking-tight m-0 mb-2">
                  Checksheets are not added
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 m-0 max-w-md leading-relaxed">
                  The operational checksheets and machines for{' '}
                  <strong className="text-slate-700 font-semibold">{activeProcess}</strong> have not been
                  configured for the {currentUnit} Plant yet.
                </p>
              </div>
            </div>
          )}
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

      {/* Excel-style Column Filter Popover */}
      {openFilterCol && (
        <div
          ref={popoverRef}
          style={{ top: openFilterCol.top, left: openFilterCol.left }}
          className="fixed z-50 w-[250px] bg-white border border-slate-300 rounded-xl shadow-2xl p-2.5 flex flex-col gap-2 text-xs"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
            <span className="font-extrabold text-slate-800 truncate">{openFilterCol.label}</span>
            <button
              type="button"
              onClick={() => setOpenFilterCol(null)}
              className="p-0.5 rounded text-slate-400 hover:text-slate-700 bg-transparent border-none cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          {/* Sort A->Z / Z->A */}
          <div className="flex flex-col gap-1 pb-1.5 border-b border-slate-100">
            <button
              type="button"
              onClick={() => {
                setSortBy(openFilterCol.filterKey);
                setSortDir('ASC');
                setCurrentPage(1);
                setOpenFilterCol(null);
              }}
              className={`flex items-center gap-2 px-2 py-1 rounded text-left cursor-pointer border-none ${
                sortBy === openFilterCol.filterKey && sortDir === 'ASC'
                  ? 'bg-blue-50 text-blue-700 font-bold'
                  : 'bg-transparent text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowUpAZ size={14} />
              <span>Sort A to Z (Ascending)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSortBy(openFilterCol.filterKey);
                setSortDir('DESC');
                setCurrentPage(1);
                setOpenFilterCol(null);
              }}
              className={`flex items-center gap-2 px-2 py-1 rounded text-left cursor-pointer border-none ${
                sortBy === openFilterCol.filterKey && sortDir === 'DESC'
                  ? 'bg-blue-50 text-blue-700 font-bold'
                  : 'bg-transparent text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowDownZA size={14} />
              <span>Sort Z to A (Descending)</span>
            </button>
          </div>

          {/* Search box */}
          <div className="relative flex items-center">
            <Search size={12} className="absolute left-2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              placeholder="Search..."
              autoFocus
              className="w-full pl-6 pr-2 py-1 text-xs border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
            />
          </div>

          {/* Select All + Checkboxes */}
          <div className="border border-slate-200 rounded-lg max-h-44 overflow-y-auto p-1.5 flex flex-col gap-1 bg-slate-50/40">
            <label className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-slate-100 cursor-pointer font-bold text-slate-800 border-b border-slate-100 pb-1">
              <input
                type="checkbox"
                checked={
                  filterOptions.length > 0 &&
                  (selectAllMode || pendingSelected.size === filterOptions.length)
                }
                onChange={handleToggleSelectAll}
                className="accent-blue-600 cursor-pointer"
              />
              <span>(Select All)</span>
            </label>

            {filterOptionsLoading ? (
              <div className="py-4 text-center text-slate-400">Loading values...</div>
            ) : filterOptions.length === 0 ? (
              <div className="py-4 text-center text-slate-400">No matching values</div>
            ) : (
              filterOptions.map((val) => {
                const checked = selectAllMode || pendingSelected.has(val);
                return (
                  <label
                    key={val || '__BLANK__'}
                    className="flex items-center gap-2 px-1 py-0.5 rounded hover:bg-slate-100 cursor-pointer text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleOption(val)}
                      className="accent-blue-600 cursor-pointer shrink-0"
                    />
                    <span className="truncate">{val === '' ? '(Blanks)' : val}</span>
                  </label>
                );
              })
            )}
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleClearColumnFilter}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer"
            >
              Clear
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOpenFilterCol(null)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyExcelFilter}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border-none bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
              >
                <Check size={12} />
                <span>OK</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
