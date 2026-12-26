import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const SIZES = { md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-5xl' };

/**
 * Shared dialog frame for the QA-LAB forms. Rendered on the page body so the backdrop covers
 * the whole screen; inside the CMS layout it would be confined to the content area.
 */
export default function QALabModal({ title, subtitle, size = 'md', onClose, children }) {
    return createPortal(
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={`bg-white rounded-2xl shadow-xl border border-slate-200 w-full ${SIZES[size]} max-h-[90vh] overflow-y-auto`}
            >
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 break-words">{title}</h3>
                        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
                {children}
            </div>
        </div>,
        document.body
    );
}

export const fieldLabelClass = 'block text-xs font-semibold text-slate-700 uppercase mb-1';
export const fieldInputClass =
    'w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';

export function ModalFormActions({ submitLabel, busy = false, onCancel }) {
    return (
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
                Cancel
            </button>
            <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-500/25 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
                {submitLabel}
            </button>
        </div>
    );
}
