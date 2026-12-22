import React, { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext.jsx";
import "../styles/mmi.css";

const UnitSelectionPage = lazy(() => import("../machine-checksheets/UnitSelectionPage.jsx"));
const OperationalUnitSelectionPage = lazy(() => import("../machine-checksheets/OperationalUnitSelectionPage.jsx"));
const OperationalUnitRouter = lazy(() => import("../machine-checksheets/OperationalUnitRouter.jsx"));
const CncMachineSettingsPage = lazy(() => import("../machine-checksheets/units/c&c/autoCrimping/CncMachineSettingsPage.jsx"));
const MachineDetailPage = lazy(() => import("../machine-checksheets/MachineDetailPage.jsx"));
const ChecksheetDetailPage = lazy(() => import("../machine-checksheets/ChecksheetDetailPage.jsx"));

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
        <Suspense fallback={<div className="flex items-center justify-center min-h-[240px] text-sm text-slate-500">Loading...</div>}>
        <Routes>
          {/* 1. Select Unit (default to Bawal) */}
          <Route index element={<Navigate to="Bawal" replace />} />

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

          {/* 3b. CNC Machine Settings Page */}
          <Route path=":unit/:operationalUnit/settings" element={<CncMachineSettingsPage />} />

          {/* 4. Selected Machine Checksheets Menu */}
          <Route path=":unit/:operationalUnit/:machineId" element={<MachineDetailPage />} />

          {/* 5. Selected Specific Checksheet Full View */}
          <Route path=":unit/:operationalUnit/:machineId/:checksheetId" element={<ChecksheetDetailPage />} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/cms/man-machine-interlink" replace />} />
        </Routes>
        </Suspense>
      </div>
    </AuthProvider>
  );
}
