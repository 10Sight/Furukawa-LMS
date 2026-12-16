import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { init as initPptxPreview } from 'pptx-preview';
import axiosInstance from '@/services/requests/axiosInstance.js';
import { copyDeliverableToClipboard, getDeliverableDragData } from '@/utils/ptmDeliverableClipboard.js';
import {
  X,
  Download,
  Copy,
  Check,
  FileSpreadsheet,
  FileText,
  Presentation,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  GripVertical,
} from 'lucide-react';

function dataUrlToUint8Array(dataUrl) {
  const str = String(dataUrl || '');
  const commaIdx = str.indexOf(',');
  const base64 = commaIdx >= 0 ? str.slice(commaIdx + 1) : str;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getColLetter(index) {
  let n = index;
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export default function PTMDeliverablePreviewModal({
  isOpen,
  file,
  onClose,
  onSaveFile,
  readOnly = false,
  editHref = '',
  onBeforeOpenEdit = null,
  sheetKey = '',
  rowId = '',
  fileIndex = 0,
}) {
  const [excelSheets, setExcelSheets] = useState([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [activeCell, setActiveCell] = useState(null); // { r, c }
  const [excelError, setExcelError] = useState('');
  const [pdfBlobUrl, setPdfBlobUrl] = useState('');
  const [pptBuffer, setPptBuffer] = useState(null);
  const [pptError, setPptError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [resolvedFile, setResolvedFile] = useState(file);
  const [loadingFile, setLoadingFile] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isFullDisplay, setIsFullDisplay] = useState(false);
  const copyTimerRef = useRef(null);
  const pptContainerRef = useRef(null);
  const pptPreviewerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const activeFile = resolvedFile || file;

  const fileType = useMemo(() => {
    if (!activeFile) return '';
    if (activeFile.type) return activeFile.type;
    const name = String(activeFile.name || '').toLowerCase();
    if (/\.pdf$/i.test(name)) return 'pdf';
    if (/\.(xlsx?|csv)$/i.test(name)) return 'excel';
    if (/\.pptx?$/i.test(name)) return 'ppt';
    return 'image';
  }, [activeFile]);

  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke = '';

    setZoom(1);
    setExcelSheets([]);
    setActiveSheetIdx(0);
    setActiveCell(null);
    setExcelError('');
    setPdfBlobUrl('');
    setPptBuffer(null);
    setPptError('');
    setResolvedFile(file);
    setCopied(false);
    setIsFullDisplay(false);

    if (!isOpen || !file) {
      setLoadingFile(false);
      return undefined;
    }

    async function loadAndParse() {
      let targetFile = file;
      if ((file.isLazy || !file.url) && sheetKey && rowId) {
        setLoadingFile(true);
        try {
          const res = await axiosInstance.get(
            `/api/sheets/${encodeURIComponent(sheetKey)}/deliverable`,
            { params: { rowId, fileIndex } }
          );
          if (res?.data?.data?.file) {
            targetFile = res.data.data.file;
            if (!cancelled) setResolvedFile(targetFile);
          }
        } catch (err) {
          console.warn('Could not lazy-load deliverable:', err);
        }
      }

      if (cancelled || !targetFile?.url) {
        if (!cancelled) setLoadingFile(false);
        return;
      }

      const detectedType = targetFile.type || (() => {
        const name = String(targetFile.name || '').toLowerCase();
        if (/\.pdf$/i.test(name)) return 'pdf';
        if (/\.(xlsx?|csv)$/i.test(name)) return 'excel';
        if (/\.pptx?$/i.test(name)) return 'ppt';
        return 'image';
      })();

      if (detectedType === 'excel') {
        setLoadingFile(true);
        try {
          let workbook;
          if (String(targetFile.url).startsWith('data:')) {
            const bytes = dataUrlToUint8Array(targetFile.url);
            workbook = XLSX.read(bytes, { type: 'array' });
          } else {
            const resp = await fetch(targetFile.url);
            if (!resp.ok) throw new Error('Failed to fetch Excel file');
            const buf = await resp.arrayBuffer();
            workbook = XLSX.read(new Uint8Array(buf), { type: 'array' });
          }
          if (cancelled) return;
          const parsed = workbook.SheetNames.map((sheetName) => {
            const sheet = workbook.Sheets[sheetName];
            const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            const maxCols = Math.max(8, ...rawRows.map((r) => (Array.isArray(r) ? r.length : 0)));
            const normalizedRows = rawRows.length > 0
              ? rawRows.map((r) => {
                const arr = Array.isArray(r) ? r.map((v) => (v === null || v === undefined ? '' : String(v))) : [];
                while (arr.length < maxCols) arr.push('');
                return arr;
              })
              : Array.from({ length: 10 }, () => Array(maxCols).fill(''));
            return { name: sheetName, rows: normalizedRows };
          });
          setExcelSheets(parsed);
        } catch (err) {
          console.warn('Could not parse Excel preview:', err);
          if (!cancelled) {
            setExcelError('Unable to parse this spreadsheet for preview. You can still download it.');
          }
        } finally {
          if (!cancelled) setLoadingFile(false);
        }
        return;
      }

      if (detectedType === 'ppt') {
        const fileName = String(targetFile.name || '').toLowerCase();
        const urlStr = String(targetFile.url || '');
        const isLegacyPpt = /\.ppt$/i.test(fileName) && !urlStr.includes('presentationml');
        if (isLegacyPpt) {
          if (!cancelled) {
            setPptError('Legacy .ppt files cannot be rendered inline in the browser. Download the file to view it in PowerPoint.');
            setLoadingFile(false);
          }
          return;
        }
        setLoadingFile(true);
        try {
          let buf;
          if (urlStr.startsWith('data:')) {
            buf = dataUrlToUint8Array(urlStr).buffer;
          } else {
            const resp = await fetch(urlStr);
            if (!resp.ok) throw new Error('Failed to fetch PowerPoint file');
            buf = await resp.arrayBuffer();
          }
          if (!cancelled) {
            setPptBuffer(buf);
          }
        } catch (err) {
          console.warn('Could not load PPTX preview:', err);
          if (!cancelled) {
            setPptError('Unable to load this presentation for preview. You can still download it.');
          }
        } finally {
          if (!cancelled) setLoadingFile(false);
        }
        return;
      }

      if (detectedType === 'pdf' && String(targetFile.url).startsWith('data:')) {
        try {
          const bytes = dataUrlToUint8Array(targetFile.url);
          const blob = new Blob([bytes], { type: 'application/pdf' });
          objectUrlToRevoke = URL.createObjectURL(blob);
          if (!cancelled) setPdfBlobUrl(objectUrlToRevoke);
        } catch (err) {
          console.warn('Could not create PDF blob URL:', err);
        }
      }
      if (!cancelled) setLoadingFile(false);
    }

    loadAndParse();

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [isOpen, file, sheetKey, rowId, fileIndex]);

  useEffect(() => {
    if (!isOpen || loadingFile || fileType !== 'ppt' || !pptBuffer || pptError) return undefined;
    const container = pptContainerRef.current;
    if (!container) return undefined;

    let cancelled = false;
    let resizeTimer = null;

    const renderPptx = () => {
      if (cancelled) return;
      try {
        pptPreviewerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      pptPreviewerRef.current = null;
      container.innerHTML = '';

      const horizontalPad = isFullDisplay ? 64 : 32;
      const maxSlideW = isFullDisplay ? 1360 : 900;
      const containerWidth = container.clientWidth ? container.clientWidth - horizontalPad : 860;
      const slideWidth = Math.max(320, Math.min(maxSlideW, containerWidth));
      const slideHeight = Math.round(slideWidth * 0.5625);

      const previewer = initPptxPreview(container, {
        width: slideWidth,
        height: slideHeight,
        mode: 'list',
      });
      pptPreviewerRef.current = previewer;

      previewer.preview(pptBuffer).catch((err) => {
        console.warn('Could not render PPTX preview:', err);
        if (!cancelled) {
          setPptError('Unable to render this PowerPoint presentation inline. You can still download it.');
        }
      });
    };

    renderPptx();

    let lastWidth = container.clientWidth;
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          const nextWidth = container.clientWidth;
          if (!nextWidth || Math.abs(nextWidth - lastWidth) < 24) return;
          lastWidth = nextWidth;
          if (resizeTimer) clearTimeout(resizeTimer);
          resizeTimer = setTimeout(renderPptx, 140);
        })
      : null;
    if (observer) observer.observe(container);

    return () => {
      cancelled = true;
      if (resizeTimer) clearTimeout(resizeTimer);
      observer?.disconnect();
      try {
        pptPreviewerRef.current?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      pptPreviewerRef.current = null;
      if (container) container.innerHTML = '';
    };
  }, [isOpen, loadingFile, fileType, pptBuffer, pptError, isFullDisplay]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !file) return null;

  const currentSheet = excelSheets[activeSheetIdx] || { name: 'Sheet1', rows: [] };
  const colCount = Math.max(1, ...(currentSheet.rows || []).map((r) => r.length));

  const updateCurrentSheetRows = (updater) => {
    setExcelSheets((prev) =>
      prev.map((sheet, idx) =>
        idx === activeSheetIdx ? { ...sheet, rows: updater(sheet.rows) } : sheet
      )
    );
  };

  const handleCellChange = (rIdx, cIdx, val) => {
    if (readOnly) return;
    updateCurrentSheetRows((rows) => {
      const next = rows.map((r) => [...r]);
      next[rIdx][cIdx] = val;
      return next;
    });
  };

  const handleAddRow = () => {
    if (readOnly) return;
    updateCurrentSheetRows((rows) => [...rows, Array(colCount).fill('')]);
  };

  const handleAddCol = () => {
    if (readOnly) return;
    updateCurrentSheetRows((rows) => rows.map((r) => [...r, '']));
  };

  const handleDeleteRow = () => {
    if (readOnly || !activeCell) return;
    updateCurrentSheetRows((rows) => {
      if (rows.length <= 1) return rows;
      return rows.filter((_, idx) => idx !== activeCell.r);
    });
    setActiveCell(null);
  };

  const buildWorkbookDataUrl = () => {
    const wb = XLSX.utils.book_new();
    excelSheets.forEach((s, idx) => {
      const ws = XLSX.utils.aoa_to_sheet(s.rows || []);
      XLSX.utils.book_append_sheet(wb, ws, s.name || `Sheet${idx + 1}`);
    });
    const isCsv = /\.csv$/i.test(file.name || '');
    if (isCsv) {
      const firstWs = wb.Sheets[wb.SheetNames[0]];
      const csv = XLSX.utils.sheet_to_csv(firstWs);
      return {
        url: 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv),
        name: file.name,
      };
    }
    const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    return {
      url: `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${base64}`,
      name: file.name || 'deliverable.xlsx',
    };
  };

  const handleSaveExcel = () => {
    if (readOnly || !onSaveFile) return;
    const { url, name } = buildWorkbookDataUrl();
    onSaveFile({
      ...file,
      name,
      url,
      type: 'excel',
      lastModified: Date.now(),
    });
    onClose?.();
  };

  const handleCopyFile = async () => {
    if (!activeFile) return;
    try {
      await copyDeliverableToClipboard(activeFile, {
        sheetKey,
        rowId,
        fileIndex,
      });
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Could not copy deliverable from preview modal:', err);
      window.alert(err?.message || 'Unable to copy attachment to clipboard.');
    }
  };

  const handleDownload = () => {
    let href = pdfBlobUrl || activeFile.url;
    let downloadName = activeFile.name || 'deliverable';
    if (fileType === 'excel' && excelSheets.length > 0 && !excelError) {
      const built = buildWorkbookDataUrl();
      href = built.url;
      downloadName = built.name;
    }
    const link = document.createElement('a');
    link.href = href;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isExcel = fileType === 'excel';
  const isExpanded = isExcel || isFullDisplay;
  const activeCellRef = activeCell ? `${getColLetter(activeCell.c)}${activeCell.r + 1}` : '—';
  const activeCellValue =
    activeCell && currentSheet.rows?.[activeCell.r]
      ? currentSheet.rows[activeCell.r][activeCell.c] ?? ''
      : '';

  const modalContent = (
    <div
      className={`fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center ${isExpanded ? 'p-0' : 'p-4'
        } animate-in fade-in duration-150`}
      onClick={onClose}
    >
      <div
        className={`bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in zoom-in-95 duration-150 ${isExpanded ? 'w-screen h-screen rounded-none' : 'rounded-2xl w-full max-w-5xl max-h-[90vh]'
          }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`px-4 py-2.5 border-b flex items-center justify-between gap-3 shrink-0 ${
            isExcel
              ? 'bg-[#217346] text-white border-[#1a5c38]'
              : isFullDisplay
                ? 'bg-slate-950 text-white border-slate-800 px-5 py-3'
                : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div
            draggable={Boolean(activeFile?.url)}
            onDragStart={(e) => {
              const drag = getDeliverableDragData(activeFile);
              if (!drag) return;
              e.dataTransfer.setData('DownloadURL', drag.downloadUrl);
              e.dataTransfer.setData('text/plain', drag.fileName);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            title={activeFile?.url ? 'Drag to attach file in WhatsApp, Mail, or Desktop' : undefined}
            className={`flex items-center gap-2.5 min-w-0 ${activeFile?.url ? 'cursor-grab active:cursor-grabbing' : ''}`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isExcel
                  ? 'bg-white/15 text-white'
                  : isFullDisplay
                    ? 'bg-slate-800 border border-slate-700'
                    : 'bg-white border border-slate-200'
              }`}
            >
              {isExcel ? (
                <FileSpreadsheet className="w-4 h-4 text-white" />
              ) : fileType === 'pdf' ? (
                <FileText className="w-4 h-4 text-rose-500" />
              ) : fileType === 'ppt' ? (
                <Presentation className="w-4 h-4 text-amber-500" />
              ) : (
                <ImageIcon className="w-4 h-4 text-blue-500" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className={`text-sm font-bold truncate ${isExcel || isFullDisplay ? 'text-white' : 'text-slate-800'}`}>
                {file.name || 'Deliverable Preview'}
              </h3>
              <p className={`text-[11px] uppercase font-semibold tracking-wide ${
                isExcel
                  ? 'text-emerald-100'
                  : isFullDisplay
                    ? 'text-slate-400'
                    : 'text-slate-500'
              }`}>
                {isExcel ? 'Excel Viewer' : `${fileType} preview${isFullDisplay ? ' • Full Display' : ''}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isExcel && !excelError && !readOnly && editHref && (
              <a
                href={editHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={async (e) => {
                  if (typeof onBeforeOpenEdit === 'function') {
                    e.preventDefault();
                    try {
                      await onBeforeOpenEdit();
                    } catch (err) {
                      console.warn('Pre-save before opening Real Excel failed:', err);
                    }
                    window.open(editHref, '_blank', 'noopener,noreferrer');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#217346] hover:bg-emerald-50 text-xs font-bold cursor-pointer shadow-xs no-underline"
                title="Open in Real Excel Editor"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Edit</span>
              </a>
            )}
            {fileType === 'image' && (
              <div className={`flex items-center gap-1 rounded-lg border px-1.5 py-1 ${
                isFullDisplay ? 'border-slate-700 bg-slate-800/90' : 'border-slate-200 bg-white'
              }`}>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}
                  className={`p-1 rounded cursor-pointer ${isFullDisplay ? 'text-slate-200 hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100'}`}
                  title="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className={`text-xs font-mono font-semibold px-1 min-w-[44px] text-center ${
                  isFullDisplay ? 'text-slate-200' : 'text-slate-700'
                }`}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                  className={`p-1 rounded cursor-pointer ${isFullDisplay ? 'text-slate-200 hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100'}`}
                  title="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className={`p-1 rounded cursor-pointer ${isFullDisplay ? 'text-slate-200 hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100'}`}
                  title="Reset zoom"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {!isExcel && activeFile?.url && (
              <div
                draggable
                onDragStart={(e) => {
                  const drag = getDeliverableDragData(activeFile);
                  if (!drag) return;
                  e.dataTransfer.setData('DownloadURL', drag.downloadUrl);
                  e.dataTransfer.setData('text/plain', drag.fileName);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                title="Drag this file into WhatsApp, Mail, or Desktop"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-grab active:cursor-grabbing shadow-xs select-none ${
                  isFullDisplay
                    ? 'bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-200'
                    : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <GripVertical className={`w-3.5 h-3.5 ${isFullDisplay ? 'text-slate-400' : 'text-slate-400'}`} />
                <span>Drag File</span>
              </div>
            )}
            {!isExcel && (
              <button
                type="button"
                onClick={() => setIsFullDisplay((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition-colors ${isFullDisplay
                  ? 'bg-white/15 hover:bg-white/25 text-white border border-white/15'
                  : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                title={isFullDisplay ? 'Exit Full Display' : 'Full Display'}
              >
                {isFullDisplay ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{isFullDisplay ? 'Exit Full' : 'Full Display'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyFile}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition-colors ${isExcel
                ? 'bg-white/15 hover:bg-white/25 text-white'
                : copied
                  ? 'bg-emerald-600 text-white'
                  : isFullDisplay
                    ? 'bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-200'
                    : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              title="Copy attachment in uploaded format"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shadow-xs ${isExcel ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg cursor-pointer ${
                isExcel
                  ? 'text-white/80 hover:text-white hover:bg-white/20'
                  : isFullDisplay
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70'
              }`}
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Excel Formula Bar */}
        {isExcel && !excelError && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#F3F4F6] border-b border-slate-300 text-xs">
            <div className="w-16 px-2 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-slate-700 text-center shrink-0">
              {activeCellRef}
            </div>
            <span className="font-serif italic text-slate-500 font-bold select-none px-1">fx</span>
            <input
              type="text"
              readOnly
              value={activeCellValue}
              placeholder={activeCell ? '' : 'Click any cell to view'}
              className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs text-slate-800 outline-none"
            />
          </div>
        )}

        {/* Body */}
        <div
          className={`flex-1 overflow-auto ${
            isExcel
              ? 'bg-white p-0 flex flex-col'
              : isFullDisplay
                ? `${fileType === 'pdf' ? 'p-0' : 'p-4 sm:p-6'} bg-slate-900 flex flex-col min-h-0`
                : 'min-h-[380px] bg-slate-100/70 p-4'
          }`}
        >
          {loadingFile ? (
            <div className={`w-full h-full min-h-[340px] flex flex-col items-center justify-center gap-2 ${isFullDisplay ? 'text-slate-300' : 'text-slate-500'}`}>
              <Loader2 className="w-7 h-7 animate-spin text-blue-500" />
              <span className="text-xs font-medium">Loading file preview...</span>
            </div>
          ) : (
            <>
              {fileType === 'image' && (
                <div className={`w-full h-full flex overflow-auto ${isFullDisplay ? 'p-2' : ''}`}>
                  <img
                    src={activeFile.url}
                    alt={activeFile.name || 'Uploaded deliverable'}
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                    className={`m-auto max-w-full ${isFullDisplay ? 'max-h-full shadow-2xl' : 'max-h-[72vh] shadow-md'} object-contain rounded-lg bg-white transition-transform duration-150`}
                  />
                </div>
              )}

              {fileType === 'pdf' && (
                <iframe
                  src={pdfBlobUrl || activeFile.url}
                  title={activeFile.name || 'PDF Preview'}
                  className={`w-full ${isFullDisplay ? 'flex-1 h-full min-h-0 rounded-none border-0' : 'h-[72vh] rounded-lg border border-slate-200'} bg-white`}
                />
              )}

          {fileType === 'ppt' && (
            pptError || !pptBuffer ? (
              <div className={`w-full ${isFullDisplay ? 'flex-1 h-full rounded-2xl border border-slate-700/80 bg-slate-800/70' : 'min-h-[340px] rounded-xl border border-amber-200 bg-white'} flex flex-col items-center justify-center p-8 text-center shadow-xs`}>
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${
                  isFullDisplay ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400' : 'bg-amber-50 border border-amber-200 text-amber-600'
                }`}>
                  <Presentation className="w-8 h-8" />
                </div>
                <h4 className={`text-base font-bold max-w-md truncate ${isFullDisplay ? 'text-white' : 'text-slate-800'}`}>
                  {file.name || 'PowerPoint Presentation'}
                </h4>
                <p className={`mt-1.5 text-xs max-w-md ${isFullDisplay ? 'text-slate-300' : 'text-slate-500'}`}>
                  {pptError || 'PowerPoint presentations (.ppt / .pptx) cannot be rendered inline in the browser. Download the file to view it in PowerPoint.'}
                </p>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer shadow-xs"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PPT</span>
                </button>
              </div>
            ) : (
              <div
                ref={pptContainerRef}
                className={`w-full ${
                  isFullDisplay
                    ? 'flex-1 h-full min-h-0 rounded-none border-0 bg-slate-900 p-2 sm:p-4 overflow-auto [&_.pptx-preview-wrapper]:mx-auto [&_.pptx-preview-wrapper]:rounded-xl [&_.pptx-preview-wrapper]:shadow-2xl [&_.pptx-preview-wrapper]:bg-white'
                    : 'h-[72vh] rounded-lg border border-slate-200 overflow-auto bg-slate-50 p-3 [&_.pptx-preview-wrapper]:mx-auto'
                }`}
              />
            )
          )}

          {isExcel && (
            <>
              {excelError ? (
                <div className="p-8 text-center text-sm text-rose-600 font-medium">{excelError}</div>
              ) : (
                <div className="flex-1 overflow-auto bg-white">
                  <table className="border-collapse text-xs select-none min-w-full">
                    <thead className="sticky top-0 z-10 bg-[#E9ECEF]">
                      <tr>
                        <th className="sticky left-0 z-20 w-10 min-w-[40px] border border-slate-300 bg-[#E9ECEF] py-1 text-center text-[11px] font-bold text-slate-500" />
                        {Array.from({ length: colCount }, (_, cIdx) => (
                          <th
                            key={cIdx}
                            className={`border border-slate-300 px-2 py-1 text-center text-[11px] font-bold min-w-[120px] ${activeCell?.c === cIdx ? 'bg-[#D3E3FD] text-[#1A56DB]' : 'text-slate-600'
                              }`}
                          >
                            {getColLetter(cIdx)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {currentSheet.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          <td
                            className={`sticky left-0 z-10 border border-slate-300 px-2 py-1 text-center text-[11px] font-mono font-semibold w-10 ${activeCell?.r === rIdx ? 'bg-[#D3E3FD] text-[#1A56DB]' : 'bg-[#F8F9FA] text-slate-500'
                              }`}
                          >
                            {rIdx + 1}
                          </td>
                          {Array.from({ length: colCount }, (_, cIdx) => {
                            const isSelected = activeCell?.r === rIdx && activeCell?.c === cIdx;
                            return (
                              <td
                                key={cIdx}
                                className={`border border-slate-300 p-0 min-w-[120px] ${isSelected ? 'ring-2 ring-inset ring-[#217346] bg-emerald-50/20' : 'bg-white'
                                  } ${rIdx === 0 ? 'font-bold bg-slate-50/70' : ''}`}
                                onClick={() => setActiveCell({ r: rIdx, c: cIdx })}
                              >
                                <input
                                  type="text"
                                  readOnly
                                  value={row[cIdx] ?? ''}
                                  onFocus={() => setActiveCell({ r: rIdx, c: cIdx })}
                                  className="w-full h-full px-2 py-1.5 text-xs text-slate-800 bg-transparent outline-none cursor-default"
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Bottom Excel Sheet Tabs */}
              {excelSheets.length > 0 && (
                <div className="flex items-center gap-1 px-3 py-1.5 bg-[#F3F4F6] border-t border-slate-300 overflow-x-auto shrink-0">
                  {excelSheets.map((s, idx) => (
                    <button
                      key={s.name || idx}
                      type="button"
                      onClick={() => {
                        setActiveSheetIdx(idx);
                        setActiveCell(null);
                      }}
                      className={`px-3 py-1 rounded-t-md text-xs font-semibold cursor-pointer whitespace-nowrap border ${idx === activeSheetIdx
                        ? 'bg-white text-[#217346] border-slate-300 border-b-white font-bold'
                        : 'bg-slate-200/70 text-slate-600 border-transparent hover:bg-slate-200'
                        }`}
                    >
                      {s.name || `Sheet ${idx + 1}`}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
