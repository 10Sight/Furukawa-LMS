import { useMemo } from 'react';
import { eachDayOfInterval, endOfMonth, format, getDay, startOfMonth } from 'date-fns';
import { DAY_SLOTS, countFreeSlots } from './machineSlotUtils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_STYLES = {
    full: { label: 'Full', cell: 'bg-rose-50 border-rose-200 text-rose-800' },
    partly: { cell: 'bg-amber-50 border-amber-200 text-amber-900' },
    loading: { label: '...', cell: 'bg-white border-slate-200 text-slate-500' },
    free: { label: 'Free', cell: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
};

function getDayStatus(free) {
    if (free === 0) return 'full';
    return free === DAY_SLOTS.length ? 'free' : 'partly';
}

/** One month with the availability of each day, which is unknown until `isReady`. */
export default function MonthCalendar({ month, now, bookings, isReady, selectedDates, previewDates, onClickDate, onHoverDate, onToggleMonth }) {
    const days = useMemo(
        () => eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) })
            .map((day) => ({ day, key: format(day, 'yyyy-MM-dd') })),
        [month]
    );
    const today = format(now, 'yyyy-MM-dd');
    const cells = days.map(({ day, key }) => {
        const free = countFreeSlots(bookings[key]);
        return { day, key, status: isReady ? getDayStatus(free) : 'loading', free };
    });
    const bookable = cells.filter((cell) => cell.free > 0).map((cell) => cell.key);
    const allSelected = bookable.length > 0 && bookable.every((key) => selectedDates.has(key));
    const title = format(month, 'MMMM yyyy');

    return (
        <div>
            <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                <button
                    type="button"
                    disabled={!isReady || bookable.length === 0}
                    aria-label={`${allSelected ? 'Clear' : 'Select'} ${title}`}
                    onClick={() => onToggleMonth(bookable, !allSelected)}
                    className="px-2.5 py-1 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {allSelected ? 'Clear month' : 'Select month'}
                </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS.map((name) => (
                    <span key={name} className="py-1 text-xs font-semibold text-slate-600">{name}</span>
                ))}
                {cells.map(({ day, key, status, free }, index) => {
                    const { label = `${free} left`, cell } = DAY_STYLES[status];
                    const isSelected = selectedDates.has(key);
                    let style = cell;
                    if (isSelected) style = 'bg-[#2563EB] border-blue-600 text-white';
                    else if (previewDates.has(key)) style = 'bg-blue-100 border-blue-300 text-blue-900';
                    return (
                        <button
                            key={key}
                            type="button"
                            data-date={key}
                            aria-pressed={isSelected}
                            aria-label={`${format(day, 'd MMMM yyyy')}, ${label}`}
                            onClick={() => onClickDate(key)}
                            onMouseEnter={() => onHoverDate(key)}
                            onFocus={() => onHoverDate(key)}
                            // The week starts on Monday
                            style={index === 0 ? { gridColumnStart: ((getDay(day) + 6) % 7) + 1 } : undefined}
                            className={`h-12 rounded-lg border flex flex-col items-center justify-center cursor-pointer hover:border-blue-400 ${style}`}
                        >
                            <span className={`text-sm font-bold ${key === today ? 'underline underline-offset-2' : ''}`}>
                                {format(day, 'd')}
                            </span>
                            <span className="text-[11px] font-semibold leading-tight">{label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
