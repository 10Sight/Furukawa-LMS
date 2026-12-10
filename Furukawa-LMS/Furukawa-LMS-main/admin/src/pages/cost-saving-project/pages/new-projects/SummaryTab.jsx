import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Calendar, Filter, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from "recharts";
import { fetchSummaryData, saveSummaryRemark } from "../../../../services/api/costSavingApi.js";

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function AutoGrowTextarea({ value, onChange, onBlur, placeholder, className }) {
  const ref = useRef(null);

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    resize();
  }, [value, resize]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => {
        onChange?.(e);
        resize();
      }}
      onBlur={onBlur}
      placeholder={placeholder}
      className={className}
    />
  );
}

export default function SummaryTab({ selectedUnit }) {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(String(now.getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [showInvestmentCols, setShowInvestmentCols] = useState(false);

  const [summaryData, setSummaryData] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchSummaryData({
        unit: selectedUnit,
        year: selectedYear,
        month: selectedMonth,
      });
      setSummaryData(data);
      setRows(data?.rows || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load summary data");
    } finally {
      setLoading(false);
    }
  }, [selectedUnit, selectedYear, selectedMonth]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const availableYears = useMemo(() => {
    const yrs = summaryData?.availableYears;
    if (Array.isArray(yrs) && yrs.length > 0) return yrs;
    return [selectedYear];
  }, [summaryData?.availableYears, selectedYear]);

  const yrSuffix = selectedYear.slice(-2);
  const monthLabel = `${MONTH_NAMES[selectedMonth]}'${yrSuffix}`;

  const handleFieldChange = (deptName, field, val) => {
    setRows((prev) =>
      prev.map((r) => (r.department === deptName ? { ...r, [field]: val } : r))
    );
  };

  const handleSaveRemark = async (row, field, val) => {
    try {
      await saveSummaryRemark({
        unit: selectedUnit,
        year: selectedYear,
        monthIndex: selectedMonth,
        departmentName: row.department,
        [field]: val,
      });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save remark");
    }
  };

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        investmentPlan: acc.investmentPlan + (Number(r.investmentPlan) || 0),
        investmentActual: acc.investmentActual + (Number(r.investmentActual) || 0),
        planMonth: acc.planMonth + (Number(r.planCumulative) || 0),
        actualMonth: acc.actualMonth + (Number(r.actualCumulative) || 0),
        gap: acc.gap + (Number(r.gap) || 0),
      }),
      { investmentPlan: 0, investmentActual: 0, planMonth: 0, actualMonth: 0, gap: 0 }
    );
  }, [rows]);

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        department: r.department,
        Plan: Number((Number(r.planCumulative) || 0).toFixed(3)),
        Actual: Number((Number(r.actualCumulative) || 0).toFixed(3)),
      })),
    [rows]
  );

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-6">
      {/* Header + Yearly & Monthly Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <BarChart3 size={20} />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-slate-900 m-0">
              Cost Saving Summary — {selectedUnit} Unit ({monthLabel})
            </h3>
            <p className="text-sm text-slate-500 m-0">
              Department-wise Plan vs. Actual cost savings, gaps, causes, and recovery plans.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
            <Calendar size={16} className="text-blue-600" />
            <span className="text-sm font-bold text-slate-500">Year:</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-transparent text-sm font-bold text-slate-800 outline-none cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
            <Filter size={16} className="text-emerald-600" />
            <span className="text-sm font-bold text-slate-500">Month:</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-transparent text-sm font-bold text-slate-800 outline-none cursor-pointer"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}-{yrSuffix}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Department-wise Plan vs Actual Graph */}
      <div className="border border-slate-200 rounded-xl p-5 bg-slate-50/50">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h4 className="text-base font-extrabold text-slate-700 uppercase tracking-wider m-0">
            Department-wise Plan vs. Actual — {monthLabel} (MINR)
          </h4>
          <div className="flex flex-wrap items-center gap-4 text-base font-bold">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="w-3 h-3 rounded-sm bg-[#60a5fa] inline-block" />
              Plan
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <span className="w-3 h-3 rounded-sm bg-[#10b981] inline-block" />
              Actual (&ge; Plan)
            </span>
            <span className="inline-flex items-center gap-1.5 text-red-600">
              <span className="w-3 h-3 rounded-sm bg-[#ef4444] inline-block" />
              Actual (&lt; Plan)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto overflow-y-hidden min-w-0">
          {chartData.length === 0 ? (
            <div className="h-80 flex items-center justify-center text-sm font-semibold text-slate-400">
              {loading ? "Loading chart..." : `No department projects found for ${selectedUnit} Unit in ${selectedYear}.`}
            </div>
          ) : (
            <div
              className="h-80"
              style={{ minWidth: chartData.length > 8 ? `${chartData.length * 165}px` : "100%" }}
            >
              <ResponsiveContainer width="100%" height={320} debounce={50}>
                <BarChart
                  data={chartData}
                  barGap={10}
                  barCategoryGap="26%"
                  margin={{ top: 28, right: 20, left: 0, bottom: 12 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="department"
                    tick={{ fontSize: 14, fontWeight: 700, fill: "#1e293b" }}
                    interval={0}
                    angle={0}
                    textAnchor="middle"
                  />
                  <YAxis tick={{ fontSize: 13, fill: "#475569" }} unit=" M" />
                  <Tooltip />
                  <Bar dataKey="Plan" fill="#60a5fa" maxBarSize={42} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    <LabelList
                      dataKey="Plan"
                      position="top"
                      formatter={(v) => (v > 0 ? v.toFixed(2) : "")}
                      style={{ fontSize: 14, fontWeight: 800, fill: "#2563eb" }}
                    />
                  </Bar>
                  <Bar dataKey="Actual" maxBarSize={42} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    {chartData.map((entry, idx) => (
                      <Cell
                        key={`cell-${idx}`}
                        fill={entry.Actual >= entry.Plan ? "#10b981" : "#ef4444"}
                      />
                    ))}
                    <LabelList
                      dataKey="Actual"
                      position="top"
                      formatter={(v) => (v > 0 ? v.toFixed(2) : "")}
                      style={{ fontSize: 14, fontWeight: 800, fill: "#0f172a" }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Summary Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-slate-800 text-base sm:text-lg min-w-[1100px]">
          <thead>
            <tr className="bg-slate-50">
              <th
                rowSpan={2}
                className="border border-slate-800 px-3 py-2 text-left font-bold text-slate-900 min-w-[165px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span>Departments</span>
                  {!showInvestmentCols && (
                    <button
                      type="button"
                      onClick={() => setShowInvestmentCols(true)}
                      title="Show Investment MINR columns"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold cursor-pointer"
                    >
                      <Eye size={12} />
                      <span>Inv</span>
                    </button>
                  )}
                </div>
              </th>
              {showInvestmentCols && (
                <th
                  colSpan={2}
                  className="border border-slate-800 px-2.5 py-2 text-center font-bold text-slate-900 bg-amber-50/70"
                >
                  <div className="inline-flex items-center gap-2">
                    <span>Investment MINR</span>
                    <button
                      type="button"
                      onClick={() => setShowInvestmentCols(false)}
                      title="Hide Investment MINR columns"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                    >
                      <EyeOff size={11} />
                      <span>Hide</span>
                    </button>
                  </div>
                </th>
              )}
              <th
                colSpan={2}
                className="border border-slate-800 px-2.5 py-2 text-center font-bold text-slate-900 bg-blue-50/60"
              >
                Cumulative
              </th>
              <th
                rowSpan={2}
                className="border border-slate-800 px-2.5 py-2.5 text-center font-bold text-slate-900 min-w-[80px]"
              >
                Gap
              </th>
              <th
                rowSpan={2}
                className="border border-slate-800 px-3 py-2.5 text-center font-bold text-slate-900 min-w-[250px]"
              >
                Reason
              </th>
              <th
                rowSpan={2}
                className="border border-slate-800 px-3 py-2.5 text-center font-bold text-slate-900 min-w-[200px]"
              >
                Cause
              </th>
              <th
                rowSpan={2}
                className="border border-slate-800 px-3 py-2.5 text-center font-bold text-slate-900 min-w-[220px]"
              >
                Recovery Plan
              </th>
            </tr>
            <tr className="bg-slate-50">
              {showInvestmentCols && (
                <>
                  <th className="border border-slate-800 px-2.5 py-1.5 text-center font-bold text-blue-700 min-w-[85px]">
                    Plan
                  </th>
                  <th className="border border-slate-800 px-2.5 py-1.5 text-center font-bold text-emerald-700 min-w-[85px]">
                    Actual
                  </th>
                </>
              )}
              <th className="border border-slate-800 px-2.5 py-1.5 text-center font-bold text-blue-700 min-w-[100px]">
                Plan {monthLabel}
              </th>
              <th className="border border-slate-800 px-2.5 py-1.5 text-center font-bold text-emerald-700 min-w-[105px]">
                Actual {monthLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={showInvestmentCols ? 9 : 7} className="border border-slate-800 px-4 py-10 text-center text-slate-500">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <Loader2 size={16} className="animate-spin" />
                    Loading Summary Data...
                  </span>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={showInvestmentCols ? 9 : 7} className="border border-slate-800 px-4 py-10 text-center text-slate-500 font-semibold">
                  No department projects found for {selectedUnit} Unit in {selectedYear}.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const isGood = row.actualCumulative >= row.planCumulative;
                return (
                  <tr key={row.department} className="bg-white hover:bg-slate-50/70">
                    <td className="border border-slate-800 px-3 py-2 text-left font-bold text-slate-900">
                      {row.department}
                    </td>
                    {showInvestmentCols && (
                      <>
                        <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-blue-700 tabular-nums">
                          {Number(row.investmentPlan || 0).toFixed(3)}
                        </td>
                        <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-emerald-700 tabular-nums">
                          {Number(row.investmentActual || 0).toFixed(3)}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-800 px-2.5 py-2 text-center font-semibold text-blue-700 tabular-nums">
                      {Number(row.planCumulative || 0).toFixed(3)}
                    </td>
                    <td
                      className={`border border-slate-800 px-2.5 py-2 text-center font-bold tabular-nums ${
                        isGood ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {Number(row.actualCumulative || 0).toFixed(3)}
                    </td>
                    <td
                      className={`border border-slate-800 px-2.5 py-2 text-center font-bold tabular-nums ${
                        row.gap < 0 ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      {Number(row.gap || 0).toFixed(3)}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-left text-slate-900 align-top">
                      {row.editable ? (
                        <AutoGrowTextarea
                          value={row.reason || ""}
                          onChange={(e) => handleFieldChange(row.department, "reason", e.target.value)}
                          onBlur={(e) => handleSaveRemark(row, "reason", e.target.value)}
                          placeholder="Enter reason..."
                          className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1.5 py-1 text-base outline-none resize-none overflow-hidden whitespace-pre-wrap break-words leading-snug block"
                        />
                      ) : (
                        <span className="whitespace-pre-wrap break-words leading-snug block">{row.reason || "—"}</span>
                      )}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-left text-slate-900 align-top">
                      {row.editable ? (
                        <AutoGrowTextarea
                          value={row.cause || ""}
                          onChange={(e) => handleFieldChange(row.department, "cause", e.target.value)}
                          onBlur={(e) => handleSaveRemark(row, "cause", e.target.value)}
                          placeholder="Enter cause..."
                          className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1.5 py-1 text-base outline-none resize-none overflow-hidden whitespace-pre-wrap break-words leading-snug block"
                        />
                      ) : (
                        <span className="whitespace-pre-wrap break-words leading-snug block">{row.cause || "—"}</span>
                      )}
                    </td>
                    <td className="border border-slate-800 px-2 py-1.5 text-left text-slate-900 align-top">
                      {row.editable ? (
                        <AutoGrowTextarea
                          value={row.recoveryPlan || ""}
                          onChange={(e) => handleFieldChange(row.department, "recoveryPlan", e.target.value)}
                          onBlur={(e) => handleSaveRemark(row, "recoveryPlan", e.target.value)}
                          placeholder="Enter recovery plan..."
                          className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:bg-white rounded px-1.5 py-1 text-base outline-none resize-none overflow-hidden whitespace-pre-wrap break-words leading-snug block"
                        />
                      ) : (
                        <span className="whitespace-pre-wrap break-words leading-snug block">{row.recoveryPlan || "—"}</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
            <tr className="bg-slate-100 font-extrabold">
              <td className="border border-slate-800 px-3 py-2.5 text-left text-slate-900">
                Total
              </td>
              {showInvestmentCols && (
                <>
                  <td className="border border-slate-800 px-2.5 py-2.5 text-center text-blue-700 tabular-nums">
                    {totals.investmentPlan.toFixed(3)}
                  </td>
                  <td className="border border-slate-800 px-2.5 py-2.5 text-center text-emerald-700 tabular-nums">
                    {totals.investmentActual.toFixed(3)}
                  </td>
                </>
              )}
              <td className="border border-slate-800 px-2.5 py-2.5 text-center text-blue-700 tabular-nums">
                {totals.planMonth.toFixed(3)}
              </td>
              <td
                className={`border border-slate-800 px-2.5 py-2.5 text-center tabular-nums ${
                  totals.actualMonth >= totals.planMonth ? "text-emerald-700" : "text-red-600"
                }`}
              >
                {totals.actualMonth.toFixed(3)}
              </td>
              <td
                className={`border border-slate-800 px-2.5 py-2.5 text-center tabular-nums ${
                  totals.gap < 0 ? "text-red-600" : "text-emerald-700"
                }`}
              >
                {totals.gap.toFixed(3)}
              </td>
              <td className="border border-slate-800 px-3 py-2.5" />
              <td className="border border-slate-800 px-3 py-2.5" />
              <td className="border border-slate-800 px-3 py-2.5" />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
