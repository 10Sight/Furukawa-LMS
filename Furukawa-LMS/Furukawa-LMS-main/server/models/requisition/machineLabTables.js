import { executeQuery } from '../../db/mssqlHelper.js';
import migrationHelper from '../../db/migrationHelper.js';
import logger from '../../logger/winston.logger.js';

/**
 * Tables of the QA-LAB Machine Lab. Prefixed with qa_lab_ because `machines` already holds the
 * production line machines. Rows are soft deleted, so the booking log keeps its history.
 */

// `systemKey` marks the folders every lab has; they cannot be edited or deleted.
const DEFAULT_FOLDERS = [
    ['chamber', 'Chamber', 'CH', 'Thermal, humidity, salt spray & environmental chambers'],
    ['machines', 'Machines', 'MC', 'Tensile, vibration, pull strength & endurance machines'],
    ['measuring-instrument', 'Measuring Instrument', 'MI', 'Calipers, micrometers, multimeters & force gauges'],
];

const TABLES = {
    qa_lab_machine_folders: `
        CREATE TABLE qa_lab_machine_folders (
            id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_qa_lab_machine_folders PRIMARY KEY,
            systemKey NVARCHAR(50) NULL,
            name NVARCHAR(100) NOT NULL,
            codePrefix NVARCHAR(4) NOT NULL,
            description NVARCHAR(255) NULL,
            isDeleted BIT NOT NULL DEFAULT 0,
            createdBy INT NULL,
            updatedBy INT NULL,
            createdAt DATETIME2 NOT NULL DEFAULT GETDATE(),
            updatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
        )`,
    qa_lab_machines: `
        CREATE TABLE qa_lab_machines (
            id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_qa_lab_machines PRIMARY KEY,
            folderId INT NOT NULL CONSTRAINT FK_qa_lab_machines_folder REFERENCES qa_lab_machine_folders(id),
            unitId INT NOT NULL CONSTRAINT FK_qa_lab_machines_unit REFERENCES units(id),
            name NVARCHAR(150) NOT NULL,
            code NVARCHAR(50) NOT NULL,
            isDeleted BIT NOT NULL DEFAULT 0,
            createdBy INT NULL,
            updatedBy INT NULL,
            createdAt DATETIME2 NOT NULL DEFAULT GETDATE(),
            updatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
        )`,
    // One row per machine and date of a booking request; this is one line of the machine log.
    qa_lab_machine_bookings: `
        CREATE TABLE qa_lab_machine_bookings (
            id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_qa_lab_machine_bookings PRIMARY KEY,
            requestId UNIQUEIDENTIFIER NOT NULL,
            machineId INT NOT NULL CONSTRAINT FK_qa_lab_machine_bookings_machine REFERENCES qa_lab_machines(id),
            bookingDate DATE NOT NULL,
            purpose NVARCHAR(255) NOT NULL,
            requisitionType NVARCHAR(50) NULL,
            requisitionId NVARCHAR(100) NULL,
            bookedById INT NOT NULL,
            bookedByName NVARCHAR(200) NOT NULL,
            bookedAt DATETIME2 NOT NULL DEFAULT GETDATE(),
            completedById INT NULL,
            completedByName NVARCHAR(200) NULL,
            completedAt DATETIME2 NULL
        )`,
    // One row per booked hour. A cancelled hour stays for the log and can be booked again.
    qa_lab_machine_booking_slots: `
        CREATE TABLE qa_lab_machine_booking_slots (
            id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_qa_lab_machine_booking_slots PRIMARY KEY,
            bookingId BIGINT NOT NULL CONSTRAINT FK_qa_lab_machine_booking_slots_booking REFERENCES qa_lab_machine_bookings(id),
            machineId INT NOT NULL,
            slotDate DATE NOT NULL,
            slotHour TINYINT NOT NULL CONSTRAINT CK_qa_lab_machine_booking_slots_hour CHECK (slotHour BETWEEN 0 AND 23),
            cancelledById INT NULL,
            cancelledByName NVARCHAR(200) NULL,
            cancelledAt DATETIME2 NULL
        )`,
};

const INDEXES = [
    ['qa_lab_machine_folders', 'UQ_qa_lab_machine_folders_name',
        'CREATE UNIQUE INDEX UQ_qa_lab_machine_folders_name ON qa_lab_machine_folders(name) WHERE isDeleted = 0'],
    ['qa_lab_machine_folders', 'UQ_qa_lab_machine_folders_systemKey',
        'CREATE UNIQUE INDEX UQ_qa_lab_machine_folders_systemKey ON qa_lab_machine_folders(systemKey) WHERE systemKey IS NOT NULL'],
    ['qa_lab_machines', 'UQ_qa_lab_machines_unit_code',
        'CREATE UNIQUE INDEX UQ_qa_lab_machines_unit_code ON qa_lab_machines(unitId, code) WHERE isDeleted = 0'],
    ['qa_lab_machines', 'IX_qa_lab_machines_folder',
        'CREATE INDEX IX_qa_lab_machines_folder ON qa_lab_machines(folderId) WHERE isDeleted = 0'],
    ['qa_lab_machine_bookings', 'IX_qa_lab_machine_bookings_machine_date',
        'CREATE INDEX IX_qa_lab_machine_bookings_machine_date ON qa_lab_machine_bookings(machineId, bookingDate)'],
    ['qa_lab_machine_bookings', 'IX_qa_lab_machine_bookings_requisition',
        'CREATE INDEX IX_qa_lab_machine_bookings_requisition ON qa_lab_machine_bookings(requisitionId, requisitionType) WHERE requisitionId IS NOT NULL'],
    // The rule that makes double booking impossible, whatever the application does.
    ['qa_lab_machine_booking_slots', 'UQ_qa_lab_machine_booking_slots_active',
        'CREATE UNIQUE INDEX UQ_qa_lab_machine_booking_slots_active ON qa_lab_machine_booking_slots(machineId, slotDate, slotHour) INCLUDE (bookingId) WHERE cancelledAt IS NULL'],
    ['qa_lab_machine_booking_slots', 'IX_qa_lab_machine_booking_slots_booking',
        'CREATE INDEX IX_qa_lab_machine_booking_slots_booking ON qa_lab_machine_booking_slots(bookingId) INCLUDE (slotHour, cancelledAt, cancelledByName)'],
];

/** Creates what is missing. Safe to run on every start. */
export async function initMachineLabTables() {
    for (const [table, ddl] of Object.entries(TABLES)) {
        if (!(await migrationHelper.tableExists(table))) {
            await executeQuery(ddl);
            logger.info(`Created ${table} table`);
        }
    }
    for (const [table, index, ddl] of INDEXES) {
        await migrationHelper.ensureIndexExists(table, index, ddl);
    }
    for (const [systemKey, name, codePrefix, description] of DEFAULT_FOLDERS) {
        await executeQuery(
            `INSERT INTO qa_lab_machine_folders (systemKey, name, codePrefix, description)
             SELECT ?, ?, ?, ?
             WHERE NOT EXISTS (SELECT 1 FROM qa_lab_machine_folders WHERE systemKey = ?)`,
            [systemKey, name, codePrefix, description, systemKey]
        );
    }
}

/** True for a unique index violation. */
export const isDuplicateError = (error) => error?.number === 2601 || error?.number === 2627;
