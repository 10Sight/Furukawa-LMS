import React from 'react';
import { ProcessAuditDocumentTable } from '../ProcessAuditDocumentTable';

export default function ProcessFlowChartPage({ documents, selectedUnit, onSelectDoc }) {
  return (
    <ProcessAuditDocumentTable
      columnTitle="Process Flow Chart Document"
      documents={documents}
      selectedUnit={selectedUnit}
      onSelectDoc={onSelectDoc}
    />
  );
}
