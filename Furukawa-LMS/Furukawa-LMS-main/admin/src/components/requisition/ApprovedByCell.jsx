import { useState } from 'react';
import { Check, X } from 'lucide-react';

/**
 * Formats the current local date as DD-MM-YYYY for display in approval stamps.
 */
function formatCurrentDate() {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
}

/**
 * Shared footer cell for APPROVED BY in both General Test & Event Test checksheets.
 * Shows Approved and Reject buttons on the left side and renders approval details
 * (Name, Date, Status, and mandatory Rejection Reason when rejected).
 */
export default function ApprovedByCell({
    formData = {},
    approverName = 'Authorized User',
    onFormChange,
    minHeight = 46,
    canApprove = false,
    readOnly = false,
}) {
    const [rejectModalOpen, setRejectModalOpen] = useState(false);
    const [reasonInput, setReasonInput] = useState('');
    const [reasonError, setReasonError] = useState('');
    const effectiveCanApprove = canApprove && !readOnly;

    const approvalStatus = formData.approvalStatus || '';
    const approvalName = formData.approvalName || '';
    const approvalDate = formData.approvalDate || '';
    const rejectionReason = formData.rejectionReason || '';
    const legacyApprovedBy =
        formData.approvedBy && formData.approvedBy !== 'Yadvendar Yadav'
            ? formData.approvedBy
            : '';

    const resolvedName = (approverName && approverName.trim()) ? approverName.trim() : 'Authorized User';

    const handleApprove = (e) => {
        e.stopPropagation();
        if (!effectiveCanApprove || !onFormChange) return;
        const dateStr = formatCurrentDate();
        onFormChange({
            approvalStatus: 'Approved',
            approvalName: resolvedName,
            approvalDate: dateStr,
            rejectionReason: '',
            approvedBy: `${resolvedName} (${dateStr}) - Approved`,
        });
    };

    const handleOpenReject = (e) => {
        e.stopPropagation();
        if (!effectiveCanApprove) return;
        setReasonInput(rejectionReason || '');
        setReasonError('');
        setRejectModalOpen(true);
    };

    const handleConfirmReject = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!effectiveCanApprove) return;
        const trimmed = reasonInput.trim();
        if (!trimmed) {
            setReasonError('Reason is mandatory.');
            return;
        }
        if (!onFormChange) return;
        const dateStr = formatCurrentDate();
        onFormChange({
            approvalStatus: 'Rejected',
            approvalName: resolvedName,
            approvalDate: dateStr,
            rejectionReason: trimmed,
            approvedBy: `${resolvedName} (${dateStr}) - Rejected | Reason: ${trimmed}`,
        });
        setRejectModalOpen(false);
        setReasonError('');
    };

    return (
        <div
            className="w-full flex items-center justify-between gap-2 px-1.5 py-1"
            style={{ minHeight: `${minHeight}px` }}
        >
            {/* Left side: Approved & Reject action buttons (only shown for Admin / role-based approvers when not read-only) */}
            {effectiveCanApprove && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1 flex-shrink-0 no-print">
                    <button
                        type="button"
                        onClick={handleApprove}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${approvalStatus === 'Approved'
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                            }`}
                        title="Approve Checksheet"
                    >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                        <span>Approved</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleOpenReject}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${approvalStatus === 'Rejected'
                            ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                            : 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                            }`}
                        title="Reject Checksheet"
                    >
                        <X className="w-3 h-3 stroke-[2.5]" />
                        <span>Reject</span>
                    </button>
                </div>
            )}

            {/* Right side: Approval / Rejection Summary */}
            <div className={`flex-1 min-w-0 flex flex-col ${effectiveCanApprove ? 'items-end text-right' : 'items-center text-center'} justify-center text-[11px] leading-tight`}>
                {approvalStatus === 'Approved' ? (
                    <>
                        <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px] uppercase tracking-wide">
                            Approved
                        </span>
                        <span className="font-semibold text-black truncate max-w-full mt-0.5" title={approvalName}>
                            {approvalName}
                        </span>
                        <span className="text-[10.5px] text-slate-700">
                            {approvalDate}
                        </span>
                    </>
                ) : approvalStatus === 'Rejected' ? (
                    <>
                        <span className="inline-block px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px] uppercase tracking-wide">
                            Rejected
                        </span>
                        <span className="font-semibold text-black truncate max-w-full mt-0.5" title={approvalName}>
                            {approvalName}
                        </span>
                        <span className="text-[10.5px] text-slate-700">
                            {approvalDate}
                        </span>
                        {rejectionReason && (
                            <span
                                className="text-[10.5px] text-rose-700 font-medium break-words max-w-full mt-0.5"
                                title={rejectionReason}
                            >
                                Reason: {rejectionReason}
                            </span>
                        )}
                    </>
                ) : legacyApprovedBy ? (
                    <span className="text-[11px] text-black break-words max-w-full">
                        {legacyApprovedBy}
                    </span>
                ) : null}
            </div>

            {/* Mandatory Rejection Reason Modal */}
            {effectiveCanApprove && rejectModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 no-print"
                    onClick={(e) => {
                        e.stopPropagation();
                        setRejectModalOpen(false);
                    }}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden text-left"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                            <h3 className="text-sm font-bold text-slate-900">
                                Reject Requisition Checksheet
                            </h3>
                            <button
                                type="button"
                                onClick={() => setRejectModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <form onSubmit={handleConfirmReject} className="p-5 space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Rejection Reason *
                                </label>
                                <textarea
                                    required
                                    autoFocus
                                    rows={3}
                                    value={reasonInput}
                                    onChange={(e) => {
                                        setReasonInput(e.target.value);
                                        if (reasonError && e.target.value.trim()) {
                                            setReasonError('');
                                        }
                                    }}
                                    placeholder="Enter mandatory reason for rejection..."
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                                />
                                {reasonError && (
                                    <p className="text-xs text-rose-600 font-medium mt-1">
                                        {reasonError}
                                    </p>
                                )}
                            </div>
                            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setRejectModalOpen(false)}
                                    className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs sm:text-sm font-medium cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold shadow-2xs cursor-pointer"
                                >
                                    Confirm Reject
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
