import { Pencil, Trash2 } from 'lucide-react';
import MachineLabModal from './MachineLabModal';

function formatDate(iso) {
    const date = iso ? new Date(iso) : null;
    if (!date || Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function MachineDetailModal({ machine, folderName, unitLabel, onEdit, onDelete, onClose }) {
    const rows = [
        ['Machine Code', machine.code],
        ['Folder', folderName],
        ['Unit', unitLabel],
        ['Added', formatDate(machine.createdAt)],
        ['Last Updated', formatDate(machine.updatedAt)],
    ].filter(([, value]) => value);

    return (
        <MachineLabModal title={machine.name} subtitle="Machine Lab" onClose={onClose}>
            <dl className="px-5 py-3 text-sm divide-y divide-slate-100">
                {rows.map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-4 py-2.5">
                        <dt className="text-slate-500 font-medium">{label}</dt>
                        <dd className="font-semibold text-slate-800 text-right break-words min-w-0">{value}</dd>
                    </div>
                ))}
            </dl>
            <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap justify-end gap-2 bg-slate-50/50">
                <button
                    type="button"
                    onClick={onDelete}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs sm:text-sm font-semibold cursor-pointer"
                >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                </button>
                <button
                    type="button"
                    onClick={onEdit}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-semibold cursor-pointer"
                >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit / Move
                </button>
                <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                    Close
                </button>
            </div>
        </MachineLabModal>
    );
}
