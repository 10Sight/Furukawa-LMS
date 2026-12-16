import axiosInstance from '@/services/requests/axiosInstance.js';

const PTM_COPIED_DELIVERABLE_KEY = 'ptm_copied_deliverable_item';
let inMemoryCopiedDeliverable = null;

export function saveCopiedDeliverableToAppClipboard(file) {
  if (!file?.url) return null;
  const payload = {
    name: file.name || 'deliverable',
    type: detectDeliverableType(file),
    size: file.size || 0,
    url: file.url,
    lastModified: file.lastModified || Date.now(),
  };
  inMemoryCopiedDeliverable = payload;
  try {
    localStorage.setItem(PTM_COPIED_DELIVERABLE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors; in-memory copy remains available
  }
  return payload;
}

export function readCopiedDeliverableFromAppClipboard() {
  if (inMemoryCopiedDeliverable?.url) {
    return inMemoryCopiedDeliverable;
  }
  try {
    const raw = localStorage.getItem(PTM_COPIED_DELIVERABLE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.url) {
      inMemoryCopiedDeliverable = parsed;
      return parsed;
    }
  } catch {
    // Ignore parse/storage errors
  }
  return null;
}

export function detectDeliverableType(file) {
  if (!file) return '';
  if (file.type && ['image', 'pdf', 'excel', 'ppt'].includes(file.type)) return file.type;
  const mime = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|svg|gif)$/i.test(name)) return 'image';
  if (mime === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf';
  if (/\.(xlsx?|csv)$/i.test(name) || mime.includes('excel') || mime.includes('spreadsheet') || mime.includes('csv')) return 'excel';
  if (/\.(pptx?)$/i.test(name) || mime.includes('powerpoint') || mime.includes('presentation')) return 'ppt';
  return 'image';
}

export function classifyDeliverableFile(file) {
  if (!file) return null;
  const name = String(file.name || '');
  const mime = String(file.type || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|svg)$/i.test(name)) return 'image';
  if (mime === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf';
  if (/\.(xlsx?|csv)$/i.test(name) || mime.includes('excel') || mime.includes('spreadsheet') || mime.includes('csv')) return 'excel';
  if (/\.(pptx?)$/i.test(name) || mime.includes('powerpoint') || mime.includes('presentation')) return 'ppt';
  return null;
}

const MAX_DELIVERABLE_FILE_SIZE_BYTES = 50 * 1024 * 1024;

function readFileAsDataUrlFallback(file, type) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      resolve({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        type,
        size: file.size,
        url: evt.target.result,
        lastModified: file.lastModified,
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export async function uploadPastedDeliverableFile(file) {
  const type = classifyDeliverableFile(file);
  if (!type) {
    throw new Error(`Unsupported file format: "${file.name}". Please paste an Image, PDF, Excel, or PPT file.`);
  }
  if (file.size > MAX_DELIVERABLE_FILE_SIZE_BYTES) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`File "${file.name}" is ${sizeMB} MB, which exceeds the maximum allowed limit of 50 MB.`);
  }
  try {
    const formData = new FormData();
    formData.append('file', file);
    const response = await axiosInstance.post('/api/upload/single', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    const uploadedUrl = response?.data?.data?.url;
    if (!uploadedUrl) {
      throw new Error('Upload response missing file URL');
    }
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      type,
      size: file.size,
      url: uploadedUrl,
      lastModified: file.lastModified || Date.now(),
    };
  } catch (err) {
    if (file.size <= 2 * 1024 * 1024) {
      return readFileAsDataUrlFallback(file, type);
    }
    throw new Error(err?.response?.data?.message || err?.message || `Failed to upload "${file.name}" to server.`);
  }
}

export function isCopiedDeliverablePasteText(pastedText, copiedItem) {
  if (!copiedItem?.url) return false;
  const trimmed = String(pastedText || '').trim();
  if (!trimmed) return false;
  const absUrl = toAbsoluteDeliverableUrl(copiedItem.url);
  return (
    trimmed === String(copiedItem.url).trim() ||
    trimmed === absUrl ||
    trimmed === String(copiedItem.name || '').trim()
  );
}

export function toAbsoluteDeliverableUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str) return '';
  if (str.startsWith('data:') || /^https?:\/\//i.test(str)) {
    return str;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return new URL(str, window.location.origin).href;
  }
  return str;
}

export async function resolveDeliverableFile(file, { sheetKey = '', rowId = '', fileIndex = 0 } = {}) {
  if (!file) return null;
  if ((!file.isLazy && file.url) || !sheetKey || !rowId) {
    return file;
  }
  const res = await axiosInstance.get(
    `/api/sheets/${encodeURIComponent(sheetKey)}/deliverable`,
    { params: { rowId, fileIndex } }
  );
  return res?.data?.data?.file || file;
}

async function imageUrlToPngBlob(srcUrl) {
  const response = await fetch(srcUrl);
  if (!response.ok) {
    throw new Error('Failed to load image for clipboard');
  }
  const sourceBlob = await response.blob();
  const objectUrl = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width || 1;
    canvas.height = img.naturalHeight || img.height || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    ctx.drawImage(img, 0, 0);
    const pngBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to convert image to PNG'));
      }, 'image/png');
    });
    return pngBlob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function getDeliverableMimeType(fileName, fileType = '') {
  const name = String(fileName || '').toLowerCase();
  if (/\.pdf$/i.test(name) || fileType === 'pdf') return 'application/pdf';
  if (/\.xlsx$/i.test(name)) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (/\.xls$/i.test(name)) return 'application/vnd.ms-excel';
  if (/\.csv$/i.test(name)) return 'text/csv';
  if (/\.pptx$/i.test(name)) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (/\.ppt$/i.test(name) || fileType === 'ppt') return 'application/vnd.ms-powerpoint';
  if (/\.png$/i.test(name)) return 'image/png';
  if (/\.jpe?g$/i.test(name)) return 'image/jpeg';
  if (/\.webp$/i.test(name)) return 'image/webp';
  if (/\.svg$/i.test(name)) return 'image/svg+xml';
  if (fileType === 'excel') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return 'application/octet-stream';
}

export function getDeliverableDragData(file) {
  if (!file?.url) return null;
  const fileName = String(file.name || 'deliverable').replace(/:/g, '_');
  const fileType = detectDeliverableType(file);
  const mimeType = getDeliverableMimeType(fileName, fileType);
  const absoluteUrl = toAbsoluteDeliverableUrl(file.url);
  if (!absoluteUrl) return null;
  return {
    fileName,
    mimeType,
    absoluteUrl,
    downloadUrl: `${mimeType}:${fileName}:${absoluteUrl}`,
  };
}

async function fetchDeliverableBlob(srcUrl, fallbackMime = 'application/octet-stream') {
  const response = await fetch(srcUrl);
  if (!response.ok) {
    throw new Error('Failed to load attachment file');
  }
  const blob = await response.blob();
  if (!blob.type || blob.type === 'application/octet-stream') {
    return new Blob([blob], { type: fallbackMime });
  }
  return blob;
}

/**
 * Copies an uploaded PTM deliverable to the clipboard in its original format
 * wherever supported by the browser's Clipboard API.
 * - Images: writes the original MIME type directly if supported (e.g., image/png),
 *   or converts non-PNG images to image/png for inline paste in external apps.
 * - PDF/PPT/Excel: attempts standard MIME-type ClipboardItem write if supported
 *   by the browser; otherwise throws an explicit limitation error (never falls
 *   back to copying a URL or using non-standard `web ` custom formats).
 */
export async function copyDeliverableToClipboard(file, options = {}) {
  const resolved = await resolveDeliverableFile(file, options);
  if (!resolved?.url) {
    throw new Error('Attachment file is not available');
  }

  saveCopiedDeliverableToAppClipboard(resolved);

  const fileName = resolved.name || 'deliverable';
  const fileType = detectDeliverableType(resolved);
  const absoluteUrl = toAbsoluteDeliverableUrl(resolved.url);

  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    throw new Error(
      'System file clipboard is unavailable in this browser context. Please use Download or Drag File for external apps.'
    );
  }

  const mimeType = getDeliverableMimeType(fileName, fileType);

  if (fileType === 'image') {
    const rawBlob = await fetchDeliverableBlob(absoluteUrl, mimeType);
    const typedBlob = rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });

    if (
      typedBlob.type === 'image/png' ||
      (typeof ClipboardItem.supports === 'function' && ClipboardItem.supports(typedBlob.type))
    ) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ [typedBlob.type]: typedBlob })]);
        return { ok: true, mode: 'image', fileName, mimeType: typedBlob.type };
      } catch {
        // Fall through to PNG conversion if native image MIME write is rejected
      }
    }

    const pngBlob = await imageUrlToPngBlob(absoluteUrl);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return { ok: true, mode: 'image', fileName, mimeType: 'image/png' };
  }

  const unsupportedMsg = `Your browser does not support copying ${fileType.toUpperCase()} files (${mimeType}) directly to the system clipboard for pasting into external apps (such as File Explorer, WhatsApp, or Email). Please use Download or Drag File instead.`;

  if (typeof ClipboardItem.supports === 'function' && !ClipboardItem.supports(mimeType)) {
    throw new Error(unsupportedMsg);
  }

  const rawBlob = await fetchDeliverableBlob(absoluteUrl, mimeType);
  const typedBlob = rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });

  try {
    await navigator.clipboard.write([new ClipboardItem({ [mimeType]: typedBlob })]);
    return { ok: true, mode: 'file', fileName, mimeType };
  } catch {
    throw new Error(unsupportedMsg);
  }
}
