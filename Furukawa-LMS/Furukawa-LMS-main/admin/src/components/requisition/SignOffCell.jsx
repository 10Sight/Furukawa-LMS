import { useState } from 'react';
import { Check, X } from 'lucide-react';
import QALabModal, { ModalFormActions, fieldInputClass, fieldLabelClass } from './QALabModal';
import { createSignOff, maxReasonLength, parseSignOff } from '../../utils/requisition/signOff';

const BUTTONS = [
    {
        status: 'Approved',
        label: 'Approve',
        icon: <Check className="w-3.5 h-3.5 stroke-[2.5]" />,
        active: 'bg-emerald-600 text-white border-emerald-700',
        idle: 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100',
    },
    {
        status: 'Rejected',
        label: 'Reject',
        icon: <X className="w-3.5 h-3.5 stroke-[2.5]" />,
        active: 'bg-rose-600 text-white border-rose-700',
        idle: 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100',
    },
];

function RejectReasonModal({ title, maxLength, onConfirm, onClose }) {
    const [reason, setReason] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!reason.trim()) {
            setError('Please enter a reason.');
            return;
        }
        onConfirm(reason.trim());
    };

    return (
        <QALabModal title={`Reject: ${title}`} onClose={onClose}>
            <form onSubmit={handleSubmit} className="p-5 space-y-3">
                <label className="block">
                    <span className={fieldLabelClass}>Rejection reason *</span>
                    <textarea
                        autoFocus
                        rows={3}
                        maxLength={maxLength}
                        value={reason}
                        onChange={(e) => {
                            setReason(e.target.value);
                            setError('');
                        }}
                        placeholder="Why is it rejected?"
                        className={fieldInputClass}
                    />
                </label>
                {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
                <ModalFormActions submitLabel="Reject" onCancel={onClose} />
            </form>
        </QALabModal>
    );
}

/**
 * Approve / Reject sign-off of a checksheet. The decision is stamped with the logged-in user and today's date.
 */
export default function SignOffCell({ title, value, userName, readOnly, inline = false, onChange }) {
    const [rejecting, setRejecting] = useState(false);
    const signOff = parseSignOff(value);

    const decide = (status) => {
        if (status === 'Rejected') setRejecting(true);
        else onChange(createSignOff(status, userName));
    };

    return (
        <div className={`flex items-center justify-center gap-1.5 px-1.5 py-1.5 ${inline ? 'flex-wrap' : 'flex-col'}`}>
            {signOff && (
                <div className="min-w-0 max-w-full text-center text-xs leading-snug text-black">
                    <span className={`font-bold ${signOff.status === 'Approved' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {signOff.status}
                    </span>
                    <span className={`font-semibold break-words ${inline ? 'ml-1.5' : 'block'}`}>{signOff.name}</span>
                    <span className={inline ? 'ml-1.5' : 'block'}>{signOff.date}</span>
                    {signOff.reason && <span className="block text-rose-700 break-words">Reason: {signOff.reason}</span>}
                </div>
            )}
            {/* Name typed by hand, on forms filled in before the buttons existed */}
            {!signOff && value && <span className="max-w-full text-sm text-center text-black break-words">{value}</span>}
            {!readOnly && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 print:hidden">
                    {BUTTONS.map(({ status, label, icon, active, idle }) => (
                        <button
                            key={status}
                            type="button"
                            onClick={() => decide(status)}
                            aria-label={`${label} ${title}`}
                            aria-pressed={signOff?.status === status}
                            className={`inline-flex items-center gap-1 h-7 px-2 rounded-md border text-xs font-semibold cursor-pointer ${
                                signOff?.status === status ? active : idle
                            }`}
                        >
                            {icon}
                            {label}
                        </button>
                    ))}
                </div>
            )}
            {rejecting && (
                <RejectReasonModal
                    title={title}
                    maxLength={maxReasonLength(userName)}
                    onConfirm={(reason) => {
                        onChange(createSignOff('Rejected', userName, reason));
                        setRejecting(false);
                    }}
                    onClose={() => setRejecting(false)}
                />
            )}
        </div>
    );
}
