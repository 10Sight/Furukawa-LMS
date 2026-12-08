import React from "react";
import { BarChart3 } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

const SUMMARY_ROWS = [
  {
    department: "HR",
    revisedPlan: "2.49",
    planFy26: "1.1",
    planOct26: "0.90",
    actualOct26: "1.73",
    gap: "0.83",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "Maintenance",
    revisedPlan: "2.15",
    planFy26: "2.1",
    planOct26: "1.89",
    actualOct26: "1.99",
    gap: "0.10",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "Utility",
    revisedPlan: "0.68",
    planFy26: "1.0",
    planOct26: "0.58",
    actualOct26: "0.64",
    gap: "0.05",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "C&C",
    revisedPlan: "4.06",
    planFy26: "4.1",
    planOct26: "3.38",
    actualOct26: "3.27",
    gap: "-0.10",
    gapNegative: true,
    reason: "1. Zero saving from Indirect manpower reduction in Jun'26 (0.085 MINR)",
    cause: "Supplier - Malhotra cable spool winding machine in breakdown\nExtra Indirect manpower used",
    recoveryPlan: "Consider WIP reduction in C&C and Sikakari area (Interest saving consider in cost saving)",
  },
  {
    department: "Assy",
    revisedPlan: "3.42",
    planFy26: "1.6",
    planOct26: "1.24",
    actualOct26: "1.27",
    gap: "0.03",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "QA",
    revisedPlan: "2.30",
    planFy26: "1.8",
    planOct26: "1.34",
    actualOct26: "1.61",
    gap: "0.27",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "RM",
    revisedPlan: "1.85",
    planFy26: "1.3",
    planOct26: "1.08",
    actualOct26: "1.05",
    gap: "-0.03",
    gapNegative: true,
    reason: "Zero saving from Brass and Copper scrap sale\nNegotiation with vendor as compare of last year",
    cause: "Oct'26 scrap not sale - Due to holidays / Non availability of store team",
    recoveryPlan: "Once sale recover the gap - Nov'26",
  },
  {
    department: "FG",
    revisedPlan: "2.13",
    planFy26: "1.9",
    planOct26: "1.61",
    actualOct26: "2.31",
    gap: "0.70",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "SRC",
    revisedPlan: "2.33",
    planFy26: "3.3",
    planOct26: "2.63",
    actualOct26: "2.41",
    gap: "-0.22",
    gapNegative: true,
    reason:
      "1. Terminal scrap reduction by change sample preparation method project delayed (0.08 MINR)\nPlan to start saving from Feb'26\nActual start - Jun'26\n2. YY8 bending jig for sample inspection - Scrap reduction projects delayed (0.120 MINR)\n3. Line -5 manpower reduction in respect to budget by merging to station at design stage project delayed (0.089 MINR)",
    cause: "2. Excess time in trial and modification of Jig (Apx 2.5 Month delayed)",
    recoveryPlan: "YY8 2nd phase productivity improvement from 620 Nos / Shift to 800 Nos / shift (0.29 INR)",
  },
  {
    department: "PE",
    revisedPlan: "2.08",
    planFy26: "3.1",
    planOct26: "1.90",
    actualOct26: "4.10",
    gap: "2.20",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "Safety",
    revisedPlan: "0.11",
    planFy26: "0.1",
    planOct26: "0.09",
    actualOct26: "0.07",
    gap: "-0.02",
    gapNegative: true,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "Finance",
    revisedPlan: "0.45",
    planFy26: "0.0",
    planOct26: "0.13",
    actualOct26: "0.13",
    gap: "0.00",
    gapNegative: false,
    reason: "",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "IT",
    revisedPlan: "1.00",
    planFy26: "0.0",
    planOct26: "1.10",
    actualOct26: "1.16",
    gap: "0.06",
    gapNegative: false,
    reason: "Saving from System procurement (Desktop/AIO) through negotiation",
    cause: "",
    recoveryPlan: "",
  },
  {
    department: "CFT\n(Spare Manufacturing)",
    revisedPlan: "1.68",
    planFy26: "0.0",
    planOct26: "1.54",
    actualOct26: "0.97",
    gap: "-0.57",
    gapNegative: true,
    reason: "Projects started on time but saving not as per target - (0.52 MINR)",
    cause: "Less demand of SPD parts",
    recoveryPlan:
      "1. New CBN roll development (Approval in Process) - Saving start from Sept'26\n2. Packing standards revised for FG bins - Completed",
    recoveryPlanGreen: true,
  },
  {
    department: "D&D",
    revisedPlan: "",
    planFy26: "",
    planOct26: "1.05",
    actualOct26: "1.03",
    gap: "-0.02",
    gapNegative: true,
    reason:
      "1. Reduction of wire consumption by wire tunning (YED) projects delayed started from Mar'26\n2. Reduction of wire consumption by wire tunning (YHB) projects delayed",
    cause: "",
    recoveryPlan:
      "1. Additional projects taken - Reduction of wire consumption by wire tunning (YHC) coming month upto to Dec'26 cover apx (0.068 MINR)",
  },
];

export default function SummaryTab({ selectedUnit }) {
  const chartData = SUMMARY_ROWS.map((r) => ({
    department: r.department.split("\n")[0],
    "Revised Plan": r.revisedPlan ? Number(r.revisedPlan) : 0,
    "Plan Oct'26": r.planOct26 ? Number(r.planOct26) : 0,
    "Actual Oct'26": r.actualOct26 ? Number(r.actualOct26) : 0,
  }));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
          <BarChart3 size={20} />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 m-0">
            Cost Saving Summary — {selectedUnit} Unit
          </h3>
          <p className="text-xs text-slate-500 m-0">
            Department-wise planned vs. actual cost savings, gap reasons, causes, and recovery plans (read-only).
          </p>
        </div>
      </div>

      {/* Department-wise Summary Chart */}
      <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 mb-6">
        <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-3 m-0">
          Department-wise Plan vs. Actual Oct&apos;26 (MINR)
        </h4>
        <div className="w-full h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="department"
                tick={{ fontSize: 10, fill: "#475569" }}
                interval={0}
                angle={-25}
                textAnchor="end"
              />
              <YAxis tick={{ fontSize: 11, fill: "#475569" }} unit=" M" />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Revised Plan" fill="#6366f1" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Plan Oct'26" fill="#2563eb" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Actual Oct'26" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-slate-800 text-xs min-w-[1100px]">
          <thead>
            <tr className="bg-white">
              <th className="border border-slate-800 px-3 py-2 text-left font-bold text-slate-900 min-w-[130px]">
                Departments
              </th>
              <th className="border border-slate-800 px-2.5 py-2 text-center font-bold text-blue-700 min-w-[90px]">
                Revised Plan (MINR)
              </th>
              <th className="border border-slate-800 px-2.5 py-2 text-center font-bold text-emerald-700 min-w-[75px]">
                Plan FY26
              </th>
              <th className="border border-slate-800 px-2.5 py-2 text-center font-bold text-blue-700 min-w-[80px]">
                Plan Oct&apos;26
              </th>
              <th className="border border-slate-800 px-2.5 py-2 text-center font-bold text-emerald-700 min-w-[85px]">
                Actual Oct&apos;26
              </th>
              <th className="border border-slate-800 px-2.5 py-2 text-center font-bold text-emerald-700 min-w-[70px]">
                Gap
              </th>
              <th className="border border-slate-800 px-3 py-2 text-center font-bold text-slate-900 min-w-[260px]">
                Reason
              </th>
              <th className="border border-slate-800 px-3 py-2 text-center font-bold text-slate-900 min-w-[200px]">
                Cause
              </th>
              <th className="border border-slate-800 px-3 py-2 text-center font-bold text-slate-900 min-w-[230px]">
                Recovery Plan
              </th>
            </tr>
          </thead>
          <tbody>
            {SUMMARY_ROWS.map((row) => (
              <tr key={row.department} className="bg-white">
                <td className="border border-slate-800 px-3 py-2 text-left font-medium text-slate-900 whitespace-pre-line">
                  {row.department}
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-blue-700">
                  {row.revisedPlan}
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-slate-900">
                  {row.planFy26}
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-blue-700">
                  {row.planOct26}
                </td>
                <td className="border border-slate-800 px-2.5 py-2 text-center font-medium text-emerald-700">
                  {row.actualOct26}
                </td>
                <td
                  className={`border border-slate-800 px-2.5 py-2 text-center font-medium ${
                    row.gapNegative ? "text-red-700" : "text-emerald-700"
                  }`}
                >
                  {row.gap}
                </td>
                <td className="border border-slate-800 px-3 py-2 text-left text-slate-900 whitespace-pre-line leading-snug">
                  {row.reason}
                </td>
                <td className="border border-slate-800 px-3 py-2 text-left text-slate-900 whitespace-pre-line leading-snug">
                  {row.cause}
                </td>
                <td
                  className={`border border-slate-800 px-3 py-2 text-left whitespace-pre-line leading-snug ${
                    row.recoveryPlanGreen ? "text-emerald-700" : "text-slate-900"
                  }`}
                >
                  {row.recoveryPlan}
                </td>
              </tr>
            ))}
            <tr className="bg-white font-bold">
              <td className="border border-slate-800 px-3 py-2 text-left text-slate-900">
                Total
              </td>
              <td className="border border-slate-800 px-2.5 py-2 text-center text-blue-700">
                26.73
              </td>
              <td className="border border-slate-800 px-2.5 py-2 text-center text-emerald-700">
                21.32
              </td>
              <td className="border border-slate-800 px-2.5 py-2 text-center text-blue-700">
                20.45
              </td>
              <td className="border border-slate-800 px-2.5 py-2 text-center text-emerald-700">
                23.74
              </td>
              <td className="border border-slate-800 px-2.5 py-2 text-center text-emerald-700">
                3.29
              </td>
              <td className="border border-slate-800 px-3 py-2" />
              <td className="border border-slate-800 px-3 py-2" />
              <td className="border border-slate-800 px-3 py-2" />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
