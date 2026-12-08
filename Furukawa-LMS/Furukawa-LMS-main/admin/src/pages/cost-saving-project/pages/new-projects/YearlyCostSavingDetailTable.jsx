import React, { useMemo, useState } from "react";
import { ArrowLeft, Filter } from "lucide-react";
import {
  COST_SAVING_2024_SECTIONS,
  COST_SAVING_2025_SECTIONS,
  COST_SAVING_2026_SECTIONS,
  GRAND_TOTAL_2024,
  GRAND_TOTAL_2025,
  GRAND_TOTAL_2026,
} from "../../data/yearlyCostSavingData.js";

const MONTH_PREFIXES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export default function YearlyCostSavingDetailTable({ selectedPlan, selectedUnit, onBack }) {
  const [deptFilter, setDeptFilter] = useState("ALL");
  const yearLabel = String(selectedPlan?.year || "2024");
  const is2024 = yearLabel === "2024";
  const is2025 = yearLabel === "2025";
  const yrSuffix = yearLabel.slice(-2);
  const monthHeaders = MONTH_PREFIXES.map((m) => `${m}-${yrSuffix}`);

  const sections = is2024
    ? COST_SAVING_2024_SECTIONS
    : is2025
      ? COST_SAVING_2025_SECTIONS
      : COST_SAVING_2026_SECTIONS;
  const grandTotal = is2024
    ? GRAND_TOTAL_2024
    : is2025
      ? GRAND_TOTAL_2025
      : GRAND_TOTAL_2026;
  const sheetTitle = is2024
    ? `Implemented - Cost Reduction Projects (${yearLabel})`
    : is2025
      ? `Carry Forward - ${yearLabel}`
      : `Cost Saving - ${yearLabel}`;

  const visibleSections = useMemo(() => {
    if (deptFilter === "ALL") return sections;
    return sections.filter((s) => s.department === deptFilter);
  }, [deptFilter, sections]);

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 px-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back to List</span>
          </button>
          <div>
            <h3 className="text-base font-black text-slate-900 m-0">
              {sheetTitle} — {selectedPlan?.projectName || "Yearly Sheet"}
            </h3>
            <p className="text-xs text-slate-500 m-0">
              {selectedUnit} Unit | Owner: {selectedPlan?.ownerName || "—"} | Read-only monthly Plan vs Actual (MINR)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Filter size={14} className="text-slate-400" />
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 outline-none cursor-pointer"
          >
            <option value="ALL">All Departments</option>
            {sections.map((s) => (
              <option key={s.department} value={s.department}>
                {s.department}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white border border-slate-300 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[11px] min-w-[1250px]">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold border-b border-slate-400">
                <th className="border-r border-slate-300 px-2 py-2.5 text-center w-12">Sr. No</th>
                <th className="border-r border-slate-300 px-3 py-2.5 text-left min-w-[260px]">Items</th>
                <th className="border-r border-slate-300 px-2.5 py-2.5 text-center w-24">Department</th>
                <th className="border-r border-slate-300 px-2 py-2.5 text-center w-20">Investment MINR</th>
                <th className="border-r border-slate-300 px-2 py-2.5 text-center w-20">Total Plan saving</th>
                <th className="border-r border-slate-300 px-2 py-2.5 text-center w-20">Plan Vs Actual</th>
                {monthHeaders.map((mh) => (
                  <th key={mh} className="border-r border-slate-300 last:border-r-0 px-2 py-2.5 text-center min-w-[58px]">
                    {mh}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleSections.map((section) => (
                <React.Fragment key={section.department}>
                  {section.items.map((item) => (
                    <React.Fragment key={item.srNo}>
                      <tr
                        className={`border-b border-slate-200 ${
                          item.isRedBg
                            ? "bg-red-600 text-white"
                            : "hover:bg-slate-50/60"
                        }`}
                      >
                        <td
                          rowSpan={2}
                          className={`border-r border-slate-300 px-2 py-1.5 text-center font-semibold align-middle ${
                            item.isRedBg
                              ? "bg-red-600 text-white"
                              : item.isPeachBg
                                ? "bg-[#FBE5D6] text-slate-800"
                                : item.isYellowBg
                                  ? "bg-[#FFF2CC] text-slate-800"
                                  : "text-slate-800"
                          }`}
                        >
                          {item.srNo}
                        </td>
                        <td
                          rowSpan={2}
                          className={`border-r border-slate-300 px-3 py-1.5 align-middle leading-snug ${
                            item.isRedBg
                              ? "bg-red-600 text-white font-medium"
                              : item.isGreenBg
                                ? "bg-emerald-50/70 "
                                : item.isPeachBg
                                  ? "bg-[#FBE5D6] "
                                  : item.isYellowBg
                                    ? "bg-[#FFF2CC] "
                                    : ""
                          }${!item.isRedBg ? (item.isRed ? "text-red-600 font-medium" : "text-slate-900") : ""}`}
                        >
                          {item.item}
                        </td>
                        <td
                          rowSpan={2}
                          className={`border-r border-slate-300 px-2.5 py-1.5 text-center align-middle font-medium ${
                            item.isRedBg
                              ? "bg-red-600 text-white"
                              : item.isYellowBg
                                ? "bg-[#FFF2CC] text-slate-800"
                                : item.isRed
                                  ? "text-red-600"
                                  : "text-slate-800"
                          }`}
                        >
                          {item.deptLabel || section.department}
                        </td>
                        <td
                          rowSpan={2}
                          className={`border-r border-slate-300 px-2 py-1.5 text-center align-middle ${
                            item.isRedBg
                              ? "bg-red-600 text-white"
                              : item.isYellowBg
                                ? "bg-[#FFF2CC] text-slate-800"
                                : item.isRed
                                  ? "text-red-600"
                                  : "text-slate-800"
                          }`}
                        >
                          {item.inv}
                        </td>
                        <td rowSpan={2} className="border-r border-slate-300 px-2 py-1.5 text-center align-middle font-bold text-blue-700">
                          {item.totalPlan}
                        </td>
                        <td className="border-r border-slate-300 px-2 py-1 font-semibold text-blue-700">
                          Plan
                        </td>
                        {MONTH_PREFIXES.map((_, mIdx) => (
                          <td
                            key={`p-${item.srNo}-${mIdx}`}
                            className={`border-r border-slate-200 last:border-r-0 px-1.5 py-1 text-right tabular-nums ${
                              item.isRed ? "text-red-600" : "text-blue-700"
                            }`}
                          >
                            {item.plan[mIdx] || ""}
                          </td>
                        ))}
                      </tr>
                      <tr className="border-b border-slate-300 hover:bg-slate-50/60">
                        <td className="border-r border-slate-300 px-2 py-1 font-semibold text-emerald-700">
                          Actual
                        </td>
                        {MONTH_PREFIXES.map((_, mIdx) => (
                          <td
                            key={`a-${item.srNo}-${mIdx}`}
                            className={`border-r border-slate-200 last:border-r-0 px-1.5 py-1 text-right tabular-nums ${
                              item.isRed ? "text-red-600" : "text-emerald-700"
                            }`}
                          >
                            {item.actual[mIdx] || ""}
                          </td>
                        ))}
                      </tr>
                    </React.Fragment>
                  ))}

                  {section.deptMonthly && (
                    <>
                      <tr className="bg-[#DCE6F1] border-b border-slate-300 font-semibold">
                        <td rowSpan={2} className="border-r border-slate-300 px-2 py-1" />
                        <td rowSpan={2} className="border-r border-slate-300 px-3 py-1" />
                        <td rowSpan={2} className="border-r border-slate-300 px-2.5 py-1 text-center font-bold text-slate-900">
                          {section.department}
                        </td>
                        <td rowSpan={2} className="border-r border-slate-300 px-2 py-1" />
                        <td rowSpan={2} className="border-r border-slate-300 px-2 py-1" />
                        <td className="border-r border-slate-300 px-2 py-1 text-blue-700">Plan</td>
                        {MONTH_PREFIXES.map((_, mIdx) => (
                          <td key={`dm-p-${mIdx}`} className="border-r border-slate-300 last:border-r-0 px-1.5 py-1 text-right text-blue-800 tabular-nums">
                            {section.deptMonthly.plan[mIdx] || ""}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-[#DCE6F1] border-b border-slate-300 font-semibold">
                        <td className="border-r border-slate-300 px-2 py-1 text-emerald-700">Actual</td>
                        {MONTH_PREFIXES.map((_, mIdx) => (
                          <td key={`dm-a-${mIdx}`} className="border-r border-slate-300 last:border-r-0 px-1.5 py-1 text-right text-emerald-800 tabular-nums">
                            {section.deptMonthly.actual[mIdx] || ""}
                          </td>
                        ))}
                      </tr>
                    </>
                  )}

                  {section.deptCum && (
                    <>
                      <tr className="bg-[#FFF2CC] border-b border-slate-300 font-bold">
                        <td rowSpan={2} className="border-r border-slate-300 px-2 py-1" />
                        <td rowSpan={2} className="border-r border-slate-300 px-3 py-1" />
                        <td rowSpan={2} className="border-r border-slate-300 px-2.5 py-1 text-center text-slate-900">
                          {section.department}
                        </td>
                        <td rowSpan={2} className="border-r border-slate-300 px-2 py-1" />
                        <td rowSpan={2} className="border-r border-slate-300 px-2 py-1" />
                        <td className="border-r border-slate-300 px-2 py-1 text-blue-800">Cum-Plan</td>
                        {MONTH_PREFIXES.map((_, mIdx) => (
                          <td key={`dc-p-${mIdx}`} className="border-r border-slate-300 last:border-r-0 px-1.5 py-1 text-right text-blue-800 tabular-nums">
                            {section.deptCum.plan[mIdx] || ""}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-[#FFF2CC] border-b border-slate-400 font-bold">
                        <td className="border-r border-slate-300 px-2 py-1 text-emerald-800">Cum-Actual</td>
                        {MONTH_PREFIXES.map((_, mIdx) => (
                          <td key={`dc-a-${mIdx}`} className="border-r border-slate-300 last:border-r-0 px-1.5 py-1 text-right text-slate-900 tabular-nums">
                            {section.deptCum.actual[mIdx] || ""}
                          </td>
                        ))}
                      </tr>
                    </>
                  )}
                </React.Fragment>
              ))}
            </tbody>
            {deptFilter === "ALL" && (
              <tfoot>
                <tr className="bg-white border-t-2 border-slate-400 border-b border-slate-300 font-bold">
                  <td className="border-r border-slate-300 px-2 py-2" />
                  <td className="border-r border-slate-300 px-3 py-2 text-center text-sm text-blue-700 font-black">
                    Plan
                  </td>
                  <td className="border-r border-slate-300 px-2.5 py-2" />
                  <td className="border-r border-slate-300 px-2 py-2 text-center text-blue-700 tabular-nums">
                    {grandTotal.inv}
                  </td>
                  <td className="border-r border-slate-300 px-2 py-2" />
                  <td className="border-r border-slate-300 px-2 py-2 text-blue-700">Plan</td>
                  {MONTH_PREFIXES.map((_, mIdx) => (
                    <td
                      key={`gt-p-${mIdx}`}
                      className="border-r border-slate-300 last:border-r-0 px-1.5 py-2 text-right text-blue-700 tabular-nums"
                    >
                      {grandTotal.plan[mIdx] || ""}
                    </td>
                  ))}
                </tr>
                <tr className="bg-white border-b-2 border-slate-400 font-bold">
                  <td className="border-r border-slate-300 px-2 py-2" />
                  <td className="border-r border-slate-300 px-3 py-2 text-center text-sm text-emerald-600 font-black">
                    Actual
                  </td>
                  <td className="border-r border-slate-300 px-2.5 py-2" />
                  <td className="border-r border-slate-300 px-2 py-2" />
                  <td className="border-r border-slate-300 px-2 py-2" />
                  <td className="border-r border-slate-300 px-2 py-2 text-emerald-700">Actual</td>
                  {MONTH_PREFIXES.map((_, mIdx) => (
                    <td
                      key={`gt-a-${mIdx}`}
                      className="border-r border-slate-300 last:border-r-0 px-1.5 py-2 text-right text-blue-700 tabular-nums"
                    >
                      {grandTotal.actual[mIdx] || ""}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
