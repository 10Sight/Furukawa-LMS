import axiosInstance from '@/services/requests/axiosInstance.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function detectDeliverableType(file) {
  if (!file) return '';
  if (file.type) return file.type;
  const name = String(file.name || '').toLowerCase();
  if (/\.pdf$/i.test(name)) return 'pdf';
  if (/\.(xlsx?|csv)$/i.test(name)) return 'excel';
  if (/\.pptx?$/i.test(name)) return 'ppt';
  return 'image';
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

function legacyCopyText(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!copied) {
    throw new Error('Clipboard copy failed');
  }
}

/**
 * Copies an uploaded PTM deliverable to the clipboard for pasting into mail.
 * Images are written as image/png for direct inline paste; PDF/PPT/Excel files
 * are written as a rich HTML link + plain URL.
 */
export async function copyDeliverableToClipboard(file, options = {}) {
  const resolved = await resolveDeliverableFile(file, options);
  if (!resolved?.url) {
    throw new Error('Attachment URL is not available');
  }

  const fileName = resolved.name || 'deliverable';
  const fileType = detectDeliverableType(resolved);
  const absoluteUrl = toAbsoluteDeliverableUrl(resolved.url);

  if (
    fileType === 'image' &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      const pngBlob = await imageUrlToPngBlob(absoluteUrl);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      return { ok: true, mode: 'image', fileName };
    } catch (err) {
      console.warn('Image clipboard write failed, falling back to link copy:', err);
    }
  }

  const plainText = absoluteUrl.startsWith('data:') ? fileName : absoluteUrl;
  const htmlLink = `<a href="${escapeHtml(absoluteUrl)}">${escapeHtml(fileName)}</a>`;

  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined' &&
    !absoluteUrl.startsWith('data:')
  ) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([htmlLink], { type: 'text/html' }),
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
        }),
      ]);
      return { ok: true, mode: 'link', fileName };
    } catch (err) {
      console.warn('Rich HTML clipboard write failed, falling back to plain text:', err);
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(plainText);
    return { ok: true, mode: 'text', fileName };
  }

  legacyCopyText(plainText);
  return { ok: true, mode: 'text', fileName };
}
