import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { FileSpreadsheet, ArrowLeft, Loader2 } from 'lucide-react';
import axiosInstance from '@/services/requests/axiosInstance.js';
import ExcelClone from '@/components/tables/spreadsheet/ExcelClone.jsx';

function dataUrlToArrayBuffer(dataUrl) {
  const str = String(dataUrl || '');
  const commaIdx = str.indexOf(',');
  const header = commaIdx >= 0 ? str.slice(0, commaIdx) : '';
  const body = commaIdx >= 0 ? str.slice(commaIdx + 1) : str;

  if (header.includes(';base64')) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  const decoded = decodeURIComponent(body);
  return new TextEncoder().encode(decoded).buffer;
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

export default function PTMExcelEditorPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sheetKey = searchParams.get('sheetKey') || '';
  const rowId = searchParams.get('rowId') || '';
  const fileIndex = Number(searchParams.get('fileIndex') || '0');
  const returnTo = searchParams.get('returnTo') || '/cms/ptm';
  const isReadOnly = searchParams.get('readOnly') === '1';
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fileMeta, setFileMeta] = useState(null);
  const [workbookBuffer, setWorkbookBuffer] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadDeliverable() {
      if (!sheetKey || !rowId) {
        setError('Missing PTM sheet or row reference.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        let file = null;
        try {
          const res = await axiosInstance.get(
            `/api/sheets/${encodeURIComponent(sheetKey)}/deliverable`,
            { params: { rowId, fileIndex } }
          );
          file = res?.data?.data?.file || null;
        } catch (apiErr) {
          // Fallback to staged localStorage draft if the PTM sheet hasn't been saved to DB yet
          try {
            const draftRaw = localStorage.getItem(`ptm_excel_draft_${sheetKey}_${rowId}_${fileIndex}`);
            if (draftRaw) {
              file = JSON.parse(draftRaw);
            }
          } catch { /* ignore storage errors */ }
          if (!file) throw apiErr;
        }

        if (!file?.url) {
          throw new Error('Deliverable Excel file not found.');
        }

        let buffer;
        const urlStr = String(file.url);
        const isCsv = /\.csv$/i.test(file.name || '') || urlStr.startsWith('data:text/csv');

        if (isCsv) {
          const XLSX = await import('xlsx');
          const rawBuf = urlStr.startsWith('data:')
            ? dataUrlToArrayBuffer(urlStr)
            : await (await fetch(urlStr)).arrayBuffer();
          const csvText = new TextDecoder().decode(rawBuf);
          const wb = XLSX.read(csvText, { type: 'string' });
          const xlsxOut = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
          buffer = xlsxOut;
        } else if (urlStr.startsWith('data:')) {
          buffer = dataUrlToArrayBuffer(urlStr);
        } else {
          const resp = await fetch(urlStr);
          if (!resp.ok) throw new Error('Failed to download Excel file.');
          buffer = await resp.arrayBuffer();
        }

        if (!cancelled) {
          setFileMeta(file);
          setWorkbookBuffer(buffer);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Failed to load PTM Excel deliverable:', err);
          setError(err?.response?.data?.message || err?.message || 'Failed to load Excel file.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDeliverable();
    return () => {
      cancelled = true;
    };
  }, [sheetKey, rowId, fileIndex]);

  const handleSaveToPtm = useCallback(
    async (buffer) => {
      if (!sheetKey || !rowId || !fileMeta) return;
      setIsSaving(true);
      try {
        const originalName = fileMeta.name || 'deliverable.xlsx';
        const nextName = /\.csv$/i.test(originalName)
          ? originalName.replace(/\.csv$/i, '.xlsx')
          : originalName;

        let nextUrl = '';
        try {
          const blob = new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          });
          const formData = new FormData();
          formData.append('file', new File([blob], nextName, { type: blob.type }));
          const uploadRes = await axiosInstance.post('/api/upload/single', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          nextUrl = uploadRes?.data?.data?.url || '';
        } catch {
          // Fallback to data URL only if server upload fails
        }

        if (!nextUrl) {
          const base64 = arrayBufferToBase64(buffer);
          nextUrl = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${base64}`;
        }

        const updatedFile = {
          ...fileMeta,
          name: nextName,
          url: nextUrl,
          size: buffer?.byteLength || fileMeta.size,
          isLazy: false,
          type: 'excel',
          lastModified: Date.now(),
        };

        let savedToDb = false;
        try {
          const res = await axiosInstance.patch(
            `/api/sheets/${encodeURIComponent(sheetKey)}/deliverable`,
            {
              rowId,
              fileIndex,
              file: updatedFile,
            }
          );
          if (res?.data?.success) {
            savedToDb = true;
          }
        } catch (patchErr) {
          // If the PTM sheet row isn't in DB yet (404), keep draft & sync to open PTM tab
          if (patchErr?.response?.status !== 404) {
            throw patchErr;
          }
        }

        if (!savedToDb) {
          try {
            localStorage.setItem(
              `ptm_excel_draft_${sheetKey}_${rowId}_${fileIndex}`,
              JSON.stringify(updatedFile)
            );
          } catch { /* ignore storage quota */ }
        }

        setFileMeta(updatedFile);

        // Notify any open PTM tab/iframe so it updates immediately without reload
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            const channel = new BroadcastChannel('ptm-deliverable-sync');
            channel.postMessage({
              type: 'ptm-deliverable-updated',
              sheetKey,
              rowId,
              fileIndex,
              file: updatedFile,
            });
            channel.close();
          }
        } catch { /* ignore broadcast errors */ }

        toast.success('Saved changes to PTM! Returning to PTM sheet...');

        if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = setTimeout(() => {
          window.close();
          setTimeout(() => {
            if (!window.closed) {
              navigate(returnTo, { replace: true });
            }
          }, 150);
        }, 2000);
      } catch (err) {
        console.error('Save To PTM failed:', err);
        toast.error(err?.response?.data?.message || err?.message || 'Failed to save changes to PTM.');
      } finally {
        setIsSaving(false);
      }
    },
    [sheetKey, rowId, fileIndex, fileMeta, navigate, returnTo]
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-[#217346] text-white px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => window.close()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
            title="Close tab and return to PTM"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to PTM</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm font-bold truncate">
                {fileMeta?.name || 'PTM Deliverable Excel Editor'}
              </h1>
              <p className="text-[11px] text-emerald-100">
                Real Excel Editor — Click &quot;Save To PTM&quot; after editing to update the PTM sheet
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Body */}
      <main className="flex-1 p-3 flex flex-col min-h-0">
        {loading ? (
          <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-slate-200 p-8">
            <div className="flex items-center gap-2.5 text-slate-600 text-sm font-medium">
              <Loader2 className="w-5 h-5 animate-spin text-[#217346]" />
              <span>Loading Excel workbook...</span>
            </div>
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center bg-white rounded-xl border border-rose-200 p-8">
            <div className="text-center space-y-2 max-w-md">
              <p className="text-sm font-bold text-rose-700">Unable to open Excel file</p>
              <p className="text-xs text-slate-600">{error}</p>
            </div>
          </div>
        ) : (
          <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <ExcelClone
              initialWorkbookBuffer={workbookBuffer}
              readOnly={isReadOnly}
              onSaveToPtm={isReadOnly ? null : handleSaveToPtm}
              isSavingToPtm={isSaving}
              saveToPtmLabel="Save To PTM"
            />
          </div>
        )}
      </main>
    </div>
  );
}
