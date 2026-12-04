import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext.jsx";
import UnitSelectionPage from "../machine-checksheets/UnitSelectionPage.jsx";
import OperationalUnitSelectionPage from "../machine-checksheets/OperationalUnitSelectionPage.jsx";
import OperationalUnitRouter from "../machine-checksheets/OperationalUnitRouter.jsx";
import MachineDetailPage from "../machine-checksheets/MachineDetailPage.jsx";
import ChecksheetDetailPage from "../machine-checksheets/ChecksheetDetailPage.jsx";
import "../styles/mmi.css";

const SHORTHAND_MACHINES = [
  "trd411f",
  "trd301",
  "alpha355",
  "g448",
  "g_448",
  "g252",
  "g_252",
  "g253",
  "g_253",
  "jam",
];

export default function ManMachineInterlinkRouter() {
  return (
    <AuthProvider>
      <div className="mmi-root">
        <Routes>
          {/* 1. Select Unit */}
          <Route index element={<UnitSelectionPage />} />

          {/* Direct shorthand machine routes (placed before :unit so they match first) */}
          {SHORTHAND_MACHINES.map((slug) => (
            <React.Fragment key={slug}>
              <Route path={slug} element={<MachineDetailPage />} />
              <Route path={`${slug}/:checksheetId`} element={<ChecksheetDetailPage />} />
            </React.Fragment>
          ))}
          <Route path="jan" element={<Navigate to="/cms/man-machine-interlink/jam" replace />} />

          {/* 2. Select Operational Unit */}
          <Route path=":unit" element={<OperationalUnitSelectionPage />} />

          {/* 3. Operational Section View (CNC, Assembly, SRC) with filters */}
          <Route path=":unit/:operationalUnit" element={<OperationalUnitRouter />} />

          {/* 4. Selected Machine Checksheets Menu */}
          <Route path=":unit/:operationalUnit/:machineId" element={<MachineDetailPage />} />

          {/* 5. Selected Specific Checksheet Full View */}
          <Route path=":unit/:operationalUnit/:machineId/:checksheetId" element={<ChecksheetDetailPage />} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/cms/man-machine-interlink" replace />} />
        </Routes>
      </div>
    </AuthProvider>
  );
}
