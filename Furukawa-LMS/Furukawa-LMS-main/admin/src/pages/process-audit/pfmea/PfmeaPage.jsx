import React from 'react';
import { ProcessAuditDocumentTable } from '../ProcessAuditDocumentTable';

export default function PfmeaPage({ documents, selectedUnit, onSelectDoc }) {
  return (
    <ProcessAuditDocumentTable
      columnTitle="PFMEA Document"
      documents={documents}
      selectedUnit={selectedUnit}
      onSelectDoc={onSelectDoc}
    />
  );
}
