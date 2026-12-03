import React, { useState } from "react";
import UnitAndSectionBar from "../../components/cost-saving-project/UnitAndSectionBar.jsx";
import NewProjectsPage from "./pages/NewProjectsPage.jsx";
import CarryForwardPage from "./pages/CarryForwardPage.jsx";

export default function CostSavingProjectPage() {
  const [selectedUnit, setSelectedUnit] = useState("Bawal");
  const [activeSection, setActiveSection] = useState("new-projects");

  return (
    <div className="flex flex-col gap-5 w-full">
      <UnitAndSectionBar
        selectedUnit={selectedUnit}
        onUnitChange={setSelectedUnit}
        activeSection={activeSection}
        onSectionChange={setActiveSection}
      />

      {activeSection === "new-projects" ? (
        <NewProjectsPage selectedUnit={selectedUnit} />
      ) : (
        <CarryForwardPage selectedUnit={selectedUnit} />
      )}
    </div>
  );
}
