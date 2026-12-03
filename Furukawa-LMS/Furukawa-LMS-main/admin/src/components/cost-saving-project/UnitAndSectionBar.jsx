import React from "react";
import { MapPin, FolderPlus, Repeat } from "lucide-react";

const UNITS = ["Bawal", "Gujrat"];
const SECTIONS = [
  { id: "new-projects", label: "New Projects", icon: FolderPlus },
  { id: "carry-forward", label: "Carry Forward", icon: Repeat },
];

export default function UnitAndSectionBar({
  selectedUnit,
  onUnitChange,
  activeSection,
  onSectionChange,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-3.5 px-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-4">
        {/* Unit Selector */}
        <div className="flex items-center gap-2.5 pr-4 border-r border-slate-200">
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

        {/* Section Links: New Projects & Carry Forward */}
        <div className="flex items-center gap-2">
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onSectionChange(sec.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all border ${
                  isActive
                    ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200"
                }`}
              >
                <Icon size={15} />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
        {selectedUnit} Plant
      </span>
    </div>
  );
}
