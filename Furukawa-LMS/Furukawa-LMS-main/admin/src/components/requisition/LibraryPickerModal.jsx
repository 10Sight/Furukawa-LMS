import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Loader2, Search } from 'lucide-react';
import QALabModal, { ModalFormActions, fieldInputClass } from './QALabModal';
import { unitKey } from './machine-lab/machineLabUtils';
import { formatDisplayDate, toISODate } from '../../utils/requisition/dateUtils';
import { FILE_FORMATS, filterLibrary, getFileLabel, indexLibrary } from '../../utils/requisition/attachmentUtils';

const PAGE_SIZE = 50;
const FORMAT_LABELS = { PDF: 'PDF', IMAGE: 'Image', EXCEL: 'Excel', PPT: 'PPT' };

/**
 * Picks files from a QA-LAB tab (Testing Method or Supplier Inspection Report) for a checksheet cell.
 * The list is loaded each time the dialog opens, so files added a moment ago are included.
 */
export default function LibraryPickerModal({ tabName, unit, loadFiles, attachedFiles, onPreview, onAttach, onClose }) {
    const [library, setLibrary] = useState([]);
    const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'failed'
    const [search, setSearch] = useState('');
    const [format, setFormat] = useState('');
    const [limit, setLimit] = useState(PAGE_SIZE);
    const [selectedUrls, setSelectedUrls] = useState(() => new Set());
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setStatus('loading');
        try {
            const response = await loadFiles();
            const records = Array.isArray(response) ? response : response?.data || [];
            setLibrary(indexLibrary(records.filter((r) => unitKey(r.unit || r.plantName || unit) === unitKey(unit))));
            setStatus('ready');
        } catch (err) {
            console.warn(`[LibraryPicker] Could not load ${tabName} files:`, err);
            setStatus('failed');
        }
    }, [loadFiles, tabName, unit]);

    useEffect(() => {
        load();
    }, [load]);

    const attachedUrls = useMemo(() => new Set(attachedFiles.map((f) => f.fileUrl)), [attachedFiles]);
    const matches = useMemo(() => filterLibrary(library, { search, format }), [library, search, format]);

    const toggle = (url) => {
        setError('');
        setSelectedUrls((prev) => {
            const next = new Set(prev);
            if (!next.delete(url)) next.add(url);
            return next;
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const chosen = library.filter(({ record }) => selectedUrls.has(record.fileUrl)).map(({ record }) => record);
        if (chosen.length === 0) {
            setError('Please select at least one file.');
            return;
        }
        onAttach(chosen);
    };

    return (
        <QALabModal title={`Choose from ${tabName}`} subtitle={`Files added in the ${tabName} tab for ${unit}`} size="lg" onClose={onClose}>
            <form onSubmit={handleSubmit} className="p-5 space-y-3">
                <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        autoFocus
                        aria-label="Search files"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setLimit(PAGE_SIZE);
                        }}
                        onKeyDown={(e) => {
                            // Enter while searching must not attach and close
                            if (e.key === 'Enter') e.preventDefault();
                        }}
                        placeholder="Search file name or uploaded by..."
                        className={`${fieldInputClass} pl-9`}
                    />
                </div>
                <div role="group" aria-label="File type" className="flex flex-wrap gap-1.5">
                    {['', ...FILE_FORMATS].map((value) => (
                        <button
                            key={value || 'all'}
                            type="button"
                            aria-pressed={format === value}
                            onClick={() => {
                                setFormat(value);
                                setLimit(PAGE_SIZE);
                            }}
                            className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                                format === value
                                    ? 'bg-[#2563EB] border-blue-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                            {value ? FORMAT_LABELS[value] : 'All'}
                        </button>
                    ))}
                </div>

                <div className="h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                    {status === 'loading' && (
                        <p className="h-full flex items-center justify-center gap-2 text-sm text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Loading files...
                        </p>
                    )}
                    {status === 'failed' && (
                        <div className="h-full flex flex-col items-center justify-center gap-2 text-sm text-slate-600">
                            <p>The files could not be loaded.</p>
                            <button type="button" onClick={load} className="text-blue-600 font-semibold hover:underline cursor-pointer">
                                Try again
                            </button>
                        </div>
                    )}
                    {status === 'ready' && matches.length === 0 && (
                        <p className="h-full flex items-center justify-center px-6 text-center text-sm text-slate-500">
                            {library.length === 0
                                ? `No files for ${unit} yet. Add them in the ${tabName} tab of QA LAB.`
                                : 'No files match your search.'}
                        </p>
                    )}
                    {status === 'ready' && matches.slice(0, limit).map(({ record, format: fileFormat }) => {
                        const attached = attachedUrls.has(record.fileUrl);
                        const details = [
                            FORMAT_LABELS[fileFormat] || 'File',
                            formatDisplayDate(toISODate(record.uploadingDate || record.createdAt)),
                            record.createdByName,
                        ].filter(Boolean).join(', ');
                        return (
                            <div key={record.id || record.fileUrl} className="flex items-center gap-2 pr-3 hover:bg-slate-50">
                                <label className={`flex items-center gap-3 flex-1 min-w-0 pl-3 py-2.5 ${attached ? 'cursor-default' : 'cursor-pointer'}`}>
                                    <input
                                        type="checkbox"
                                        disabled={attached}
                                        checked={attached || selectedUrls.has(record.fileUrl)}
                                        onChange={() => toggle(record.fileUrl)}
                                        className="w-4 h-4 flex-shrink-0 accent-blue-600"
                                    />
                                    <span className="min-w-0">
                                        <span className="block text-sm font-semibold text-slate-900 truncate">{getFileLabel(record)}</span>
                                        <span className="block text-xs text-slate-500 truncate">{details}</span>
                                    </span>
                                </label>
                                {attached && <span className="text-xs font-semibold text-emerald-700">Attached</span>}
                                <button
                                    type="button"
                                    onClick={() => onPreview(record)}
                                    aria-label={`Preview ${getFileLabel(record)}`}
                                    title="Preview"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                                >
                                    <Eye className="w-4 h-4" />
                                </button>
                            </div>
                        );
                    })}
                    {status === 'ready' && matches.length > limit && (
                        <button
                            type="button"
                            onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
                            className="w-full py-2.5 text-sm font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                        >
                            Show more ({matches.length - limit} left)
                        </button>
                    )}
                </div>
                {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
                <ModalFormActions
                    submitLabel={selectedUrls.size > 0 ? `Attach ${selectedUrls.size} ${selectedUrls.size === 1 ? 'file' : 'files'}` : 'Attach'}
                    onCancel={onClose}
                />
            </form>
        </QALabModal>
    );
}
