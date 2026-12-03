import React from "react";
import { BarChart3 } from "lucide-react";

export default function SummaryTab({ selectedUnit }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
          <BarChart3 size={20} />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 m-0">
            Cost Saving Summary — {selectedUnit} Unit
          </h3>
          <p className="text-xs text-slate-500 m-0">
            Consolidated summary of planned vs. achieved cost savings.
          </p>
        </div>
      </div>
    </div>
  );
}
