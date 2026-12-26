import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, FileText, Image as ImageIcon, Presentation, UploadCloud, X } from 'lucide-react';
import requisitionApi from '../../utils/requisition/requisitionApi';
import QALabModal, { ModalFormActions, fieldInputClass, fieldLabelClass } from './QALabModal';

const MB = 1024 * 1024;
const MAX_FILE_BYTES = 50 * MB;
// Without the server, only small files can be kept in the browser
const MAX_OFFLINE_BYTES = 3 * MB;

const FORMATS = {
    PDF: { extensions: ['pdf'], Icon: FileText, badge: 'bg-rose-50 text-rose-600 border-rose-200/80' },
    IMAGE: { extensions: ['jpg', 'jpeg', 'png', 'webp', 'svg'], Icon: ImageIcon, badge: 'bg-blue-50 text-blue-600 border-blue-200/80' },
    EXCEL: { extensions: ['xlsx', 'xls', 'csv'], Icon: FileSpreadsheet, badge: 'bg-emerald-50 text-emerald-600 border-emerald-200/80' },
    PPT: { extensions: ['ppt', 'pptx'], Icon: Presentation, badge: 'bg-amber-50 text-amber-600 border-amber-200/80' },
};
const FORMAT_BY_EXTENSION = new Map(
    Object.entries(FORMATS).flatMap(([format, { extensions }]) => extensions.map((ext) => [ext, format]))
);
const ACCEPT = [...FORMAT_BY_EXTENSION.keys()].map((ext) => `.${ext}`).join(',');

const formatOf = (file) => FORMAT_BY_EXTENSION.get(file.name.split('.').pop().toLowerCase());
const sizeLabel = (bytes) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

/**
 * Add-file dialog of the Testing Method and Supplier Inspection Report tabs.
 * The Event Test checksheet keeps its own dialog (QALabUploadModal).
 */
export default function DocumentUploadModal({ title, subtitle, onUploaded, onClose }) {
    const [file, setFile] = useState(null);
    const [name, setName] = useState('');
    const [error, setError] = useState('');
    const [dragOver, setDragOver] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const inputRef = useRef(null);

    const chooseFile = (picked) => {
        if (!picked || uploading) return;
        if (!formatOf(picked)) {
            setError(`"${picked.name}" is not supported. Please choose a PDF, image, Excel or PPT file.`);
            return;
        }
        if (picked.size > MAX_FILE_BYTES) {
            setError(`"${picked.name}" is ${sizeLabel(picked.size)}. The limit is 50 MB.`);
            return;
        }
        setFile(picked);
        setError('');
    };

    // Ctrl+V anywhere in the dialog adds a copied image
    useEffect(() => {
        const handlePaste = (e) => {
            const image = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'));
            if (!image) return;
            e.preventDefault();
            const ext = image.type.split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
            chooseFile(new File([image], `pasted-image-${Date.now()}.${ext}`, { type: image.type }));
        };
        document.addEventListener('paste', handlePaste);
        return () => document.removeEventListener('paste', handlePaste);
    });

    const upload = async () => {
        try {
            return await requisitionApi.uploadFile(file, (e) => {
                if (e.total) setProgress(Math.round((e.loaded * 100) / e.total));
            });
        } catch (err) {
            const serverMessage = err?.response?.data?.message;
            if (serverMessage) throw new Error(serverMessage);
            if (file.size > MAX_OFFLINE_BYTES) {
                throw new Error('Upload failed because the server could not be reached. Please try again.');
            }
            return { url: await readAsDataUrl(file) };
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (uploading) return;
        if (!file) {
            setError('Please choose a file.');
            return;
        }
        setUploading(true);
        setProgress(0);
        setError('');
        try {
            const uploaded = await upload();
            await onUploaded({
                name: name.trim() || file.name,
                format: uploaded?.format || formatOf(file),
                uploadingDate: uploaded?.uploadingDate || new Date().toISOString(),
                fileUrl: uploaded?.url || '',
                fileName: uploaded?.fileName || file.name,
                fileSize: uploaded?.fileSize || file.size,
                mimeType: uploaded?.mimeType || file.type || '',
            });
            onClose();
        } catch (err) {
            setError(err.message || 'The file could not be read.');
            setUploading(false);
        }
    };

    const handleClose = () => {
        if (!uploading) onClose();
    };

    const { Icon, badge } = file ? FORMATS[formatOf(file)] : {};

    return (
        <QALabModal title={title} subtitle={subtitle} onClose={handleClose}>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
                <div>
                    <span className={fieldLabelClass}>File *</span>
                    <input
                        ref={inputRef}
                        type="file"
                        accept={ACCEPT}
                        aria-label="File"
                        className="hidden"
                        onChange={(e) => {
                            chooseFile(e.target.files?.[0]);
                            e.target.value = '';
                        }}
                    />
                    {file ? (
                        <div className="rounded-xl border border-slate-200 p-3">
                            <div className="flex items-center gap-3">
                                <span className={`w-10 h-10 rounded-lg border flex items-center justify-center flex-shrink-0 ${badge}`}>
                                    <Icon className="w-5 h-5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-slate-900 truncate" title={file.name}>{file.name}</p>
                                    <p className="text-xs text-slate-500">{formatOf(file)}, {sizeLabel(file.size)}</p>
                                </div>
                                {!uploading && (
                                    <button
                                        type="button"
                                        onClick={() => setFile(null)}
                                        aria-label="Remove file"
                                        title="Remove file"
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                            {uploading && (
                                <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                    <div className="h-full bg-[#2563EB] transition-[width] duration-200" style={{ width: `${progress}%` }} />
                                </div>
                            )}
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => inputRef.current.click()}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setDragOver(true);
                            }}
                            onDragLeave={() => setDragOver(false)}
                            onDrop={(e) => {
                                e.preventDefault();
                                setDragOver(false);
                                chooseFile(e.dataTransfer.files?.[0]);
                            }}
                            className={`w-full rounded-xl border-2 border-dashed px-4 py-7 text-center cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                dragOver ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/50'
                            }`}
                        >
                            <UploadCloud className="w-7 h-7 mx-auto text-blue-600 pointer-events-none" />
                            <span className="block mt-2 text-sm font-semibold text-slate-800 pointer-events-none">
                                Click to choose a file, or drop it here
                            </span>
                            <span className="block mt-1 text-xs text-slate-500 pointer-events-none">
                                PDF, image, Excel or PPT up to 50 MB. Ctrl+V pastes an image.
                            </span>
                        </button>
                    )}
                    {error && <p role="alert" className="text-xs text-red-600 mt-1.5 break-words">{error}</p>}
                </div>
                <div>
                    <label htmlFor="document-name" className={fieldLabelClass}>Name (Optional)</label>
                    <input
                        id="document-name"
                        type="text"
                        disabled={uploading}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={file ? file.name : 'Uses the file name if left blank'}
                        className={fieldInputClass}
                    />
                </div>
                <ModalFormActions
                    submitLabel={uploading ? `Uploading ${progress}%` : 'Upload'}
                    busy={uploading}
                    onCancel={handleClose}
                />
            </form>
        </QALabModal>
    );
}
