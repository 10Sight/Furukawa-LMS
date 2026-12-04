import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import requisitionApi from '../../utils/requisition/requisitionApi';
import {
    X,
    Image as ImageIcon,
    FileText,
    Presentation,
    FileSpreadsheet,
    UploadCloud,
    Loader2,
} from 'lucide-react';

const MAX_FILE_BYTES = 200 * 1024 * 1024; // 200 MB max limit (supports 50 MB - 200 MB uploads)

const UPLOAD_OPTIONS = [
    {
        id: 'image',
        formatLabel: 'IMAGE',
        title: 'Upload Image',
        subtitle: 'JPG, PNG, WEBP, SVG',
        desc: 'Upload image report or reference photo',
        icon: ImageIcon,
        accept: 'image/jpeg,image/png,image/webp,image/svg+xml,.jpg,.jpeg,.png,.webp,.svg',
        bgColor: 'bg-blue-50/70 hover:bg-blue-100/80',
        borderColor: 'border-blue-200 hover:border-blue-400',
        iconColor: 'text-blue-600',
        badge: 'Image Format',
    },
    {
        id: 'pdf',
        formatLabel: 'PDF',
        title: 'Upload PDF',
        subtitle: 'PDF Documents',
        desc: 'Upload testing report or procedure PDF document',
        icon: FileText,
        accept: '.pdf,application/pdf',
        bgColor: 'bg-rose-50/70 hover:bg-rose-100/80',
        borderColor: 'border-rose-200 hover:border-rose-400',
        iconColor: 'text-rose-600',
        badge: 'PDF Document',
    },
    {
        id: 'ppt',
        formatLabel: 'PPT',
        title: 'Upload PPT',
        subtitle: 'PowerPoint (.ppt, .pptx)',
        desc: 'Upload presentation slide deck (.ppt / .pptx)',
        icon: Presentation,
        accept: '.ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation',
        bgColor: 'bg-amber-50/70 hover:bg-amber-100/80',
        borderColor: 'border-amber-200 hover:border-amber-400',
        iconColor: 'text-amber-600',
        badge: 'Slide Deck',
    },
    {
        id: 'excel',
        formatLabel: 'EXCEL',
        title: 'Upload Excel',
        subtitle: 'Spreadsheets (.xlsx, .xls, .csv)',
        desc: 'Upload inspection spreadsheet or CSV file',
        icon: FileSpreadsheet,
        accept: '.xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
        bgColor: 'bg-emerald-50/70 hover:bg-emerald-100/80',
        borderColor: 'border-emerald-200 hover:border-emerald-400',
        iconColor: 'text-emerald-600',
        badge: 'Spreadsheet',
    },
];

function detectFormatFromFile(file) {
    const name = String(file?.name || '').toLowerCase();
    const mime = String(file?.type || '').toLowerCase();

    if (mime.startsWith('video/') || /\.(mp4|webm|ogg|mov|mkv|avi|wmv|flv)$/i.test(name)) {
        return { error: 'Video upload is not allowed. Please upload Image, PDF, PPT, or Excel files only.' };
    }
    if (mime === 'application/pdf' || /\.pdf$/i.test(name)) {
        return { id: 'pdf', formatLabel: 'PDF' };
    }
    if (mime.startsWith('image/') || /\.(jpe?g|png|webp|svg)$/i.test(name)) {
        return { id: 'image', formatLabel: 'IMAGE' };
    }
    if (
        mime.includes('presentation') ||
        mime.includes('powerpoint') ||
        /\.(pptx?)$/i.test(name)
    ) {
        return { id: 'ppt', formatLabel: 'PPT' };
    }
    if (
        mime.includes('spreadsheet') ||
        mime.includes('excel') ||
        mime === 'text/csv' ||
        /\.(xlsx?|csv)$/i.test(name)
    ) {
        return { id: 'excel', formatLabel: 'EXCEL' };
    }
    return { error: `Unsupported file format "${file?.name}". Allowed formats: PDF, Image, Excel, PPT.` };
}

export default function QALabUploadModal({
    isOpen,
    onClose,
    sectionTitle = 'Testing Method',
    onUploaded,
    showToast,
    existingFiles = [],
    onSelectExisting = null,
    enableDescription = false,
    initialDescription = '',
    onSaveDescriptionOnly = null,
}) {
    const [customName, setCustomName] = useState('');
    const [description, setDescription] = useState('');
    const [isDragOver, setIsDragOver] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);

    useEffect(() => {
        if (isOpen) {
            setDescription(initialDescription || '');
        } else {
            setCustomName('');
            setDescription('');
            setIsDragOver(false);
            setUploading(false);
            setUploadProgress(0);
        }
    }, [isOpen, initialDescription]);

    const processUpload = useCallback(async (file, expectedOptId = null) => {
        if (!file || uploading) return;

        const detected = detectFormatFromFile(file);
        if (detected.error) {
            window.alert(detected.error);
            return;
        }
        if (expectedOptId && detected.id !== expectedOptId) {
            const optTitle = UPLOAD_OPTIONS.find((o) => o.id === expectedOptId)?.title || expectedOptId.toUpperCase();
            window.alert(`Invalid file type for ${optTitle}: "${file.name}". Please select a matching ${expectedOptId.toUpperCase()} file.`);
            return;
        }

        if (file.size > MAX_FILE_BYTES) {
            const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
            window.alert(`File "${file.name}" is ${sizeMB} MB, which exceeds the maximum 200 MB upload limit.`);
            return;
        }

        setUploading(true);
        setUploadProgress(0);
        const nowIso = new Date().toISOString();
        const resolvedName = customName.trim() || file.name;

        try {
            const uploaded = await requisitionApi.uploadFile(file, (evt) => {
                if (evt.total) {
                    setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
                }
            });

            await onUploaded?.({
                name: resolvedName,
                description: description.trim(),
                format: uploaded?.format || detected.formatLabel,
                uploadingDate: uploaded?.uploadingDate || nowIso,
                fileUrl: uploaded?.url || '',
                fileName: uploaded?.fileName || file.name,
                fileSize: uploaded?.fileSize || file.size,
                mimeType: uploaded?.mimeType || file.type || '',
                source: 'upload',
            });
            onClose?.();
        } catch (err) {
            const serverMsg = err?.response?.data?.message;
            if (serverMsg) {
                window.alert(serverMsg);
                return;
            }
            // Fallback for offline mode on small files (<= 3 MB); large files require live backend storage
            if (file.size <= 3 * 1024 * 1024) {
                const reader = new FileReader();
                reader.onload = async (evt) => {
                    await onUploaded?.({
                        name: resolvedName,
                        description: description.trim(),
                        format: detected.formatLabel,
                        uploadingDate: nowIso,
                        fileUrl: evt.target?.result || '',
                        fileName: file.name,
                        fileSize: file.size,
                        mimeType: file.type || '',
                        source: 'upload',
                    });
                    onClose?.();
                };
                reader.onerror = () => {
                    showToast?.('Failed to read selected file.');
                };
                reader.readAsDataURL(file);
            } else {
                window.alert('Server upload failed. Large files (above 3 MB up to 200 MB) require the backend upload server to be reachable.');
            }
        } finally {
            setUploading(false);
            setUploadProgress(0);
        }
    }, [customName, description, onClose, onUploaded, showToast, uploading]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const handlePaste = (event) => {
            const items = Array.from(event.clipboardData?.items || []);
            const pastedImageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
            if (!pastedImageItem) return;
            const rawFile = pastedImageItem.getAsFile();
            if (!rawFile) return;
            const ext = rawFile.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            const namedFile = rawFile.name
                ? rawFile
                : new File([rawFile], `pasted-image-${Date.now()}.${ext}`, { type: rawFile.type });
            event.preventDefault();
            processUpload(namedFile, 'image');
        };
        document.addEventListener('paste', handlePaste);
        return () => document.removeEventListener('paste', handlePaste);
    }, [isOpen, processUpload]);

    if (!isOpen) return null;

    const modalContent = (
        <div
            className="fixed inset-0 z-[9999] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => !uploading && onClose?.()}
        >
            <div
                className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Modal Header */}
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-50 to-white">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-xs">
                            <UploadCloud className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-slate-800 tracking-tight flex items-center gap-2">
                                Choose Upload Type
                                <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                                    {sectionTitle}
                                </span>
                            </h3>
                            <p className="text-[11px] text-slate-500">
                                Select an attachment type to upload for {sectionTitle}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={uploading}
                        onClick={() => onClose?.()}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
                        title="Close"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                    {/* Optional Document Display Name */}
                    <div>
                        <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                            Document / File Name (Optional — defaults to uploaded file name)
                        </label>
                        <input
                            type="text"
                            disabled={uploading}
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder={`Enter name for ${sectionTitle} file...`}
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                        />
                    </div>

                    {/* Description (when opened from Event Test Testing method / Supplier Inspection report) */}
                    {enableDescription && (
                        <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                                Description
                            </label>
                            <textarea
                                rows={2}
                                disabled={uploading}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder={`Enter description for ${sectionTitle}...`}
                                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                            />
                        </div>
                    )}

                    {/* Drag & Drop Zone matching screenshot */}
                    <div
                        className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${isDragOver
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-slate-300 bg-slate-50'
                            }`}
                        onDragOver={(e) => {
                            e.preventDefault();
                            if (!uploading) setIsDragOver(true);
                        }}
                        onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget)) {
                                setIsDragOver(false);
                            }
                        }}
                        onDrop={(e) => {
                            e.preventDefault();
                            setIsDragOver(false);
                            if (uploading) return;
                            const files = Array.from(e.dataTransfer?.files || []);
                            if (files[0]) {
                                processUpload(files[0]);
                            }
                        }}
                    >
                        {uploading ? (
                            <div className="flex flex-col items-center gap-2 py-1">
                                <Loader2 className="h-6 w-6 text-blue-600 animate-spin" />
                                <p className="text-sm font-semibold text-blue-700">
                                    Uploading file... {uploadProgress > 0 ? `${uploadProgress}%` : ''}
                                </p>
                            </div>
                        ) : (
                            <>
                                <UploadCloud className="mx-auto mb-2 h-6 w-6 text-blue-600" />
                                <p className="text-sm font-semibold text-slate-700">Drag and drop files here</p>
                                <p className="mt-1 text-xs text-slate-500">
                                    Drop Image, PDF, PPT, or Excel files here, choose an upload card below, or paste an image with Ctrl+V (limit 200 MB).
                                </p>
                            </>
                        )}
                    </div>

                    {/* 4 Interactive Cards (Upload Image, Upload PDF, Upload PPT, Upload Excel — No Video) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {UPLOAD_OPTIONS.map((opt) => {
                            const IconComp = opt.icon;
                            return (
                                <label
                                    key={opt.id}
                                    className={`group relative flex flex-col p-3.5 rounded-xl border-2 transition-all duration-200 ${opt.bgColor} ${opt.borderColor} ${uploading
                                        ? 'opacity-60 cursor-not-allowed'
                                        : 'cursor-pointer hover:shadow-md hover:-translate-y-0.5'
                                        } justify-between min-h-[145px]`}
                                >
                                    <input
                                        type="file"
                                        accept={opt.accept}
                                        disabled={uploading}
                                        className="hidden"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            e.target.value = '';
                                            if (file) {
                                                processUpload(file, opt.id);
                                            }
                                        }}
                                    />

                                    <div>
                                        <div className="flex items-center justify-between mb-2">
                                            <div
                                                className={`w-8 h-8 rounded-lg bg-white shadow-2xs border border-white/60 flex items-center justify-center ${opt.iconColor} group-hover:scale-105 transition-transform`}
                                            >
                                                <IconComp className="w-4 h-4 stroke-[2.2]" />
                                            </div>
                                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/90 text-slate-600 shadow-2xs border border-slate-200/60 flex items-center gap-1">
                                                <span className="text-amber-500 font-extrabold">#</span>
                                                <span>{opt.badge}</span>
                                            </span>
                                        </div>

                                        <h4 className="text-xs font-bold text-slate-800 group-hover:text-blue-700 transition-colors leading-tight">
                                            {opt.title}
                                        </h4>
                                        <span className="text-[10px] font-mono font-medium text-slate-500 mt-0.5 block truncate">
                                            {opt.subtitle}
                                        </span>
                                        <p className="text-[11px] text-slate-600 mt-1 line-clamp-2 leading-snug">
                                            {opt.desc}
                                        </p>
                                    </div>

                                    <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] font-semibold text-slate-700 group-hover:text-blue-600 transition-colors">
                                        <span>Upload</span>
                                        <span className="text-xs group-hover:translate-x-0.5 transition-transform">→</span>
                                    </div>
                                </label>
                            );
                        })}
                    </div>

                    {/* Optional Existing Uploaded Files Picker (used when attaching from checksheet) */}
                    {onSelectExisting && Array.isArray(existingFiles) && existingFiles.length > 0 && (
                        <div className="pt-2 border-t border-slate-200">
                            <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-2">
                                Or select existing {sectionTitle} file ({existingFiles.length})
                            </p>
                            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                                {existingFiles.map((item) => (
                                    <button
                                        key={item.id || item.fileUrl || item.name}
                                        type="button"
                                        disabled={uploading}
                                        onClick={() => {
                                            onSelectExisting({
                                                id: item.id,
                                                name: item.name,
                                                description: description.trim() || item.description || '',
                                                format: item.format,
                                                uploadingDate: item.uploadingDate,
                                                fileName: item.fileName || item.name,
                                                fileSize: item.fileSize || 0,
                                                mimeType: item.mimeType || '',
                                                fileUrl: item.fileUrl || '',
                                                source: 'library',
                                            });
                                            onClose?.();
                                        }}
                                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-blue-50/70 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="text-xs font-semibold text-slate-800 truncate">
                                                {item.name || item.fileName || 'Untitled'}
                                            </div>
                                            <div className="text-[10px] text-slate-500">
                                                {item.uploadingDate || ''}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                                                {String(item.format || '').toUpperCase() || 'FILE'}
                                            </span>
                                            <span className="text-[11px] font-semibold text-blue-600">Select →</span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500 flex-wrap">
                    <span>Supported: Images, PDF, PowerPoint (.ppt, .pptx), Excel (.xlsx, .xls, .csv) (max limit 200 MB)</span>
                    <div className="flex items-center gap-2">
                        {enableDescription && onSaveDescriptionOnly && (
                            <button
                                type="button"
                                disabled={uploading}
                                onClick={() => {
                                    onSaveDescriptionOnly(description.trim());
                                    onClose?.();
                                }}
                                className="px-3 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer disabled:opacity-40"
                            >
                                Save Description (N/A)
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={uploading}
                            onClick={() => onClose?.()}
                            className="px-3 py-1 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer disabled:opacity-40"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );

    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
