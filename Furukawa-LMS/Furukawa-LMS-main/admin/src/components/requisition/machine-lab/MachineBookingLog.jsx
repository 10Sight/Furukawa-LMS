import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { formatDisplayDate } from '../../../utils/requisition/dateUtils';
import { useGetMachineLogQuery, useSetBookingCompletedMutation } from '../../../services/api/MachineLabApi';
import LoadStatus from './LoadStatus';
import { saveOrAlert } from './machineLabUtils';
import { toTimeRanges } from './machineSlotUtils';
import { STATUS_STYLES } from './slotStatus';
import { LIVE } from './useMachineBookings';
import useSlotUser from './useSlotUser';

const PAGE_SIZE = 20;
const COLUMNS = [
    { label: 'Date and time', width: 'w-[23%]' },
    { label: 'Requisition', width: 'w-[29%]' },
    { label: 'Booked by', width: 'w-[24%]' },
    { label: 'Status', width: 'w-[24%]' },
];
const pageButtonClass =
    'px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const FILTERS = ['All', 'Pending', 'Scheduled', 'Completed', 'Cancelled'];

const formatDateTime = (iso) =>
    new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Every booking of a machine, newest date first, with its requisition and whether the work is done. */
export default function MachineBookingLog({ machineId }) {
    const { pathname } = useLocation();
    const [page, setPage] = useState(1);
    const [filter, setFilter] = useState('All');
    const { canComplete } = useSlotUser();
    const [setBookingCompleted, { isLoading: isSaving }] = useSetBookingCompletedMutation();
    // While another page or filter loads, `data` is still the previous one
    const { data, error, isFetching, refetch } = useGetMachineLogQuery(
        { machineId, status: filter === 'All' ? undefined : filter, page, pageSize: PAGE_SIZE },
        LIVE
    );
    const { entries = [], counts = {}, total = 0 } = data || {};
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    // The last page can disappear, e.g. when its only Pending booking is completed
    if (data && !isFetching && page > pageCount) setPage(pageCount);

    const chooseFilter = (name) => {
        setFilter(name);
        setPage(1);
    };


    return (
        <section aria-labelledby="machine-log-title">
            <h2 id="machine-log-title" className="text-base font-bold text-slate-900">Machine log</h2>
            {!data ? (
                <LoadStatus error={error} onRetry={refetch} />
            ) : counts.All === 0 ? (
                <p className="mt-3 pt-4 border-t border-slate-200 text-sm text-slate-600">
                    No bookings yet. They appear here once a time slot is booked.
                </p>
            ) : (
                <>
                    <div role="group" aria-label="Filter the log by status" className="mt-3 flex flex-wrap gap-2">
                        {FILTERS.map((name) => (
                            <button
                                key={name}
                                type="button"
                                aria-pressed={filter === name}
                                onClick={() => chooseFilter(name)}
                                className={`px-3 py-1.5 rounded-lg border text-sm font-semibold cursor-pointer ${
                                    filter === name
                                        ? 'bg-[#2563EB] border-blue-600 text-white'
                                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                {name} ({counts[name] || 0})
                            </button>
                        ))}
                    </div>
                    <div className="mt-3 max-h-80 overflow-auto border border-slate-200 rounded-xl">
                        <table className="w-full min-w-[560px] table-fixed text-sm text-left">
                            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700">
                                <tr>
                                    {COLUMNS.map(({ label, width }) => (
                                        <th key={label} scope="col" className={`px-3 py-2.5 font-semibold ${width}`}>{label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-800">
                                {entries.length === 0 && (
                                    <tr>
                                        <td colSpan={COLUMNS.length} className="px-3 py-4 text-slate-600">
                                            No {filter.toLowerCase()} bookings.
                                        </td>
                                    </tr>
                                )}
                                {entries.map((entry) => (
                                    <tr key={`${entry.id}-${entry.isCancelled ? entry.cancelledByName : ''}`} className="align-top">
                                        <td className="px-3 py-2.5">
                                            <span className="block font-semibold">{formatDisplayDate(entry.date)}</span>
                                            {toTimeRanges(entry.hours).map((time) => <span key={time} className="block">{time}</span>)}
                                        </td>
                                        <td className="px-3 py-2.5 break-words">
                                            {entry.requisition ? (
                                                <>
                                                    <Link
                                                        to={`${pathname.split('/machine/')[0]}/topic/${entry.requisition.id}`}
                                                        state={{ requisitionType: entry.requisition.type }}
                                                        className="font-semibold text-blue-700 hover:underline"
                                                    >
                                                        {entry.requisition.name}
                                                    </Link>
                                                    <span className="block text-xs text-slate-600">{entry.requisition.type}</span>
                                            </>
                                        ) : (
                                            entry.purpose
                                        )}
                                    </td>
                                    <td className="px-3 py-2.5 break-words">
                                        {entry.bookedByName}
                                        <span className="block text-xs text-slate-600">on {formatDateTime(entry.bookedAt)}</span>
                                    </td>
                                    <td className="px-3 py-2.5 break-words">
                                        <span className={`font-semibold ${STATUS_STYLES[entry.status]}`}>{entry.status}</span>
                                        {entry.cancelledByName && <span className="block text-xs text-slate-600">by {entry.cancelledByName}</span>}
                                        {entry.status === 'Completed' && (
                                            <span className="block text-xs text-slate-600">
                                                by {entry.completedByName} on {formatDateTime(entry.completedAt)}
                                            </span>
                                        )}
                                        {(entry.status === 'Pending' || entry.status === 'Completed') && canComplete && (
                                            <button
                                                type="button"
                                                disabled={isSaving}
                                                onClick={() => saveOrAlert(setBookingCompleted({ id: entry.id, completed: entry.status === 'Pending' }))}
                                                className={`mt-1.5 block px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                                                    entry.status === 'Pending'
                                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                                }`}
                                            >
                                                {entry.status === 'Pending' ? 'Mark completed' : 'Undo'}
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                    {pageCount > 1 && (
                        <div className="mt-2 flex items-center justify-end gap-3 text-sm text-slate-700">
                            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={pageButtonClass}>
                                Previous
                            </button>
                            <span aria-live="polite">Page {page} of {pageCount}</span>
                            <button type="button" disabled={page >= pageCount} onClick={() => setPage(page + 1)} className={pageButtonClass}>
                                Next
                            </button>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
