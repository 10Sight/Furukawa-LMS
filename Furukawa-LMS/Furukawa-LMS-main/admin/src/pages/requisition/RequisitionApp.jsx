import React from 'react';
import { Routes, Route } from 'react-router-dom';
import DashboardPage from './DashboardPage';
import RequisitionSheetPage from './RequisitionSheetPage';
import QARequisitionPage from './QARequisitionPage';

export default function RequisitionApp() {
  return (
    <Routes>
      <Route index element={<DashboardPage embeddedInCms={true} />} />
      <Route path="qa-requisition" element={<QARequisitionPage />} />
      <Route path="topic/:id" element={<RequisitionSheetPage />} />
      <Route path="qasheet1" element={<RequisitionSheetPage defaultTab="Sheet 1" />} />
      <Route path="qasheet2" element={<RequisitionSheetPage defaultTab="Sheet 2" />} />
      <Route path="qasheet3" element={<RequisitionSheetPage defaultTab="Sheet 3" />} />
    </Routes>
  );
}
