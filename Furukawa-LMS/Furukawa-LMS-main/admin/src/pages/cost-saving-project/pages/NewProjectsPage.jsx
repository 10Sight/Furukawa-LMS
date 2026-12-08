import React, { useState } from "react";
import { Target, Activity, BarChart3, FolderKanban, Repeat } from "lucide-react";
import TargetsTab from "./new-projects/TargetsTab.jsx";
import ProjectStatusTab from "./new-projects/ProjectStatusTab.jsx";
import SummaryTab from "./new-projects/SummaryTab.jsx";
import YearlyCostSavingTab from "./new-projects/YearlyCostSavingTab.jsx";
import CarryForwardPage from "./CarryForwardPage.jsx";

const SUB_TABS = [
  { id: "targets", label: "Targets", icon: Target },
  { id: "project-status", label: "Project Status", icon: Activity },
  { id: "summary", label: "Summary", icon: BarChart3 },
  { id: "yearly-cost-saving", label: "Yearly Cost Saving", icon: FolderKanban },
  { id: "carry-forward", label: "Carry Forward", icon: Repeat },
];

export default function NewProjectsPage({ selectedUnit }) {
  const [activeTab, setActiveTab] = useState("targets");

  return (
    <div className="flex flex-col gap-5">
      {/* Sub-page links */}
      <div className="bg-white border border-slate-200 rounded-2xl p-2.5 px-4 shadow-sm flex flex-wrap items-center gap-2">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all border ${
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

      {/* Active Sub-page Content */}
      {activeTab === "targets" && <TargetsTab selectedUnit={selectedUnit} />}
      {activeTab === "project-status" && <ProjectStatusTab selectedUnit={selectedUnit} />}
      {activeTab === "summary" && <SummaryTab selectedUnit={selectedUnit} />}
      {activeTab === "yearly-cost-saving" && (
        <YearlyCostSavingTab selectedUnit={selectedUnit} />
      )}
      {activeTab === "carry-forward" && (
        <CarryForwardPage selectedUnit={selectedUnit} />
      )}
    </div>
  );
}
