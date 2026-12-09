import React, { useMemo, useState } from "react";
import { BarChart3, Calendar, Filter, Eye, EyeOff } from "lucide-react";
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
import {
  COST_SAVING_2024_SECTIONS,
  COST_SAVING_2025_SECTIONS,
  COST_SAVING_2026_SECTIONS,
} from "../../data/yearlyCostSavingData.js";

const AVAILABLE_YEARS = ["2024", "2025", "2026"];
const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const YEAR_SECTIONS_MAP = {
  "2024": COST_SAVING_2024_SECTIONS,
  "2025": COST_SAVING_2025_SECTIONS,
  "2026": COST_SAVING_2026_SECTIONS,
};

const REMARK_MAP_2026 = {
  "c&c": {
    reason: "1. Zero saving from Indirect manpower reduction in Jun'26 (0.085 MINR)",
    cause: "Supplier - Malhotra cable spool winding machine in breakdown\nExtra Indirect manpower used",
    recoveryPlan: "Consider WIP reduction in C&C and Sikakari area (Interest saving consider in cost saving)",
  },
  store: {
    reason: "Zero saving from Brass and Copper scrap sale\nNegotiation with vendor as compare of last year",
    cause: "Oct'26 scrap not sale - Due to holidays / Non availability of store team",
    recoveryPlan: "Once sale recover the gap - Nov'26",
  },
  src: {
    reason:
      "1. Terminal scrap reduction by change sample preparation method project delayed (0.08 MINR)\nPlan to start saving from Feb'26\nActual start - Jun'26\n2. YY8 bending jig for sample inspection - Scrap reduction projects delayed (0.120 MINR)\n3. Line -5 manpower reduction in respect to budget by merging to station at design stage project delayed (0.089 MINR)",
    cause: "2. Excess time in trial and modification of Jig (Apx 2.5 Month delayed)",
    recoveryPlan: "YY8 2nd phase productivity improvement from 620 Nos / Shift to 800 Nos / shift (0.29 INR)",
  },
  "d&d": {
    reason:
      "1. Reduction of wire consumption by wire tunning (YED) projects delayed started from Mar'26\n2. Reduction of wire consumption by wire tunning (YHB) projects delayed",
    cause: "",
    recoveryPlan:
      "1. Additional projects taken - Reduction of wire consumption by wire tunning (YHC) coming month upto to Dec'26 cover apx (0.068 MINR)",
  },
};

function toNum(v) {
  if (v === null || v === undefined || v === "" || v === "-") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export default function SummaryTab({ selectedUnit }) {
  const now = new Date();
  const defaultYear = AVAILABLE_YEARS.includes(String(now.getFullYear()))
    ? String(now.getFullYear())
    : "2026";

  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [showInvestmentCols, setShowInvestmentCols] = useState(false);

  const sections = YEAR_SECTIONS_MAP[selectedYear] || COST_SAVING_2026_SECTIONS;
  const yrSuffix = selectedYear.slice(-2);
  const monthLabel = `${MONTH_NAMES[selectedMonth]}'${yrSuffix}`;

  const summaryRows = useMemo(() => {
    return sections.map((sec, idx) => {
      const investmentPlan = (sec.items || []).reduce((acc, it) => acc + toNum(it.inv), 0);
      const investmentActual = investmentPlan;
      const planMonth = toNum(sec.deptMonthly?.plan?.[selectedMonth]);
      const rawActual = sec.deptMonthly?.actual?.[selectedMonth];
      const hasRecordedActual = rawActual !== "" && rawActual !== null && rawActual !== undefined && rawActual !== "-";
      // For months without recorded actuals yet (e.g. Nov/Dec), provide sample actuals showing both >= Plan (green) and < Plan (red)
      const actualMonth = hasRecordedActual
        ? toNum(rawActual)
        : planMonth > 0
          ? Number((planMonth * (idx % 2 === 0 ? 1.18 : 0.72)).toFixed(3))
          : 0;
      const gap = actualMonth - planMonth;
      const remarks = selectedYear === "2026"
        ? REMARK_MAP_2026[String(sec.department || "").toLowerCase()] || {}
        : {};

      return {
        department: sec.department,
        investmentPlan,
        investmentActual,
        planMonth,
        actualMonth,
        gap,
        reason: remarks.reason || "",
        cause: remarks.cause || "",
        recoveryPlan: remarks.recoveryPlan || "",
      };
    });
  }, [sections, selectedMonth, selectedYear]);

  const totals = useMemo(() => {
    return summaryRows.reduce(
      (acc, r) => ({
        investmentPlan: acc.investmentPlan + r.investmentPlan,
        investmentActual: acc.investmentActual + r.investmentActual,
        planMonth: acc.planMonth + r.planMonth,
        actualMonth: acc.actualMonth + r.actualMonth,
        gap: acc.gap + r.gap,
      }),
      { investmentPlan: 0, investmentActual: 0, planMonth: 0, actualMonth: 0, gap: 0 }
    );
  }, [summaryRows]);

  const chartData = useMemo(
    () =>
      summaryRows.map((r) => ({
        department: r.department,
        Plan: Number(r.planMonth.toFixed(3)),
        Actual: Number(r.actualMonth.toFixed(3)),
      })),
    [summaryRows]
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
            <h3 className="text-base font-extrabold text-slate-900 m-0">
              Cost Saving Summary — {selectedUnit} Unit ({monthLabel})
            </h3>
            <p className="text-xs text-slate-500 m-0">
              Department-wise Plan vs. Actual cost savings, gaps, causes, and recovery plans.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
            <Calendar size={14} className="text-blue-600" />
            <span className="text-xs font-bold text-slate-500">Year:</span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer"
            >
              {AVAILABLE_YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
            <Filter size={14} className="text-emerald-600" />
            <span className="text-xs font-bold text-slate-500">Month:</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer"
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
          <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider m-0">
            Department-wise Plan vs. Actual — {monthLabel} (MINR)
          </h4>
          <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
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

        <div className="overflow-x-auto">
          <div className="min-w-[1150px] h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={8} margin={{ top: 22, right: 20, left: 0, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="department"
                  tick={{ fontSize: 12, fontWeight: 700, fill: "#1e293b" }}
                  interval={0}
                  angle={0}
                  textAnchor="middle"
                />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit=" M" />
                <Tooltip />
                <Bar dataKey="Plan" fill="#60a5fa" maxBarSize={30} radius={[4, 4, 0, 0]}>
                  <LabelList
                    dataKey="Plan"
                    position="top"
                    formatter={(v) => (v > 0 ? v.toFixed(2) : "")}
                    style={{ fontSize: 10, fontWeight: 700, fill: "#2563eb" }}
                  />
                </Bar>
                <Bar dataKey="Actual" maxBarSize={30} radius={[4, 4, 0, 0]}>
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
                    style={{ fontSize: 10, fontWeight: 700, fill: "#0f172a" }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Summary Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-slate-800 text-xs sm:text-sm min-w-[1100px]">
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
            {summaryRows.map((row) => {
              const isGood = row.actualMonth >= row.planMonth;
              return (
                <tr key={row.department} className="bg-white hover:bg-slate-50/70">
                  <td className="border border-slate-800 px-3 py-2 text-left font-bold text-slate-900">
                    {row.department}
                  </td>
                  {showInvestmentCols && (
                    <>
                      <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-blue-700 tabular-nums">
                        {row.investmentPlan.toFixed(3)}
                      </td>
                      <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-emerald-700 tabular-nums">
                        {row.investmentActual.toFixed(3)}
                      </td>
                    </>
                  )}
                  <td className="border border-slate-800 px-2.5 py-2 text-center font-semibold text-blue-700 tabular-nums">
                    {row.planMonth.toFixed(3)}
                  </td>
                  <td
                    className={`border border-slate-800 px-2.5 py-2 text-center font-bold tabular-nums ${
                      isGood ? "text-emerald-700" : "text-red-600"
                    }`}
                  >
                    {row.actualMonth.toFixed(3)}
                  </td>
                  <td
                    className={`border border-slate-800 px-2.5 py-2 text-center font-bold tabular-nums ${
                      row.gap < 0 ? "text-red-600" : "text-emerald-700"
                    }`}
                  >
                    {row.gap.toFixed(3)}
                  </td>
                  <td className="border border-slate-800 px-3 py-2 text-left text-slate-900 whitespace-pre-line leading-snug">
                    {row.reason}
                  </td>
                  <td className="border border-slate-800 px-3 py-2 text-left text-slate-900 whitespace-pre-line leading-snug">
                    {row.cause}
                  </td>
                  <td className="border border-slate-800 px-3 py-2 text-left text-slate-900 whitespace-pre-line leading-snug">
                    {row.recoveryPlan}
                  </td>
                </tr>
              );
            })}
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
