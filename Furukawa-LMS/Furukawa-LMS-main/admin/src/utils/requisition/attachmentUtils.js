import { getMediaUrl } from '../mediaUtils';

const FORMAT_PATTERNS = [
    ['PDF', /\.pdf$/i],
    ['IMAGE', /\.(jpe?g|png|webp|svg)$/i],
    ['EXCEL', /\.(xlsx?|csv)$/i],
    ['PPT', /\.pptx?$/i],
];

export const FILE_FORMATS = FORMAT_PATTERNS.map(([format]) => format);

export const getFileLabel = (file) => file?.name || file?.fileName || 'Attachment';

export function getFileFormat(file) {
    const format = String(file?.format || '').trim().toUpperCase();
    if (FILE_FORMATS.includes(format)) return format;
    const fileName = file?.fileName || file?.name || '';
    return FORMAT_PATTERNS.find(([, pattern]) => pattern.test(fileName))?.[0] || 'FILE';
}

/** Shape expected by QALabFilePreviewModal. */
export function toPreviewItem(file) {
    return { ...file, fmt: getFileFormat(file), resolvedUrl: getMediaUrl(file.fileUrl), displayName: getFileLabel(file) };
}

/**
 * Files of a checksheet cell. The cell holds a list of files, a single file (forms saved before
 * several files were allowed), or an "N/A" / "Other" note, which has no file.
 */
export function getAttachedFiles(value) {
    return (Array.isArray(value) ? value : [value]).filter((file) => file?.fileUrl);
}

/** Adds files to a cell's files, keeping one entry per file link. */
export function addFiles(current, added) {
    const byUrl = new Map(current.map((file) => [file.fileUrl, file]));
    added.forEach((file) => {
        if (!byUrl.has(file.fileUrl)) byUrl.set(file.fileUrl, file);
    });
    return [...byUrl.values()];
}

const timeOf = (file) => new Date(file.uploadingDate || file.createdAt || 0).getTime() || 0;

/** Prepares QA-LAB tab records for the picker: newest first, with the search text built only once. */
export function indexLibrary(records) {
    return records
        .filter((record) => record?.fileUrl)
        .sort((a, b) => timeOf(b) - timeOf(a))
        .map((record) => ({
            record,
            format: getFileFormat(record),
            searchText: [record.name, record.fileName, record.createdByName].filter(Boolean).join('\n').toLowerCase(),
        }));
}

export function filterLibrary(index, { search, format }) {
    const text = search.trim().toLowerCase();
    return index.filter(
        (entry) => (!format || entry.format === format) && (!text || entry.searchText.includes(text))
    );
}
