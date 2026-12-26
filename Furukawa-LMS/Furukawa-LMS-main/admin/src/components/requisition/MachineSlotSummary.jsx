import { formatDisplayDate } from '../../utils/requisition/dateUtils';
import { mergeConsecutiveDates, toTimeRanges } from './machine-lab/machineSlotUtils';
import { STATUS_STYLES } from './machine-lab/slotStatus';

const MAX_PERIODS = 3;

function BookedPeriods({ entries }) {
    const periods = mergeConsecutiveDates(entries);
    return (
        <>
            {periods.slice(0, MAX_PERIODS).map((period) => (
                <p key={period.id} className="text-slate-800">
                    {formatDisplayDate(period.date)}
                    {period.endDate !== period.date && ` to ${formatDisplayDate(period.endDate)}`}, {toTimeRanges(period.hours).join(', ')}{' '}
                    <span className={`font-semibold ${STATUS_STYLES[period.status]}`}>{period.status}</span>
                </p>
            ))}
            {periods.length > MAX_PERIODS && <p className="text-slate-600">and {periods.length - MAX_PERIODS} more</p>}
        </>
    );
}

/** Under the Machine Name of a sheet row: the slots each chosen machine is booked for, and a button to book. */
export default function MachineSlotSummary({ machines, disabled, onSelect }) {
    return (
        <ul className="mt-1.5 space-y-2 text-xs text-center" onClick={(e) => e.stopPropagation()}>
            {machines.map(({ option, entries }) => (
                <li key={option.id} className={entries.length === 0 ? 'print:hidden' : ''}>
                    {machines.length > 1 && <p className="font-semibold text-slate-900 break-words">{option.code || option.name}</p>}
                    <BookedPeriods entries={entries} />
                    {!disabled && (
                        <button
                            type="button"
                            onClick={() => onSelect(option, entries)}
                            aria-label={`${entries.length === 0 ? 'Select slot' : 'Change slot'} for ${option.label}`}
                            className="mt-1 px-2.5 py-1 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold cursor-pointer print:hidden"
                        >
                            {entries.length === 0 ? 'Select slot' : 'Change slot'}
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}
