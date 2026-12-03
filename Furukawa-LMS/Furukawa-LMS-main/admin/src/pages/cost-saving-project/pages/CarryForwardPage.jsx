import React from "react";
import { Repeat } from "lucide-react";

export default function CarryForwardPage({ selectedUnit }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
          <Repeat size={20} />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-slate-900 m-0">
            Carry Forward Projects — {selectedUnit} Unit
          </h3>
          <p className="text-xs text-slate-500 m-0">
            View and manage carry-forward cost saving projects for {selectedUnit} Unit.
          </p>
        </div>
      </div>
    </div>
  );
}
