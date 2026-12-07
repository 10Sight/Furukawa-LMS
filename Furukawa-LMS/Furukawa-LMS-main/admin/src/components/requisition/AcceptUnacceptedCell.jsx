import { Check, X } from 'lucide-react';

/**
 * Formats the current local date as DD-MM-YYYY for display in acceptance stamps.
 */
function formatCurrentDate() {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
}

/**
 * Shared middle footer cell for Accept / Unaccepted actions in both General Test
 * and Event Test checksheets. Buttons appear only after the checksheet has been
 * Approved or Rejected.
 */
export default function AcceptUnacceptedCell({
    formData = {},
    actorName = 'Authorized User',
    onFormChange,
    canAccept = true,
    readOnly = false,
}) {
    const approvalStatus = formData.approvalStatus || '';
    const isReviewed = approvalStatus === 'Approved' || approvalStatus === 'Rejected';
    const showButtons = canAccept && isReviewed && !readOnly;

    const acceptanceStatus = formData.acceptanceStatus || '';
    const acceptanceName = formData.acceptanceName || '';
    const acceptanceDate = formData.acceptanceDate || '';
    const resolvedName = actorName && actorName.trim() ? actorName.trim() : 'Authorized User';

    const handleSelectAcceptance = (e, nextStatus) => {
        e.stopPropagation();
        if (!showButtons || !onFormChange) return;
        const dateStr = formatCurrentDate();
        onFormChange({
            acceptanceStatus: nextStatus,
            acceptanceName: resolvedName,
            acceptanceDate: dateStr,
        });
    };

    return (
        <div className="w-full flex flex-col items-center justify-center gap-1 px-1.5 py-1 min-h-[34px]">
            {showButtons && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 no-print">
                    <button
                        type="button"
                        onClick={(e) => handleSelectAcceptance(e, 'Accepted')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                            acceptanceStatus === 'Accepted'
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                        }`}
                        title="Accept Checksheet"
                    >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                        <span>Accept</span>
                    </button>
                    <button
                        type="button"
                        onClick={(e) => handleSelectAcceptance(e, 'Unaccepted')}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                            acceptanceStatus === 'Unaccepted'
                                ? 'bg-rose-600 text-white border-rose-700 shadow-2xs'
                                : 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                        }`}
                        title="Mark Checksheet as Unaccepted"
                    >
                        <X className="w-3 h-3 stroke-[2.5]" />
                        <span>Unaccepted</span>
                    </button>
                </div>
            )}

            {acceptanceStatus ? (
                <div className="flex flex-col items-center text-center text-[10.5px] leading-tight">
                    <span
                        className={`inline-block px-1.5 py-0.5 rounded font-bold text-[10px] uppercase tracking-wide ${
                            acceptanceStatus === 'Accepted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                        }`}
                    >
                        {acceptanceStatus}
                    </span>
                    {acceptanceName && (
                        <span className="font-semibold text-black truncate max-w-full mt-0.5" title={acceptanceName}>
                            {acceptanceName}
                        </span>
                    )}
                    {acceptanceDate && (
                        <span className="text-[10px] text-slate-600">{acceptanceDate}</span>
                    )}
                </div>
            ) : (
                !showButtons && (
                    <span className="text-[11px] text-slate-400 select-none print:hidden">
                        {isReviewed ? 'Pending User Acceptance' : 'Pending Approval / Rejection'}
                    </span>
                )
            )}
        </div>
    );
}
