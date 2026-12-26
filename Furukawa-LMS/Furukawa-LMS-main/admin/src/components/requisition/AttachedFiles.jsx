import { useEffect, useRef, useState } from 'react';
import { Paperclip, X } from 'lucide-react';
import { getFileLabel } from '../../utils/requisition/attachmentUtils';

function RemoveButton({ file, onRemove }) {
    return (
        <button
            type="button"
            onClick={() => onRemove(file)}
            title="Remove file"
            aria-label={`Remove ${getFileLabel(file)}`}
            className="w-7 h-7 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0 cursor-pointer"
        >
            <X className="w-4 h-4 stroke-[2.4]" />
        </button>
    );
}

/** Files of a checksheet cell: the file name for one file, a "3 files" button with a list for several. */
export default function AttachedFiles({ files, readOnly, onPreview, onRemove }) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    const several = files.length > 1;

    useEffect(() => {
        if (!open) return undefined;
        const handleOutside = (e) => {
            if (!rootRef.current?.contains(e.target)) setOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [open]);

    return (
        <div ref={rootRef} className="relative flex items-center gap-1">
            <button
                type="button"
                aria-expanded={several ? open : undefined}
                onClick={() => (several ? setOpen((prev) => !prev) : onPreview(files[0]))}
                title={several ? 'Show attached files' : `Open ${getFileLabel(files[0])}`}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-700 text-sm font-semibold max-w-[170px] cursor-pointer"
            >
                <Paperclip className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{several ? `${files.length} files` : getFileLabel(files[0])}</span>
            </button>
            {!several && !readOnly && <RemoveButton file={files[0]} onRemove={onRemove} />}

            {several && open && (
                <ul className="absolute right-0 top-full mt-1 z-40 w-72 max-h-64 overflow-y-auto bg-white rounded-lg border border-slate-200 shadow-lg py-1 text-left">
                    {files.map((file) => (
                        <li key={file.fileUrl} className="flex items-center gap-2 px-3 py-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setOpen(false);
                                    onPreview(file);
                                }}
                                title={`Open ${getFileLabel(file)}`}
                                className="flex-1 min-w-0 truncate text-left text-sm font-medium text-blue-700 hover:underline cursor-pointer"
                            >
                                {getFileLabel(file)}
                            </button>
                            {!readOnly && <RemoveButton file={file} onRemove={onRemove} />}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
