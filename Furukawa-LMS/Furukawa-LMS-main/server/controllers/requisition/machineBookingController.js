import { BOOKING_STATUSES, HOURS_PER_DAY, MachineBookingModel } from '../../models/requisition/machineBookingModel.js';
import { isDuplicateError } from '../../models/requisition/machineLabTables.js';
import { hasPermission } from '../../models/requisition/approvalHelpers.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { assertRecordInScope, unitFilterSql } from '../../utils/unitScope.util.js';
import { MACHINE_LAB_MANAGE, loadMachine, parseId, parseText } from './machineLabHelpers.js';

const REQUISITION_TYPES = ['General Test Requisition', 'Event Test Requisition'];
const MAX_DATES_PER_REQUEST = 366;
const MAX_DAYS_PER_VIEW = 1100;
const MAX_PAGE_SIZE = 100;
const ALL_HOURS = Array.from({ length: HOURS_PER_DAY }, (_, hour) => hour);
const DAY_MS = 24 * 60 * 60 * 1000;

function parseDate(value, label = 'date') {
    const text = String(value ?? '');
    const time = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN;
    // Date.parse moves 2026-02-30 to March, so the text is compared again
    if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== text) {
        throw new ApiError(`Invalid ${label}. Use YYYY-MM-DD.`, 400);
    }
    return text;
}

function parseDates(value) {
    if (!Array.isArray(value) || value.length === 0) throw new ApiError('Select at least one date.', 400);
    const dates = [...new Set(value.map((date) => parseDate(date)))].sort();
    if (dates.length > MAX_DATES_PER_REQUEST) {
        throw new ApiError(`At most ${MAX_DATES_PER_REQUEST} dates can be selected at once.`, 400);
    }
    return dates;
}

/** Hours 0 to 23. Left out means the full day. */
function parseHours(value) {
    if (value === undefined || value === null) return ALL_HOURS;
    if (!Array.isArray(value) || value.length === 0) throw new ApiError('Select at least one time slot.', 400);
    const hours = [...new Set(value)];
    if (hours.some((hour) => !Number.isInteger(hour) || hour < 0 || hour >= HOURS_PER_DAY)) {
        throw new ApiError('Invalid time slot.', 400);
    }
    return hours;
}

function parseRequisition({ requisitionId, requisitionType }) {
    const id = parseText(requisitionId, 'Requisition id', { max: 100 });
    if (!id) return { requisitionId: null, requisitionType: null };
    if (!REQUISITION_TYPES.includes(requisitionType)) throw new ApiError('Invalid requisition type.', 400);
    return { requisitionId: id, requisitionType };
}

/** Name as shown in the log, e.g. "Asha Rao (FM102)". Taken from the login, never from the request. */
function getActor({ user }) {
    const code = user.empCode || user.employeeId || user.empId || user.id;
    const name = user.fullName || user.name || user.userName || 'User';
    return { id: user.id, name: `${name} (${code})`.slice(0, 200) };
}

/** GET /machines/:id/availability?from=YYYY-MM-DD&to=YYYY-MM-DD. Hours that are not listed are free. */
export const getMachineAvailability = asyncHandler(async (req, res) => {
    const from = parseDate(req.query.from, 'from date');
    const to = parseDate(req.query.to, 'to date');
    const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
    if (days < 1 || days > MAX_DAYS_PER_VIEW) throw new ApiError('Invalid date range.', 400);
    const machine = await loadMachine(req);
    res.json({ success: true, data: await MachineBookingModel.getActive(machine.id, from, to) });
});

/**
 * POST /machines/:id/bookings { dates, hours?, purpose, requisitionId?, requisitionType? }
 * Without `hours` the full day is booked. Hours that are already booked are skipped and returned in `taken`.
 */
export const createMachineBooking = asyncHandler(async (req, res) => {
    const body = req.body || {};
    const booking = {
        dates: parseDates(body.dates),
        hours: parseHours(body.hours),
        purpose: parseText(body.purpose, 'Requisition', { max: 255, required: true }),
        ...parseRequisition(body),
        user: getActor(req),
    };
    const machine = await loadMachine(req);
    let result;
    try {
        result = await MachineBookingModel.create(machine.id, booking);
    } catch (error) {
        if (isDuplicateError(error)) throw new ApiError('Someone else just booked this slot. Please try again.', 409);
        throw error;
    }
    if (!result) throw new ApiError('Machine not found. It may have been deleted.', 404);
    if (result.bookedCount === 0) throw new ApiError('All selected slots are already booked.', 409);
    res.status(201).json({
        success: true,
        message: `${result.bookedCount} ${result.bookedCount === 1 ? 'slot' : 'slots'} booked.`,
        data: result,
    });
});

/**
 * POST /machines/:id/bookings/cancel { dates?, hours?, requisitionId?, requisitionType?, onlyMine? }
 * People cancel their own bookings; managers can cancel anyone's. Completed bookings are left alone.
 */
export const cancelMachineBookings = asyncHandler(async (req, res) => {
    const body = req.body || {};
    const filter = {
        dates: body.dates === undefined ? null : parseDates(body.dates),
        hours: body.hours === undefined ? null : parseHours(body.hours),
        ...parseRequisition(body),
    };
    if (!filter.dates && !filter.requisitionId) throw new ApiError('Select what to cancel.', 400);
    const machine = await loadMachine(req);
    const user = getActor(req);
    const onlyMine = body.onlyMine === true || !hasPermission(req.user, MACHINE_LAB_MANAGE);
    const cancelledCount = await MachineBookingModel.cancel(machine.id, {
        ...filter,
        bookedById: onlyMine ? user.id : null,
        user,
    });
    if (cancelledCount === 0) {
        if (await MachineBookingModel.hasActive(machine.id, filter)) {
            throw new ApiError('Only the person who booked, or an admin, can cancel this booking.', 403);
        }
        throw new ApiError('There is no booking to cancel. It may be cancelled or completed already.', 404);
    }
    res.json({
        success: true,
        message: `${cancelledCount} ${cancelledCount === 1 ? 'slot' : 'slots'} cancelled.`,
        data: { cancelledCount },
    });
});

async function loadBooking(req) {
    const booking = await MachineBookingModel.getById(parseId(req.params.id, 'booking id'));
    if (!booking || booking.firstHour === null) throw new ApiError('Booking not found. It may be cancelled.', 404);
    await assertRecordInScope(req, booking);
    return booking;
}

/** PATCH /bookings/:id/complete */
export const completeMachineBooking = asyncHandler(async (req, res) => {
    const booking = await loadBooking(req);
    if (!booking.hasStarted) throw new ApiError('This booking has not started yet.', 409);
    if (!booking.completedAt) await MachineBookingModel.setCompleted(booking.id, getActor(req));
    res.json({ success: true, message: 'Booking marked completed.' });
});

/** PATCH /bookings/:id/reopen */
export const reopenMachineBooking = asyncHandler(async (req, res) => {
    const booking = await loadBooking(req);
    await MachineBookingModel.setCompleted(booking.id, null);
    res.json({ success: true, message: 'Booking is pending again.' });
});

/** GET /machines/:id/log?status=&page=&pageSize= */
export const getMachineLog = asyncHandler(async (req, res) => {
    const { status } = req.query;
    if (status && !BOOKING_STATUSES.includes(status)) throw new ApiError('Invalid status.', 400);
    const page = Math.max(1, Math.trunc(Number(req.query.page)) || 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(Number(req.query.pageSize)) || 20));
    const machine = await loadMachine(req);
    const { entries, counts } = await MachineBookingModel.getLog(machine.id, { status, page, pageSize });
    res.json({ success: true, data: { entries, counts, page, pageSize, total: counts[status || 'All'] } });
});

/** GET /bookings?requisitionType=&requisitionId= */
export const getRequisitionBookings = asyncHandler(async (req, res) => {
    const { requisitionId, requisitionType } = parseRequisition(req.query);
    if (!requisitionId) throw new ApiError('Requisition id is required.', 400);
    const scopeParams = [];
    const scopeSql = unitFilterSql(req, 'm.unitId', scopeParams);
    const bookings = await MachineBookingModel.getByRequisition(requisitionType, requisitionId, { scopeSql, scopeParams });
    res.json({ success: true, data: bookings });
});
