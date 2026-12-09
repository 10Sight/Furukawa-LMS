import React from "react";
import { ArrowLeft, MapPin, Target, Activity, BarChart3, FolderKanban, Repeat } from "lucide-react";

const UNITS = ["Bawal", "Gujrat"];

const SUB_TABS = [
  { id: "targets", label: "Targets", icon: Target },
  { id: "project-status", label: "Project Status", icon: Activity },
  { id: "summary", label: "Summary", icon: BarChart3 },
  { id: "yearly-cost-saving", label: "Yearly Cost Saving", icon: FolderKanban },
  { id: "carry-forward", label: "Carry Forward", icon: Repeat },
];

export default function UnitAndSectionBar({
  selectedUnit,
  onUnitChange,
  activeTab,
  onTabChange,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-3.5 px-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        {activeTab !== "targets" && (
          <>
            <button
              type="button"
              onClick={() => onTabChange?.("targets")}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 cursor-pointer transition-all"
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
            <div className="h-6 w-px bg-slate-200 hidden sm:block" />
          </>
        )}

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

        <div className="h-6 w-px bg-slate-200 hidden sm:block" />

        {/* Page Links */}
        <div className="flex flex-wrap items-center gap-2">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange?.(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all border ${
                  isActive
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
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
