import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import procedureFlowchart from '../../../pages/process-audit/procedureFlowchart.json';

const EMU_PER_PX = 9525;
const APPROVAL_CELL_ADDRESSES = new Set(['D9', 'E9', 'G9']);

function toArgb(hex) {
  const clean = String(hex || '').trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `FF${clean.toUpperCase()}`;
  return null;
}

function mapBorderStyle(border) {
  if (!border) return undefined;
  const styleStr = typeof border === 'string' ? border : border.style || 'thin';
  const colorArgb = toArgb(typeof border === 'object' ? border.color : '#000000') || 'FF000000';
  const valid = ['thin', 'medium', 'thick', 'dotted', 'dashed', 'double'].includes(styleStr)
    ? styleStr
    : 'thin';
  return { style: valid, color: { argb: colorArgb } };
}

function toExcelColWidth(px) {
  return Math.max(8, Math.round((Number(px || 80) / 7.2) * 10) / 10);
}

function toExcelRowHeightPt(px) {
  return Math.max(16, Math.round(Number(px || 20) * 0.75));
}

function excelWidthToPx(chars) {
  return Math.round(chars * 7 + 5);
}

function excelHeightToPx(points) {
  return Math.round((points * 4) / 3);
}

function buildAxisMapper(baseSizes, excelSizes) {
  const baseStarts = [0];
  const excelStarts = [0];
  for (let i = 0; i < baseSizes.length; i += 1) {
    baseStarts.push(baseStarts[i] + Number(baseSizes[i] || 0));
    excelStarts.push(excelStarts[i] + Number(excelSizes[i] || 0));
  }
  const mapCoord = (val) => {
    if (baseSizes.length === 0) return val;
    if (val <= 0) return val;
    for (let i = 0; i < baseSizes.length; i += 1) {
      const b0 = baseStarts[i];
      const b1 = baseStarts[i + 1];
      if (val <= b1 || i === baseSizes.length - 1) {
        const span = b1 - b0 || 1;
        const ratio = (val - b0) / span;
        return excelStarts[i] + ratio * (excelStarts[i + 1] - excelStarts[i]);
      }
    }
    return val;
  };
  return { baseStarts, excelStarts, mapCoord };
}

function findBandAnchor(starts, coord) {
  let idx = 0;
  for (let i = 0; i < starts.length - 1; i += 1) {
    if (coord >= starts[i]) idx = i;
    else break;
  }
  return { index: idx, offsetPx: Math.max(0, coord - starts[idx]) };
}

function wrapCanvasLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawArrowHead(ctx, fromX, fromY, toX, toY, color, size = 7) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  ctx.save();
  ctx.translate(toX, toY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.5);
  ctx.lineTo(-size, size * 0.5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

async function renderProcedureFlowchartImage(form) {
  if (typeof document === 'undefined') return null;
  const items = Array.isArray(procedureFlowchart?.items) ? procedureFlowchart.items : [];
  if (items.length === 0) return null;

  const baseCols = Array.isArray(form?.columnWidths) ? form.columnWidths : [];
  const baseRows = Array.isArray(form?.rowHeights) ? form.rowHeights : [];
  const excelColsPx = baseCols.map((px) => excelWidthToPx(toExcelColWidth(px)));
  const excelRowsPx = baseRows.map((px) => excelHeightToPx(toExcelRowHeightPt(px)));

  const xMapper = buildAxisMapper(baseCols, excelColsPx);
  const yMapper = buildAxisMapper(baseRows, excelRowsPx);

  const totalBaseW = xMapper.baseStarts[xMapper.baseStarts.length - 1] || 1800;
  const totalBaseH = yMapper.baseStarts[yMapper.baseStarts.length - 1] || 3704;

  const visibleItems = items.filter(
    (item) =>
      item.x < totalBaseW &&
      item.y < totalBaseH &&
      item.x + item.width > 0 &&
      item.y + item.height > 0
  );
  if (visibleItems.length === 0) return null;

  const mappedShapes = visibleItems.map((item) => {
    const x1 = xMapper.mapCoord(item.x);
    const y1 = yMapper.mapCoord(item.y);
    const x2 = xMapper.mapCoord(item.x + item.width);
    const y2 = yMapper.mapCoord(item.y + item.height);
    if (item.kind === 'connector') {
      let pts;
      if (String(item.geometry || '').startsWith('bentConnector')) {
        const reversed = item.rotation === 180;
        const startX = xMapper.mapCoord(reversed ? item.endX : item.startX);
        const startY = yMapper.mapCoord(reversed ? item.endY : item.startY);
        const endX = xMapper.mapCoord(reversed ? item.startX : item.endX);
        const endY = yMapper.mapCoord(reversed ? item.startY : item.endY);
        if (item.name === 'AutoShape 86') {
          const outerX = xMapper.mapCoord(288);
          const actualStartY = yMapper.mapCoord(1260.611);
          pts = [
            [startX, actualStartY],
            [outerX, actualStartY],
            [outerX, endY],
            [endX, endY],
          ];
        } else if (item.name === 'AutoShape 87') {
          const outerX = xMapper.mapCoord(288);
          const actualStartY = yMapper.mapCoord(1896.333);
          pts = [
            [startX, actualStartY],
            [outerX, actualStartY],
            [outerX, endY],
            [endX, endY],
          ];
        } else {
          const midY = startY + (endY - startY) * 0.5;
          pts = [
            [startX, startY],
            [startX, midY],
            [endX, midY],
            [endX, endY],
          ];
        }
      } else {
        pts = [
          [xMapper.mapCoord(item.startX), yMapper.mapCoord(item.startY)],
          [xMapper.mapCoord(item.endX), yMapper.mapCoord(item.endY)],
        ];
      }
      return { item, x1, y1, x2, y2, pts };
    }
    return { item, x1, y1, x2, y2, pts: null };
  });

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const m of mappedShapes) {
    if (m.pts) {
      for (const [px, py] of m.pts) {
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
      }
    } else {
      minX = Math.min(minX, m.x1);
      minY = Math.min(minY, m.y1);
      maxX = Math.max(maxX, m.x2);
      maxY = Math.max(maxY, m.y2);
    }
  }

  const pad = 6;
  const originX = Math.max(0, minX - pad);
  const originY = Math.max(0, minY - pad);
  const width = Math.max(20, Math.ceil(maxX + pad - originX));
  const height = Math.max(20, Math.ceil(maxY + pad - originY));

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, width, height);

  for (const { item, x1, y1, x2, y2, pts } of mappedShapes) {
    const strokeColor = item.stroke || '#000000';
    const strokeW = item.strokeWidth || 1;

    if (item.kind === 'connector' && pts && pts.length >= 2) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0][0] - originX, pts[0][1] - originY);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i][0] - originX, pts[i][1] - originY);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeW;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      if (item.arrowEnd) {
        const last = pts[pts.length - 1];
        const prev = pts[pts.length - 2];
        drawArrowHead(ctx, prev[0] - originX, prev[1] - originY, last[0] - originX, last[1] - originY, strokeColor);
      }
      if (item.arrowStart) {
        const first = pts[0];
        const second = pts[1];
        drawArrowHead(ctx, second[0] - originX, second[1] - originY, first[0] - originX, first[1] - originY, strokeColor);
      }
      ctx.restore();
      continue;
    }

    const bx = x1 - originX;
    const by = y1 - originY;
    const bw = Math.max(1, x2 - x1);
    const bh = Math.max(1, y2 - y1);
    const cx = bx + bw / 2;
    const cy = by + bh / 2;

    ctx.save();
    if (item.rotation) {
      ctx.translate(cx, cy);
      ctx.rotate((item.rotation * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }

    ctx.beginPath();
    if (item.geometry === 'diamond') {
      ctx.moveTo(cx, by);
      ctx.lineTo(bx + bw, cy);
      ctx.lineTo(cx, by + bh);
      ctx.lineTo(bx, cy);
      ctx.closePath();
    } else if (item.geometry === 'ellipse' || item.geometry === 'arc') {
      ctx.ellipse(cx, cy, bw / 2, bh / 2, 0, 0, Math.PI * 2);
    } else {
      ctx.rect(bx, by, bw, bh);
    }

    if (item.fill && item.fill !== 'none') {
      ctx.fillStyle = item.fill;
      ctx.fill();
    }
    if (item.stroke && item.stroke !== 'none' && strokeW > 0) {
      ctx.strokeStyle = item.stroke;
      ctx.lineWidth = strokeW;
      ctx.stroke();
    }

    if (item.text) {
      const padArr = Array.isArray(item.padding) ? item.padding : [2, 2, 2, 2];
      const pt = padArr[0] || 0;
      const pr = padArr[1] || 0;
      const pb = padArr[2] || 0;
      const pl = padArr[3] || 0;
      const fontPt = Number(item.fontSize || 11);
      const fontPx = fontPt * 1.25;
      const fontFamily = item.fontName || 'Arial';
      ctx.font = `${item.italic ? 'italic ' : ''}${item.bold ? 'bold ' : ''}${fontPx}px ${fontFamily}, sans-serif`;
      ctx.fillStyle = item.textColor || '#000000';
      ctx.textBaseline = 'top';

      const availW = Math.max(10, bw - pl - pr - (item.geometry === 'diamond' ? bw * 0.2 : 0));
      const lines = wrapCanvasLines(ctx, item.text, availW);
      const lineHeight = fontPx * 1.22;
      const totalTextH = lines.length * lineHeight;

      let startY;
      if (item.textAnchor === 'ctr') {
        startY = by + pt + Math.max(0, (bh - pt - pb - totalTextH) / 2);
      } else if (item.textAnchor === 'b') {
        startY = by + bh - pb - totalTextH;
      } else {
        startY = by + pt;
      }

      const align = item.textAlign || 'left';
      ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
      const textX =
        align === 'center'
          ? bx + bw / 2
          : align === 'right'
          ? bx + bw - pr
          : bx + pl + (item.geometry === 'diamond' ? bw * 0.1 : 0);

      for (let li = 0; li < lines.length; li += 1) {
        ctx.fillText(lines[li], textX, startY + li * lineHeight);
      }
    }

    ctx.restore();
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  const arrayBuf = await blob.arrayBuffer();
  const colAnchor = findBandAnchor(xMapper.excelStarts, originX);
  const rowAnchor = findBandAnchor(yMapper.excelStarts, originY);

  return {
    buffer: new Uint8Array(arrayBuf),
    tlCol: colAnchor.index,
    tlColOffPx: colAnchor.offsetPx,
    tlRow: rowAnchor.index,
    tlRowOffPx: rowAnchor.offsetPx,
    width,
    height,
  };
}

/**
 * Converts the Procedure Audit form definition + current values into an .xlsx ArrayBuffer
 * for editing in the Real Excel Editor (ExcelClone).
 */
export async function buildProcedureWorkbookBuffer(form, values = {}, options = {}) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Procedure Audit');
  const clearApprovals = options.clearApprovals !== false;

  if (Array.isArray(form?.columnWidths)) {
    form.columnWidths.forEach((px, idx) => {
      const col = ws.getColumn(idx + 1);
      col.width = toExcelColWidth(px);
    });
  }

  if (Array.isArray(form?.rowHeights)) {
    form.rowHeights.forEach((px, idx) => {
      const row = ws.getRow(idx + 1);
      row.height = toExcelRowHeightPt(px);
    });
  }

  const styles = Array.isArray(form?.styles) ? form.styles : [];
  const cells = Array.isArray(form?.cells) ? form.cells : [];

  for (const entry of cells) {
    const [address, defaultVal, styleIdx] = entry;
    if (!address) continue;
    const rawVal =
      clearApprovals && APPROVAL_CELL_ADDRESSES.has(address)
        ? ''
        : values[address] !== undefined
        ? values[address]
        : defaultVal;
    const cell = ws.getCell(address);
    cell.value = rawVal === null || rawVal === undefined ? '' : rawVal;

    const st = styles[styleIdx] || {};
    const fontColor = toArgb(st.fontColor);
    const fillColor = toArgb(st.fill);
    cell.font = {
      name: st.fontName || 'Calibri',
      size: st.fontSize || 11,
      bold: Boolean(st.bold),
      italic: Boolean(st.italic),
      underline: Boolean(st.underline),
      strike: Boolean(st.strike),
      ...(fontColor && fontColor !== 'FFFFFFFF' ? { color: { argb: fontColor } } : {}),
    };
    cell.alignment = {
      horizontal: st.horizontal && st.horizontal !== 'general' ? st.horizontal : undefined,
      vertical: st.vertical || 'middle',
      wrapText: Boolean(st.wrap),
    };
    if (fillColor && fillColor !== 'FFFFFFFF') {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: fillColor },
      };
    }
    const border = {};
    if (st.borderLeft) border.left = mapBorderStyle(st.borderLeft);
    if (st.borderRight) border.right = mapBorderStyle(st.borderRight);
    if (st.borderTop) border.top = mapBorderStyle(st.borderTop);
    if (st.borderBottom) border.bottom = mapBorderStyle(st.borderBottom);
    if (Object.keys(border).length > 0) {
      cell.border = border;
    }
  }

  if (Array.isArray(form?.merges)) {
    for (const range of form.merges) {
      try {
        ws.mergeCells(range);
      } catch {
        // Ignore overlapping merge ranges
      }
    }
  }

  try {
    const flowchartImg = await renderProcedureFlowchartImage(form);
    if (flowchartImg) {
      const imageId = wb.addImage({
        buffer: flowchartImg.buffer,
        extension: 'png',
      });
      ws.addImage(imageId, {
        tl: {
          nativeCol: flowchartImg.tlCol,
          nativeColOff: Math.round(flowchartImg.tlColOffPx * EMU_PER_PX),
          nativeRow: flowchartImg.tlRow,
          nativeRowOff: Math.round(flowchartImg.tlRowOffPx * EMU_PER_PX),
        },
        ext: {
          width: flowchartImg.width,
          height: flowchartImg.height,
        },
      });
    }
  } catch (err) {
    console.warn('Unable to embed Procedure Activity Flow image into Excel workbook:', err);
  }

  return wb.xlsx.writeBuffer();
}

/**
 * Extracts updated cell values from an edited .xlsx ArrayBuffer back into
 * Procedure Audit docValues, preserving internal metadata & signature-locked cells.
 */
export function extractProcedureValuesFromBuffer(buffer, form, prevValues = {}) {
  const wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  const ws = firstSheetName ? wb.Sheets[firstSheetName] : null;
  if (!ws) return { nextValues: { ...prevValues }, changedCount: 0 };

  const nextValues = { ...prevValues };
  const protectedKeys = new Set(['D9', 'E9', 'G9']);
  const formCellsMap = new Map();
  for (const entry of form?.cells || []) {
    formCellsMap.set(entry[0], entry[1]);
  }

  let changedCount = 0;

  for (const [address, defaultVal] of formCellsMap.entries()) {
    if (protectedKeys.has(address)) continue;
    const cellObj = ws[address];
    const excelVal = cellObj ? (cellObj.w !== undefined ? cellObj.w : cellObj.v ?? '') : '';
    const prevVal = prevValues[address] !== undefined ? prevValues[address] : (defaultVal ?? '');
    if (String(excelVal) !== String(prevVal)) {
      nextValues[address] = excelVal;
      changedCount += 1;
    }
  }

  return { nextValues, changedCount };
}

const PROC_EXCEL_DB_NAME = 'proc_audit_excel_db';
const PROC_EXCEL_STORE_NAME = 'entries';

function openProcExcelDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(PROC_EXCEL_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROC_EXCEL_STORE_NAME)) {
        db.createObjectStore(PROC_EXCEL_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
  });
}

function idbPut(key, value) {
  return openProcExcelDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(PROC_EXCEL_STORE_NAME, 'readwrite');
        tx.objectStore(PROC_EXCEL_STORE_NAME).put(value, key);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error || new Error('IndexedDB write failed.'));
        };
      })
  );
}

function idbGet(key) {
  return openProcExcelDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(PROC_EXCEL_STORE_NAME, 'readonly');
        const req = tx.objectStore(PROC_EXCEL_STORE_NAME).get(key);
        req.onsuccess = () => {
          db.close();
          resolve(req.result ?? null);
        };
        req.onerror = () => {
          db.close();
          reject(req.error || new Error('IndexedDB read failed.'));
        };
      })
  );
}

function idbDelete(keys) {
  return openProcExcelDb().then(
    (db) =>
      new Promise((resolve) => {
        const tx = db.transaction(PROC_EXCEL_STORE_NAME, 'readwrite');
        const store = tx.objectStore(PROC_EXCEL_STORE_NAME);
        for (const key of keys) {
          store.delete(key);
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      })
  );
}

function purgeLegacyProcExcelLocalStorage() {
  try {
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('proc_audit_excel_draft_') || k.startsWith('proc_audit_excel_saved_'))) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage cleanup errors
  }
}

function base64ToBuf(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function saveProcExcelDraft(draftKey, payload) {
  purgeLegacyProcExcelLocalStorage();
  await idbPut(`draft_${draftKey}`, payload);
}

export async function loadProcExcelDraft(draftKey) {
  const fromIdb = await idbGet(`draft_${draftKey}`);
  if (fromIdb?.buffer) return fromIdb;
  const raw = localStorage.getItem(`proc_audit_excel_draft_${draftKey}`);
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  if (parsed?.base64) {
    return { ...parsed, buffer: base64ToBuf(parsed.base64) };
  }
  return null;
}

export async function saveProcExcelResult(draftKey, buffer) {
  const savedAt = Date.now();
  await idbPut(`saved_${draftKey}`, { buffer, savedAt });
  localStorage.setItem(
    `proc_audit_excel_saved_${draftKey}`,
    JSON.stringify({ idb: true, savedAt })
  );
}

export async function loadProcExcelResult(draftKey) {
  const signalRaw = localStorage.getItem(`proc_audit_excel_saved_${draftKey}`);
  if (!signalRaw) return null;
  const signal = JSON.parse(signalRaw);
  if (signal?.base64) {
    return base64ToBuf(signal.base64);
  }
  const saved = await idbGet(`saved_${draftKey}`);
  return saved?.buffer || null;
}

export async function clearProcExcelEntries(draftKey) {
  try {
    localStorage.removeItem(`proc_audit_excel_saved_${draftKey}`);
    localStorage.removeItem(`proc_audit_excel_draft_${draftKey}`);
  } catch {
    // Ignore
  }
  try {
    await idbDelete([`draft_${draftKey}`, `saved_${draftKey}`]);
  } catch {
    // Ignore
  }
}
