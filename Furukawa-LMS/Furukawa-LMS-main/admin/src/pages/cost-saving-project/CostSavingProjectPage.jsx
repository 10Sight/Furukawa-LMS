import React, { useState } from "react";
import UnitAndSectionBar from "../../components/cost-saving-project/UnitAndSectionBar.jsx";
import NewProjectsPage from "./pages/NewProjectsPage.jsx";

export default function CostSavingProjectPage() {
  const [selectedUnit, setSelectedUnit] = useState("Bawal");
  const [activeTab, setActiveTab] = useState("targets");

  return (
    <div className="flex flex-col gap-5 w-full">
      <UnitAndSectionBar
        selectedUnit={selectedUnit}
        onUnitChange={setSelectedUnit}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <NewProjectsPage selectedUnit={selectedUnit} activeTab={activeTab} />
    </div>
  );
}
