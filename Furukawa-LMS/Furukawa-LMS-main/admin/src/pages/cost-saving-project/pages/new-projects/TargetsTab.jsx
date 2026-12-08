import React from "react";
import { Target } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LabelList,
} from "recharts";

const TARGET_ROWS = [
  {
    year: "2023",
    yearColor: "text-slate-900",
    target: "26",
    savingFromProjects: "15.97",
    carryForwardSaving: "10.92",
    actualSaving: "26.89",
    isActualRow: false,
  },
  {
    year: "2024",
    yearColor: "text-slate-900",
    target: "29",
    savingFromProjects: "19.35",
    carryForwardSaving: "9.65",
    actualSaving: "29.21",
    isActualRow: false,
  },
  {
    year: "2025\nPlan",
    yearColor: "text-blue-600",
    target: "32.17",
    savingFromProjects: "21.60",
    carryForwardSaving: "10.57",
    actualSaving: "",
    isActualRow: false,
  },
  {
    year: "2025\nActual",
    yearColor: "text-emerald-600",
    target: "",
    savingFromProjects: "21.21",
    carryForwardSaving: "13.78",
    actualSaving: "34.99",
    isActualRow: true,
  },
  {
    year: "2026\n(Plan- Initial)",
    yearColor: "text-slate-900",
    target: "34.51",
    savingFromProjects: "24.39",
    carryForwardSaving: "10.12",
    actualSaving: "",
    isActualRow: false,
  },
  {
    year: "2026\n(Plan- Final)",
    yearColor: "text-slate-900",
    target: "37",
    savingFromProjects: "27.67",
    carryForwardSaving: "9.33",
    actualSaving: "",
    isActualRow: false,
  },
];

export default function TargetsTab({ selectedUnit }) {
  const chartData = TARGET_ROWS.map((r) => ({
    name: r.year.replace(/\n/g, " "),
    "Target (MINR)": r.target ? Number(r.target) : null,
    "Actual Saving (MINR)": r.actualSaving ? Number(r.actualSaving) : null,
  }));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Target size={20} />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 m-0">
              Cost Saving Targets — {selectedUnit} Unit
            </h3>
            <p className="text-xs text-slate-500 m-0">
              Read-only yearly target vs. actual cost saving overview (MINR)
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-slate-500 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
          Read Only
        </span>
      </div>

      {/* Yearly Targets vs Actual Chart */}
      <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
        <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-3 m-0">
          Target (MINR) vs. Actual Saving (MINR)
        </h4>
        <div className="w-full h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 28, right: 20, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 13, fontWeight: 700, fill: "#0f172a" }}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit=" M" />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12, fontWeight: 700, paddingTop: 8 }} />
              <Bar dataKey="Target (MINR)" fill="#4F46E5" maxBarSize={44} radius={[6, 6, 0, 0]}>
                <LabelList
                  dataKey="Target (MINR)"
                  position="top"
                  style={{ fontSize: 11, fontWeight: 800, fill: "#3730a3" }}
                />
              </Bar>
              <Bar dataKey="Actual Saving (MINR)" fill="#059669" maxBarSize={44} radius={[6, 6, 0, 0]}>
                <LabelList
                  dataKey="Actual Saving (MINR)"
                  position="top"
                  style={{ fontSize: 11, fontWeight: 800, fill: "#065f46" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="border border-slate-300 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-300">
                <th className="p-3.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Year
                </th>
                <th className="p-3.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Target
                  <div className="text-xs font-bold">(MINR)</div>
                </th>
                <th className="p-3.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Saving from Projects
                  <div className="text-xs font-bold">(MINR)</div>
                </th>
                <th className="p-3.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Carry Forward Projects Saving
                  <div className="text-xs font-bold">(MINR)</div>
                </th>
                <th className="p-3.5 text-center font-extrabold text-emerald-600">
                  Actual Saving
                  <div className="text-xs font-bold">(MINR)</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {TARGET_ROWS.map((row) => (
                <tr key={row.year} className="hover:bg-slate-50/70">
                  <td
                    className={`p-3.5 text-center font-extrabold whitespace-pre-line border-r border-slate-300 ${row.yearColor}`}
                  >
                    {row.year}
                  </td>
                  <td className="p-3.5 text-right font-bold text-blue-600 border-r border-slate-300 tabular-nums">
                    {row.target}
                  </td>
                  <td
                    className={`p-3.5 text-right font-bold border-r border-slate-300 tabular-nums ${
                      row.isActualRow ? "text-emerald-600" : "text-blue-600"
                    }`}
                  >
                    {row.savingFromProjects}
                  </td>
                  <td
                    className={`p-3.5 text-right font-bold border-r border-slate-300 tabular-nums ${
                      row.isActualRow ? "text-emerald-600" : "text-blue-600"
                    }`}
                  >
                    {row.carryForwardSaving}
                  </td>
                  <td className="p-3.5 text-right font-bold text-emerald-600 tabular-nums">
                    {row.actualSaving}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
