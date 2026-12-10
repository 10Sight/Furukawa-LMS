import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Target, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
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
import { fetchTargets } from "../../../../services/api/costSavingApi.js";

export default function TargetsTab({ selectedUnit }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadTargets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchTargets({ unit: selectedUnit });
      setRows(data?.rows || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load targets");
    } finally {
      setLoading(false);
    }
  }, [selectedUnit]);

  useEffect(() => {
    loadTargets();
  }, [loadTargets]);

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        name: r.year,
        "Target (MINR)": r.target !== "" && r.target != null ? Number(r.target) : null,
        "Actual Saving (MINR)": r.actualSaving !== "" && r.actualSaving != null ? Number(r.actualSaving) : null,
      })),
    [rows]
  );

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Target size={20} />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-slate-900 m-0">
              Cost Saving Targets — {selectedUnit} Unit
            </h3>
            <p className="text-sm text-slate-500 m-0">
              Read-only yearly target vs. actual cost saving overview (MINR)
            </p>
          </div>
        </div>
        <span className="text-sm font-bold text-slate-500 bg-slate-100 border border-slate-200 px-3.5 py-1.5 rounded-full">
          Read Only
        </span>
      </div>

      {/* Yearly Targets vs Actual Chart */}
      <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
        <h4 className="text-sm font-extrabold text-slate-700 uppercase tracking-wider mb-3 m-0">
          Target (MINR) vs. Actual Saving (MINR)
        </h4>
        <div
          className="w-full h-80"
          style={{
            maxWidth:
              chartData.length === 1
                ? "320px"
                : chartData.length === 2
                  ? "520px"
                  : chartData.length === 3
                    ? "740px"
                    : "100%",
          }}
        >
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm font-semibold text-slate-400">
              {loading ? "Loading targets chart..." : `No yearly plans found for ${selectedUnit} Unit.`}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={320} debounce={50}>
              <BarChart data={chartData} barGap={6} barCategoryGap="24%" margin={{ top: 28, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 16, fontWeight: 800, fill: "#0f172a" }}
                  axisLine={{ stroke: "#cbd5e1" }}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 13, fill: "#475569" }} unit=" M" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 13, fontWeight: 700, paddingTop: 8 }} />
                <Bar dataKey="Target (MINR)" fill="#4F46E5" maxBarSize={54} radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  <LabelList
                    dataKey="Target (MINR)"
                    position="top"
                    style={{ fontSize: 14, fontWeight: 800, fill: "#3730a3" }}
                  />
                </Bar>
                <Bar dataKey="Actual Saving (MINR)" fill="#059669" maxBarSize={54} radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  <LabelList
                    dataKey="Actual Saving (MINR)"
                    position="top"
                    style={{ fontSize: 14, fontWeight: 800, fill: "#065f46" }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="border border-slate-300 rounded-xl overflow-hidden max-w-4xl w-full">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-base">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-300">
                <th className="px-3.5 py-2.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Year
                </th>
                <th className="px-3.5 py-2.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Target
                  <div className="text-sm font-bold">(MINR)</div>
                </th>
                <th className="px-3.5 py-2.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Saving from Projects
                  <div className="text-sm font-bold">(MINR)</div>
                </th>
                <th className="px-3.5 py-2.5 text-center font-extrabold text-slate-900 border-r border-slate-300">
                  Carry Forward Projects Saving
                  <div className="text-sm font-bold">(MINR)</div>
                </th>
                <th className="px-3.5 py-2.5 text-center font-extrabold text-emerald-600">
                  Actual Saving
                  <div className="text-sm font-bold">(MINR)</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Loader2 size={15} className="animate-spin" />
                      Loading targets...
                    </span>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500 font-semibold">
                    No yearly plans found for {selectedUnit} Unit.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.year} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-center font-extrabold text-slate-900 border-r border-slate-300">
                      {row.year}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-blue-600 border-r border-slate-300 tabular-nums">
                      {row.target}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-blue-600 border-r border-slate-300 tabular-nums">
                      {row.savingFromProjects}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-blue-600 border-r border-slate-300 tabular-nums">
                      {row.carryForwardSaving}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-emerald-600 tabular-nums">
                      {row.actualSaving}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
