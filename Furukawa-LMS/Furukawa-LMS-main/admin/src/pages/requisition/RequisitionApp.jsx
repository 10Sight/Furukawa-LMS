import React from 'react';
import { Routes, Route } from 'react-router-dom';
import DashboardPage from './DashboardPage';
import MachineDetailPage from './MachineDetailPage';
import RequisitionSheetPage from './RequisitionSheetPage';

export default function RequisitionApp() {
  return (
    <Routes>
      <Route index element={<DashboardPage />} />
      <Route path="topic/:id" element={<RequisitionSheetPage />} />
      <Route path="machine/:machineId" element={<MachineDetailPage />} />
    </Routes>
  );
}
