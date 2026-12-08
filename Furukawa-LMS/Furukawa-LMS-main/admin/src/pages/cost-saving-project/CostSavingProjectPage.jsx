import React, { useState } from "react";
import UnitAndSectionBar from "../../components/cost-saving-project/UnitAndSectionBar.jsx";
import NewProjectsPage from "./pages/NewProjectsPage.jsx";

export default function CostSavingProjectPage() {
  const [selectedUnit, setSelectedUnit] = useState("Bawal");

  return (
    <div className="flex flex-col gap-5 w-full">
      <UnitAndSectionBar
        selectedUnit={selectedUnit}
        onUnitChange={setSelectedUnit}
      />

      <NewProjectsPage selectedUnit={selectedUnit} />
    </div>
  );
}
