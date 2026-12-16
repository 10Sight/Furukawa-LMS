import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { FileSpreadsheet, ArrowLeft, Loader2 } from 'lucide-react';
import ExcelClone from '@/components/tables/spreadsheet/ExcelClone.jsx';

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export default function ProcessAuditExcelEditorPage() {
  const [searchParams] = useSearchParams();
  const draftKey = searchParams.get('draftKey') || '';
  const closeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [meta, setMeta] = useState(null);
  const [workbookBuffer, setWorkbookBuffer] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!draftKey) {
      setError('Missing Procedure Audit draft reference.');
      setLoading(false);
      return;
    }
    try {
      const raw = localStorage.getItem(`proc_audit_excel_draft_${draftKey}`);
      if (!raw) {
        throw new Error('Procedure Audit draft not found. Please click Edit again from the Procedure Audit sheet.');
      }
      const parsed = JSON.parse(raw);
      if (!parsed?.base64) {
        throw new Error('Procedure Audit workbook data is missing.');
      }
      setMeta(parsed);
      setWorkbookBuffer(base64ToArrayBuffer(parsed.base64));
    } catch (err) {
      setError(err?.message || 'Unable to load Procedure Audit workbook.');
    } finally {
      setLoading(false);
    }
  }, [draftKey]);

  const handleSaveToProcedureAudit = useCallback(
    async (editedBuffer) => {
      if (!draftKey) return;
      setIsSaving(true);
      try {
        const base64 = arrayBufferToBase64(editedBuffer);
        localStorage.setItem(
          `proc_audit_excel_saved_${draftKey}`,
          JSON.stringify({
            base64,
            savedAt: Date.now(),
          })
        );
        toast.success('Saved to Procedure Audit! Returning to sheet...');
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => {
          window.close();
        }, 900);
      } catch (err) {
        console.error('Save to Procedure Audit failed:', err);
        toast.error(err?.message || 'Failed to save changes to Procedure Audit.');
      } finally {
        setIsSaving(false);
      }
    },
    [draftKey]
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-[#217346] text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => window.close()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
            title="Close tab and return to Procedure Audit"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Procedure Audit</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm font-bold truncate">
                {meta?.title || 'Procedure Audit Sheet'}
              </h1>
              <p className="text-[11px] text-emerald-100">
                Real Excel Editor — Click &quot;Save to Procedure Audit&quot; on the top right after editing
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 p-3 flex flex-col min-h-0">
        {loading ? (
          <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-slate-200 p-8">
            <div className="flex items-center gap-2.5 text-slate-600 text-sm font-medium">
              <Loader2 className="w-5 h-5 animate-spin text-[#217346]" />
              <span>Loading Procedure Audit workbook...</span>
            </div>
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-rose-200 p-8">
            <div className="text-center space-y-2 max-w-md">
              <p className="text-sm font-bold text-rose-700">Unable to open Excel Editor</p>
              <p className="text-xs text-slate-600">{error}</p>
            </div>
          </div>
        ) : (
          <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <ExcelClone
              initialWorkbookBuffer={workbookBuffer}
              readOnly={false}
              onSaveToPtm={handleSaveToProcedureAudit}
              isSavingToPtm={isSaving}
              saveToPtmLabel="Save to Procedure Audit"
            />
          </div>
        )}
      </main>
    </div>
  );
}
