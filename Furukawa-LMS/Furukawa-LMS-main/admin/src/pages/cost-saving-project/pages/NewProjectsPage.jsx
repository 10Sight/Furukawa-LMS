import React from "react";
import TargetsTab from "./new-projects/TargetsTab.jsx";
import ProjectStatusTab from "./new-projects/ProjectStatusTab.jsx";
import SummaryTab from "./new-projects/SummaryTab.jsx";
import YearlyCostSavingTab from "./new-projects/YearlyCostSavingTab.jsx";
import CarryForwardPage from "./CarryForwardPage.jsx";

export default function NewProjectsPage({ selectedUnit, activeTab = "targets" }) {
  return (
    <div className="flex flex-col gap-5">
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
