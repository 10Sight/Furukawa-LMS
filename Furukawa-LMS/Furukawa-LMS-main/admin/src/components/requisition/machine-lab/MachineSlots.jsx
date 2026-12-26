import { useState } from 'react';
import { addMonths, differenceInCalendarDays, eachDayOfInterval, format, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useBookMachineMutation, useCancelMachineBookingsMutation } from '../../../services/api/MachineLabApi';
import { fieldLabelClass } from '../QALabModal';
import LoadStatus from './LoadStatus';
import MonthCalendar from './MonthCalendar';
import RequisitionPicker from './RequisitionPicker';
import { saveOrAlert } from './machineLabUtils';
import { DAY_SLOTS } from './machineSlotUtils';
import { STATUS_STYLES } from './slotStatus';
import { useMachineBookings } from './useMachineBookings';
import useSlotUser from './useSlotUser';

const MONTHS_SHOWN = 3;
const MAX_RANGE_DAYS = 366; // also the most the server books at once
const NO_PURPOSE = { text: '', requisition: null };

const toDate = (key) => new Date(`${key}T00:00:00`);
/** Every date from one to the other, whichever comes first. */
const getDatesBetween = (a, b) => {
    const [start, end] = a <= b ? [a, b] : [b, a];
    return eachDayOfInterval({ start: toDate(start), end: toDate(end) }).map((day) => format(day, 'yyyy-MM-dd'));
};
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const smallButtonClass =
    'px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer';

/**
 * Availability of a machine: three months to choose a date, a date range or whole months from.
 * One date shows its time slots to book or cancel; several dates are booked for the full day.
 * Dates and times that are over can be booked too, so that work done earlier can be recorded.
 * With `requisition` ({ id, name, type }) slots are booked for it; otherwise the user chooses one.
 * `onBooked` gets { complete }, which is false when others had just taken some of the slots.
 */
export default function MachineSlots({ machineId, unit, requisition = null, initialDate, onBooked }) {
    const { isOwn, canCancel } = useSlotUser();
    const [bookMachine, { isLoading: isBooking }] = useBookMachineMutation();
    const [cancelBookings, { isLoading: isCancelling }] = useCancelMachineBookingsMutation();
    const [firstMonth, setFirstMonth] = useState(() => startOfMonth(initialDate ? toDate(initialDate) : new Date()));
    const [dates, setDates] = useState(() => new Set(initialDate ? [initialDate] : []));
    const [rangeStart, setRangeStart] = useState(null); // set until the end date is clicked
    const [hoveredDate, setHoveredDate] = useState(null);
    const [selected, setSelected] = useState(() => new Set());
    const [purpose, setPurpose] = useState(NO_PURPOSE);
    const [error, setError] = useState('');

    const sortedDates = [...dates].sort();
    const singleDate = sortedDates.length === 1 ? sortedDates[0] : null;
    const { bookings, isReady, error: loadError, retry } = useMachineBookings(machineId, {
        firstMonth,
        monthCount: MONTHS_SHOWN,
        sortedDates,
    });

    // One pass over the chosen dates: what is free, and which own bookings can be cancelled
    const freePicks = [];
    const ownBookings = [];
    let busyDayCount = 0;
    sortedDates.forEach((date) => {
        const freeBefore = freePicks.length;
        DAY_SLOTS.forEach(({ hour }) => {
            const booking = bookings[date]?.[hour];
            if (!booking) freePicks.push({ date, hour });
            else if (
                isOwn(booking) && !booking.completedAt &&
                (!requisition || (booking.requisition?.type === requisition.type && String(booking.requisition.id) === String(requisition.id)))
            ) {
                ownBookings.push({ date, hour });
            }
        });
        if (freePicks.length - freeBefore < DAY_SLOTS.length) busyDayCount += 1;
    });
    const freeSlots = singleDate ? freePicks.map(({ hour }) => hour) : [];
    const picks = singleDate ? freePicks.filter(({ hour }) => selected.has(hour)) : freePicks;
    const allSlotsSelected = freeSlots.length > 0 && freeSlots.every((hour) => selected.has(hour));

    const getRange = (end) => getDatesBetween(rangeStart, end);
    const previewDates = new Set(rangeStart && hoveredDate ? getRange(hoveredDate) : []);

    const changeDates = (next, nextRangeStart = null) => {
        const sorted = [...next].sort();
        if (sorted.length > 1 && differenceInCalendarDays(toDate(sorted.at(-1)), toDate(sorted[0])) >= MAX_RANGE_DAYS) {
            setError('Please select dates within one year.');
            return;
        }
        setDates(next);
        setRangeStart(nextRangeStart);
        setHoveredDate(null);
        setSelected(new Set());
        setError('');
    };

    /** First click: start date. Second click: end date. A chosen date is taken out again by clicking it. */
    const clickDate = (key) => {
        if (dates.has(key)) changeDates(new Set([...dates].filter((date) => date !== key)));
        else if (rangeStart) changeDates(new Set(getRange(key)));
        else changeDates(new Set([key]), key);
    };

    const toggleMonth = (keys, select) => {
        const next = new Set(dates);
        keys.forEach((key) => (select ? next.add(key) : next.delete(key)));
        changeDates(next);
    };

    const toggleSlot = (hour) => {
        setError('');
        setSelected((prev) => {
            const next = new Set(prev);
            if (!next.delete(hour)) next.add(hour);
            return next;
        });
    };

    const handleBook = async (e) => {
        e.preventDefault();
        const chosen = requisition ? { text: requisition.name, requisition } : purpose;
        if (!chosen.text.trim()) {
            setError('Please choose a requisition.');
            return;
        }
        const result = await saveOrAlert(
            bookMachine({
                machineId,
                dates: [...new Set(picks.map(({ date }) => date))],
                hours: singleDate ? picks.map(({ hour }) => hour) : undefined, // left out: the full day
                purpose: chosen.text.trim(),
                requisitionId: chosen.requisition ? String(chosen.requisition.id) : undefined,
                requisitionType: chosen.requisition?.type,
            })
        );
        if (!result) return;
        setSelected(new Set());
        setPurpose(NO_PURPOSE);
        // Hours that were shown as booked before are no surprise
        const taken = result.taken.filter(({ date, hour }) => !bookings[date]?.[hour]);
        if (taken.length > 0) {
            const list = taken.slice(0, 5).map(({ date, hour }) => `${format(toDate(date), 'd MMM')} ${DAY_SLOTS[hour].label}`).join(', ');
            setError(`Already booked by someone else: ${list}${taken.length > 5 ? ` and ${taken.length - 5} more` : ''}`);
        }
        onBooked?.({ complete: taken.length === 0 });
    };

    const handleCancel = (slot, booking) => {
        if (!window.confirm(`Cancel the booking for ${slot.label} (${booking.purpose})?`)) return;
        saveOrAlert(cancelBookings({ machineId, dates: [singleDate], hours: [slot.hour] }));
    };

    const handleCancelOwn = () => {
        const ownDates = [...new Set(ownBookings.map(({ date }) => date))];
        if (!window.confirm(`Cancel your ${plural(ownBookings.length, 'booked slot')} on ${plural(ownDates.length, 'day')}?`)) return;
        saveOrAlert(
            cancelBookings({
                machineId,
                dates: ownDates,
                onlyMine: true,
                requisitionId: requisition ? String(requisition.id) : undefined,
                requisitionType: requisition?.type,
            })
        );
    };

    const renderBooking = (slot, booking) => {
        const { status } = booking;
        return (
            <li key={slot.hour} className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                    <p className="flex justify-between gap-2 text-sm font-semibold text-slate-900">
                        {slot.label}
                        <span className="text-rose-700">Full</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-700 break-words">{booking.purpose}</p>
                    <p className="text-xs text-slate-600 break-words">{booking.bookedByName}</p>
                    <p className={`mt-0.5 text-xs font-bold ${STATUS_STYLES[status]}`}>{status}</p>
                </div>
                {canCancel(booking) && (
                    <button
                        type="button"
                        disabled={isCancelling}
                        onClick={() => handleCancel(slot, booking)}
                        aria-label={`Cancel booking ${slot.label}`}
                        title="Cancel booking"
                        className="p-1 rounded-lg text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                )}
            </li>
        );
    };

    const renderSlot = (slot) => {
        const booking = bookings[singleDate]?.[slot.hour];
        if (booking) return renderBooking(slot, booking);

        const isSelected = selected.has(slot.hour);
        return (
            <li key={slot.hour}>
                <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleSlot(slot.hour)}
                    className={`w-full h-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold cursor-pointer ${
                        isSelected
                            ? 'bg-[#2563EB] border-blue-600 text-white'
                            : 'bg-emerald-50 border-emerald-200 text-slate-900 hover:border-emerald-500'
                    }`}
                >
                    {slot.label}
                    <span className={isSelected ? '' : 'text-emerald-700'}>{isSelected ? 'Selected' : 'Available'}</span>
                </button>
            </li>
        );
    };

    const formatDay = (key) => format(toDate(key), 'd MMM yyyy');
    let hint = 'Click a start date, then an end date. Or select a whole month.';
    if (rangeStart) hint = `Start date: ${formatDay(rangeStart)}. Now click the end date, or choose slots for this day only.`;
    else if (sortedDates.length > 1) hint = 'Click a selected day to take it out, or another day to start a new range.';

    let heading = `${sortedDates.length} days selected`;
    if (sortedDates.length > 1) heading += ` (${formatDay(sortedDates[0])} to ${formatDay(sortedDates.at(-1))})`;
    if (singleDate) heading = format(toDate(singleDate), 'EEEE, d MMMM yyyy');

    let availabilityText = 'The machine is booked for the full day (24 hours) on each date.';
    if (freePicks.length === 0) availabilityText = singleDate ? 'All slots are full' : 'All selected days are full';
    else if (singleDate) availabilityText = `${plural(freeSlots.length, 'slot')} available`;
    else if (busyDayCount > 0) availabilityText += ` ${plural(busyDayCount, 'day')} already ${busyDayCount === 1 ? 'has' : 'have'} bookings; only the free hours are booked there.`;

    if (loadError) return <LoadStatus error={loadError} onRetry={retry} />;

    return (
        <div>
            <div className="mb-4 flex items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={() => setFirstMonth((prev) => addMonths(prev, -1))}
                    aria-label="Previous month"
                    className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                    <ChevronLeft className="w-4 h-4" />
                </button>
                <p aria-live="polite" className="text-sm text-slate-700 text-center">{hint}</p>
                <button
                    type="button"
                    onClick={() => setFirstMonth((prev) => addMonths(prev, 1))}
                    aria-label="Next month"
                    className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: MONTHS_SHOWN }, (_, index) => addMonths(firstMonth, index)).map((month) => (
                    <MonthCalendar
                        key={month.getTime()}
                        month={month}
                        now={new Date()}
                        bookings={bookings}
                        isReady={isReady}
                        selectedDates={dates}
                        previewDates={previewDates}
                        onClickDate={clickDate}
                        onHoverDate={setHoveredDate}
                        onToggleMonth={toggleMonth}
                    />
                ))}
            </div>

            {sortedDates.length > 0 && !isReady && <LoadStatus />}
            {sortedDates.length > 0 && isReady && (
                <div className="mt-6 pt-5 border-t border-slate-200">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                        <div className="mr-auto">
                            <h3 aria-live="polite" className="text-sm font-bold text-slate-900">{heading}</h3>
                            <p className="text-sm text-slate-600">{availabilityText}</p>
                        </div>
                        {ownBookings.length > 1 && (
                            <button
                                type="button"
                                disabled={isCancelling}
                                onClick={handleCancelOwn}
                                className="disabled:opacity-60 px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-sm font-semibold text-rose-700 cursor-pointer"
                            >
                                Cancel my {ownBookings.length} booked slots
                            </button>
                        )}
                        {singleDate && freeSlots.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setSelected(new Set(allSlotsSelected ? [] : freeSlots))}
                                className={smallButtonClass}
                            >
                                {allSlotsSelected ? 'Clear slots' : 'Select all slots'}
                            </button>
                        )}
                        <button type="button" onClick={() => changeDates(new Set())} className={smallButtonClass}>
                            Clear dates
                        </button>
                    </div>
                    {singleDate && (
                        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">{DAY_SLOTS.map(renderSlot)}</ul>
                    )}
                    {picks.length > 0 && (
                        <form
                            onSubmit={handleBook}
                            // In the dialog the button stays in view while the slots are scrolled
                            className={`mt-4 ${requisition ? 'sticky bottom-0 bg-white border-t border-slate-200 pb-3 pt-1' : ''}`}
                        >
                            {!requisition && (
                                <>
                                    <label htmlFor="machine-slot-purpose" className={fieldLabelClass}>For which requisition? *</label>
                                    <RequisitionPicker
                                        id="machine-slot-purpose"
                                        unit={unit}
                                        value={purpose}
                                        onChange={(value) => {
                                            setPurpose(value);
                                            setError('');
                                        }}
                                    />
                                </>
                            )}
                            <button
                                type="submit"
                                disabled={isBooking}
                                className="mt-2 disabled:opacity-60 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                            >
                                Book {singleDate ? plural(picks.length, 'slot') : plural(new Set(picks.map(({ date }) => date)).size, 'day')}
                            </button>
                        </form>
                    )}
                    {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
                </div>
            )}
        </div>
    );
}
