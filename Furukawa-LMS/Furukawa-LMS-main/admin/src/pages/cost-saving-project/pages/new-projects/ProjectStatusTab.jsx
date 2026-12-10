import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  ResponsiveContainer,
  BarChart,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  LabelList,
} from "recharts";
import { fetchProjectStatus } from "../../../../services/api/costSavingApi.js";

const MONTH_PREFIXES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export default function ProjectStatusTab({ selectedUnit }) {
  const currentYear = String(new Date().getFullYear());
  const yrSuffix = currentYear.slice(-2);
  const MONTHS = useMemo(() => MONTH_PREFIXES.map((m) => `${m}-${yrSuffix}`), [yrSuffix]);

  const [activeGraph, setActiveGraph] = useState("cost-saving");
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchProjectStatus({ unit: selectedUnit, year: currentYear });
      setStatusData(data);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load project status");
    } finally {
      setLoading(false);
    }
  }, [selectedUnit, currentYear]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const departmentRows = useMemo(() => statusData?.departmentStatus || [], [statusData]);
  const departmentTotals = useMemo(
    () => statusData?.departmentTotals || { plan: 0, complete: 0, ongoing: 0 },
    [statusData]
  );

  const monthlySavingRows = useMemo(() => {
    const ms = statusData?.monthlySummary || {};
    const empty12 = Array(12).fill("");
    const planCF = ms.planCarryForward || empty12;
    const actualCF = ms.actualCarryForward || empty12;
    const planNew = ms.planNewProjects || empty12;
    const actualNew = ms.actualNewProjects || empty12;
    const netPlan = ms.netPlan || empty12;
    const actualTotal = ms.actualTotal || empty12;
    const planCum = ms.planCumulative || empty12;
    const actualCum = ms.actualCumulative || empty12;

    const cfActualCumNum = Number(ms.actualCarryForwardCum || 0);
    const cfPlanCumNum = Number(ms.planCarryForwardCum || 0);
    const newActualCumNum = Number(ms.actualNewProjectsCum || 0);
    const newPlanCumNum = Number(ms.planNewProjectsCum || 0);

    return [
      {
        particulars: "Plan-Carry Forward Projects",
        values: planCF,
        cumulative: ms.planCarryForwardCum ?? "0.00",
        valueClass: "text-blue-700",
        cumulativeClass: "text-slate-900",
        hasCumulativeCell: true,
      },
      {
        particulars: "Actual- Carry Forward",
        values: actualCF,
        cumulative: ms.actualCarryForwardCum ?? "0.00",
        valueClass: "text-emerald-700",
        cumulativeClass: cfActualCumNum >= cfPlanCumNum ? "text-emerald-700" : "text-red-600",
        hasCumulativeCell: true,
      },
      {
        particulars: "Plan-New Projects",
        values: planNew,
        cumulative: ms.planNewProjectsCum ?? "0.00",
        valueClass: "text-blue-700",
        cumulativeClass: "text-slate-900",
        hasCumulativeCell: true,
      },
      {
        particulars: "Actual - New Projects",
        values: actualNew,
        cumulative: ms.actualNewProjectsCum ?? "0.00",
        valueClass: "text-emerald-700",
        cumulativeClass: newActualCumNum >= newPlanCumNum ? "text-emerald-700" : "text-red-600",
        hasCumulativeCell: true,
      },
      {
        particulars: "Net Plan -(Carry Forward + New Projects)",
        values: netPlan,
        labelBg: "bg-[#FCE4D6]",
        cellBg: "bg-[#BDD7EE]",
        valueClass: "text-slate-900",
        hasCumulativeCell: false,
      },
      {
        particulars: "Actual -(Carry Forward + New Projects)",
        values: actualTotal,
        labelBg: "bg-[#C6E0B4]",
        cellBg: "bg-[#C6E0B4]",
        valueClass: "text-slate-900",
        hasCumulativeCell: false,
      },
      {
        particulars: "Plan Saving - Cumulative",
        values: planCum,
        labelBg: "bg-[#ACB9CA]",
        cellBg: "bg-[#ACB9CA]",
        valueClass: "text-slate-900",
        hasCumulativeCell: false,
      },
      {
        particulars: "Actual -Saving - Cumulative",
        values: actualCum,
        labelBg: "bg-[#00B050]",
        cellBg: "bg-white",
        getCellTextClass: (idx) => {
          if (actualCum[idx] === "" || actualCum[idx] === undefined) return "text-slate-900";
          return Number(actualCum[idx]) >= Number(planCum[idx] || 0)
            ? "text-emerald-700"
            : "text-red-600";
        },
        hasCumulativeCell: false,
      },
    ];
  }, [statusData]);

  const deptChartData = useMemo(
    () =>
      departmentRows.map((r) => ({
        department: r.department,
        Plan: r.plan,
        Complete: r.complete,
        "On-Going": r.ongoing,
      })),
    [departmentRows]
  );

  const monthlyChartData = useMemo(() => {
    const netPlanRow = monthlySavingRows[4];
    const actualTotalRow = monthlySavingRows[5];
    const planCumRow = monthlySavingRows[6];
    const actualCumRow = monthlySavingRows[7];
    return MONTHS.map((m, idx) => ({
      month: m,
      "Actual -(Carry Forward + New Projects)": actualTotalRow?.values[idx] !== "" ? Number(actualTotalRow.values[idx]) : null,
      "Net Plan -(Carry Forward + New Projects)": netPlanRow?.values[idx] !== "" ? Number(netPlanRow.values[idx]) : null,
      "Plan Saving - Cumulative": planCumRow?.values[idx] !== "" ? Number(planCumRow.values[idx]) : null,
      "Actual -Saving - Cumulative": actualCumRow?.values[idx] !== "" ? Number(actualCumRow.values[idx]) : null,
    }));
  }, [MONTHS, monthlySavingRows]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Activity size={20} />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-slate-900 m-0">
              Project Status — {selectedUnit} Unit
            </h3>
            <p className="text-sm text-slate-500 m-0">
              Department-wise {currentYear} project status and monthly cost saving tracking (read-only).
            </p>
          </div>
        </div>

        {/* Graph Switcher Tabs */}
        <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
          <button
            type="button"
            onClick={() => setActiveGraph("cost-saving")}
            className={`px-4 py-2 rounded-xl text-sm font-bold border cursor-pointer transition-all ${
              activeGraph === "cost-saving"
                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Cost Saving {currentYear}
          </button>
          <button
            type="button"
            onClick={() => setActiveGraph("department-projects")}
            className={`px-4 py-2 rounded-xl text-sm font-bold border cursor-pointer transition-all ${
              activeGraph === "department-projects"
                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Department-wise {currentYear} Projects
          </button>
        </div>

        {/* Active Graph */}
        <div className="grid grid-cols-1 gap-6 mb-8">
          {activeGraph === "department-projects" && (
          <div className="border-2 border-slate-300 rounded-xl p-3 bg-white shadow-sm">
            <h4 className="text-lg font-black text-slate-900 text-center mb-2 m-0">
              Department-wise {currentYear} Projects (Complete vs On-Going)
            </h4>
            <div className="w-full h-80 border border-slate-800 p-2 bg-white">
              {deptChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm font-semibold text-slate-400">
                  {loading ? "Loading chart..." : `No department projects found for ${selectedUnit} Unit in ${currentYear}.`}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={290} debounce={50}>
                  <BarChart data={deptChartData} margin={{ top: 14, right: 20, left: 10, bottom: 28 }}>
                    <CartesianGrid stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="department"
                      tick={{ fontSize: 14, fontWeight: 700, fill: "#1e293b" }}
                      axisLine={{ stroke: "#1e293b" }}
                      tickLine={false}
                      interval={0}
                      angle={-25}
                      textAnchor="end"
                    />
                    <YAxis
                      tick={{ fontSize: 13, fill: "#1e293b" }}
                      axisLine={{ stroke: "#1e293b" }}
                      label={{
                        value: "Projects",
                        angle: -90,
                        position: "insideLeft",
                        style: { textAnchor: "middle", fontSize: 14, fontWeight: 700, fill: "#1e293b" },
                      }}
                    />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 14, fontWeight: 700, paddingTop: 10 }} />
                    <Bar dataKey="Complete" stackId="status" fill="#16a34a" maxBarSize={40} isAnimationActive={false} />
                    <Bar dataKey="On-Going" stackId="status" fill="#f97316" maxBarSize={40} radius={[2, 2, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          )}

          {activeGraph === "cost-saving" && (
          <div className="border-2 border-slate-300 rounded-xl p-3 bg-white shadow-sm relative">
            <div className="flex flex-wrap items-center justify-center gap-4 mb-2">
              <h4 className="text-lg font-black text-slate-900 m-0">
                Cost Saving - {currentYear}
              </h4>
              <span className="bg-[#FF0000] text-white font-black text-sm px-4 py-1 border border-slate-500 shadow-sm">
                Target: 37 MINR
              </span>
            </div>
            <div className="w-full h-[460px] border border-slate-800 p-2 bg-white">
              <ResponsiveContainer width="100%" height={430} debounce={50}>
                <ComposedChart data={monthlyChartData} margin={{ top: 22, right: 24, left: 10, bottom: 10 }}>
                  <CartesianGrid stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 13, fontWeight: 700, fill: "#1e293b" }}
                    axisLine={{ stroke: "#1e293b" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, "auto"]}
                    tickFormatter={(v) => Number(v).toFixed(2)}
                    tick={{ fontSize: 13, fill: "#1e293b" }}
                    axisLine={{ stroke: "#1e293b" }}
                    label={{
                      value: "MINR",
                      angle: -90,
                      position: "insideLeft",
                      style: { textAnchor: "middle", fontSize: 14, fontWeight: 700, fill: "#1e293b" },
                    }}
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 13, fontWeight: 700, paddingTop: 10 }} />
                  <ReferenceLine y={37} stroke="#dc2626" strokeDasharray="8 6" strokeWidth={2} />
                  <Bar
                    dataKey="Actual -(Carry Forward + New Projects)"
                    fill="#00B050"
                    maxBarSize={22}
                    radius={[2, 2, 0, 0]}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="Actual -(Carry Forward + New Projects)"
                      content={({ x, y, width, height, value }) => {
                        if (value === null || value === undefined || value === "") return null;
                        const labelY = height >= 12 ? y + 12 : y - 5;
                        return (
                          <text
                            x={x + width / 2}
                            y={labelY}
                            textAnchor="middle"
                            fill="#0f172a"
                            fontSize={13}
                            fontWeight={800}
                          >
                            {Number(value).toFixed(2)}
                          </text>
                        );
                      }}
                    />
                  </Bar>
                  <Line
                    type="monotone"
                    dataKey="Net Plan -(Carry Forward + New Projects)"
                    stroke="#0020C2"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "#93c5fd", stroke: "#0020C2", strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Plan Saving - Cumulative"
                    stroke="#0000CC"
                    strokeWidth={3}
                    strokeDasharray="8 5"
                    dot={{ r: 3.5, fill: "#0000CC" }}
                  >
                    <LabelList
                      dataKey="Plan Saving - Cumulative"
                      content={({ x, y, index, value }) => {
                        if (value === null || value === undefined || value === "") return null;
                        const xOffset = index === 0 ? 28 : index === 1 ? 26 : index === 2 ? 20 : 0;
                        const yOffset = index === 0 ? 12 : index === 1 ? 14 : index === 2 ? 16 : 17;
                        return (
                          <text
                            x={x + xOffset}
                            y={y + yOffset}
                            textAnchor="middle"
                            fill="#0000CC"
                            fontSize={13}
                            fontWeight={800}
                          >
                            {Number(value).toFixed(2)}
                          </text>
                        );
                      }}
                    />
                  </Line>
                  <Line
                    type="monotone"
                    dataKey="Actual -Saving - Cumulative"
                    stroke="#FFC000"
                    strokeWidth={3.5}
                    dot={{ r: 4, fill: "#FFC000", stroke: "#FFC000" }}
                    connectNulls={false}
                  >
                    <LabelList
                      dataKey="Actual -Saving - Cumulative"
                      position="top"
                      dy={-10}
                      formatter={(v) => (v != null ? Number(v).toFixed(2) : "")}
                      style={{ fontSize: 13, fontWeight: 800, fill: "#92400e" }}
                    />
                  </Line>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          )}
        </div>

        {/* Table 1: Monthly Cost Saving Summary */}
        <div className="overflow-x-auto mb-8">
          <table className="w-full border-collapse text-sm sm:text-base min-w-[960px]">
            <thead>
              <tr>
                <th className="border border-slate-800 px-3 py-2 text-left font-bold text-slate-900 bg-white min-w-[200px]">
                  Particulars
                </th>
                {MONTHS.map((month) => (
                  <th
                    key={month}
                    className="border border-slate-800 px-2.5 py-2 text-center font-bold text-slate-900 bg-white min-w-[60px]"
                  >
                    {month}
                  </th>
                ))}
                <th className="border border-slate-800 px-3 py-2 text-center font-bold text-slate-900 bg-white min-w-[85px]">
                  Cumulative
                </th>
              </tr>
            </thead>
            <tbody>
              {monthlySavingRows.map((row) => (
                <tr key={row.particulars}>
                  <td
                    className={`border border-slate-800 px-3 py-2 font-bold text-slate-900 ${
                      row.labelBg || "bg-white"
                    }`}
                  >
                    {row.particulars}
                  </td>
                  {row.values.map((val, idx) => {
                    const textColor = row.getCellTextClass
                      ? row.getCellTextClass(idx)
                      : row.valueClass;
                    return (
                      <td
                        key={`${row.particulars}-${MONTHS[idx]}`}
                        className={`border border-slate-800 px-2.5 py-2 text-right font-medium ${
                          row.cellBg || "bg-white"
                        } ${textColor}`}
                      >
                        {val}
                      </td>
                    );
                  })}
                  {row.hasCumulativeCell ? (
                    <td
                      className={`border border-slate-800 px-3 py-2 text-right font-semibold bg-white ${row.cumulativeClass}`}
                    >
                      {row.cumulative}
                    </td>
                  ) : (
                    <td className="px-3 py-2 bg-transparent border-0" />
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Table 2: Department-wise 2026 Project Status */}
        <div className="overflow-x-auto">
          <table className="w-full max-w-4xl border-collapse border border-slate-800 text-base sm:text-lg">
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className="border border-slate-800 px-3 py-2 text-center font-bold text-slate-900 bg-white min-w-[170px]"
                >
                  Department
                </th>
                <th
                  colSpan={4}
                  className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#DCE6F1]"
                >
                  {currentYear}
                </th>
              </tr>
              <tr>
                <th className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#DCE6F1] min-w-[85px]">
                  Plan Projects
                </th>
                <th className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#C6E0B4] min-w-[85px]">
                  Complete
                </th>
                <th className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#FCE4D6] min-w-[85px]">
                  On-Going
                </th>
                <th className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-white min-w-[90px]">
                  Rejected
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && departmentRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-800 px-3 py-6 text-center text-slate-500">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Loader2 size={15} className="animate-spin" />
                      Loading department status...
                    </span>
                  </td>
                </tr>
              ) : departmentRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-800 px-3 py-6 text-center text-slate-500 font-semibold">
                    No department projects found for {selectedUnit} Unit in {currentYear}.
                  </td>
                </tr>
              ) : (
                departmentRows.map((row) => (
                  <tr key={row.department}>
                    <td className="border border-slate-800 px-3 py-1.5 font-bold text-slate-900 bg-white">
                      {row.department}
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 text-center text-slate-900 bg-[#DCE6F1]">
                      {row.plan}
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 text-center text-slate-900 bg-[#C6E0B4]">
                      {row.complete}
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 text-center text-slate-900 bg-[#FCE4D6]">
                      {row.ongoing}
                    </td>
                    <td className="border border-slate-800 px-3 py-1.5 text-center text-slate-900 bg-white">
                      {row.rejected}
                    </td>
                  </tr>
                ))
              )}
              <tr>
                <td className="border border-slate-800 px-3 py-1.5 font-bold text-slate-900 bg-white">
                  Total
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#DCE6F1]">
                  {departmentTotals.plan}
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#C6E0B4]">
                  {departmentTotals.complete}
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#FCE4D6]">
                  {departmentTotals.ongoing}
                </td>
                <td className="border border-slate-800 px-3 py-1.5 bg-white" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
