import React from "react";
import { MapPin } from "lucide-react";

const UNITS = ["Bawal", "Gujrat"];

export default function UnitAndSectionBar({
  selectedUnit,
  onUnitChange,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-3.5 px-5 shadow-sm">
      {/* Unit Selector */}
      <div className="flex items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 uppercase tracking-wider">
          <MapPin size={14} className="text-blue-600" />
          Unit
        </span>
        <select
          value={selectedUnit}
          onChange={(e) => onUnitChange(e.target.value)}
          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-sm font-bold text-slate-800 outline-none cursor-pointer hover:border-blue-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-all"
        >
          {UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {unit} Unit
            </option>
          ))}
        </select>
      </div>

      <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
        {selectedUnit} Plant
      </span>
    </div>
  );
}
