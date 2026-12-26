import { differenceInCalendarDays } from 'date-fns';

/** Time slot helpers. A booking has `date` (yyyy-MM-dd) and `hours`, the start hours of its slots. */

const HOURS_PER_DAY = 24;
const toTime = (hour) => `${String(hour).padStart(2, '0')}:00`;

/** The slots of every day, one per hour. */
export const DAY_SLOTS = Array.from({ length: HOURS_PER_DAY }, (_, hour) => ({
    hour,
    label: `${toTime(hour)} - ${toTime(hour + 1)}`,
}));

/** { [date]: { [hour]: booking } } */
export function groupByDateAndHour(entries) {
    const bookings = {};
    entries.forEach((entry) => {
        bookings[entry.date] ??= {};
        entry.hours.forEach((hour) => {
            bookings[entry.date][hour] = entry;
        });
    });
    return bookings;
}

/** How many slots of a day are free. */
export function countFreeSlots(dayBookings) {
    return DAY_SLOTS.length - Object.keys(dayBookings || {}).length;
}

/** Joins neighbouring hours: 8, 9, 14 -> ["08:00 - 10:00", "14:00 - 15:00"] */
export function toTimeRanges(hours) {
    if (hours.length === DAY_SLOTS.length) return ['Full day'];
    const ranges = [];
    [...hours].sort((a, b) => a - b).forEach((hour) => {
        const last = ranges.at(-1);
        if (last?.end === hour) last.end += 1;
        else ranges.push({ start: hour, end: hour + 1 });
    });
    return ranges.map(({ start, end }) => `${toTime(start)} - ${toTime(end)}`);
}

/** Joins entries (earliest first) that follow each other day by day with the same times and status. */
export function mergeConsecutiveDates(entries) {
    const periods = [];
    const lastByKind = new Map();
    entries.forEach((entry) => {
        const kind = `${entry.hours.join()}|${entry.status}`;
        const last = lastByKind.get(kind);
        if (last && differenceInCalendarDays(new Date(`${entry.date}T00:00:00`), new Date(`${last.endDate}T00:00:00`)) === 1) {
            last.endDate = entry.date;
            return;
        }
        const period = { ...entry, endDate: entry.date };
        periods.push(period);
        lastByKind.set(kind, period);
    });
    return periods;
}
