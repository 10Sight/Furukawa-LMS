import { randomUUID } from 'crypto';
import { pool } from '../../db/connectDB.js';
import { executeQuery } from '../../db/mssqlHelper.js';

export const HOURS_PER_DAY = 24;
export const BOOKING_STATUSES = ['Pending', 'Scheduled', 'Completed', 'Cancelled'];

/**
 * Bookings as shown in the calendar and the log. The active and the cancelled hours of a booking are
 * separate entries. The hours are packed into one number (bit 0 = 00:00), so an entry is a single row.
 * A booking is Pending from its first hour until a person marks it completed.
 */
const entriesSql = (where) => `
    SELECT e.*,
           CASE WHEN e.isCancelled = 1 THEN 'Cancelled'
                WHEN e.completedAt IS NOT NULL THEN 'Completed'
                WHEN DATEADD(HOUR, e.firstHour, CAST(e.bookingDate AS DATETIME2)) <= GETDATE() THEN 'Pending'
                ELSE 'Scheduled' END AS status
    FROM (
        SELECT b.id, b.machineId, b.bookingDate, b.purpose, b.requisitionType, b.requisitionId,
               b.bookedById, b.bookedByName, b.bookedAt, b.completedByName, b.completedAt,
               CASE WHEN s.cancelledAt IS NULL THEN 0 ELSE 1 END AS isCancelled,
               MAX(s.cancelledByName) AS cancelledByName,
               MIN(s.slotHour) AS firstHour,
               SUM(POWER(2, CAST(s.slotHour AS INT))) AS hourMask
        FROM qa_lab_machine_bookings b
        INNER JOIN qa_lab_machine_booking_slots s ON s.bookingId = b.id
        INNER JOIN qa_lab_machines m ON m.id = b.machineId
        WHERE ${where}
        GROUP BY b.id, b.machineId, b.bookingDate, b.purpose, b.requisitionType, b.requisitionId,
                 b.bookedById, b.bookedByName, b.bookedAt, b.completedByName, b.completedAt,
                 CASE WHEN s.cancelledAt IS NULL THEN 0 ELSE 1 END
    ) e`;

// Dates travel as text, so no time zone can move them to another day
const ENTRY_COLUMNS = `
    id, machineId, CONVERT(CHAR(10), bookingDate, 23) AS date, purpose, requisitionType, requisitionId,
    bookedById, bookedByName, bookedAt, completedByName, completedAt, isCancelled, cancelledByName, hourMask, status`;

const toEntry = ({ id, hourMask, isCancelled, requisitionType, requisitionId, ...row }) => ({
    ...row,
    id: Number(id),
    isCancelled: Boolean(isCancelled),
    requisition: requisitionId ? { id: requisitionId, type: requisitionType, name: row.purpose } : null,
    hours: Array.from({ length: HOURS_PER_DAY }, (_, hour) => hour).filter((hour) => hourMask & (1 << hour)),
});

const MAX_ATTEMPTS = 3;
const HOUR_VALUES = Array.from({ length: HOURS_PER_DAY }, (_, hour) => `(${hour})`).join(', ');

// SQL Server cancels one of two transactions that wait for each other; it can simply be run again
const isDeadlockError = (error) => (error?.number ?? error?.originalError?.info?.number) === 1205 || /deadlock/i.test(error?.message);

/**
 * One attempt of MachineBookingModel.create. FORCESEEK and LOOP JOIN keep SQL Server from reading whole
 * tables, where it would wait for (and deadlock with) bookings of other machines that are being saved.
 */
async function createOnce(machineId, { dates, hours, purpose, requisitionType, requisitionId, user }) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [machines] = await connection.query(
            'SELECT id FROM qa_lab_machines WITH (UPDLOCK, HOLDLOCK, FORCESEEK) WHERE id = ? AND isDeleted = 0',
            [machineId]
        );
        if (machines.length === 0) {
            await connection.rollback();
            return null;
        }

        // `dates` are sorted
        const [booked] = await connection.query(
            `SELECT CONVERT(CHAR(10), slotDate, 23) AS date, slotHour AS hour
             FROM qa_lab_machine_booking_slots WITH (FORCESEEK)
             WHERE machineId = ? AND cancelledAt IS NULL AND slotDate BETWEEN CAST(? AS DATE) AND CAST(? AS DATE)`,
            [machineId, dates[0], dates.at(-1)]
        );
        const bookedKeys = new Set(booked.map(({ date, hour }) => `${date} ${hour}`));
        const taken = [];
        const freeMasks = new Map(); // date -> free hours, packed like in entriesSql
        let bookedCount = 0;
        dates.forEach((date) => hours.forEach((hour) => {
            if (bookedKeys.has(`${date} ${hour}`)) {
                taken.push({ date, hour });
                return;
            }
            freeMasks.set(date, (freeMasks.get(date) || 0) | (1 << hour));
            bookedCount += 1;
        }));

        if (bookedCount > 0) {
            const freeDates = [...freeMasks.keys()];
            const [bookings] = await connection.query(
                `INSERT INTO qa_lab_machine_bookings
                    (requestId, machineId, bookingDate, purpose, requisitionType, requisitionId, bookedById, bookedByName)
                 OUTPUT INSERTED.id, CONVERT(CHAR(10), INSERTED.bookingDate, 23) AS date
                 SELECT CAST(? AS UNIQUEIDENTIFIER), CAST(? AS INT), d.slotDate, ?, ?, ?, CAST(? AS INT), ?
                 FROM (VALUES ${freeDates.map(() => '(CAST(? AS DATE))').join(', ')}) d(slotDate)
                 OPTION (LOOP JOIN)`,
                [randomUUID(), machineId, purpose, requisitionType, requisitionId, user.id, user.name, ...freeDates]
            );
            await connection.query(
                `INSERT INTO qa_lab_machine_booking_slots (bookingId, machineId, slotDate, slotHour)
                 SELECT b.id, CAST(? AS INT), b.slotDate, h.slotHour
                 FROM (VALUES ${bookings.map(() => '(CAST(? AS BIGINT), CAST(? AS DATE), CAST(? AS INT))').join(', ')}) b(id, slotDate, hourMask)
                 INNER JOIN (VALUES ${HOUR_VALUES}) h(slotHour) ON b.hourMask & POWER(2, h.slotHour) <> 0
                 OPTION (LOOP JOIN)`,
                [machineId, ...bookings.flatMap(({ id, date }) => [id, date, freeMasks.get(date)])]
            );
        }
        await connection.commit();
        return { bookedCount, taken };
    } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
    }
}

export const MachineBookingModel = {
    /** Active bookings of a machine from one date to another (both included). */
    async getActive(machineId, from, to) {
        const [rows] = await executeQuery(
            `SELECT ${ENTRY_COLUMNS} FROM (${entriesSql(
                'b.machineId = ? AND s.cancelledAt IS NULL AND b.bookingDate BETWEEN CAST(? AS DATE) AND CAST(? AS DATE)'
            )}) x ORDER BY bookingDate, firstHour`,
            [machineId, from, to]
        );
        return rows.map(toEntry);
    },

    /** Active bookings made for a requisition, on every machine that still exists. */
    async getByRequisition(type, id, { scopeSql = '', scopeParams = [] } = {}) {
        const [rows] = await executeQuery(
            `SELECT ${ENTRY_COLUMNS} FROM (${entriesSql(
                `b.requisitionId = ? AND b.requisitionType = ? AND s.cancelledAt IS NULL AND m.isDeleted = 0${scopeSql}`
            )}) x ORDER BY bookingDate, firstHour`,
            [id, type, ...scopeParams]
        );
        return rows.map(toEntry);
    },

    /** One page of the log, newest date first, with the number of entries of every status. */
    async getLog(machineId, { status, page, pageSize }) {
        const entries = entriesSql('b.machineId = ?');
        const statusSql = status ? 'WHERE status = ?' : '';
        const [[countRows], [rows]] = await Promise.all([
            executeQuery(`SELECT status, COUNT(*) AS total FROM (${entries}) x GROUP BY status`, [machineId]),
            executeQuery(
                `SELECT ${ENTRY_COLUMNS} FROM (${entries}) x ${statusSql}
                 ORDER BY bookingDate DESC, firstHour DESC, id DESC, isCancelled
                 OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`,
                [machineId, ...(status ? [status] : []), (page - 1) * pageSize, pageSize]
            ),
        ]);
        const counts = Object.fromEntries(BOOKING_STATUSES.map((name) => [name, 0]));
        countRows.forEach((row) => {
            counts[row.status] = row.total;
        });
        counts.All = countRows.reduce((sum, row) => sum + row.total, 0);
        return { entries: rows.map(toEntry), counts };
    },

    async getById(id) {
        const [rows] = await executeQuery(
            `SELECT b.id, b.machineId, m.unitId, b.completedAt,
                    (SELECT MIN(s.slotHour) FROM qa_lab_machine_booking_slots s WHERE s.bookingId = b.id AND s.cancelledAt IS NULL) AS firstHour,
                    CASE WHEN EXISTS (
                        SELECT 1 FROM qa_lab_machine_booking_slots s
                        WHERE s.bookingId = b.id AND s.cancelledAt IS NULL
                          AND DATEADD(HOUR, s.slotHour, CAST(s.slotDate AS DATETIME2)) <= GETDATE()
                    ) THEN 1 ELSE 0 END AS hasStarted
             FROM qa_lab_machine_bookings b
             INNER JOIN qa_lab_machines m ON m.id = b.machineId
             WHERE b.id = ? AND m.isDeleted = 0`,
            [id]
        );
        return rows[0] || null;
    },

    /**
     * Books every hour of every date that is still free, in one transaction. Requests for the same
     * machine wait for each other (row lock on the machine), so the free hours read here stay free.
     * Returns the hours that were already taken, or null when the machine is gone.
     */
    async create(machineId, booking) {
        for (let attempt = 1; ; attempt += 1) {
            try {
                return await createOnce(machineId, booking);
            } catch (error) {
                if (!isDeadlockError(error) || attempt === MAX_ATTEMPTS) throw error;
            }
        }
    },

    /**
     * Cancels the active, not completed hours that match, and returns how many there were.
     * `bookedById` limits it to one person's bookings.
     */
    async cancel(machineId, { dates, hours, requisitionType, requisitionId, bookedById, user }) {
        const { where, params } = buildCancelFilter(machineId, { dates, hours, requisitionType, requisitionId, bookedById });
        const [, result] = await executeQuery(
            `UPDATE s SET cancelledAt = GETDATE(), cancelledById = ?, cancelledByName = ?
             FROM qa_lab_machine_booking_slots s
             INNER JOIN qa_lab_machine_bookings b ON b.id = s.bookingId
             WHERE ${where}`,
            [user.id, user.name, ...params]
        );
        return result.affectedRows;
    },

    async hasActive(machineId, filter) {
        const { where, params } = buildCancelFilter(machineId, filter);
        const [rows] = await executeQuery(
            `SELECT TOP 1 1 AS found
             FROM qa_lab_machine_booking_slots s
             INNER JOIN qa_lab_machine_bookings b ON b.id = s.bookingId
             WHERE ${where}`,
            params
        );
        return rows.length > 0;
    },

    /** `user` null puts the booking back to not completed. */
    async setCompleted(id, user) {
        await executeQuery(
            `UPDATE qa_lab_machine_bookings
             SET completedById = ?, completedByName = ?, completedAt = ${user ? 'GETDATE()' : 'NULL'}
             WHERE id = ?`,
            [user?.id ?? null, user?.name ?? null, id]
        );
    },
};

function buildCancelFilter(machineId, { dates, hours, requisitionType, requisitionId, bookedById }) {
    let where = 's.machineId = ? AND s.cancelledAt IS NULL AND b.completedAt IS NULL';
    const params = [machineId];
    if (dates?.length) {
        where += ' AND s.slotDate IN (?)';
        params.push(dates);
    }
    if (hours?.length) {
        where += ' AND s.slotHour IN (?)';
        params.push(hours);
    }
    if (requisitionId) {
        where += ' AND b.requisitionId = ? AND b.requisitionType = ?';
        params.push(requisitionId, requisitionType);
    }
    if (bookedById) {
        where += ' AND b.bookedById = ?';
        params.push(bookedById);
    }
    return { where, params };
}
