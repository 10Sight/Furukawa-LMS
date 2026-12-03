import React from "react";
import { Activity } from "lucide-react";

export default function ProjectStatusTab({ selectedUnit }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
          <Activity size={20} />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 m-0">
            Project Status — {selectedUnit} Unit
          </h3>
          <p className="text-xs text-slate-500 m-0">
            Track implementation status and milestones of new cost saving projects.
          </p>
        </div>
      </div>
    </div>
  );
}
