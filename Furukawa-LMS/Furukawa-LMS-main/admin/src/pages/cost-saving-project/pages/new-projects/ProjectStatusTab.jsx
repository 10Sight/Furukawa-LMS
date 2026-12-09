import React, { useState } from "react";
import { Activity } from "lucide-react";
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

const DEPARTMENT_STATUS_ROWS = [
  { department: "HR", plan: 5, expected: "", complete: 3, ongoing: 2, rejected: "" },
  { department: "Maintenance", plan: 6, expected: "", complete: 5, ongoing: 1, rejected: "" },
  { department: "Utility", plan: 5, expected: "", complete: 4, ongoing: 1, rejected: "" },
  { department: "C&C", plan: 8, expected: "", complete: 4, ongoing: 4, rejected: "" },
  { department: "Assembly", plan: 5, expected: "", complete: 5, ongoing: 0, rejected: "" },
  { department: "Quality", plan: 18, expected: "", complete: 13, ongoing: 5, rejected: "" },
  { department: "RM", plan: 13, expected: "", complete: 5, ongoing: 8, rejected: "" },
  { department: "FG", plan: 6, expected: "", complete: 5, ongoing: 1, rejected: "" },
  { department: "SRC", plan: 10, expected: "", complete: 10, ongoing: 0, rejected: "" },
  { department: "PE", plan: 9, expected: "", complete: 4, ongoing: 5, rejected: "" },
  { department: "Safety", plan: 5, expected: "", complete: 3, ongoing: 2, rejected: "" },
  { department: "Finance", plan: 3, expected: "", complete: 1, ongoing: 2, rejected: "" },
  { department: "IT", plan: 9, expected: "", complete: 9, ongoing: 0, rejected: "" },
  { department: "CFT", plan: 5, expected: "", complete: 4, ongoing: 1, rejected: "" },
  { department: "D&D", plan: 3, expected: "", complete: 3, ongoing: 0, rejected: "" },
];

const MONTHS = [
  "Jan-26",
  "Feb-26",
  "Mar-26",
  "Apr-26",
  "May-26",
  "Jun-26",
  "Jul-26",
  "Aug-26",
  "Sep-26",
  "Oct-26",
  "Nov-26",
  "Dec-26",
];

const MONTHLY_SAVING_ROWS = [
  {
    particulars: "Plan-Carry Forward Projects",
    values: ["0.43", "0.75", "0.82", "1.34", "0.84", "1.45", "0.83", "1.30", "0.83", "0.74", "1.11", "0.66"],
    cumulative: "9.33",
    valueClass: "text-blue-700",
    cumulativeClass: "text-slate-900",
    hasCumulativeCell: true,
  },
  {
    particulars: "Actual- Carry Forward",
    values: ["0.61", "0.80", "0.83", "1.33", "0.73", "0.79", "0.82", "0.89", "0.70", "0.68", "-", ""],
    cumulative: "8.19",
    valueClass: "text-emerald-700",
    cumulativeClass: "text-red-600",
    hasCumulativeCell: true,
  },
  {
    particulars: "Plan-New Projects",
    values: ["0.94", "1.64", "1.75", "1.87", "1.72", "2.26", "2.07", "2.36", "2.07", "3.75", "2.31", "3.15"],
    cumulative: "20.45",
    valueClass: "text-blue-700",
    cumulativeClass: "text-slate-900",
    hasCumulativeCell: true,
  },
  {
    particulars: "Actual - New Projects",
    values: ["0.95", "1.77", "1.80", "1.96", "1.68", "2.65", "2.13", "2.18", "2.21", "6.40", "", ""],
    cumulative: "23.74",
    valueClass: "text-emerald-700",
    cumulativeClass: "text-emerald-700",
    hasCumulativeCell: true,
  },
  {
    particulars: "Net Plan -(Carry Forward + New Projects)",
    values: ["1.37", "2.40", "2.57", "3.21", "2.57", "3.72", "2.90", "3.66", "2.90", "4.49", "3.43", "3.81"],
    labelBg: "bg-[#FCE4D6]",
    cellBg: "bg-[#BDD7EE]",
    valueClass: "text-slate-900",
    hasCumulativeCell: false,
  },
  {
    particulars: "Actual -(Carry Forward + New Projects)",
    values: ["1.56", "2.57", "2.63", "3.29", "2.41", "3.45", "2.95", "3.07", "2.91", "7.09", "", ""],
    labelBg: "bg-[#C6E0B4]",
    cellBg: "bg-[#C6E0B4]",
    valueClass: "text-slate-900",
    hasCumulativeCell: false,
  },
  {
    particulars: "Plan Saving - Cumulative",
    values: ["1.37", "3.77", "6.34", "9.55", "12.12", "15.83", "18.73", "22.39", "25.29", "29.78", "33.21", "37.02"],
    labelBg: "bg-[#ACB9CA]",
    cellBg: "bg-[#ACB9CA]",
    valueClass: "text-slate-900",
    hasCumulativeCell: false,
  },
  {
    particulars: "Actual -Saving - Cumulative",
    values: ["1.56", "4.13", "6.76", "10.06", "12.46", "15.91", "18.86", "21.93", "24.84", "31.93", "", ""],
    labelBg: "bg-[#00B050]",
    cellBg: "bg-white",
    getCellTextClass: (idx) => {
      if (idx === 7 || idx === 8) return "text-red-600";
      if (idx === 9) return "text-emerald-700";
      return "text-slate-900";
    },
    hasCumulativeCell: false,
  },
];

export default function ProjectStatusTab({ selectedUnit }) {
  const [activeGraph, setActiveGraph] = useState("cost-saving");
  const deptChartData = DEPARTMENT_STATUS_ROWS.map((r) => ({
    department: r.department,
    Plan: r.plan,
    Complete: r.complete,
    "On-Going": r.ongoing,
  }));

  const netPlanRow = MONTHLY_SAVING_ROWS.find((r) => r.particulars === "Net Plan -(Carry Forward + New Projects)");
  const actualTotalRow = MONTHLY_SAVING_ROWS.find((r) => r.particulars === "Actual -(Carry Forward + New Projects)");
  const planCumRow = MONTHLY_SAVING_ROWS.find((r) => r.particulars === "Plan Saving - Cumulative");
  const actualCumRow = MONTHLY_SAVING_ROWS.find((r) => r.particulars === "Actual -Saving - Cumulative");
  const monthlyChartData = MONTHS.map((m, idx) => ({
    month: m,
    "Actual -(Carry Forward + New Projects)": actualTotalRow?.values[idx] ? Number(actualTotalRow.values[idx]) : null,
    "Net Plan -(Carry Forward + New Projects)": netPlanRow?.values[idx] ? Number(netPlanRow.values[idx]) : null,
    "Plan Saving - Cumulative": planCumRow?.values[idx] ? Number(planCumRow.values[idx]) : null,
    "Actual -Saving - Cumulative": actualCumRow?.values[idx] ? Number(actualCumRow.values[idx]) : null,
  }));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Activity size={20} />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 m-0">
              Project Status — {selectedUnit} Unit
            </h3>
            <p className="text-xs text-slate-500 m-0">
              Department-wise 2026 project status and monthly cost saving tracking (read-only).
            </p>
          </div>
        </div>

        {/* Graph Switcher Tabs */}
        <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
          <button
            type="button"
            onClick={() => setActiveGraph("cost-saving")}
            className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
              activeGraph === "cost-saving"
                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Cost Saving 2026
          </button>
          <button
            type="button"
            onClick={() => setActiveGraph("department-projects")}
            className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
              activeGraph === "department-projects"
                ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Department-wise 2026 Projects
          </button>
        </div>

        {/* Active Graph */}
        <div className="grid grid-cols-1 gap-6 mb-8">
          {activeGraph === "department-projects" && (
          <div className="border-2 border-slate-300 rounded-xl p-6 bg-white shadow-sm">
            <h4 className="text-lg font-black text-slate-900 text-center mb-3 m-0">
              Department-wise 2026 Projects (Complete vs On-Going)
            </h4>
            <div className="w-full h-80 border border-slate-800 p-3 bg-white">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptChartData} margin={{ top: 14, right: 20, left: 10, bottom: 28 }}>
                  <CartesianGrid stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="department"
                    tick={{ fontSize: 12, fontWeight: 600, fill: "#1e293b" }}
                    axisLine={{ stroke: "#1e293b" }}
                    tickLine={false}
                    interval={0}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#1e293b" }}
                    axisLine={{ stroke: "#1e293b" }}
                    label={{
                      value: "Projects",
                      angle: -90,
                      position: "insideLeft",
                      style: { textAnchor: "middle", fontSize: 12, fontWeight: 700, fill: "#1e293b" },
                    }}
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12, fontWeight: 600, paddingTop: 10 }} />
                  <Bar dataKey="Complete" stackId="status" fill="#16a34a" maxBarSize={40} />
                  <Bar dataKey="On-Going" stackId="status" fill="#f97316" maxBarSize={40} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          )}

          {activeGraph === "cost-saving" && (
          <div className="border-2 border-slate-300 rounded-xl p-6 bg-white shadow-sm relative">
            <h4 className="text-lg font-black text-slate-900 text-center mb-3 m-0">
              Cost Saving-2026
            </h4>
            <div className="flex justify-center mb-2">
              <span className="bg-[#FF0000] text-white font-black text-sm px-5 py-1.5 border border-slate-500 shadow-sm">
                Target: 37 MINR
              </span>
            </div>
            <div className="w-full h-[460px] border border-slate-800 p-3 bg-white">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthlyChartData} margin={{ top: 22, right: 24, left: 10, bottom: 10 }}>
                  <CartesianGrid stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fontWeight: 600, fill: "#1e293b" }}
                    axisLine={{ stroke: "#1e293b" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 40]}
                    ticks={[0, 5, 10, 15, 20, 25, 30, 35, 40]}
                    tickFormatter={(v) => Number(v).toFixed(2)}
                    tick={{ fontSize: 11, fill: "#1e293b" }}
                    axisLine={{ stroke: "#1e293b" }}
                    label={{
                      value: "MINR",
                      angle: -90,
                      position: "insideLeft",
                      style: { textAnchor: "middle", fontSize: 12, fontWeight: 700, fill: "#1e293b" },
                    }}
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11, fontWeight: 600, paddingTop: 10 }} />
                  <ReferenceLine y={37} stroke="#dc2626" strokeDasharray="8 6" strokeWidth={2} />
                  <Bar
                    dataKey="Actual -(Carry Forward + New Projects)"
                    fill="#00B050"
                    maxBarSize={22}
                    radius={[2, 2, 0, 0]}
                  >
                    <LabelList
                      dataKey="Actual -(Carry Forward + New Projects)"
                      position="insideTop"
                      formatter={(v) => (v != null ? Number(v).toFixed(2) : "")}
                      style={{ fontSize: 10, fontWeight: 700, fill: "#0f172a" }}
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
                      position="top"
                      formatter={(v) => (v != null ? Number(v).toFixed(2) : "")}
                      style={{ fontSize: 10, fontWeight: 600, fill: "#0f172a" }}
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
                      position="right"
                      formatter={(v) => (v != null ? Number(v).toFixed(2) : "")}
                      style={{ fontSize: 10, fontWeight: 600, fill: "#334155" }}
                    />
                  </Line>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
          )}
        </div>

        {/* Table 1: Department-wise 2026 Project Status */}
        <div className="overflow-x-auto mb-8">
          <table className="w-full max-w-2xl border-collapse border border-slate-800 text-xs sm:text-sm">
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className="border border-slate-800 px-3 py-2 text-center font-bold text-slate-900 bg-white min-w-[170px]"
                >
                  Department
                </th>
                <th
                  colSpan={3}
                  className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#DCE6F1]"
                >
                  2026
                </th>
                <th className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-white min-w-[90px]">
                  Rejected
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
                <th className="border border-slate-800 px-3 py-1.5 bg-white" />
              </tr>
            </thead>
            <tbody>
              {DEPARTMENT_STATUS_ROWS.map((row) => (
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
              ))}
              <tr>
                <td className="border border-slate-800 px-3 py-1.5 font-bold text-slate-900 bg-white">
                  Total
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#DCE6F1]">
                  110
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#C6E0B4]">
                  78
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-[#FCE4D6]">
                  32
                </td>
                <td className="border border-slate-800 px-3 py-1.5 bg-white" />
              </tr>
              <tr>
                <td className="border border-slate-800 px-3 py-1.5 font-bold text-slate-900 bg-white">
                  Last Review -08.10.2026
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-white">
                  110
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-white">
                  71
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-slate-900 bg-white">
                  39
                </td>
                <td className="border border-slate-800 px-3 py-1.5 bg-white" />
              </tr>
              <tr>
                <td className="border border-slate-800 px-3 py-1.5 font-bold text-slate-900 bg-white">
                  Change
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-base text-slate-900 bg-white">
                  0
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-base text-slate-900 bg-white">
                  7
                </td>
                <td className="border border-slate-800 px-3 py-1.5 text-center font-bold text-base text-slate-900 bg-white">
                  -7
                </td>
                <td className="border border-slate-800 px-3 py-1.5 bg-white" />
              </tr>
            </tbody>
          </table>
        </div>

        {/* Table 2: Monthly Cost Saving Summary */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm min-w-[960px]">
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
              {MONTHLY_SAVING_ROWS.map((row) => (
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
      </div>
    </div>
  );
}
