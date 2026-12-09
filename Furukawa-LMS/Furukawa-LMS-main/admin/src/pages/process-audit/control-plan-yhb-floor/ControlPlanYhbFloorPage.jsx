import React from 'react';
import { ProcessAuditDocumentTable } from '../ProcessAuditDocumentTable';

export default function ControlPlanYhbFloorPage({ documents, selectedUnit, onSelectDoc }) {
  return (
    <ProcessAuditDocumentTable
      columnTitle="Control Plan Document"
      documents={documents}
      selectedUnit={selectedUnit}
      onSelectDoc={onSelectDoc}
    />
  );
}
