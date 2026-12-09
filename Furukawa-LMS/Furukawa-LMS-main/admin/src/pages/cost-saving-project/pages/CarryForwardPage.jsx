import React from "react";
import YearlyCostSavingDetailTable from "./new-projects/YearlyCostSavingDetailTable.jsx";

export default function CarryForwardPage({ selectedUnit }) {
  return (
    <YearlyCostSavingDetailTable
      selectedPlan={{
        projectName: "Carry Forward",
        year: String(new Date().getFullYear()),
      }}
      selectedUnit={selectedUnit}
      allowAddProject={false}
      isCarryForward={true}
    />
  );
}
