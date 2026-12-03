import React from "react";
import { Target } from "lucide-react";

export default function TargetsTab({ selectedUnit }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
          <Target size={20} />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 m-0">
            Cost Saving Targets — {selectedUnit} Unit
          </h3>
          <p className="text-xs text-slate-500 m-0">
            Annual and monthly cost saving targets for New Projects.
          </p>
        </div>
      </div>
    </div>
  );
}
