import { useEffect, useState } from 'react';
import {
    Download,
    ExternalLink,
    FileSpreadsheet,
    Loader2,
    Maximize2,
    Minimize2,
    Presentation,
    X,
} from 'lucide-react';

/**
 * Full-display preview modal for QA Lab attachments and documents
 * (PDF, Image, Excel/CSV spreadsheets, and PPT fallback).
 */
export default function QALabFilePreviewModal({ item, onClose }) {
    const [imageActualSize, setImageActualSize] = useState(false);
    const [excelLoading, setExcelLoading] = useState(false);
    const [excelError, setExcelError] = useState('');
    const [excelSheets, setExcelSheets] = useState([]);
    const [activeSheetIdx, setActiveSheetIdx] = useState(0);

    const fmt = String(item?.fmt || '').toUpperCase();
    const resolvedUrl = item?.resolvedUrl || '';

    useEffect(() => {
        setImageActualSize(false);
        setExcelSheets([]);
        setActiveSheetIdx(0);
        setExcelError('');
    }, [resolvedUrl, fmt]);

    useEffect(() => {
        if (!item) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [item, onClose]);

    useEffect(() => {
        if (!item || fmt !== 'EXCEL' || !resolvedUrl) return undefined;
        let cancelled = false;

        async function loadWorkbook() {
            setExcelLoading(true);
            setExcelError('');
            try {
                const [res, XLSX] = await Promise.all([
                    fetch(resolvedUrl, { credentials: 'include' }),
                    import('xlsx'),
                ]);
                if (!res.ok) {
                    throw new Error(`Failed to fetch file (HTTP ${res.status})`);
                }
                const buffer = await res.arrayBuffer();
                const workbook = XLSX.read(buffer, { type: 'array' });
                const parsedSheets = (workbook.SheetNames || []).map((name) => {
                    const sheet = workbook.Sheets[name];
                    const rows = XLSX.utils.sheet_to_json(sheet, {
                        header: 1,
                        defval: '',
                        blankrows: false,
                    });
                    const maxCols = rows.reduce((max, r) => Math.max(max, Array.isArray(r) ? r.length : 0), 0);
                    return { name, rows, maxCols };
                });
                if (!cancelled) {
                    setExcelSheets(parsedSheets);
                    setActiveSheetIdx(0);
                }
            } catch (err) {
                if (!cancelled) {
                    setExcelError(err?.message || 'Unable to preview this spreadsheet inline.');
                }
            } finally {
                if (!cancelled) {
                    setExcelLoading(false);
                }
            }
        }

        loadWorkbook();
        return () => {
            cancelled = true;
        };
    }, [item, fmt, resolvedUrl]);

    if (!item) return null;

    const currentSheet = excelSheets[activeSheetIdx] || null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-xs p-1.5 sm:p-3 no-print"
            onClick={() => onClose?.()}
        >
            <div
                className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[96vw] h-[94vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-white flex-shrink-0">
                    <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                            {item.displayName}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                            {fmt}
                            {item.description ? ` — ${item.description}` : ''}
                        </p>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                        {fmt === 'IMAGE' && (
                            <button
                                type="button"
                                onClick={() => setImageActualSize((prev) => !prev)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                                title={imageActualSize ? 'Fit to screen' : 'View full resolution'}
                            >
                                {imageActualSize ? (
                                    <>
                                        <Minimize2 className="w-3.5 h-3.5" />
                                        <span>Fit Screen</span>
                                    </>
                                ) : (
                                    <>
                                        <Maximize2 className="w-3.5 h-3.5" />
                                        <span>Actual Size</span>
                                    </>
                                )}
                            </button>
                        )}
                        <a
                            href={resolvedUrl}
                            download={item.fileName || item.displayName}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                        </a>
                        <a
                            href={resolvedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                        >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open</span>
                        </a>
                        <button
                            type="button"
                            onClick={() => onClose?.()}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="Close preview"
                            aria-label="Close preview"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Full Display Body */}
                <div className="flex-1 min-h-0 overflow-auto bg-slate-100 flex flex-col">
                    {fmt === 'IMAGE' ? (
                        <div
                            className={`w-full h-full flex ${imageActualSize ? 'items-start justify-start p-3 overflow-auto' : 'items-center justify-center p-2'}`}
                        >
                            <img
                                src={resolvedUrl}
                                alt={item.displayName}
                                className={
                                    imageActualSize
                                        ? 'max-w-none rounded shadow bg-white'
                                        : 'w-full h-full object-contain rounded shadow bg-white'
                                }
                            />
                        </div>
                    ) : fmt === 'PDF' ? (
                        <iframe
                            src={resolvedUrl}
                            title={item.displayName}
                            className="w-full h-full flex-1 border-0 bg-white"
                        />
                    ) : fmt === 'EXCEL' ? (
                        <div className="flex-1 min-h-0 flex flex-col bg-white">
                            {excelLoading ? (
                                <div className="flex-1 flex items-center justify-center gap-2 text-slate-500 text-sm">
                                    <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                                    <span>Loading spreadsheet preview...</span>
                                </div>
                            ) : excelError ? (
                                <div className="flex-1 flex items-center justify-center p-6">
                                    <div className="bg-slate-50 rounded-2xl border border-slate-200 p-8 text-center max-w-md">
                                        <FileSpreadsheet className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
                                        <p className="text-sm font-bold text-slate-800">{item.displayName}</p>
                                        <p className="text-xs text-slate-500 mt-1">{excelError}</p>
                                        <a
                                            href={resolvedUrl}
                                            download={item.fileName || item.displayName}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                                        >
                                            <Download className="w-4 h-4" />
                                            <span>Download EXCEL File</span>
                                        </a>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {excelSheets.length > 1 && (
                                        <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1.5 overflow-x-auto flex-shrink-0">
                                            {excelSheets.map((sh, sIdx) => (
                                                <button
                                                    key={sh.name || sIdx}
                                                    type="button"
                                                    onClick={() => setActiveSheetIdx(sIdx)}
                                                    className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                                        sIdx === activeSheetIdx
                                                            ? 'bg-blue-600 text-white shadow-2xs'
                                                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                                    }`}
                                                >
                                                    {sh.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex-1 min-h-0 overflow-auto p-3">
                                        {currentSheet && currentSheet.rows.length > 0 ? (
                                            <table className="w-full border-collapse text-xs text-slate-800">
                                                <tbody>
                                                    {currentSheet.rows.map((rowArr, rIdx) => (
                                                        <tr
                                                            key={rIdx}
                                                            className={rIdx === 0 ? 'bg-slate-100 font-semibold sticky top-0' : 'hover:bg-blue-50/40'}
                                                        >
                                                            <td className="border border-slate-300 bg-slate-50 text-slate-400 px-2 py-1 text-center w-10 select-none">
                                                                {rIdx + 1}
                                                            </td>
                                                            {Array.from({ length: currentSheet.maxCols }).map((_, cIdx) => (
                                                                <td
                                                                    key={cIdx}
                                                                    className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-wrap align-top"
                                                                >
                                                                    {rowArr[cIdx] !== undefined && rowArr[cIdx] !== null
                                                                        ? String(rowArr[cIdx])
                                                                        : ''}
                                                                </td>
                                                            ))}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        ) : (
                                            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                                                This worksheet is empty.
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="flex-1 flex items-center justify-center p-6">
                            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-lg w-full shadow-xs">
                                <Presentation className="w-12 h-12 text-amber-500 mx-auto mb-3" />
                                <p className="text-base font-bold text-slate-800">{item.displayName}</p>
                                <p className="text-xs text-slate-500 mt-1.5">
                                    {fmt} files cannot be rendered natively in the browser; use Open or Download to view the full presentation.
                                </p>
                                <div className="flex items-center justify-center gap-2.5 mt-5">
                                    <a
                                        href={resolvedUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                                    >
                                        <ExternalLink className="w-4 h-4" />
                                        <span>Open File</span>
                                    </a>
                                    <a
                                        href={resolvedUrl}
                                        download={item.fileName || item.displayName}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                                    >
                                        <Download className="w-4 h-4" />
                                        <span>Download {fmt} File</span>
                                    </a>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
