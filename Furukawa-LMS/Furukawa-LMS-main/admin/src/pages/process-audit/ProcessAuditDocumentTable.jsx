import React from 'react';
import { FileSpreadsheet } from 'lucide-react';

export function ProcessAuditDocumentTable({
  columnTitle,
  documents,
  selectedUnit,
  onSelectDoc,
}) {
  return (
    <div className="w-full min-w-0 bg-white rounded-2xl border border-[#ECEFF3] shadow-[0_2px_8px_rgba(0,0,0,0.03)] overflow-hidden">
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[850px]">
          <thead>
            <tr className="border-b border-[#F1F3F5] bg-[#FAFAFC] text-[11px] uppercase tracking-wider text-slate-500 font-bold">
              <th className="py-3.5 px-4 text-center w-14">S.No</th>
              <th className="py-3.5 px-4">{columnTitle}</th>
              <th className="py-3.5 px-4">Reference</th>
              <th className="py-3.5 px-4">Revision Date</th>
              <th className="py-3.5 px-4">Unit</th>
              <th className="py-3.5 px-4 text-center">Type</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F3F5] text-sm">
            {documents.map((doc, idx) => (
              <tr
                key={doc.id}
                onClick={() => onSelectDoc(doc)}
                className="group hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <td className="py-3.5 px-4 text-center text-xs font-semibold text-slate-400">
                  {idx + 1}
                </td>
                <td className="py-3.5 px-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <FileSpreadsheet className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <span className="block font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                        {doc.title}
                      </span>
                      <span className="block text-xs text-slate-400 truncate max-w-md">
                        {doc.description}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">
                  {doc.code || '—'}
                </td>
                <td className="py-3.5 px-4 text-xs text-slate-500">
                  {doc.revDate || 'Current'}
                </td>
                <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                    {doc.unit || selectedUnit}
                  </span>
                </td>
                <td className="py-3.5 px-4 text-center">
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${doc.isDefault
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                  >
                    {doc.isDefault ? 'Standard' : 'Custom'}
                  </span>
                </td>
              </tr>
            ))}
            {documents.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                  No documents found for {selectedUnit}. Click "+ Add" above to create one.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
