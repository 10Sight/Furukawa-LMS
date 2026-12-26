// Builds the A4 print copies of the 16-Day, 3-Day and 10 Cycle monitoring sheets. Styles: monitoringSheetPrint.css.
// The sheets mark their sections with data-print-part, and screen-only text with data-print-hide.

// Column layout of the day-wise grid (16-Day and 3-Day): 4 label columns, Days 1-3 (10 readings + average each),
// then on the 16-Day sheet Days 4-16 (one column each), then Evaluation.
const LABEL_COLS = 4;
const DETAILED_DAYS = 3;
const COLS_PER_DETAILED_DAY = 11;

// Label column widths, in % of the page. The other columns share what is left by weight.
const LABEL_WIDTHS = [2.5, 10, 25.5, 7.5];
const READING_WEIGHT = 27;
const AVERAGE_WEIGHT = 42;
const DAY_WEIGHT = 50;
const EVALUATION_WEIGHT = 150;

// Column that follows the last one of `day`, i.e. where the next day (or Evaluation) starts.
const endColOfDay = (day) => LABEL_COLS
    + Math.min(day, DETAILED_DAYS) * COLS_PER_DETAILED_DAY
    + Math.max(day - DETAILED_DAYS, 0);

const columnWeight = (col, evaluationCol) => {
    if (col === evaluationCol) return EVALUATION_WEIGHT;
    const offset = col - LABEL_COLS;
    if (offset >= DETAILED_DAYS * COLS_PER_DETAILED_DAY) return DAY_WEIGHT;
    return offset % COLS_PER_DETAILED_DAY === COLS_PER_DETAILED_DAY - 1 ? AVERAGE_WEIGHT : READING_WEIGHT;
};

const createElement = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
};

// Clone with every form control replaced by its current value as plain text.
const cloneAsText = (source) => {
    const clone = source.cloneNode(true);
    const controls = "input, textarea, select";
    const liveControls = source.querySelectorAll(controls);
    clone.querySelectorAll(controls).forEach((control, i) => {
        const live = liveControls[i];
        // Helper controls that are never visible, e.g. the native date picker behind a date label
        if (live.getAttribute("aria-hidden") === "true") {
            control.remove();
            return;
        }
        const text = live.tagName === "SELECT"
            ? (live.value ? live.selectedOptions[0]?.textContent : "")
            : live.value;
        const span = createElement("span", control.className, text);
        span.dataset.printValue = "";
        control.replaceWith(span);
    });
    // .invisible spans only size the input cells on screen
    clone.querySelectorAll("button, .invisible, [data-print-hide]").forEach((el) => el.remove());
    // Columns hidden by the LEFT-associate shutter keep their heading but print empty.
    clone.querySelectorAll('[class~="blur-[3px]"]').forEach((cell) => {
        if (cell.tagName === "TD") cell.textContent = "";
        cell.classList.remove("filter", "blur-[3px]", "opacity-40");
    });
    return clone;
};

// Start column of every cell, taking rowSpan/colSpan into account.
const mapCellColumns = (rows) => {
    const startCols = new Map();
    const busyRows = []; // per column: how many more rows a rowSpan still covers
    rows.forEach((row) => {
        let col = 0;
        const placed = [];
        [...row.cells].forEach((cell) => {
            while (busyRows[col] > 0) col += 1;
            startCols.set(cell, col);
            placed.push([col, cell.colSpan, cell.rowSpan]);
            col += cell.colSpan;
        });
        for (let c = 0; c < busyRows.length; c += 1) if (busyRows[c] > 0) busyRows[c] -= 1;
        placed.forEach(([start, colSpan, rowSpan]) => {
            for (let c = start; c < start + colSpan; c += 1) busyRows[c] = rowSpan - 1;
        });
    });
    return startCols;
};

// Drops every cell outside `keptCols` (a Set of column indexes) and narrows the ones that span its edge.
const keepColumns = (cellColumns, keptCols) => {
    cellColumns.forEach((start, cell) => {
        let visibleCols = 0;
        for (let col = start; col < start + cell.colSpan; col += 1) if (keptCols.has(col)) visibleCols += 1;
        if (visibleCols === 0) cell.remove();
        else cell.colSpan = visibleCols;
    });
};

// Column widths in %, sharing `available` in proportion to `weights`.
const shareWidth = (weights, available = 100) => {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return weights.map((weight) => (weight / total) * available);
};

const setColumnWidths = (table, widths) => {
    const colgroup = document.createElement("colgroup");
    widths.forEach((width) => {
        const col = document.createElement("col");
        col.style.width = `${width}%`;
        colgroup.appendChild(col);
    });
    table.prepend(colgroup);
};

// The day-wise grid cut down to the label columns plus the given days.
const buildGridPart = (gridSource, { fromDay, toDay, evaluation }) => {
    const part = gridSource.cloneNode(true);
    const table = part.querySelector("table");
    const firstCol = endColOfDay(fromDay - 1);
    const evaluationCol = evaluation ? endColOfDay(toDay) : -1;
    const endCol = endColOfDay(toDay) + (evaluation ? 1 : 0);

    const bodyRows = [...table.tBodies[0].rows];
    const headCols = mapCellColumns([...table.tHead.rows]);
    const bodyCols = mapCellColumns(bodyRows);

    // One <tbody> per category, so a page break falls between categories and not inside one.
    let group = null;
    bodyRows.forEach((row) => {
        const firstCell = row.cells[0];
        const startsCategory = bodyCols.get(firstCell) === 0 && firstCell.colSpan === 1;
        if (startsCategory || !group) group = table.appendChild(document.createElement("tbody"));
        group.appendChild(row);
    });
    table.tBodies[0].remove();

    const dayCols = [];
    for (let col = firstCol; col < endCol; col += 1) dayCols.push(col);
    const keptCols = new Set([...LABEL_WIDTHS.keys(), ...dayCols]);
    keepColumns(headCols, keptCols);
    keepColumns(bodyCols, keptCols);

    const available = 100 - LABEL_WIDTHS.reduce((sum, width) => sum + width, 0);
    const dayWidths = shareWidth(dayCols.map((col) => columnWeight(col, evaluationCol)), available);
    setColumnWidths(table, [...LABEL_WIDTHS, ...dayWidths]);
    return part;
};

// Print root plus a helper that appends one captioned page to it.
const createPrintRoot = (caption, pageCount) => {
    // sheet-fullscreen-portal: global.css hides every other child of <body> when a full-screen sheet is open.
    const root = createElement("div", "monitoring-print sheet-fullscreen-portal");
    const addPage = (label, ...content) => {
        const page = createElement("section", "monitoring-print-page");
        // Pages get separated on paper, so each one says whose sheet it is.
        const captionRow = createElement("div", "monitoring-print-caption");
        captionRow.append(
            createElement("span", "", caption),
            createElement("span", "", `${label} · Sheet ${root.children.length + 1} of ${pageCount}`),
        );
        page.append(captionRow, ...content);
        root.appendChild(page);
    };
    return { root, addPage };
};

export const buildSixteenDayPrintCopy = (sheet) => {
    const clone = cloneAsText(sheet);
    const getPart = (name) => clone.querySelector(`[data-print-part="${name}"]`);
    const { root, addPage } = createPrintRoot(sheet.dataset.printCaption, 4);
    const grid = getPart("grid");

    addPage("Days 1-2", getPart("header"), buildGridPart(grid, { fromDay: 1, toDay: 2 }));
    addPage("Days 3-10", buildGridPart(grid, { fromDay: 3, toDay: 10 }));
    addPage("Days 11-16", buildGridPart(grid, { fromDay: 11, toDay: 16, evaluation: true }));

    const attendance = getPart("attendance");
    setColumnWidths(attendance.querySelector("table"), [2.5, 8, 13, 5.5, ...Array(16).fill(4), 7]);
    addPage("Attendance & Summary", getPart("note"), attendance, getPart("summary-note"), getPart("summary"), getPart("footnotes"));

    return root;
};

export const buildThreeDayPrintCopy = (sheet) => {
    const clone = cloneAsText(sheet);
    const getPart = (name) => clone.querySelector(`[data-print-part="${name}"]`);
    const { root, addPage } = createPrintRoot(sheet.dataset.printCaption, 3);
    const grid = getPart("grid");

    // Attendance and the summary are the last rows of the main table; they get their own page.
    const summaryRow = getPart("summary-row");
    summaryRow.remove();
    const summary = createElement("div");
    summary.dataset.printPart = "score-summary";
    summary.append(...summaryRow.cells[0].childNodes);

    const attendance = createElement("table");
    attendance.dataset.printPart = "attendance-rows";
    const attendanceBody = attendance.appendChild(document.createElement("tbody"));
    let row = getPart("attendance-row");
    row.lastElementChild.colSpan = 1; // the legends cell spans every day column on screen
    while (row) {
        const next = row.nextElementSibling;
        attendanceBody.appendChild(row);
        row = next;
    }
    setColumnWidths(attendance, [2.5, 10, 18, 7.5, 62]);

    addPage("Days 1-2", getPart("title"), getPart("header"), buildGridPart(grid, { fromDay: 1, toDay: 2 }));
    addPage("Day 3 & Evaluation", buildGridPart(grid, { fromDay: 3, toDay: 3, evaluation: true }));
    addPage("Attendance & Summary", attendance, summary);

    return root;
};

// 10 Cycle sheet: a log with one row per check, split into two sets of columns. The number of
// Section A-C columns depends on the layout config, so columns are counted from both ends.
const LOG_REPEATED_COLS = 3; // Sr. No., Date, Line - printed on both parts so rows can be matched
const LOG_RESULT_COLS = 11; // Operator Name ... Remark

const buildLogPart = (tableSource, caption, isKept) => {
    const table = tableSource.cloneNode(true);
    table.classList.add("monitoring-print-log");
    const cols = [...table.querySelectorAll("col")];
    const kept = [...cols.keys()].filter((col) => isKept(col, cols.length));
    const widths = shareWidth(kept.map((col) => parseFloat(cols[col].style.width)));

    const keptCols = new Set(kept);
    const headCols = mapCellColumns([...table.tHead.rows]);
    const bodyCols = mapCellColumns([...table.tBodies[0].rows]);
    keepColumns(headCols, keptCols);
    keepColumns(bodyCols, keptCols);
    table.querySelector("colgroup").remove();
    setColumnWidths(table, widths);

    // A part can run over several pages. As a heading row, the caption repeats on each of them.
    const captionCell = createElement("th", "monitoring-print-log-caption", caption);
    captionCell.colSpan = kept.length;
    const captionRow = document.createElement("tr");
    captionRow.appendChild(captionCell);
    table.tHead.prepend(captionRow);
    return table;
};

export const buildTenCyclePrintCopy = (sheet) => {
    const clone = cloneAsText(sheet);
    const getPart = (name) => clone.querySelector(`[data-print-part="${name}"]`);
    const root = createElement("div", "monitoring-print sheet-fullscreen-portal");
    const addPage = (...content) => {
        const page = createElement("section", "monitoring-print-page");
        page.append(...content.filter(Boolean));
        root.appendChild(page);
    };

    const log = getPart("log").querySelector("table");
    const { printCaption } = sheet.dataset;
    const checks = buildLogPart(log, `${printCaption} · Part 1 of 2: Checks`,
        (col, count) => col < count - LOG_RESULT_COLS);
    const results = buildLogPart(log, `${printCaption} · Part 2 of 2: Results`,
        (col, count) => col < LOG_REPEATED_COLS || col >= count - LOG_RESULT_COLS);

    addPage(getPart("log-header"), getPart("log-title"), checks);
    addPage(results, getPart("log-legend"), getPart("log-approval"));
    return root;
};
