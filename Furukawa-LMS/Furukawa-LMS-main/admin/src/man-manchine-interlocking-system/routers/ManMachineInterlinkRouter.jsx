import React, { Suspense, lazy } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { ArrowLeft, Cpu } from "lucide-react";
import { AuthProvider } from "../context/AuthContext.jsx";
import { canAccessMmiSettings } from "@/constants/navigation/pageRegistry";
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
  const navigate = useNavigate();
  const authUser = useSelector((state) => state.auth?.user);
  const canSeeSettings = canAccessMmiSettings(authUser);
  return (
    <AuthProvider>
      <div className="mmi-root min-h-screen bg-slate-50 flex flex-col">
        <header className="sticky top-0 z-40 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl cursor-pointer transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Main Menu</span>
            </button>
            <div className="h-5 w-px bg-slate-200" />
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center">
                <Cpu size={16} />
              </div>
              <span className="text-sm font-extrabold text-slate-900">
                MMI Portal — Man Machine Interlink System
              </span>
            </div>
          </div>
        </header>
        <main className="flex-1 w-full max-w-[1680px] mx-auto p-4 sm:p-6">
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
          <Route path="jan" element={<Navigate to="/mmi/jam" replace />} />

          {/* 2. Select Operational Unit */}
          <Route path=":unit" element={<OperationalUnitSelectionPage />} />

          {/* 3. Operational Section View (CNC, Assembly, SRC) with filters */}
          <Route path=":unit/:operationalUnit" element={<OperationalUnitRouter />} />

          {/* 3b. CNC Machine Settings Page */}
          <Route
            path=":unit/:operationalUnit/settings"
            element={canSeeSettings ? <CncMachineSettingsPage /> : <Navigate to="/mmi" replace />}
          />

          {/* 4. Selected Machine Checksheets Menu */}
          <Route path=":unit/:operationalUnit/:machineId" element={<MachineDetailPage />} />

          {/* 5. Selected Specific Checksheet Full View */}
          <Route path=":unit/:operationalUnit/:machineId/:checksheetId" element={<ChecksheetDetailPage />} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/mmi" replace />} />
        </Routes>
        </Suspense>
        </main>
      </div>
    </AuthProvider>
  );
}
