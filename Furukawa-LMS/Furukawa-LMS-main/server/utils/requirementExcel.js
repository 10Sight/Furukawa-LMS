import ExcelJS from "exceljs";

const MONTH_LABELS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const META_HEADERS = [
    "Sr. No.", "Section Code", "Section", "Section Description", "Category", "Year",
];
const META_COLS = META_HEADERS.length;
const HEADER_ROWS = 3;
const VALUES_PER_MONTH = 3;
const TOTAL_VALUES = MONTH_LABELS.length * VALUES_PER_MONTH;

const text = (v) => (v === null || v === undefined ? "" : String(v).trim());

const toInt = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
};

const monthIndexOf = (row) => {
    const n = Number(row.monthNumber);
    if (Number.isInteger(n) && n >= 1 && n <= 12) return n - 1;
    const key = text(row.monthName).slice(0, 3).toLowerCase();
    return MONTH_LABELS.findIndex((m) => m.toLowerCase() === key);
};

/** Identifies one Excel row: a section in a year. */
export const sectionYearKey = (row) =>
    `${text(row.sectionCode).toLowerCase()}|${Number(row.year) || ""}`;

/**
 * [Sales, FN01, FN02] for one stored month. Older rows hold only prodPlan, with no
 * FN01/FN02 split; that total goes under FN01, otherwise a re-upload would zero it.
 */
const monthValues = (row) => {
    const pp = toInt(row.prodPlan) || 0;
    const fn01 = toInt(row.prodPlanFN01);
    const fn02 = toInt(row.prodPlanFN02);
    return [
        toInt(row.salesPlan) || 0,
        fn01 === null || (fn01 === 0 && !fn02) ? Math.max(pp - (fn02 || 0), 0) : fn01,
        fn02 || 0,
    ];
};

/**
 * Groups month rows into one entry per section and year. Rows must come newest first:
 * the first row seen for a month wins. Months with no row stay null.
 */
export const pivotRequirements = (rows) => {
    const groups = new Map();

    for (const row of rows || []) {
        const month = monthIndexOf(row);
        if (!text(row.sectionCode) || !Number(row.year) || month < 0) continue;

        const key = sectionYearKey(row);
        if (!groups.has(key)) {
            groups.set(key, {
                sectionCode: text(row.sectionCode),
                sectionName: text(row.sectionName),
                lineDescription: text(row.lineDescription),
                category: text(row.category),
                year: Number(row.year),
                values: new Array(TOTAL_VALUES).fill(null),
            });
        }

        const { values } = groups.get(key);
        const offset = month * VALUES_PER_MONTH;
        if (values[offset] !== null) continue;
        monthValues(row).forEach((v, i) => { values[offset + i] = v; });
    }

    return [...groups.values()].sort(
        (a, b) =>
            b.year - a.year ||
            a.category.localeCompare(b.category) ||
            a.sectionCode.localeCompare(b.sectionCode)
    );
};

/**
 * Keys of the uploaded section-years that match what is already stored, so the upload
 * can leave them (and their approval) alone. A rejected section-year never counts as
 * unchanged: uploading it again is how it is resubmitted for approval.
 */
export const findUnchangedSectionYears = (uploadedRows, storedRows) => {
    const newestFirst = [...(storedRows || [])].sort((a, b) => Number(b.id) - Number(a.id));
    const stored = new Map(pivotRequirements(newestFirst).map((g) => [sectionYearKey(g), g]));
    const rejected = new Set(
        newestFirst
            .filter((r) => text(r.approvalStatus).toLowerCase() === "rejected")
            .map(sectionYearKey)
    );

    const unchanged = new Set();
    for (const group of pivotRequirements(uploadedRows)) {
        const key = sectionYearKey(group);
        const before = stored.get(key);
        if (!before || rejected.has(key)) continue;

        const same =
            before.lineDescription === group.lineDescription &&
            before.category === group.category &&
            before.values.every((v, i) => (v || 0) === (group.values[i] || 0));
        if (same) unchanged.add(key);
    }
    return unchanged;
};

const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const THIN = { style: "thin", color: { argb: "FFCBD5E1" } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const CENTER = { horizontal: "center", vertical: "middle", wrapText: true };

const HEADER_STYLES = {
    meta: { fill: fill("FF334155"), font: { bold: true, color: { argb: "FFFFFFFF" } } },
    month: { fill: fill("FF1E3A5F"), font: { bold: true, color: { argb: "FFFFFFFF" } } },
    sales: { fill: fill("FFDBEAFE"), font: { bold: true, color: { argb: "FF1D4ED8" } } },
    prod: { fill: fill("FFD1FAE5"), font: { bold: true, color: { argb: "FF047857" } } },
};

/**
 * Builds the workbook in the layout addRequirements reads: a three-row header, then one
 * row per section and year. The upload reads only the first sheet, so the notes go second.
 */
export const buildRequirementsWorkbook = (groups, { unknownCodes = [], omittedRows = 0 } = {}) => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Requirements", {
        views: [{ state: "frozen", xSplit: META_COLS, ySplit: HEADER_ROWS }],
    });

    [8, 18, 28, 32, 20, 8].forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
    for (let c = META_COLS + 1; c <= META_COLS + TOTAL_VALUES; c++) sheet.getColumn(c).width = 10;
    // Text format, so Excel keeps leading zeros when a code is retyped.
    sheet.getColumn(2).numFmt = "@";

    const header = (top, left, bottom, right, value, style) => {
        if (top !== bottom || left !== right) sheet.mergeCells(top, left, bottom, right);
        sheet.getCell(top, left).value = value;
        for (let r = top; r <= bottom; r++) {
            for (let c = left; c <= right; c++) {
                Object.assign(sheet.getCell(r, c), { ...HEADER_STYLES[style], border: BORDER, alignment: CENTER });
            }
        }
    };

    META_HEADERS.forEach((label, i) => header(1, i + 1, HEADER_ROWS, i + 1, label, "meta"));
    MONTH_LABELS.forEach((label, m) => {
        const c = META_COLS + 1 + m * VALUES_PER_MONTH;
        header(1, c, 1, c + 2, label, "month");
        header(2, c, 3, c, "Sales Plan", "sales");
        header(2, c + 1, 2, c + 2, "Prod Plan", "prod");
        header(3, c + 1, 3, c + 1, "FN01", "prod");
        header(3, c + 2, 3, c + 2, "FN02", "prod");
    });

    const unknown = new Set(unknownCodes.map((c) => text(c).toLowerCase()));
    groups.forEach((g, i) => {
        const row = sheet.addRow([
            i + 1, g.sectionCode, g.sectionName, g.lineDescription, g.category, g.year, ...g.values,
        ]);
        for (let c = 1; c <= META_COLS + TOTAL_VALUES; c++) {
            const cell = row.getCell(c);
            cell.border = BORDER;
            if (c === 1 || c >= META_COLS) cell.alignment = { horizontal: "center" };
            if (c <= META_COLS && unknown.has(g.sectionCode.toLowerCase())) cell.fill = fill("FFFDE68A");
        }
    });

    if (groups.length > 0) {
        const first = sheet.getCell(HEADER_ROWS + 1, META_COLS + 1).address;
        const last = sheet.getCell(HEADER_ROWS + groups.length, META_COLS + TOTAL_VALUES).address;
        sheet.dataValidations.add(`${first}:${last}`, {
            type: "whole",
            operator: "greaterThanOrEqual",
            formulae: [0],
            allowBlank: true,
            showErrorMessage: true,
            errorStyle: "stop",
            errorTitle: "Invalid value",
            error: "Enter a whole number, 0 or more.",
        });
    }

    const notes = workbook.addWorksheet("Notes");
    notes.getColumn(1).width = 110;
    [
        "How this file is read when you upload it",
        "Keep the three header rows and the Section Code column as they are.",
        "A row with no monthly values at all is skipped. What is already saved for that section and year is kept.",
        "If a row has any monthly value, all 12 months are saved and its empty cells are saved as 0.",
        "To set a whole section to zero, type 0.",
        "Rows that match what is already saved are left alone and keep their approval status, unless they were rejected.",
    ].forEach((line) => notes.addRow([line]));
    notes.getRow(1).font = { bold: true };

    if (unknownCodes.length > 0) {
        notes.addRow([]);
        notes.addRow(["These Section Codes (yellow rows) are not in the section list, so an upload will skip them:"]).font = { bold: true };
        unknownCodes.forEach((code) => notes.addRow([code]));
    }
    if (omittedRows > 0) {
        notes.addRow([]);
        notes.addRow([`${omittedRows} saved record(s) are not in this file because they have no Section Code or no year.`]).font = { bold: true };
    }

    return workbook;
};
