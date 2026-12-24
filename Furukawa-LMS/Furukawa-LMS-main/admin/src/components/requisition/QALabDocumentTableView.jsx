import { useState, useEffect, useCallback, useRef } from 'react';
import { formatDisplayDate, toISODate } from '../../utils/requisition/dateUtils';
import { getMediaUrl } from '../../utils/mediaUtils';
import DateRangePicker from './DateRangePicker';
import QALabUploadModal from './QALabUploadModal';
import QALabFilePreviewModal from './QALabFilePreviewModal';
import {
    Building2,
    Calendar,
    Download,
    Eye,
    FileSpreadsheet,
    FileText,
    Image as ImageIcon,
    Loader2,
    Plus,
    Presentation,
    Search,
    Trash2,
    X,
} from 'lucide-react';

function formatFileSize(bytes) {
    const num = Number(bytes || 0);
    if (!num) return '';
    if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
    if (num >= 1024) return `${(num / 1024).toFixed(0)} KB`;
    return `${num} B`;
}

function resolveDisplayFormat(item) {
    const raw = String(item?.format || '').trim().toUpperCase();
    if (raw === 'PDF' || raw === 'IMAGE' || raw === 'EXCEL' || raw === 'PPT') return raw;
    const fname = String(item?.fileName || item?.name || '').toLowerCase();
    if (/\.pdf$/.test(fname)) return 'PDF';
    if (/\.(jpe?g|png|webp|svg)$/.test(fname)) return 'IMAGE';
    if (/\.(xlsx?|csv)$/.test(fname)) return 'EXCEL';
    if (/\.(pptx?)$/.test(fname)) return 'PPT';
    return raw || 'FILE';
}

function getFormatStyle(format) {
    switch (format) {
        case 'PDF':
            return {
                badge: 'bg-rose-50 text-rose-700 border-rose-200/80',
                Icon: FileText,
            };
        case 'IMAGE':
            return {
                badge: 'bg-blue-50 text-blue-700 border-blue-200/80',
                Icon: ImageIcon,
            };
        case 'EXCEL':
            return {
                badge: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
                Icon: FileSpreadsheet,
            };
        case 'PPT':
            return {
                badge: 'bg-amber-50 text-amber-800 border-amber-200/80',
                Icon: Presentation,
            };
        default:
            return {
                badge: 'bg-slate-100 text-slate-700 border-slate-200/80',
                Icon: FileText,
            };
    }
}

/**
 * Shared QA-LAB document table & upload view used cleanly by both
 * Testing Method and Supplier Test Report pages.
 */
export default function QALabDocumentTableView({
    sectionTitle,
    addButtonLabel,
    storageKey,
    api,
    selectedUnit = 'Bawal',
    onSelectUnit,
    currentUserName = 'Authorized User',
    currentUserId = 'USER',
    showToast,
}) {
    const loadLocal = useCallback(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }, [storageKey]);

    const saveLocal = useCallback((list) => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(list));
        } catch {
            // Ignore quota errors
        }
    }, [storageKey]);

    const [items, setItems] = useState(loadLocal);
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [startDateFilter, setStartDateFilter] = useState('');
    const [endDateFilter, setEndDateFilter] = useState('');
    const [dateRangePickerOpen, setDateRangePickerOpen] = useState(false);
    const dateFilterButtonRef = useRef(null);

    const [uploadModalOpen, setUploadModalOpen] = useState(false);
    const [previewItem, setPreviewItem] = useState(null);

    const fetchItems = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.list({ plant: selectedUnit || 'All Units' });
            const data = Array.isArray(res?.data) ? res.data : [];
            setItems(data);
            saveLocal(data);
        } catch (err) {
            console.warn(`[${sectionTitle}] API fetch failed, using local cache:`, err);
            setItems(loadLocal());
        } finally {
            setLoading(false);
        }
    }, [api, loadLocal, saveLocal, sectionTitle, selectedUnit]);

    useEffect(() => {
        fetchItems();
    }, [fetchItems]);

    const handleUploaded = async (uploadedMeta) => {
        const unit = (selectedUnit && selectedUnit !== 'All Units') ? selectedUnit : 'Bawal';
        const payload = {
            name: uploadedMeta.name,
            format: uploadedMeta.format,
            uploadingDate: uploadedMeta.uploadingDate,
            fileUrl: uploadedMeta.fileUrl,
            fileName: uploadedMeta.fileName,
            fileSize: uploadedMeta.fileSize,
            mimeType: uploadedMeta.mimeType,
            plantName: unit,
            unit,
            createdByName: currentUserName,
            createdById: currentUserId,
        };

        try {
            await api.create(payload);
            showToast?.(`Uploaded "${payload.name}" (${payload.format}) to ${sectionTitle}.`);
            fetchItems();
        } catch (err) {
            console.warn(`[${sectionTitle}] Save via API failed, storing locally:`, err);
            const localRec = {
                id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                ...payload,
                createdAt: uploadedMeta.uploadingDate,
            };
            const next = [localRec, ...items];
            setItems(next);
            saveLocal(next);
            showToast?.(`Uploaded "${payload.name}" (saved locally).`);
        }
    };

    const handleDelete = async (item) => {
        const displayName = item.name || item.methodName || item.reportNo || item.fileName || 'this file';
        if (!window.confirm(`Delete "${displayName}" from ${sectionTitle}?`)) return;
        try {
            await api.remove(item.id);
            showToast?.(`Deleted "${displayName}".`);
            fetchItems();
        } catch (err) {
            console.warn(`[${sectionTitle}] Delete via API failed, removing locally:`, err);
            const next = items.filter((x) => x.id !== item.id);
            setItems(next);
            saveLocal(next);
            showToast?.(`Deleted "${displayName}" (local).`);
        }
    };

    const filteredItems = items.filter((item) => {
        if (selectedUnit && selectedUnit !== 'All Units') {
            const u = String(item.unit || item.plantName || '').trim().toLowerCase();
            if (u && u !== selectedUnit.toLowerCase()) return false;
        }
        const dateVal = item.uploadingDate || item.date || item.createdAt;
        if (startDateFilter || endDateFilter) {
            const iso = toISODate(dateVal);
            if (!iso) return false;
            if (startDateFilter && iso < startDateFilter) return false;
            if (endDateFilter && iso > endDateFilter) return false;
        }
        if (searchQuery.trim()) {
            const q = searchQuery.trim().toLowerCase();
            const fmt = resolveDisplayFormat(item).toLowerCase();
            const displayName = String(item.name || item.methodName || item.reportNo || item.fileName || '').toLowerCase();
            return (
                displayName.includes(q) ||
                fmt.includes(q) ||
                String(item.fileName || '').toLowerCase().includes(q) ||
                String(item.createdByName || '').toLowerCase().includes(q)
            );
        }
        return true;
    });

    if (!selectedUnit) {
        return (
            <div className="border border-slate-200/80 rounded-2xl bg-white/70 py-14 px-6 flex flex-col items-center justify-center text-center shadow-2xs my-2">
                <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 mb-3">
                    <Building2 className="w-7 h-7 text-slate-300" />
                </div>
                <h3 className="text-base font-bold text-slate-800">Please Select a Plant / Unit</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-sm">
                    Choose a unit from the Plant selector above to view or upload {sectionTitle} files.
                </p>
                {onSelectUnit && (
                    <div className="flex items-center gap-2 mt-4">
                        <button
                            type="button"
                            onClick={() => onSelectUnit('Bawal')}
                            className="px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 text-xs font-semibold cursor-pointer"
                        >
                            Select Bawal
                        </button>
                        <button
                            type="button"
                            onClick={() => onSelectUnit('All Units')}
                            className="px-4 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                        >
                            All Units
                        </button>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-3">
            {/* Search & Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="relative flex-1 min-w-0 w-full sm:max-w-xl">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Search ${sectionTitle.toLowerCase()} by name or format (PDF, IMAGE, EXCEL, PPT)...`}
                        className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-xs sm:text-sm text-slate-800 transition-all placeholder:text-slate-400"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs px-1 cursor-pointer"
                            title="Clear search"
                        >
                            ✕
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative flex-1 sm:flex-initial">
                        <button
                            ref={dateFilterButtonRef}
                            type="button"
                            onClick={() => setDateRangePickerOpen(true)}
                            className={`flex items-center justify-center gap-2 px-3 sm:px-3.5 py-2 rounded-xl border transition-all shadow-2xs cursor-pointer select-none text-xs sm:text-sm font-medium ${startDateFilter || endDateFilter
                                ? 'border-blue-300 bg-blue-50/80 text-blue-800 font-semibold'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                                }`}
                        >
                            <Calendar className={`w-4 h-4 flex-shrink-0 ${startDateFilter || endDateFilter ? 'text-blue-600' : 'text-slate-500'}`} />
                            <span className="whitespace-nowrap">
                                {startDateFilter && endDateFilter
                                    ? `${formatDisplayDate(startDateFilter)} - ${formatDisplayDate(endDateFilter)}`
                                    : startDateFilter
                                        ? `From ${formatDisplayDate(startDateFilter)}`
                                        : endDateFilter
                                            ? `Until ${formatDisplayDate(endDateFilter)}`
                                            : 'Date'}
                            </span>
                            {(startDateFilter || endDateFilter) && (
                                <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setStartDateFilter('');
                                        setEndDateFilter('');
                                    }}
                                    className="p-0.5 text-slate-400 hover:text-slate-600 hover:bg-blue-100 rounded-full cursor-pointer ml-0.5"
                                    title="Clear date filter"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </span>
                            )}
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => setUploadModalOpen(true)}
                        className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-blue-500/25 cursor-pointer"
                    >
                        <Plus className="w-4 h-4 stroke-[2.5] flex-shrink-0" />
                        <span>{addButtonLabel}</span>
                    </button>
                </div>
            </div>

            {/* Table: S.NO, NAME, FORMAT, UPLOADING DATE, ACTION */}
            <div className="border border-slate-200/90 rounded-2xl overflow-hidden bg-white mt-1 shadow-2xs">
                <div className="overflow-x-auto touch-pan-x">
                    <table className="w-full text-left border-collapse lg:table-fixed">
                        <thead>
                            <tr className="border-b border-slate-200/80 bg-slate-50/50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                <th className="py-3 px-2 text-center w-[64px]">S.NO</th>
                                <th className="py-3 px-4 w-[40%]">NAME</th>
                                <th className="py-3 px-3 w-[18%]">FORMAT</th>
                                <th className="py-3 px-3 w-[22%]">UPLOADING DATE</th>
                                <th className="py-3 px-3 text-center w-[150px]">ACTION</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                            {loading && filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-12 text-center text-slate-400">
                                        <div className="flex items-center justify-center gap-2">
                                            <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                                            <span>Loading {sectionTitle} records...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="py-12 text-center text-slate-400">
                                        No {sectionTitle} files found for {selectedUnit}. Click &quot;+ {addButtonLabel}&quot; to upload PDF, Image, Excel, or PPT.
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map((item, idx) => {
                                    const displayName = item.name || item.methodName || item.reportNo || item.fileName || '-';
                                    const fmt = resolveDisplayFormat(item);
                                    const { badge, Icon: FmtIcon } = getFormatStyle(fmt);
                                    const uploadIsoDate = toISODate(item.uploadingDate || item.date || item.createdAt);
                                    const uploadDateText = uploadIsoDate
                                        ? formatDisplayDate(uploadIsoDate)
                                        : '-';
                                    const sizeText = formatFileSize(item.fileSize);
                                    const resolvedUrl = getMediaUrl(item.fileUrl);

                                    return (
                                        <tr key={item.id} className="hover:bg-blue-50/30 transition-colors">
                                            <td className="py-2.5 px-2 text-center align-middle">
                                                <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 text-[11px] flex items-center justify-center font-medium mx-auto">
                                                    {idx + 1}
                                                </div>
                                            </td>

                                            {/* NAME */}
                                            <td className="py-2.5 px-4 align-middle break-words">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {resolvedUrl ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewItem({ ...item, displayName, fmt, resolvedUrl })}
                                                            className="font-bold text-blue-600 hover:text-blue-800 hover:underline text-left cursor-pointer break-words"
                                                            title="Preview file"
                                                        >
                                                            {displayName}
                                                        </button>
                                                    ) : (
                                                        <span className="font-bold text-slate-900 break-words">{displayName}</span>
                                                    )}
                                                    {sizeText && (
                                                        <span className="text-[11px] text-slate-400 font-medium">
                                                            ({sizeText})
                                                        </span>
                                                    )}
                                                    {selectedUnit === 'All Units' && item.unit && (
                                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80">
                                                            {item.unit}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* FORMAT */}
                                            <td className="py-2.5 px-3 align-middle">
                                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${badge}`}>
                                                    <FmtIcon className="w-3.5 h-3.5 flex-shrink-0" />
                                                    <span>{fmt}</span>
                                                </span>
                                            </td>

                                            {/* UPLOADING DATE */}
                                            <td className="py-2.5 px-3 align-middle whitespace-nowrap text-xs text-slate-700 font-medium">
                                                {uploadDateText}
                                            </td>

                                            {/* ACTION */}
                                            <td className="py-2.5 px-3 text-center align-middle">
                                                <div className="flex items-center justify-center gap-1 text-slate-400">
                                                    {resolvedUrl && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => setPreviewItem({ ...item, displayName, fmt, resolvedUrl })}
                                                                className="p-1.5 rounded-lg hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                                                                title="View File"
                                                            >
                                                                <Eye className="w-4 h-4" />
                                                            </button>
                                                            <a
                                                                href={resolvedUrl}
                                                                download={item.fileName || displayName}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="p-1.5 rounded-lg hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                                                                title="Download File"
                                                            >
                                                                <Download className="w-4 h-4" />
                                                            </a>
                                                        </>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(item)}
                                                        className="p-1.5 rounded-lg hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="px-4 sm:px-5 py-3 border-t border-slate-100 text-xs text-slate-500 bg-white">
                    Showing <strong className="text-slate-800">{filteredItems.length > 0 ? 1 : 0}</strong> to{' '}
                    <strong className="text-slate-800">{filteredItems.length}</strong> of{' '}
                    <strong className="text-slate-800">{filteredItems.length}</strong> {sectionTitle} items
                </div>
            </div>

            {/* PDCA-style Choose Upload Type Modal (PDF, Image, Excel, PPT — No Video) */}
            <QALabUploadModal
                isOpen={uploadModalOpen}
                onClose={() => setUploadModalOpen(false)}
                sectionTitle={sectionTitle}
                onUploaded={handleUploaded}
                showToast={showToast}
            />

            {/* Full Display File Preview Modal */}
            <QALabFilePreviewModal
                item={previewItem}
                onClose={() => setPreviewItem(null)}
            />

            <DateRangePicker
                isOpen={dateRangePickerOpen}
                startDate={startDateFilter}
                endDate={endDateFilter}
                anchorRef={dateFilterButtonRef}
                onApply={({ startDate, endDate }) => {
                    setStartDateFilter(startDate);
                    setEndDateFilter(endDate);
                }}
                onClose={() => setDateRangePickerOpen(false)}
            />
        </div>
    );
}
