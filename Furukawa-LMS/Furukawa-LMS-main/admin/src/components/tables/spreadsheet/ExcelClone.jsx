import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, useDeferredValue, forwardRef, useImperativeHandle } from "react";
import { toast } from "sonner";
import { useSelector } from "react-redux";
import { Button } from "@/components/common/ui/button.jsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/common/ui/popover.jsx";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger, ContextMenuSeparator } from "@/components/common/ui/context-menu.jsx";
import { Checkbox } from "@/components/forms/primitives/checkbox.jsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/common/ui/dialog.jsx";
import { Progress } from "@/components/common/ui/progress.jsx";
import {
    IconBold, IconItalic, IconUnderline, IconStrikethrough,
    IconAlignLeft, IconAlignCenter, IconAlignRight, IconDownload, IconUpload, IconDeviceFloppy, IconLoader2, IconTable, IconPlus, IconMinus,
    IconArrowBackUp, IconArrowForwardUp, IconSearch, IconX, IconBorderAll, IconSquare,
    IconCopy, IconClipboard, IconBrush, IconPercentage,
    IconBorderOuter, IconSortAscending, IconSortDescending, IconRowInsertTop, IconRowInsertBottom,
    IconColumnInsertLeft, IconColumnInsertRight, IconRowRemove, IconColumnRemove, IconTrash,
    IconSum, IconChevronDown, IconChevronUp, IconLayoutAlignTop, IconLayoutAlignMiddle,
    IconLayoutAlignBottom, IconTextWrap, IconCheck, IconBorderBottom, IconBorderNone, IconBorderRight, IconBorderLeft,
    IconFilter, IconFilterFilled, IconPhoto, IconTriangleSquareCircle, IconVideo, IconCrop, IconPencil,
    IconHelpCircle, IconMathFunction, IconEye, IconEyeOff, IconPrinter, IconClipboardList, IconMaximize, IconMinimize,
    IconScissors, IconClipboardText, IconBorderTop, IconBucketDroplet, IconTextOrientation, IconIndentDecrease, IconIndentIncrease,
    IconArrowAutofitWidth, IconCash, IconTablePlus, IconTableMinus, IconTableOptions, IconArrowBarToDown, IconArrowBarToRight,
    IconArrowBarToLeft, IconArrowLeft, IconArrowRight,
    IconEraser, IconClearFormatting, IconReplace, IconArrowForward, IconLayoutGrid,
    IconMessagePlus, IconMessage, IconRotate2, IconRotateClockwise2
} from "@tabler/icons-react";
import {
    useGetDailyMeetingSheetQuery, useSaveDailyMeetingSheetMutation,
    useGetDailyMorningMeetingDetailQuery, useSaveDailyMorningMeetingSheetMutation,
    useSaveDailyMorningMeetingSheetPatchMutation
} from "@/services/api/DepartmentApi.js";
import {
    getCellId, parseCellRef, indexToCol, expandRange, buildRawValueGrid, adjustFormula, extrapolateSeries,
    evaluateSheet, sheetUsedRange, extractFormulaReferences, cycleReferenceAt, isFormula, cellPosOf, CELL_POS_STRIDE,
    shiftSpan, shiftFormulaBands
} from "../../../utils/spreadsheets/formulaEngine.js";
import { forEachCellId, cellIdsOf, createCellMap, cellCountOf } from "../../../utils/spreadsheets/chunkedCells.js";
import { uploadSheetVideo, videoFileProblem, SHEET_VIDEO_TYPES, VIDEO_MAX_BYTES } from "../../../utils/spreadsheets/sheetMediaUpload.js";
import { getMediaUrl } from "../../../utils/mediaUtils.js";
import { fitZoom, pageShareOfScroll, wheelPixels, scrollParentOf } from "../../../utils/spreadsheets/gridViewport.js";
import { patternWithDecimals } from "../../../constants/spreadsheets/numberFormatCatalog.js";
import { FUNCTION_CATALOG } from "../../../constants/spreadsheets/formulaCatalog.js";
import { createPortal } from "react-dom";
import { parseDateTimeText } from "../../../utils/spreadsheets/formulaValues.js";
import { continueTextSeries } from "../../../utils/spreadsheets/fillSeries.js";
import { CheatSheetDialog, GoToDialog, PasteSpecialDialog, FormatCellsDialog, InsertDeleteDialog, UnhideSheetDialog } from "./ExcelDialogs.jsx";
import { PIVOT_AGGREGATIONS, AGG_LABELS, getPivotSourceFields, recomputePivotSheets, renamePivotSourceReferences } from "../../../utils/spreadsheets/pivotEngine.js";
import { applyWorkbookUpdate, applyHistoryRecord, plainOf, reorderSheets, canOrderSheets, isIndexLikeName } from "../../../utils/spreadsheets/workbookUpdate.js";
import { GRID_MAX_ROWS, GRID_MAX_COLS, viewExtent, fitSheetsToContent } from "../../../utils/spreadsheets/gridExtent.js";
import { shiftChartBands } from "../../../utils/spreadsheets/chartMatrixEngine.js";
import { ConditionalFormatMenu, QuickRuleDialog, NewRuleDialog, RulesManagerDialog, CfIcon } from "./ConditionalFormatting.jsx";
import { computeConditionalFormats, normalizeRules, clearRulesFromBounds, stampRules, subtractBounds, rangeOfBounds, newRuleId, blankRule } from "../../../utils/spreadsheets/conditionalFormat.js";
import { rulesFromExcel, rulesToExcel, readStopIfTrue, writeStopIfTrue } from "../../../utils/spreadsheets/conditionalFormatExcel.js";
import { parseExcelColor } from "../../../utils/spreadsheets/excelColorResolver.js";
import { diffWorkbook } from "./workbookDiff.js";
import { rebaseSnapshot } from "../../../utils/spreadsheets/workbookSync.js";
import { useSheetLiveSync, newClientId } from "./useSheetLiveSync.js";
import { useSheetComments } from "./useSheetComments.js";
import CellCommentCard from "./CellCommentCard.jsx";
import TableFilterPopover from "./TableFilterPopover.jsx";
import { readableTextColor, wrapTextLines } from "../../../utils/spreadsheets/shapeText.js";
import { cellTextHeight, contentRowHeights, largestFontSize } from "../../../utils/spreadsheets/rowAutoHeight.js";
import {
    lineArrowSvg, elbowConnectorSvg, shapeColor, shapeStrokeWidth, shapeFillPatch, shapeOutlinePatch,
    LINE_STROKE_WIDTH, OUTLINE_STROKE_WIDTH, SHAPE_OUTLINE_WEIGHTS
} from "../../../utils/spreadsheets/shapeGeometry.js";
import {
    cellRuns, runSegments, shiftRunsForEdit, withRunStyle, withoutRunKeys, isRunStyleOn
} from "../../../utils/spreadsheets/richText.js";
import { compileTableFilters, isFilterActive, columnValueCounts } from "../../../utils/spreadsheets/tableFilter.js";
import {
    newThreadId, shiftCommentAnchors, reorderCommentAnchorRows, moveCommentAnchorBlock, mergeCommentAnchors, threadToNoteText,
    commentAnchorsInBlock, dropCommentAnchorBlock, threadToCopyText, MAX_COPIED_COMMENTS
} from "../../../utils/spreadsheets/commentEngine.js";
import {
    parseDelimitedText, gridSize, buildClipboardPayload, isOwnClip, usedBoundsWithin, clearCellBlock, readClipboardHtmlStyles,
    mergesAfterPaste, shapesForPaste, growBoundsToMerges, mergesWithin, MAX_PASTE_CELLS, DENSE_WALK_CELLS, MAX_STYLED_PASTE_CELLS,
    buildMediaClipboardPayload, cloneMediaSnapshot, mediaWithin, removeMediaByIds, pasteRangeMedia, placeStandaloneMedia, MEDIA_PASTE_NUDGE,
} from "../../../utils/spreadsheets/clipboardInterop.js";
import { normalizeAngle, snapAngle, pointerAngle, toLocalDelta, resizeRotatedBox, rotatedBounds, lockAspect, withViewSizes } from "../../../utils/spreadsheets/mediaGeometry.js";
import { GRID_Z, mediaPane, mediaPaneZ, mediaPaneStyle, mediaDropPoint, unprojectViewportPoint } from "../../../utils/spreadsheets/mediaFreezePanes.js";
import { cn } from "@/utils/classNames.js";
import FullScreenFrame from "./FullScreenFrame.jsx";
import { useStickyHScroll } from "./useStickyHScroll.js";
import StickyHScrollbar from "./StickyHScrollbar.jsx";
import {
    RibbonGroup, RibbonStack, RibbonRow, RibbonDivider, RibbonBtn, RibbonDropdown, RibbonSplit,
    MenuItem, MenuSub, MenuSeparator, MenuHeader, MenuClose, ColorSplitButton, ColorPalette, RibbonCombo,
    CondFormatIcon, FormatTableIcon, CellStylesIcon, SortFilterIcon, DecimalIcon,
} from "./ribbonParts.jsx";

const DEFAULT_ROW_COUNT = 30;
const DEFAULT_COLUMN_COUNT = 15;
const DEFAULT_SHEET_NAME = "Sheet 1";
const DEFAULT_COLUMN_WIDTH = 96;
const DEFAULT_ROW_HEIGHT = 28;
const MIN_COLUMN_WIDTH = 40;
const MIN_ROW_HEIGHT = 20;
const ROW_HEADER_WIDTH = 40;
const HEADER_ROW_HEIGHT = 28; // matches the sticky column-header <th> row's h-7
const FREEZE_LINE_COLOR = "#94a3b8"; // the line along frozen panes' edge
const GRIDLINE_COLOR = "#e2e8f0"; // Tailwind slate-200, the grid's border colour
const MEDIA_MIN_SIZE = 40;
const ROW_VIRTUALIZATION_BUFFER = 16;
const COL_VIRTUALIZATION_BUFFER = 4;
// The scroll position is kept in state only to the nearest step below it, so the
// grid re-renders once per step scrolled (about 7 rows / 3 columns) rather than
// once per frame; the visible window is drawn a step longer to make up for it.
const SCROLL_STEP_Y = 196;
const SCROLL_STEP_X = 240;
const snapScroll = (value, step) => Math.floor(value / step) * step;
// Used for the visible-column window until the grid's width has been measured.
const UNMEASURED_VIEWPORT_WIDTH = 2400;
const IO_CHUNK_SIZE = 250; // rows processed per batch during import/export, between UI-yielding pauses
const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
const DEFAULT_FONT_SIZE = 12; // the grid's text-xs
const FONT_FAMILIES = [
    "Aptos Narrow", "Aptos", "Arial", "Calibri", "Cambria", "Candara", "Consolas", "Courier New",
    "Georgia", "Segoe UI", "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana",
];
const MAX_INDENT = 15;
// Alignment > Orientation menu. `rotation` is stored like ExcelJS's textRotation:
// degrees counter-clockwise (-90..90) or "vertical" for stacked text.
const ORIENTATION_OPTIONS = [
    { value: 45, label: "Angle Counterclockwise" },
    { value: -45, label: "Angle Clockwise" },
    { value: "vertical", label: "Vertical Text" },
    { value: 90, label: "Rotate Text Up" },
    { value: -90, label: "Rotate Text Down" },
];
// An undo step for an ordinary edit holds only the cells it changed (see
// workbookUpdate.js). A bulk step — an import, a sort, a format applied to
// thousands of cells, an inserted row — keeps the whole previous sheet, which
// on a sheet with several hundred thousand cells is tens of MB; this cap
// bounds how many of those can pile up.
const HISTORY_LIMIT = 10;
const DATA_BROADCAST_DEBOUNCE_MS = 120;
const CHART_SAVE_DEBOUNCE_MS = 800;
// A patch bigger than this (as JSON) is sent as a full workbook save instead.
const MAX_PATCH_CHARS = 1024 * 1024;
// How many times a save that someone else's save got in ahead of is rebuilt on top of
// theirs and sent again (live co-editing only) before it is reported as failed.
const MAX_SAVE_RETRIES = 3;
// True when `live` holds nothing that isn't already in `saved` (see workbookDiff.js).
// A full save sends the workbook as one JSON text, and neither the browser nor
// the server can hold a string longer than about 512 MB (V8's limit) — around
// five million cells. Past this many, a full save is refused with a message
// saying so rather than failing somewhere inside JSON.stringify.
const MAX_SAVED_CELLS = 4000000;
const countWorkbookCells = (sheets) => Object.values(sheets).reduce((n, sheet) => n + (sheet?.cells ? cellCountOf(sheet.cells) : 0), 0);
const tooLargeToSave = (sheets) => {
    const count = countWorkbookCells(sheets);
    if (count <= MAX_SAVED_CELLS) return null;
    const error = new Error(`This workbook has ${count.toLocaleString()} cells — more than can be saved (about ${MAX_SAVED_CELLS.toLocaleString()}). Delete some rows, or split it into separate workbooks.`);
    error.tooLarge = true;
    return error;
};
const isWorkbookSaved = (saved, live) => {
    if (!saved || !live) return false;
    if (saved === live) return true;
    const pending = diffWorkbook(saved, live);
    return !!pending && Object.keys(pending.sheets).length === 0;
};
// Above this many selected cells, the status-bar totals walk the sheet's
// filled cells instead of every cell of the selection.
const SELECTION_SCAN_LIMIT = 20000;
const NUMBER_FORMATS = [
    { value: "general", label: "General" },
    { value: "number", label: "Number" },
    { value: "currency", label: "Currency" },
    { value: "accounting", label: "Accounting" },
    { value: "percentage", label: "Percentage" },
    { value: "comma", label: "Comma" },
    { value: "scientific", label: "Scientific" },
    { value: "date", label: "Date" },
    { value: "time", label: "Time" },
    { value: "datetime", label: "Date & Time" },
    { value: "text", label: "Text" },
];
// Categories only Format Cells can set (they need a format code).
const NUMBER_FORMAT_LABELS = { fraction: "Fraction", special: "Special", custom: "Custom" };
// Home > Borders menu. Edge presets outline the selection rectangle (like
// Excel), "all" borders every cell, "none" clears.
const BORDER_PRESETS = [
    { key: "bottom", label: "Bottom Border", icon: IconBorderBottom },
    { key: "top", label: "Top Border", icon: IconBorderTop },
    { key: "left", label: "Left Border", icon: IconBorderLeft },
    { key: "right", label: "Right Border", icon: IconBorderRight },
    null,
    { key: "none", label: "No Border", icon: IconBorderNone },
    { key: "all", label: "All Borders", icon: IconBorderAll },
    { key: "outside", label: "Outside Borders", icon: IconBorderOuter },
    { key: "thickOutside", label: "Thick Outside Borders", icon: IconBorderOuter, weight: "thick" },
];
const BORDER_WEIGHTS = [
    { value: "thin", label: "Thin" },
    { value: "thick", label: "Thick" },
    { value: "double", label: "Double" },
];
const CELL_STYLE_PRESETS = [
    { key: "heading", label: "Heading", style: { bold: true, fontSize: 14, bg: "#e0e7ff", color: undefined } },
    { key: "good", label: "Good", style: { bg: "#dcfce7", color: "#166534" } },
    { key: "bad", label: "Bad", style: { bg: "#fee2e2", color: "#991b1b" } },
    { key: "neutral", label: "Neutral", style: { bg: "#fef9c3", color: "#854d0e" } },
    { key: "total", label: "Total", style: { bold: true, border: { top: "thick" } } },
];
const AUTOSUM_FUNCS = ["SUM", "AVERAGE", "COUNT", "MAX", "MIN"];

// "Format as Table" style gallery — header color + alternating row bands,
// mirroring Excel's Table Styles picker. All header text is white so the
// filter-chevron button can use one fixed icon color across every preset.
const TABLE_STYLE_PRESETS = [
    { key: "indigo", label: "Indigo", header: { bg: "#4f46e5", color: "#ffffff" }, bandA: "#ffffff", bandB: "#eef2ff", border: "#c7d2fe" },
    { key: "slate", label: "Slate", header: { bg: "#334155", color: "#ffffff" }, bandA: "#ffffff", bandB: "#f1f5f9", border: "#cbd5e1" },
    { key: "emerald", label: "Emerald", header: { bg: "#047857", color: "#ffffff" }, bandA: "#ffffff", bandB: "#ecfdf5", border: "#a7f3d0" },
    { key: "amber", label: "Amber", header: { bg: "#b45309", color: "#ffffff" }, bandA: "#ffffff", bandB: "#fffbeb", border: "#fde68a" },
    { key: "rose", label: "Rose", header: { bg: "#be123c", color: "#ffffff" }, bandA: "#ffffff", bandB: "#fff1f2", border: "#fecdd3" },
    { key: "sky", label: "Sky", header: { bg: "#0369a1", color: "#ffffff" }, bandA: "#ffffff", bandB: "#f0f9ff", border: "#bae6fd" },
    { key: "violet", label: "Violet", header: { bg: "#6d28d9", color: "#ffffff" }, bandA: "#ffffff", bandB: "#f5f3ff", border: "#ddd6fe" },
    { key: "mono", label: "Minimal", header: { bg: "#0f172a", color: "#ffffff" }, bandA: "#ffffff", bandB: "#ffffff", border: "#e2e8f0" },
];

const TableStyleSwatch = ({ preset }) => (
    <div className="w-full h-8 rounded overflow-hidden flex flex-col border" style={{ borderColor: preset.border }}>
        <div style={{ background: preset.header.bg, height: "34%" }} />
        <div style={{ background: preset.bandB, height: "33%" }} />
        <div style={{ background: preset.bandA, height: "33%" }} />
    </div>
);

// Drag-select auto-scroll: how close to the grid's right/bottom edge the
// pointer must be, and how far each tick scrolls.
const DRAG_SCROLL_EDGE = 20;
const DRAG_SCROLL_INTERVAL_MS = 50;
const DRAG_SCROLL_STEP_X = 60;
const DRAG_SCROLL_STEP_Y = 30;
// How far past what has to show the grid is drawn, and the steps it grows and
// shrinks by (see gridExtent.js).
const VIEW_ROW_CHUNK = 50;
const VIEW_COL_CHUNK = 10;

const emptySheet = () => ({ cells: {}, rowCount: DEFAULT_ROW_COUNT, columnCount: DEFAULT_COLUMN_COUNT, conditionalRules: [], merges: [], columnWidths: {}, rowHeights: {}, tables: [], media: [], commentAnchors: {} });
const EMPTY_ANCHORS = Object.freeze({}); // for sheets saved before comments existed
const EMPTY_LIST = Object.freeze([]); // stable fallback for optional per-sheet arrays, so memo deps don't churn
const EMPTY_MAP = Object.freeze({}); // the same, for optional per-sheet maps

// Excel caps sheet names at 31 chars, forbids : \ / ? * [ ] and compares
// names case-insensitively. Used on both import (so a workbook's tab names
// become valid, unique `sheets` keys) and export (since in-app renames aren't
// held to Excel's rules and ExcelJS throws on an invalid/duplicate name).
// `usedNames` holds lowercased names already taken and is updated in place.
const EXCEL_SHEET_NAME_MAX = 31;
const toUniqueExcelSheetName = (name, usedNames) => {
    const cleanName = String(name || "").replace(/[:\\/?*[\]]/g, "_").trim().slice(0, EXCEL_SHEET_NAME_MAX) || "Sheet";
    let uniqueName = cleanName;
    for (let n = 1; usedNames.has(uniqueName.toLowerCase()); n++) {
        const suffix = ` (${n})`;
        uniqueName = `${cleanName.slice(0, EXCEL_SHEET_NAME_MAX - suffix.length)}${suffix}`;
    }
    usedNames.add(uniqueName.toLowerCase());
    return uniqueName;
};

// Prompts for the source sheet + range before a new PivotTable sheet is
// created — re-seeded from `defaultSourceSheet`/`defaultSourceRange` (the
// caller's current selection) every time it's opened.
const CreatePivotDialog = ({ open, onOpenChange, sheetNames, defaultSourceSheet, defaultSourceRange, onCreate }) => {
    const [sourceSheet, setSourceSheet] = useState(defaultSourceSheet);
    const [sourceRange, setSourceRange] = useState(defaultSourceRange);

    useEffect(() => {
        if (open) { setSourceSheet(defaultSourceSheet); setSourceRange(defaultSourceRange); }
    }, [open, defaultSourceSheet, defaultSourceRange]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-sm">
                <DialogHeader>
                    <DialogTitle>Create PivotTable</DialogTitle>
                </DialogHeader>
                <div className="space-y-3 py-1">
                    <div>
                        <label className="text-xs font-medium text-slate-600 block mb-1">Source Sheet</label>
                        <select
                            className="w-full h-8 text-xs border border-slate-200 rounded px-2 bg-white cursor-pointer"
                            value={sourceSheet}
                            onChange={(e) => setSourceSheet(e.target.value)}
                        >
                            {sheetNames.map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-medium text-slate-600 block mb-1">Source Range</label>
                        <input
                            className="w-full h-8 text-xs border border-slate-200 rounded px-2"
                            placeholder="e.g. A1:D15"
                            value={sourceRange}
                            onChange={(e) => setSourceRange(e.target.value.toUpperCase())}
                        />
                    </div>
                    <p className="text-[11px] text-slate-400">
                        The first row of the range is used as field headers. A new sheet will be created for the PivotTable.
                    </p>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                    <Button variant="outline" size="sm" className="h-8 cursor-pointer" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button size="sm" className="h-8 cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => onCreate(sourceSheet, sourceRange)}>Create</Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

// Right-side "PivotTable Fields" panel shown while a Pivot Sheet is active.
// Each field gets three independent toggle pills (Row / Column / Value) —
// mirroring Excel's field list checkboxes rather than a single-zone picker,
// so a field can drive both a row and column grouping if the user wants
// that. Checking Value shows an aggregation dropdown for that field.
const PivotPanel = ({ pivotConfig, sourceFields, onToggleZone, onChangeAgg, onClose }) => {
    const valueEntry = (field) => pivotConfig.values.find((v) => v.field === field);

    return (
        <div className="w-64 shrink-0 border border-slate-200 rounded-lg bg-white flex flex-col" style={{ maxHeight: 560 }}>
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 shrink-0">
                <span className="text-xs font-semibold text-slate-700">PivotTable Fields</span>
                <Button variant="ghost" size="icon" className="h-6 w-6 cursor-pointer" onClick={onClose} title="Close">
                    <IconX className="w-3.5 h-3.5" />
                </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {sourceFields.map(({ name, isNumeric }) => (
                    <div key={name} className="border border-slate-100 rounded-lg p-2">
                        <div className="text-xs font-medium text-slate-800 truncate mb-1.5" title={name}>{name}</div>
                        <div className="flex gap-1 flex-wrap">
                            <button
                                type="button"
                                className={cn(
                                    "text-[10px] px-2 py-1 rounded-full border cursor-pointer transition-colors",
                                    pivotConfig.rows.includes(name) ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"
                                )}
                                onClick={() => onToggleZone(name, "rows", isNumeric)}
                            >
                                Row
                            </button>
                            <button
                                type="button"
                                className={cn(
                                    "text-[10px] px-2 py-1 rounded-full border cursor-pointer transition-colors",
                                    pivotConfig.cols.includes(name) ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"
                                )}
                                onClick={() => onToggleZone(name, "cols", isNumeric)}
                            >
                                Column
                            </button>
                            <button
                                type="button"
                                className={cn(
                                    "text-[10px] px-2 py-1 rounded-full border cursor-pointer transition-colors",
                                    valueEntry(name) ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"
                                )}
                                onClick={() => onToggleZone(name, "values", isNumeric)}
                            >
                                Value
                            </button>
                        </div>
                        {valueEntry(name) && (
                            <select
                                className="mt-1.5 w-full h-6 text-[10px] border border-slate-200 rounded px-1 bg-white text-slate-700 cursor-pointer"
                                value={valueEntry(name).agg}
                                onChange={(e) => onChangeAgg(name, e.target.value)}
                            >
                                {PIVOT_AGGREGATIONS.map((a) => <option key={a} value={a}>{AGG_LABELS[a]}</option>)}
                            </select>
                        )}
                    </div>
                ))}
                {sourceFields.length === 0 && (
                    <div className="text-[11px] text-slate-400 text-center py-6">No fields found in the source range.</div>
                )}
            </div>
        </div>
    );
};

const isBlankCell = (cell) => {
    if (!cell) return true;
    const { value, ...styles } = cell;
    const hasValue = value !== undefined && value !== null && value !== "";
    const hasStyle = Object.values(styles).some(Boolean);
    return !hasValue && !hasStyle;
};

const rotationStyleFor = (rotation) => {
    if (rotation === "vertical") return { writingMode: "vertical-rl", textOrientation: "upright" };
    if (rotation === 90) return { writingMode: "vertical-rl", transform: "rotate(180deg)" };
    if (rotation === -90) return { writingMode: "vertical-rl" };
    if (typeof rotation === "number" && rotation !== 0) return { transform: `rotate(${-rotation}deg)` };
    return null;
};
// The width in px of the widest line of `text` in `cell`'s font, measured on a canvas.
let measureContext = null;
const measureTextWidth = (text, cell) => {
    if (!measureContext) measureContext = document.createElement("canvas").getContext("2d");
    measureContext.font = `${cell?.italic ? "italic " : ""}${cell?.bold ? "bold " : ""}${cell?.fontSize || 12}px ${cell?.fontFamily ? `"${cell.fontFamily}", ` : ""}ui-sans-serif, system-ui, sans-serif`;
    return Math.max(0, ...String(text).split("\n").map((line) => measureContext.measureText(line).width));
};
// The width in px of `text` as the grid draws it on one line (a cell without Wrap
// Text shows a line break as a space). Unlike measureTextWidth it uses the page's
// own font stack (Tailwind's `sans`, Inter first) — system-ui is narrower, and a
// width measured in it would still cut the end of the text off. The same family
// list as the CSS, so a font that hasn't loaded falls back the same way in both.
let gridFontStack = null;
const measureShownText = (text, cell) => {
    if (gridFontStack === null) gridFontStack = getComputedStyle(document.body).fontFamily || "ui-sans-serif, system-ui, sans-serif";
    if (!measureContext) measureContext = document.createElement("canvas").getContext("2d");
    measureContext.font = `${cell?.italic ? "italic " : ""}${cell?.bold ? "bold " : ""}${cell?.fontSize || DEFAULT_FONT_SIZE}px ${cell?.fontFamily ? `"${cell.fontFamily}", ` : ""}${gridFontStack}`;
    return measureContext.measureText(String(text).replace(/\n/g, " ")).width;
};
// Whether typed text should turn Wrap Text on: it is too wide for its column, so
// wrapping lets the row grow to show all of it (see rowAutoHeight.js) where it
// would otherwise be cut off. Numbers and formulas are left alone, and so is a
// cell whose Wrap Text was turned off on purpose (`wrap: false`).
const wrapsToFit = (cell, columnWidth) => {
    const { value } = cell;
    if (cell.wrap !== undefined || typeof value !== "string" || value.trim() === "" || isFormula(value) || !Number.isNaN(Number(value))) return false;
    return measureTextWidth(value, { ...cell, fontSize: largestFontSize(cell) }) > columnWidth - 12 - (cell.indent || 0) * 9;
};
// A row with a height of its own that is too short for the wrapped text just typed
// into it goes back to fitting its contents, so none of that text is cut off.
// Rows only ever grow this way.
const growRowToFit = (sheet, row, cell, columnWidth) => {
    const height = sheet.rowHeights?.[row];
    if (!height || !cell.wrap || typeof cell.value !== "string" || isFormula(cell.value)) return;
    if (cellTextHeight(measureTextWidth, cell.value, cell, columnWidth) <= height) return;
    sheet.rowHeights = { ...sheet.rowHeights };
    delete sheet.rowHeights[row];
};
const cellStyleFor = (cell) => ({
    fontWeight: cell?.bold ? "bold" : "normal",
    fontStyle: cell?.italic ? "italic" : "normal",
    textDecorationLine: [cell?.underline && "underline", cell?.strike && "line-through"].filter(Boolean).join(" ") || "none",
    textDecorationStyle: cell?.underline === "double" ? "double" : undefined,
    textAlign: cell?.align || "left",
    color: cell?.color || undefined,
    fontSize: cell?.fontSize ? `${cell.fontSize}px` : undefined,
    fontFamily: cell?.fontFamily ? `${cell.fontFamily}, sans-serif` : undefined,
    // Each indent level is ~one character width, on the side the text is aligned to.
    ...(cell?.indent ? { [cell.align === "right" ? "paddingRight" : "paddingLeft"]: `${6 + cell.indent * 9}px` } : null),
    ...rotationStyleFor(cell?.rotation),
});
// The in-cell editor's font: the cell's own size, family, weight and slant, so
// text being typed looks the same as it does once entered (the editor's
// `text-xs` alone would show every cell at the 12px default). Line height
// grows with a larger font so the caret and text aren't clipped.
const cellEditorFontStyle = (cell) => {
    const size = cell?.fontSize || DEFAULT_FONT_SIZE;
    return {
        fontSize: `${size}px`,
        lineHeight: `${Math.max(16, Math.round(size * 1.35))}px`,
        fontFamily: cell?.fontFamily ? `${cell.fontFamily}, sans-serif` : undefined,
        fontWeight: cell?.bold ? "bold" : undefined,
        fontStyle: cell?.italic ? "italic" : undefined,
        textAlign: cell?.align || undefined,
    };
};
// A cell's own style with its conditional formatting laid over it: the rule's
// font settings win, and an icon takes a strip on the left of the cell.
// A stretch of a cell's text that has a style of its own (see richText.js), as the
// CSS for its <span>. A cell with such runs draws no underline or strikethrough
// itself — a part of the text couldn't take those off again — so every stretch says
// its own, the cell's where the run has none.
const runSpanStyle = (run, cell) => {
    const pick = (key) => (run && run[key] !== undefined ? run[key] : cell?.[key]);
    const underline = pick("underline"), strike = pick("strike");
    const css = {
        textDecorationLine: [underline && "underline", strike && "line-through"].filter(Boolean).join(" ") || "none",
        textDecorationStyle: underline === "double" ? "double" : undefined,
    };
    if (!run) return css;
    if (run.bold !== undefined) css.fontWeight = run.bold ? "bold" : "normal";
    if (run.italic !== undefined) css.fontStyle = run.italic ? "italic" : "normal";
    if (run.color) css.color = run.color;
    if (run.fontSize) css.fontSize = `${run.fontSize}px`;
    if (run.fontFamily) css.fontFamily = `${run.fontFamily}, sans-serif`;
    return css;
};

const conditionalCellStyle = (cell, { style, icon }) => {
    const base = cellStyleFor(cell);
    if (style) {
        if (style.color) base.color = style.color;
        if (style.bold) base.fontWeight = "bold";
        if (style.italic) base.fontStyle = "italic";
        if (style.underline || style.strike) {
            base.textDecorationLine = [(style.underline || cell?.underline) && "underline", (style.strike || cell?.strike) && "line-through"].filter(Boolean).join(" ");
        }
    }
    if (icon) base.paddingLeft = `${Math.max(22, parseInt(base.paddingLeft, 10) || 0)}px`;
    return base;
};

// The same overlay as inline CSS declarations for the printed table. A data
// bar prints as a hard-stopped gradient; icons aren't printed.
const printConditionalCss = (conditional, cell) => {
    if (!conditional) return [];
    const { style, dataBar } = conditional;
    const bar = dataBar && `linear-gradient(90deg, ${dataBar.color} ${dataBar.pct * 100}%, transparent ${dataBar.pct * 100}%)`;
    return [
        style?.bg && `background:${style.bg};`,
        bar && `background-image:${bar};`,
        style?.color && `color:${style.color};`,
        style?.bold && "font-weight:bold;",
        style?.italic && "font-style:italic;",
        (style?.underline || style?.strike) && `text-decoration:${[(style.underline || cell?.underline) && "underline", (style.strike || cell?.strike) && "line-through"].filter(Boolean).join(" ")};`,
        style?.borderColor && `outline:1px solid ${style.borderColor};outline-offset:-1px;`,
    ];
};

const borderInlineCss = (side, weight) => (weight ? `border-${side}:${weight === "thick" ? 2 : 1}px ${weight === "double" ? "double" : "solid"} #334155;` : "");

// A cell's formatting as inline CSS, for HTML that leaves the grid: the printed sheet
// and the table a copy puts on the clipboard. `layout` adds what a table standing on
// its own needs said of every cell — how it is aligned and whether it wraps — where
// the clipboard only says what the cell was given.
const cellInlineCss = (cell, conditional, { numeric = false, layout = false } = {}) => [
    cell?.bold && "font-weight:bold;", cell?.italic && "font-style:italic;",
    (cell?.underline || cell?.strike) && `text-decoration:${[cell.underline && "underline", cell.strike && "line-through"].filter(Boolean).join(" ")};`,
    cell?.color && `color:${cell.color};`, cell?.bg && `background:${cell.bg};`,
    cell?.fontSize && `font-size:${cell.fontSize}px;`, cell?.fontFamily && `font-family:${cell.fontFamily};`,
    (layout || cell?.align) && `text-align:${cell?.align || (numeric ? "right" : "left")};`,
    (layout || cell?.valign) && `vertical-align:${cell?.valign || "middle"};`,
    layout && (cell?.wrap ? "white-space:pre-wrap;" : "white-space:nowrap;"),
    ...["top", "bottom", "left", "right"].map((side) => borderInlineCss(side, cell?.border?.[side])),
    // Conditional formatting goes last so it overrides the cell's own format.
    ...printConditionalCss(conditional, cell),
].filter(Boolean).join("");

const BORDER_COLOR = "#334155";
const borderWidthFor = (style) => (style === "thick" ? 3 : style === "double" ? 3 : 1);
const borderCssStyleFor = (style) => (style === "double" ? "double" : "solid");

// Renders custom cell borders as absolutely-positioned overlay divs rather
// than actual `border-*` styles on the <td>. The grid's <table> uses
// border-collapse, which merges each shared edge between adjacent cells and
// resolves the conflict itself (roughly: the upper/left cell's edge wins) —
// so a per-cell `border-top`/`border-left` override on plain table borders
// only reliably shows up on the bottom/right edges. An overlay sidesteps
// collapse entirely since it isn't a table border at all.
const CellBorderOverlay = ({ border }) => {
    if (!border) return null;
    return (
        <>
            {border.top && (
                <div className="absolute top-0 left-0 right-0 pointer-events-none" style={{ borderTopStyle: borderCssStyleFor(border.top), borderTopWidth: borderWidthFor(border.top), borderTopColor: BORDER_COLOR }} />
            )}
            {border.bottom && (
                <div className="absolute bottom-0 left-0 right-0 pointer-events-none" style={{ borderBottomStyle: borderCssStyleFor(border.bottom), borderBottomWidth: borderWidthFor(border.bottom), borderBottomColor: BORDER_COLOR }} />
            )}
            {border.left && (
                <div className="absolute top-0 bottom-0 left-0 pointer-events-none" style={{ borderLeftStyle: borderCssStyleFor(border.left), borderLeftWidth: borderWidthFor(border.left), borderLeftColor: BORDER_COLOR }} />
            )}
            {border.right && (
                <div className="absolute top-0 bottom-0 right-0 pointer-events-none" style={{ borderRightStyle: borderCssStyleFor(border.right), borderRightWidth: borderWidthFor(border.right), borderRightColor: BORDER_COLOR }} />
            )}
        </>
    );
};

const SELECTION_BORDER_COLOR = "#4f46e5"; // indigo-600, matching the app's existing accent

// Draws a solid border only on whichever outer edges of a multi-cell
// selection this particular cell sits on, so the range reads as one bordered
// block (like Excel) instead of just a flat tint. Built the same way as
// CellBorderOverlay — per-cell absolutely-positioned divs — so it never
// collides with the table's border-collapse behavior.
const SelectionRangeBorder = ({ top, bottom, left, right, color = SELECTION_BORDER_COLOR }) => {
    if (!top && !bottom && !left && !right) return null;
    return (
        <div
            className="absolute inset-0 pointer-events-none"
            style={{
                boxShadow: [
                    top && `inset 0 2px 0 0 ${color}`,
                    bottom && `inset 0 -2px 0 0 ${color}`,
                    left && `inset 2px 0 0 0 ${color}`,
                    right && `inset -2px 0 0 0 ${color}`
                ].filter(Boolean).join(", ")
            }}
        />
    );
};

// View > Freeze Panes icons, after Excel's: a small grid with the frozen part
// shaded and the freeze line drawn in blue.
const FreezeIconGrid = ({ className, children }) => (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="3.5" y="5.5" width="25" height="21" fill="#ffffff" stroke="#64748b" />
        <path d="M3.5 12.5h25M3.5 19.5h25M11.5 5.5v21M19.5 5.5v21" stroke="#cbd5e1" />
        {children}
    </svg>
);
const FreezePanesIcon = ({ className }) => (
    <FreezeIconGrid className={className}>
        <rect x="4" y="6" width="24" height="6.5" fill="#dbeafe" />
        <rect x="4" y="12.5" width="7.5" height="13.5" fill="#dbeafe" />
        <path d="M3.5 12.5h25M11.5 5.5v21" stroke="#2563eb" strokeWidth="1.6" />
        <path d="M24 1.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="#0ea5e9" />
    </FreezeIconGrid>
);
const FreezeTopRowIcon = ({ className }) => (
    <FreezeIconGrid className={className}>
        <rect x="4" y="6" width="24" height="6.5" fill="#dbeafe" />
        <path d="M3.5 12.5h25" stroke="#2563eb" strokeWidth="1.6" />
    </FreezeIconGrid>
);
const FreezeFirstColumnIcon = ({ className }) => (
    <FreezeIconGrid className={className}>
        <rect x="4" y="6" width="7.5" height="20" fill="#dbeafe" />
        <path d="M11.5 5.5v21" stroke="#2563eb" strokeWidth="1.6" />
    </FreezeIconGrid>
);

// One cell of a reference in the formula being edited, drawn like Excel's range
// finder: a light tint of the reference's color, a dashed border round the
// whole range, and a small square handle on each of its corners.
const FormulaRefHighlight = ({ color, top, bottom, left, right }) => {
    const edge = `2px dashed ${color}`;
    const handle = "absolute w-[6px] h-[6px] z-[2]";
    return (
        <>
            <div
                className="absolute inset-0 pointer-events-none z-[1]"
                style={{
                    backgroundColor: `${color}1f`,
                    borderTop: top ? edge : undefined,
                    borderBottom: bottom ? edge : undefined,
                    borderLeft: left ? edge : undefined,
                    borderRight: right ? edge : undefined,
                }}
            />
            {top && left && <span className={cn(handle, "-top-[2px] -left-[2px]")} style={{ backgroundColor: color }} />}
            {top && right && <span className={cn(handle, "-top-[2px] -right-[2px]")} style={{ backgroundColor: color }} />}
            {bottom && left && <span className={cn(handle, "-bottom-[2px] -left-[2px]")} style={{ backgroundColor: color }} />}
            {bottom && right && <span className={cn(handle, "-bottom-[2px] -right-[2px]")} style={{ backgroundColor: color }} />}
        </>
    );
};

const rangeBounds = (range) => {
    const s = parseCellRef(range.start), e = parseCellRef(range.end);
    if (!s || !e) return null;
    return {
        minRow: Math.min(s.row, e.row), maxRow: Math.max(s.row, e.row),
        minCol: Math.min(s.col, e.col), maxCol: Math.max(s.col, e.col)
    };
};

const escapeRegex =(s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Excel-style "point mode" reference coloring: each unique cell/range mentioned
// in a formula gets one consistent color, reused for that reference's grid
// highlight and its colored text in the editor. Cycled, not derived from the
// dataviz categorical palette — this is transient editing chrome, not a chart.
// Ordered like Excel's range finder: blue, red, purple, green, pink, orange, teal, violet.
const FORMULA_REF_COLORS = ["#3b78e7", "#e5484d", "#9b51e0", "#1f9d55", "#e0479e", "#f08c00", "#0f9d8a", "#6d5bd0"];

// Function AutoComplete (the list under the editor while a function name is
// typed) and the argument tip (the syntax of the function the caret is inside).
const FUNCTION_LIST = [...new Map(FUNCTION_CATALOG.map((f) => [f.name, f])).values()].sort((a, b) => a.name.localeCompare(b.name));
const FUNCTION_BY_NAME = new Map(FUNCTION_LIST.map((f) => [f.name, f]));

// Whether `before` ends inside a "string literal".
const endsInsideString = (before) => (before.match(/"/g) || []).length % 2 === 1;

// The function name being typed right before `caret`: { start, prefix }, or null.
// A name follows "=", an operator, "(" or "," — never "!" or ":", which lead
// into a reference — and isn't already followed by its "(".
const functionPrefixAt = (text, caret) => {
    if (!isFormula(text)) return null;
    const before = text.slice(0, caret);
    if (endsInsideString(before)) return null;
    const m = /(^\s*=|[=(,;+\-*/^&<>%\s])([A-Za-z_][A-Za-z0-9._]*)$/.exec(before);
    if (!m || text[caret] === "(") return null;
    return { start: m.index + m[1].length, prefix: m[2].toUpperCase() };
};

// The innermost known function call the caret sits inside: { name, argIndex }, or null.
const enclosingFunctionAt = (text, caret) => {
    if (!isFormula(text)) return null;
    const stack = [];
    let inString = false;
    for (let i = 0; i < caret; i++) {
        const ch = text[i];
        if (ch === '"') { inString = !inString; continue; }
        if (inString) continue;
        if (ch === "(") {
            const name = /([A-Za-z_][A-Za-z0-9._]*)$/.exec(text.slice(0, i))?.[1]?.toUpperCase() || null;
            stack.push({ name, argIndex: 0 });
        } else if (ch === ")") stack.pop();
        else if (ch === "," && stack.length) stack[stack.length - 1].argIndex++;
    }
    for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].name && FUNCTION_BY_NAME.has(stack[i].name)) return stack[i];
    }
    return null;
};

// A function's syntax as { name, params: [{ text, current }] }, with the
// argument at `argIndex` marked current; past the listed ones, a trailing "…" is.
const argumentTipParts = (fn, argIndex) => {
    const inner = fn.syntax.slice(fn.syntax.indexOf("(") + 1, fn.syntax.lastIndexOf(")"));
    const params = inner ? inner.split(",").map((p) => p.trim()) : [];
    const last = params.length - 1;
    const repeats = last >= 0 && (params[last] === "…" || params[last] === "...");
    const current = argIndex <= last && !(repeats && argIndex === last) ? argIndex : (repeats ? last : -1);
    return { name: fn.name, params: params.map((text, i) => ({ text, current: i === current })) };
};

// Splits a formula string into colored/uncolored segments for the read-only
// backdrop behind the (text-transparent) edit input, and returns the color
// assigned to each unique reference so the grid overlay can reuse the same
// colors. Uses the engine's own position-preserving lexer, so text inside
// quotes and function names like LOG10 are never mistaken for references,
// and segments line up character-for-character with what was typed.
const tokenizeFormulaForDisplay = (text) => {
    if (!text || !text.trim().startsWith("=")) return { segments: [{ text, color: null }], refColorMap: {} };
    const segments = [];
    const refColorMap = {};
    let colorIdx = 0;
    let lastIndex = 0;
    for (const ref of extractFormulaReferences(text)) {
        if (ref.start > lastIndex) segments.push({ text: text.slice(lastIndex, ref.start), color: null });
        if (!refColorMap[ref.key]) refColorMap[ref.key] = FORMULA_REF_COLORS[colorIdx++ % FORMULA_REF_COLORS.length];
        segments.push({ text: ref.text, color: refColorMap[ref.key] });
        lastIndex = ref.end;
    }
    if (lastIndex < text.length) segments.push({ text: text.slice(lastIndex), color: null });
    return { segments, refColorMap };
};

// `mono` must match whichever font class the real (transparent-text) input
// underneath is using — sans for the in-cell editor, mono for the formula bar
// — or the colored characters here drift out of alignment with the invisible
// caret/text in the input on top of it. The same goes for font size, and for
// scrollLeft once the text is wider than the input (see syncFormulaOverlayScroll).
const FormulaTextOverlay = ({ text, mono = false, className, style, ref }) => {
    const { segments } = tokenizeFormulaForDisplay(text);
    return (
        <div ref={ref} aria-hidden="true" style={style} className={cn("absolute inset-0 whitespace-pre overflow-hidden pointer-events-none", mono && "font-mono", className)}>
            {segments.map((seg, i) => <span key={i} style={{ color: seg.color || "#0f172a" }}>{seg.text}</span>)}
        </div>
    );
};


// Finds the largest cumulative-offset index whose offset is <= px, i.e. which
// row/column band a pixel coordinate falls inside — used to place a media
// item (row/col + offset -> px) and re-anchor it on drag release (px ->
// row/col + offset), and to drive row virtualization's scroll-position ->
// row-index lookup. Binary search since `offsets` can have thousands of
// entries once a sheet has thousands of rows.
const bandIndexForPixel = (offsets, px) => {
    let lo = 0, hi = offsets.length - 2;
    if (hi < 0) return 0;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (offsets[mid] <= px) lo = mid; else hi = mid - 1;
    }
    return lo;
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// A filled cell: the source cell with its formatting, holding `value`. Styled
// runs (cell.rich) describe the source's own text, so they go when the value
// is a different one (the next in a series, a shifted formula).
const withFilledValue = (sourceCell, value) => {
    if (value === sourceCell.value) return { ...sourceCell, value };
    const { rich: _rich, ...rest } = sourceCell;
    return { ...rest, value };
};

// The fill-handle preview for a drag from source range `src` to (row, col):
// down or right, whichever the pointer has gone further, no further than the sheet.
const fillPreviewTo = (src, row, col, rowCount, columnCount) => {
    const dRow = Math.max(0, Math.min(row - src.maxRow, rowCount - 1 - src.maxRow));
    const dCol = Math.max(0, Math.min(col - src.maxCol, columnCount - 1 - src.maxCol));
    if (dRow === 0 && dCol === 0) return { axis: null, extraCount: 0 };
    return dRow >= dCol ? { axis: "vertical", extraCount: dRow } : { axis: "horizontal", extraCount: dCol };
};

// Excel-style duplicate-name suffixing: "Sheet 1" -> "Sheet 1 (1)"; copying an
// already-suffixed sheet bumps the number ("Sheet 1 (1)" -> "Sheet 1 (2)")
// rather than nesting another suffix onto it, and either way skips forward
// past any names already taken.
const getDuplicateSheetName = (originalName, existingNames) => {
    const match = originalName.match(/^(.*?)\s*\((\d+)\)$/);
    let baseName = originalName;
    let counter = 1;
    if (match) {
        baseName = match[1];
        counter = parseInt(match[2], 10) + 1;
    }

    let newName = `${baseName} (${counter})`;
    while (existingNames.includes(newName)) {
        counter++;
        newName = `${baseName} (${counter})`;
    }
    return newName;
};

const MIN_CROP_FRACTION = 0.1;
const DEFAULT_CROP = { x: 0, y: 0, w: 1, h: 1 };

// Non-destructive crop: `crop` is the {x,y,w,h} fraction (0-1) of the media
// box that stays visible. Rendered by oversizing the media to `1/w` x `1/h`
// of the box and shifting it by `-x/w`, `-y/h` so that sub-rectangle exactly
// fills the (overflow: hidden) box — same trick as a CSS sprite/zoom-pan, no
// canvas or re-encoding involved, so it's instant and reversible.
const mediaCropStyle = (crop) => ({
    position: "absolute",
    left: `${-(crop.x / crop.w) * 100}%`,
    top: `${-(crop.y / crop.h) * 100}%`,
    width: `${(1 / crop.w) * 100}%`,
    height: `${(1 / crop.h) * 100}%`,
    maxWidth: "none",
    maxHeight: "none",
});

// --- Insert > Shapes ---
// A shape is a floating media item (`type: "shape"`) drawn from the SVG
// markup below on a 100x100 canvas that stretches to the item's box, so it
// moves, resizes and deletes exactly like a picture. A shape with `draw` is
// drawn to the box's own size instead (see shapeGeometry.js), and `size` is the
// box it starts with when that isn't the usual square.
//
// Its colours are `item.fill` and `item.stroke` (the outline): a hex colour,
// "none", or nothing for the defaults below. A line has only the one colour,
// which is its `fill`. `item.strokeWidth` is how thick the outline (or the line)
// is, in pixels. All three are set from the Shape Format tab.
const SHAPE_DEFAULT_FILL = "#4472C4";
const SHAPE_STROKE = "#2F528F";
const SHAPE_DEFAULT_SIZE = 120;
const SHAPE_LINE_SIZE = [160, MEDIA_MIN_SIZE];
const SHAPE_CONNECTOR_SIZE = [160, 80];
const SHAPE_MENU_ICON_SIZE = 28;
const shapePolygon = (points) => `<polygon points="${points}"/>`;
const starPoints = (tips, innerRatio) => Array.from({ length: tips * 2 }, (_, i) => {
    const radius = i % 2 === 0 ? 48 : 48 * innerRatio;
    const angle = (Math.PI * i) / tips - Math.PI / 2;
    return `${(50 + radius * Math.cos(angle)).toFixed(1)},${(50 + radius * Math.sin(angle)).toFixed(1)}`;
}).join(" ");
const SHAPE_GROUPS = [
    { label: "Lines", shapes: [
        { key: "line", label: "Line", line: true, body: '<line x1="3" y1="3" x2="97" y2="97"/>' },
        { key: "lineStraight", label: "Line: Straight", line: true, size: SHAPE_LINE_SIZE, draw: (w, h, color, weight) => lineArrowSvg(w, h, color, { weight }) },
        { key: "lineArrow", label: "Line Arrow", line: true, size: SHAPE_LINE_SIZE, draw: (w, h, color, weight) => lineArrowSvg(w, h, color, { end: true, weight }) },
        { key: "lineArrowDouble", label: "Line Arrow: Double", line: true, size: SHAPE_LINE_SIZE, draw: (w, h, color, weight) => lineArrowSvg(w, h, color, { start: true, end: true, weight }) },
        { key: "connectorElbow", label: "Connector: Elbow", line: true, size: SHAPE_CONNECTOR_SIZE, draw: (w, h, color, weight) => elbowConnectorSvg(w, h, color, { weight }) },
        { key: "connectorElbowArrow", label: "Connector: Elbow Arrow", line: true, size: SHAPE_CONNECTOR_SIZE, draw: (w, h, color, weight) => elbowConnectorSvg(w, h, color, { end: true, weight }) },
    ] },
    { label: "Rectangles", shapes: [
        { key: "rect", label: "Rectangle", body: '<rect x="2" y="2" width="96" height="96"/>' },
        { key: "roundRect", label: "Rounded Rectangle", body: '<rect x="2" y="2" width="96" height="96" rx="14" ry="14"/>' },
    ] },
    { label: "Basic Shapes", shapes: [
        { key: "ellipse", label: "Oval", body: '<ellipse cx="50" cy="50" rx="48" ry="48"/>' },
        { key: "triangle", label: "Isosceles Triangle", body: shapePolygon("50,2 98,98 2,98") },
        { key: "rightTriangle", label: "Right Triangle", body: shapePolygon("2,2 98,98 2,98") },
        { key: "diamond", label: "Diamond", body: shapePolygon("50,2 98,50 50,98 2,50") },
        { key: "parallelogram", label: "Parallelogram", body: shapePolygon("25,2 98,2 75,98 2,98") },
        { key: "trapezoid", label: "Trapezoid", body: shapePolygon("25,2 75,2 98,98 2,98") },
        { key: "pentagon", label: "Pentagon", body: shapePolygon("50,2 98,38 80,98 20,98 2,38") },
        { key: "hexagon", label: "Hexagon", body: shapePolygon("25,2 75,2 98,50 75,98 25,98 2,50") },
        { key: "octagon", label: "Octagon", body: shapePolygon("30,2 70,2 98,30 98,70 70,98 30,98 2,70 2,30") },
        { key: "cross", label: "Cross", body: shapePolygon("35,2 65,2 65,35 98,35 98,65 65,65 65,98 35,98 35,65 2,65 2,35 35,35") },
    ] },
    { label: "Block Arrows", shapes: [
        { key: "arrowRight", label: "Arrow: Right", body: shapePolygon("2,30 60,30 60,5 98,50 60,95 60,70 2,70") },
        { key: "arrowLeft", label: "Arrow: Left", body: shapePolygon("98,30 40,30 40,5 2,50 40,95 40,70 98,70") },
        { key: "arrowUp", label: "Arrow: Up", body: shapePolygon("30,98 30,40 5,40 50,2 95,40 70,40 70,98") },
        { key: "arrowDown", label: "Arrow: Down", body: shapePolygon("30,2 30,60 5,60 50,98 95,60 70,60 70,2") },
        { key: "arrowLeftRight", label: "Arrow: Left-Right", body: shapePolygon("2,50 28,10 28,32 72,32 72,10 98,50 72,90 72,68 28,68 28,90") },
        { key: "chevron", label: "Arrow: Chevron", body: shapePolygon("2,2 65,2 98,50 65,98 2,98 35,50") },
    ] },
    { label: "Stars and Banners", shapes: [
        { key: "star4", label: "Star: 4 Points", body: shapePolygon(starPoints(4, 0.4)) },
        { key: "star5", label: "Star: 5 Points", body: shapePolygon(starPoints(5, 0.4)) },
        { key: "star8", label: "Star: 8 Points", body: shapePolygon(starPoints(8, 0.6)) },
    ] },
    { label: "Callouts", shapes: [
        { key: "callout", label: "Speech Bubble: Rectangle", body: shapePolygon("2,2 98,2 98,70 45,70 20,98 25,70 2,70") },
    ] },
];
const SHAPES_BY_KEY = Object.fromEntries(SHAPE_GROUPS.flatMap((g) => g.shapes).map((shape) => [shape.key, shape]));

// A shape can hold text (`item.text`, styled by `item.textStyle` — the same keys
// a cell's font and alignment use, so the ribbon's buttons apply to either). It
// is laid out in the part of the box the shape actually covers: these are the
// margins to keep clear, as percentages of the box — top, right, bottom, left.
const SHAPE_TEXT_INSET_DEFAULT = [6, 6, 6, 6];
const SHAPE_TEXT_INSETS = {
    rect: [4, 4, 4, 4],
    ellipse: [16, 16, 16, 16],
    triangle: [48, 26, 6, 26],
    rightTriangle: [50, 50, 6, 6],
    diamond: [27, 27, 27, 27],
    parallelogram: [6, 24, 6, 24],
    trapezoid: [8, 22, 6, 22],
    pentagon: [32, 20, 6, 20],
    hexagon: [8, 22, 8, 22],
    octagon: [12, 12, 12, 12],
    cross: [36, 6, 36, 6],
    arrowRight: [32, 26, 32, 6],
    arrowLeft: [32, 6, 32, 26],
    arrowUp: [28, 32, 6, 32],
    arrowDown: [6, 32, 28, 32],
    arrowLeftRight: [34, 22, 34, 22],
    chevron: [6, 30, 6, 30],
    star4: [36, 36, 36, 36],
    star5: [38, 32, 30, 32],
    star8: [26, 26, 26, 26],
    callout: [5, 5, 33, 5], // the tail hangs below the bubble
};
// Where a media item's text goes, or null if it takes none (pictures, videos, lines).
const shapeTextInset = (item) => {
    if (item?.type !== "shape") return null;
    const shape = SHAPES_BY_KEY[item.shape] || SHAPES_BY_KEY.rect;
    return shape.line ? null : SHAPE_TEXT_INSETS[shape.key] || SHAPE_TEXT_INSET_DEFAULT;
};
const SHAPE_TEXT_FONT_SIZE = 12; // text-xs, like a cell
const SHAPE_TEXT_LINE_HEIGHT = 1.375; // leading-snug
// A shape's text style with its defaults filled in: centred, in a colour that reads on the fill.
const shapeTextStyleOf = (item) => ({
    align: "center",
    ...item.textStyle,
    color: item.textStyle?.color || readableTextColor(shapeColor(item.fill, SHAPE_DEFAULT_FILL)),
});
const SHAPE_TEXT_VALIGN = { top: "flex-start", middle: "center", bottom: "flex-end" };

// The shape as an SVG image URL — used for the grid, the Shapes menu and the
// Excel export alike. The outline keeps its thickness however the box is stretched.
const shapeDataUrl = (item, width = SHAPE_DEFAULT_SIZE, height = SHAPE_DEFAULT_SIZE) => {
    const shape = SHAPES_BY_KEY[item.shape] || SHAPES_BY_KEY.rect;
    const fill = shapeColor(item.fill, SHAPE_DEFAULT_FILL);
    const weight = shapeStrokeWidth(item.strokeWidth, shape.line ? LINE_STROKE_WIDTH : OUTLINE_STROKE_WIDTH);
    const paint = shape.line
        ? `fill="none" stroke="${fill}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"`
        : `fill="${fill}" stroke="${shapeColor(item.stroke, SHAPE_STROKE)}" stroke-width="${weight}" stroke-linejoin="round"`;
    const svg = shape.draw
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
            + `<g ${paint}>${shape.draw(width, height, fill, weight)}</g></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" width="${width}" height="${height}">`
            + `<style>*{vector-effect:non-scaling-stroke}</style><g ${paint}>${shape.body}</g></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

// Floating image/video/shape box, anchored to a grid cell (row/col + pixel offset)
// rather than an absolute page position, so it tracks column/row resizes the
// way Excel's floating objects do. Drag/resize use local component state and
// window listeners scoped to the active gesture (added on pointerdown, torn
// down on pointerup) so idle media items cost nothing, and commit back to the
// sheet (via onUpdate) only once the gesture ends — keeping every intermediate
// frame a cheap local re-render instead of an undo-history-producing update.
//
// A picture or shape can also be turned: `item.rotation` is whole degrees
// clockwise about the centre of its box (see mediaGeometry.js), drawn as a CSS
// transform on an inner layer. The box it is stored and positioned by stays
// unrotated, so anchoring, dragging and row/column shifts are unaffected.
//
// A shape's text is edited in place (`isEditingText`, which ExcelClone holds so
// the keyboard can start an edit as well as a double-click). Like a drag, the
// typing stays local and reaches the sheet once, when the edit ends.
//
// With panes frozen, the item lives in the pane of its anchor cell (see
// mediaFreezePanes.js): it moves the way that pane does and is clipped to it,
// so it never paints over the frozen rows, columns or headers. While it is being
// dragged, resized or turned it is lifted over everything and unclipped, so it
// can cross the freeze line; where it is dropped is worked out from what the
// user saw, so a drop on a frozen pane lands there and not a scroll's width away.
const DraggableMedia = ({ item, colOffsets, rowOffsets, columnCount, rowCount, onUpdate, onDelete, readOnly, zoom, isSelected, isCut = false, onSelect, isEditingText, onEditText, onOpenFormat, freezeRows = 0, freezeCols = 0, gridRef, canResize = !readOnly, onResize = onUpdate, onResetSize = null }) => {
    const [textDraft, setTextDraft] = useState(null); // the text being typed; null until the first keystroke of an edit
    const textInset = shapeTextInset(item);
    const draftText = textDraft ?? item.text ?? "";
    const commitText = () => {
        setTextDraft(null);
        onEditText(false);
        if (draftText !== (item.text || "")) onUpdate({ text: draftText.trim() ? draftText : undefined });
    };
    const [dragOffset, setDragOffset] = useState(null); // { dx, dy } while actively dragging
    const [resizeDelta, setResizeDelta] = useState(null); // { dw, dh } while actively resizing
    const [isCropping, setIsCropping] = useState(false);
    const [cropDraft, setCropDraft] = useState(null); // { x, y, w, h } fractions, only set while isCropping
    const [rotateDraft, setRotateDraft] = useState(null); // degrees, while actively rotating
    const gestureRef = useRef(null);
    const boxRef = useRef(null);

    const baseLeft = (colOffsets[item.col] ?? colOffsets[0]) + (item.offsetX || 0);
    const baseTop = (rowOffsets[item.row] ?? rowOffsets[0]) + (item.offsetY || 0);
    const baseWidth = item.width || 280;
    const baseHeight = item.height || 200;

    // A video's playback controls would turn with it, so videos stay upright.
    const canRotate = item.type !== "video";
    const savedRotation = canRotate ? normalizeAngle(item.rotation) : 0;
    const rotation = rotateDraft ?? savedRotation;

    const width = Math.max(MEDIA_MIN_SIZE, baseWidth + (resizeDelta?.dw || 0));
    const height = Math.max(MEDIA_MIN_SIZE, baseHeight + (resizeDelta?.dh || 0));
    // A rotated box turns about its centre, which a new size moves: its position
    // follows so that the corner opposite the resize handle stays put.
    const resizedBox = resizeDelta && savedRotation
        ? resizeRotatedBox({ left: baseLeft, top: baseTop, width: baseWidth, height: baseHeight }, width, height, savedRotation)
        : null;
    const left = (resizedBox ? resizedBox.left : baseLeft) + (dragOffset?.dx || 0);
    const top = (resizedBox ? resizedBox.top : baseTop) + (dragOffset?.dy || 0);

    // A pixel position on the sheet the way an item stores it: the cell it falls
    // in, and how far into that cell.
    const anchorAt = useCallback((pxLeft, pxTop) => {
        const newLeft = Math.max(colOffsets[0], pxLeft);
        const newTop = Math.max(rowOffsets[0], pxTop);
        const col = Math.min(columnCount - 1, bandIndexForPixel(colOffsets, newLeft));
        const row = Math.min(rowCount - 1, bandIndexForPixel(rowOffsets, newTop));
        return { row, col, offsetX: Math.max(0, newLeft - colOffsets[col]), offsetY: Math.max(0, newTop - rowOffsets[row]) };
    }, [colOffsets, rowOffsets, columnCount, rowCount]);

    const { rows: paneRows, cols: paneCols } = mediaPane(item, freezeRows, freezeCols);
    const pane = useMemo(() => ({ rows: paneRows, cols: paneCols }), [paneRows, paneCols]);
    const isLifted = !!dragOffset || !!resizeDelta || rotateDraft != null;

    const startDrag = useCallback((e) => {
        e.stopPropagation();
        onSelect?.();
        // Any button selects it; only the left one moves it (the right one opens the menu).
        if (readOnly || e.button !== 0) return;
        e.preventDefault();
        gestureRef.current = { startX: e.clientX, startY: e.clientY };
        const onMove = (ev) => {
            setDragOffset({ dx: (ev.clientX - gestureRef.current.startX) / zoom, dy: (ev.clientY - gestureRef.current.startY) / zoom });
        };
        const onUp = (ev) => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            const dx = (ev.clientX - gestureRef.current.startX) / zoom;
            const dy = (ev.clientY - gestureRef.current.startY) / zoom;
            gestureRef.current = null;
            setDragOffset(null);
            if (dx === 0 && dy === 0) return;
            const el = gridRef?.current;
            const drop = mediaDropPoint(baseLeft + dx, baseTop + dy, pane, {
                scrollLeft: el?.scrollLeft || 0,
                scrollTop: el?.scrollTop || 0,
                freezeX: freezeCols > 0 ? colOffsets[freezeCols] : null,
                freezeY: freezeRows > 0 ? rowOffsets[freezeRows] : null,
            });
            onUpdate(anchorAt(drop.left, drop.top));
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
    }, [readOnly, baseLeft, baseTop, anchorAt, onUpdate, zoom, onSelect, gridRef, pane, freezeRows, freezeCols, colOffsets, rowOffsets]);

    const startResize = useCallback((e) => {
        if (!canResize || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        onSelect?.();
        const startX = e.clientX, startY = e.clientY;
        // How far the handle has been pulled along the picture's own width and
        // height — which, once it is rotated, aren't the screen's. Shift keeps the
        // picture's proportions.
        const deltaAt = (ev) => {
            const local = toLocalDelta((ev.clientX - startX) / zoom, (ev.clientY - startY) / zoom, savedRotation);
            const delta = { dw: local.dx, dh: local.dy };
            return ev.shiftKey ? lockAspect(baseWidth, baseHeight, delta, MEDIA_MIN_SIZE) : delta;
        };
        const onMove = (ev) => setResizeDelta(deltaAt(ev));
        const onUp = (ev) => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            const { dw, dh } = deltaAt(ev);
            setResizeDelta(null);
            if (dw === 0 && dh === 0) return;
            const newWidth = Math.max(MEDIA_MIN_SIZE, baseWidth + dw), newHeight = Math.max(MEDIA_MIN_SIZE, baseHeight + dh);
            if (!savedRotation) { onResize({ width: newWidth, height: newHeight }); return; }
            const box = resizeRotatedBox({ left: baseLeft, top: baseTop, width: baseWidth, height: baseHeight }, newWidth, newHeight, savedRotation);
            onResize({ width: newWidth, height: newHeight, ...anchorAt(box.left, box.top) });
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
    }, [canResize, baseLeft, baseTop, baseWidth, baseHeight, savedRotation, anchorAt, onResize, onSelect, zoom]);

    // Rotation follows the pointer around the centre of the box. What counts is
    // how far the pointer has turned since the handle was grabbed, so the picture
    // doesn't jump if it was grabbed slightly off-centre. Screen pixels throughout,
    // so the grid's zoom doesn't come into it.
    const startRotate = useCallback((e) => {
        if (readOnly || !boxRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        onSelect?.();
        const rect = boxRef.current.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2, centerY = rect.top + rect.height / 2;
        const grabbedAt = pointerAngle(centerX, centerY, e.clientX, e.clientY);
        const angleAt = (ev) => snapAngle(savedRotation + pointerAngle(centerX, centerY, ev.clientX, ev.clientY) - grabbedAt, { step: ev.shiftKey });
        const onMove = (ev) => setRotateDraft(angleAt(ev));
        const onUp = (ev) => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            const next = angleAt(ev);
            setRotateDraft(null);
            // An unrotated item carries no `rotation` at all.
            if (next !== savedRotation) onUpdate({ rotation: next || undefined });
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
    }, [readOnly, savedRotation, onUpdate, onSelect]);

    const rotateBy = useCallback((degrees) => (e) => {
        e.stopPropagation();
        onUpdate({ rotation: normalizeAngle(savedRotation + degrees) || undefined });
    }, [savedRotation, onUpdate]);

    const openCrop = useCallback((e) => {
        e.stopPropagation();
        setCropDraft(item.crop || DEFAULT_CROP);
        setIsCropping(true);
    }, [item.crop]);

    const commitCrop = useCallback((e) => {
        e.stopPropagation();
        onUpdate({ crop: cropDraft });
        setIsCropping(false);
        setCropDraft(null);
    }, [cropDraft, onUpdate]);

    const cancelCrop = useCallback((e) => {
        e.stopPropagation();
        setIsCropping(false);
        setCropDraft(null);
    }, []);

    // Drags one edge of the crop rectangle, keeping the opposite edge fixed.
    // Deltas are converted from px to box-relative fractions using the box's
    // own (un-resizing, since resize is disabled while cropping) width/height.
    const startEdgeDrag = useCallback((edge) => (e) => {
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX, startY = e.clientY;
        const startCrop = cropDraft;
        const onMove = (ev) => {
            const moved = toLocalDelta(ev.clientX - startX, ev.clientY - startY, savedRotation);
            const dxFrac = moved.dx / (baseWidth * zoom);
            const dyFrac = moved.dy / (baseHeight * zoom);
            setCropDraft(() => {
                let { x, y, w, h } = startCrop;
                if (edge === "left") {
                    const newX = clamp(startCrop.x + dxFrac, 0, startCrop.x + startCrop.w - MIN_CROP_FRACTION);
                    x = newX; w = startCrop.w - (newX - startCrop.x);
                } else if (edge === "right") {
                    w = clamp(startCrop.w + dxFrac, MIN_CROP_FRACTION, 1 - startCrop.x);
                } else if (edge === "top") {
                    const newY = clamp(startCrop.y + dyFrac, 0, startCrop.y + startCrop.h - MIN_CROP_FRACTION);
                    y = newY; h = startCrop.h - (newY - startCrop.y);
                } else if (edge === "bottom") {
                    h = clamp(startCrop.h + dyFrac, MIN_CROP_FRACTION, 1 - startCrop.y);
                }
                return { x, y, w, h };
            });
        };
        const onUp = () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
    }, [cropDraft, baseWidth, baseHeight, zoom, savedRotation]);

    return (
        // The pane it lives in, sized to the whole sheet so a sticky pane can
        // stay put however far the sheet is scrolled. Its z-index makes it a
        // stacking context, so the handles and the crop overlay inside stay in
        // the pane's layer too.
        <div
            className="absolute left-0 top-0 pointer-events-none"
            style={{ width: colOffsets[columnCount], height: rowOffsets[rowCount], zIndex: mediaPaneZ(pane, { lifted: isLifted, raised: isSelected || isCropping || isEditingText }) }}
        >
        <div
            className="pointer-events-none"
            style={mediaPaneStyle(pane, colOffsets[freezeCols], rowOffsets[freezeRows], { lifted: isLifted }) || undefined}
        >
        <div
            ref={boxRef}
            // The box itself takes no clicks: once the picture is turned, its
            // corners are empty and the cells under them must stay reachable.
            className="absolute group pointer-events-none"
            style={{ left, top, width, height }}
        >
            {/* Everything that turns with the picture. The buttons further down sit
                outside this layer, so they stay upright and in the same place
                whatever the angle. */}
            <div
                className="relative w-full h-full pointer-events-auto"
                style={rotation ? { transform: `rotate(${rotation}deg)` } : undefined}
                // A right-click anywhere on it (a video's own controls too) is about it.
                onContextMenu={() => onSelect?.()}
            >
            <div
                className={cn(
                    "relative w-full h-full border rounded",
                    // Keep image containers transparent so transparent PNGs (e.g. Activity Flow) don't hide cell borders.
                    item.type === "shape" ? "bg-transparent" : "overflow-hidden bg-transparent",
                    isSelected ? "border-indigo-500 ring-2 ring-indigo-500 ring-offset-1" : isCut ? "border-indigo-500" : "border-transparent group-hover:border-indigo-400",
                    // Cut and waiting to be pasted somewhere else.
                    isCut && "border-dashed opacity-60"
                )}
            >
                {isSelected && !isCropping && (
                    <>
                        <div className="absolute -left-1 -top-1 w-2 h-2 bg-indigo-600 rounded-sm z-20 pointer-events-none" />
                        <div className="absolute -right-1 -top-1 w-2 h-2 bg-indigo-600 rounded-sm z-20 pointer-events-none" />
                        <div className="absolute -left-1 -bottom-1 w-2 h-2 bg-indigo-600 rounded-sm z-20 pointer-events-none" />
                        <div className="absolute -right-1 -bottom-1 w-2 h-2 bg-indigo-600 rounded-sm z-20 pointer-events-none" />
                    </>
                )}
                {!isCropping && (item.type === "shape" ? (
                    <>
                        <img
                            src={shapeDataUrl(item, width, height)}
                            alt=""
                            draggable={false}
                            className={cn("w-full h-full select-none", !readOnly && "cursor-move")}
                            onMouseDown={startDrag}
                            onDoubleClick={(e) => { e.stopPropagation(); if (readOnly) return; onOpenFormat?.(); if (textInset) onEditText(true); }}
                        />
                        {/* The text, inside the part of the box the shape covers. Idle, it
                            lets the mouse through to the shape so that still drags. */}
                        {textInset && (isEditingText || item.text || (isSelected && !readOnly)) && (() => {
                            const style = shapeTextStyleOf(item);
                            const css = { ...cellStyleFor(style), lineHeight: SHAPE_TEXT_LINE_HEIGHT };
                            return (
                                <div
                                    className={cn("absolute flex overflow-hidden", isEditingText ? "z-10" : "pointer-events-none")}
                                    style={{ top: `${textInset[0]}%`, right: `${textInset[1]}%`, bottom: `${textInset[2]}%`, left: `${textInset[3]}%`, alignItems: SHAPE_TEXT_VALIGN[style.valign] || "center" }}
                                >
                                    <div className="relative w-full text-xs whitespace-pre-wrap break-words" style={css}>
                                        {isEditingText ? (
                                            <>
                                                {/* An unseen copy of the text gives the box its height, so
                                                    the editor on top of it sits just where the text will. */}
                                                <div className="invisible" aria-hidden="true">{draftText}{"\u200b"}</div>
                                                <textarea
                                                    autoFocus
                                                    value={draftText}
                                                    onChange={(e) => setTextDraft(e.target.value)}
                                                    onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                                                    onBlur={commitText}
                                                    onKeyDown={(e) => {
                                                        if (e.key !== "Escape") return;
                                                        e.stopPropagation();
                                                        e.currentTarget.blur(); // commits
                                                        onSelect?.(); // and hands the keyboard back to the grid
                                                    }}
                                                    onMouseDown={(e) => e.stopPropagation()}
                                                    onContextMenu={(e) => e.stopPropagation()}
                                                    className="absolute inset-0 w-full h-full p-0 m-0 bg-transparent border-none outline-none resize-none overflow-hidden whitespace-pre-wrap break-words"
                                                    style={{ ...css, font: "inherit", lineHeight: "inherit" }}
                                                />
                                            </>
                                        ) : item.text || <span className="italic opacity-70">Double-click to add text</span>}
                                    </div>
                                </div>
                            );
                        })()}
                    </>
                ) : item.type === "image" ? (
                    <img
                        src={item.src}
                        alt=""
                        draggable={false}
                        className={cn("select-none", !readOnly && "cursor-move", item.crop ? undefined : "w-full h-full object-contain")}
                        style={item.crop ? mediaCropStyle(item.crop) : undefined}
                        onMouseDown={startDrag}
                    />
                ) : (
                    <>
                        <video
                            src={getMediaUrl(item.src)}
                            controls
                            preload="metadata"
                            className={cn("bg-black", item.crop ? undefined : "w-full h-full")}
                            style={item.crop ? mediaCropStyle(item.crop) : undefined}
                        />
                        {!readOnly && (
                            <div
                                onMouseDown={startDrag}
                                className="absolute inset-x-0 top-0 h-4 bg-slate-900/0 group-hover:bg-slate-900/20 cursor-move z-10"
                                title="Drag to move"
                            />
                        )}
                    </>
                ))}

                {isCropping && cropDraft && (
                    <div className="absolute inset-0 bg-slate-900" onMouseDown={(e) => e.stopPropagation()}>
                        {item.type === "image" ? (
                            <img src={item.src} alt="" draggable={false} className="absolute inset-0 w-full h-full object-contain opacity-35 select-none pointer-events-none" />
                        ) : (
                            <video src={getMediaUrl(item.src)} muted preload="metadata" className="absolute inset-0 w-full h-full object-contain opacity-35 pointer-events-none" />
                        )}
                        <div
                            className="absolute border-2 border-indigo-400 bg-indigo-400/10"
                            style={{ left: `${cropDraft.x * 100}%`, top: `${cropDraft.y * 100}%`, width: `${cropDraft.w * 100}%`, height: `${cropDraft.h * 100}%` }}
                        >
                            <div onMouseDown={startEdgeDrag("left")} className="absolute left-0 top-0 bottom-0 w-1.5 -ml-0.5 cursor-ew-resize bg-indigo-500/70 hover:bg-indigo-500" title="Drag to adjust left edge" />
                            <div onMouseDown={startEdgeDrag("right")} className="absolute right-0 top-0 bottom-0 w-1.5 -mr-0.5 cursor-ew-resize bg-indigo-500/70 hover:bg-indigo-500" title="Drag to adjust right edge" />
                            <div onMouseDown={startEdgeDrag("top")} className="absolute top-0 left-0 right-0 h-1.5 -mt-0.5 cursor-ns-resize bg-indigo-500/70 hover:bg-indigo-500" title="Drag to adjust top edge" />
                            <div onMouseDown={startEdgeDrag("bottom")} className="absolute bottom-0 left-0 right-0 h-1.5 -mb-0.5 cursor-ns-resize bg-indigo-500/70 hover:bg-indigo-500" title="Drag to adjust bottom edge" />
                        </div>
                        <div className="absolute top-1 right-1 flex gap-1 z-10">
                            <button onMouseDown={(e) => e.stopPropagation()} onClick={cancelCrop} className="w-6 h-6 flex items-center justify-center rounded bg-white/90 text-slate-500 hover:text-red-600 hover:bg-white cursor-pointer" title="Cancel crop">
                                <IconX className="w-4 h-4" />
                            </button>
                            <button onMouseDown={(e) => e.stopPropagation()} onClick={commitCrop} className="w-6 h-6 flex items-center justify-center rounded bg-white/90 text-green-600 hover:bg-white cursor-pointer" title="Apply crop">
                                <IconCheck className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}

                {canResize && !isCropping && (
                    <div
                        onMouseDown={startResize}
                        onDoubleClick={onResetSize ? (e) => { e.stopPropagation(); onResetSize(); } : undefined}
                        className={cn("absolute right-0 bottom-0 w-3 h-3 bg-indigo-600 cursor-nwse-resize group-hover:opacity-100 z-20", isSelected ? "opacity-100" : "opacity-0")}
                        title={`Drag to resize · hold Shift to keep proportions${readOnly ? " · only you see this, it isn't saved" : ""}${onResetSize ? " · double-click to reset" : ""}`}
                    />
                )}
            </div>
            {/* Rotate handle: a knob on a stem above the top edge, only on the
                selected item. Outside the box above, which clips a picture to its
                frame. */}
            {isSelected && canRotate && !readOnly && !isCropping && (
                <>
                    <div className="absolute left-1/2 -top-5 w-px h-5 -translate-x-1/2 bg-indigo-500 pointer-events-none z-20" />
                    <div
                        onMouseDown={startRotate}
                        onDoubleClick={(e) => { e.stopPropagation(); if (savedRotation) onUpdate({ rotation: undefined }); }}
                        className="absolute left-1/2 -top-7 w-3 h-3 -translate-x-1/2 rounded-full bg-white border-2 border-indigo-600 cursor-grab active:cursor-grabbing z-20"
                        title="Drag to rotate · hold Shift for 15° steps · double-click to reset"
                    />
                </>
            )}
            </div>

            {rotateDraft !== null && (
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[11px] leading-4 tabular-nums pointer-events-none z-30">
                    {rotateDraft}°
                </div>
            )}

            {/* View mode: back to the size saved on the sheet. */}
            {onResetSize && !resizeDelta && (
                <button
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={onResetSize}
                    className={cn("absolute top-0.5 right-0.5 h-5 px-1 flex items-center gap-0.5 rounded bg-white/90 text-[11px] leading-none whitespace-nowrap text-slate-600 hover:text-indigo-600 hover:bg-white group-hover:opacity-100 focus-visible:opacity-100 pointer-events-auto cursor-pointer z-20", isSelected ? "opacity-100" : "opacity-0")}
                    title="Back to the saved size"
                >
                    <IconArrowBackUp className="w-3.5 h-3.5" /> Reset size
                </button>
            )}

            {!readOnly && !isCropping && (
                <div className="contents pointer-events-auto">
                    {canRotate && (
                        <>
                            <button
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={rotateBy(-90)}
                                className="absolute top-0.5 right-[68px] w-5 h-5 flex items-center justify-center rounded bg-white/90 text-slate-500 hover:text-indigo-600 hover:bg-white opacity-0 group-hover:opacity-100 cursor-pointer z-20"
                                title="Rotate left 90°"
                            >
                                <IconRotate2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={rotateBy(90)}
                                className="absolute top-0.5 right-[46px] w-5 h-5 flex items-center justify-center rounded bg-white/90 text-slate-500 hover:text-indigo-600 hover:bg-white opacity-0 group-hover:opacity-100 cursor-pointer z-20"
                                title="Rotate right 90°"
                            >
                                <IconRotateClockwise2 className="w-3.5 h-3.5" />
                            </button>
                        </>
                    )}
                    {/* A shape's colours are set from the Shape Format tab, not here. */}
                    {item.type !== "shape" && (
                        <button
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={openCrop}
                            className="absolute top-0.5 right-6 w-5 h-5 flex items-center justify-center rounded bg-white/90 text-slate-500 hover:text-indigo-600 hover:bg-white opacity-0 group-hover:opacity-100 cursor-pointer z-20"
                            title="Crop"
                        >
                            <IconCrop className="w-3.5 h-3.5" />
                        </button>
                    )}
                    <button
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={onDelete}
                        className="absolute top-0.5 right-0.5 w-5 h-5 flex items-center justify-center rounded bg-white/90 text-slate-500 hover:text-red-600 hover:bg-white opacity-0 group-hover:opacity-100 cursor-pointer z-20"
                        title="Remove"
                    >
                        <IconX className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}
        </div>
        </div>
        </div>
    );
};

// --- ExcelJS import/export helpers ---
// SheetJS (the previous import path) only round-trips raw values — no colors,
// fonts, alignment, borders, number formats, merges, or column/row sizing.
// ExcelJS exposes all of that per-cell, so import can approximate the source
// file's look instead of dumping it as a bare grid of strings.

// Excel's richer border-style vocabulary collapses onto this app's three
// weights: "double" stays "double", medium-and-bolder styles read as "thick",
// everything else (thin, hair, dotted, dashed variants) reads as "thin".
const mapBorderStyle = (excelStyle) => {
    if (!excelStyle) return null;
    if (excelStyle === "double") return "double";
    if (["medium", "thick", "mediumDashed", "mediumDashDot", "mediumDashDotDot", "slantDashDot"].includes(excelStyle)) return "thick";
    return "thin";
};

// Classifies an Excel number-format code string into this app's presets by
// pattern, not an exhaustive lookup — real files use a huge variety of custom
// format codes, so this only needs to catch the common shapes.
const mapNumberFormat = (numFmt) => {
    if (!numFmt || numFmt === "General") return undefined;
    if (numFmt === "@") return "text";
    if (/E[+-]0/i.test(numFmt)) return "scientific";
    const unquoted = numFmt.replace(/"[^"]*"|\\./g, ""); // drop quoted/escaped literals before looking for date letters
    const hasDate = /[yd]/i.test(unquoted) || /m{3,}/i.test(unquoted);
    const hasTime = /[hs]/i.test(unquoted);
    if (hasDate && hasTime) return "datetime";
    if (hasDate) return "date";
    if (hasTime) return "time";
    if (numFmt.includes("%")) return "percentage";
    if (/[$€£¥]/.test(numFmt)) return "currency";
    if (numFmt.includes(",")) return "comma";
    if (/^[0#.]+$/.test(numFmt.replace(/;.*/, ""))) return "number";
    return undefined;
};

const getDecimalPlaces = (numFmt) => {
    if (!numFmt) return undefined;
    const match = numFmt.match(/\.([0#]+)/);
    return match ? match[1].length : 0;
};

// A style read off pasted HTML (see clipboardInterop.js), with its Excel number
// format code (`numFmt`) turned into this grid's number format, as an import does.
const pastedCellStyle = (style) => {
    if (!style?.numFmt) return style;
    const { numFmt, ...rest } = style;
    const numberFormat = mapNumberFormat(numFmt);
    return numberFormat ? { ...rest, numberFormat, decimalPlaces: getDecimalPlaces(numFmt) } : rest;
};

// Hands control back to the browser for a frame so a progress-bar state
// update set just before this actually paints, instead of getting batched
// away behind a long synchronous run of row-processing work.
const yieldToUI = () => new Promise((resolve) => requestAnimationFrame(resolve));

const excelDateToLocalString = (date) => {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

// Reduces an ExcelJS cell's `.value` (primitive, formula object, rich text,
// hyperlink, error, or Date) to the plain string this app's cell model stores.
const extractExcelCellValue = (cell) => {
    const v = cell.value;
    if (v === null || v === undefined) return "";
    if (v instanceof Date) return excelDateToLocalString(v);
    if (typeof v === "object") {
        if (v.formula !== undefined) return `=${v.formula}`;
        // A formula filled down/across in Excel is saved once on its first
        // cell; the rest only point at it (`sharedFormula`). ExcelJS's
        // `cell.formula` rebuilds each one with its references shifted. If it
        // can't, keep the value Excel last calculated rather than a blank.
        if (v.sharedFormula !== undefined) {
            let formula;
            try { formula = cell.formula; } catch { formula = undefined; }
            if (formula) return `=${formula}`;
            const result = v.result;
            if (result === null || result === undefined) return "";
            if (result instanceof Date) return excelDateToLocalString(result);
            return typeof result === "object" ? String(result.error ?? "") : String(result);
        }
        if (v.richText) return v.richText.map((r) => r.text).join("");
        if (v.text !== undefined) return String(v.text);
        if (v.error) return String(v.error);
        return "";
    }
    return String(v);
};

// Reduces an ExcelJS cell's font/fill/alignment/border/numFmt into this app's
// flat per-cell style fields (see cellStyleFor / CellBorderOverlay above).
const extractExcelCellStyle = (cell) => {
    const style = {};
    const font = cell.font;
    if (font) {
        if (font.bold) style.bold = true;
        if (font.italic) style.italic = true;
        if (font.underline) style.underline = font.underline === "double" ? "double" : true;
        if (font.strike) style.strike = true;
        if (font.size) style.fontSize = Math.round(font.size);
        if (font.name) style.fontFamily = font.name;
        const color = parseExcelColor(font.color);
        if (color) style.color = color;
    }
    const fill = cell.fill;
    if (fill && fill.type === "pattern" && fill.pattern === "solid") {
        const bg = parseExcelColor(fill.fgColor);
        if (bg) style.bg = bg;
    }
    const alignment = cell.alignment;
    if (alignment) {
        if (["left", "center", "right"].includes(alignment.horizontal)) style.align = alignment.horizontal;
        if (["top", "middle", "bottom"].includes(alignment.vertical)) style.valign = alignment.vertical;
        if (alignment.wrapText) style.wrap = true;
        if (alignment.indent) style.indent = Math.min(MAX_INDENT, alignment.indent);
        if (alignment.textRotation === "vertical" || (typeof alignment.textRotation === "number" && alignment.textRotation !== 0)) {
            style.rotation = alignment.textRotation;
        }
    }
    const border = cell.border;
    if (border) {
        const b = {};
        for (const side of ["top", "bottom", "left", "right"]) {
            const mapped = border[side] && mapBorderStyle(border[side].style);
            if (mapped) b[side] = mapped;
        }
        if (Object.keys(b).length > 0) style.border = b;
    }
    const mappedFmt = mapNumberFormat(cell.numFmt);
    if (mappedFmt) {
        style.numberFormat = mappedFmt;
        style.decimalPlaces = getDecimalPlaces(cell.numFmt);
    }
    return style;
};

// Whether an imported style holds anything beyond a font name/size.
const hasOwnFormatting = (style) => {
    for (const key in style) if (key !== "fontFamily" && key !== "fontSize") return true;
    return false;
};

// --- Floating images <-> Excel pictures ---
// Excel anchors a picture to a cell plus an offset in EMUs (English Metric
// Units, 9525 per 96-dpi pixel); this app anchors media to a cell plus a
// pixel offset, so conversion is just unit scaling around the same cell.

const EMU_PER_PX = 9525;
const MEDIA_MAX_BYTES = 8 * 1024 * 1024; // sheets are stored as JSON, so embedded media rides along as base64 — keep it bounded
// Formats a browser can render in an <img>; EMF/WMF/TIFF pictures (common
// for pasted Office clip art) are skipped on import since they'd show broken.
const IMPORTABLE_IMAGE_MIME = { png: "image/png", jpeg: "image/jpeg", jpg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp", svg: "image/svg+xml" };

const newMediaId = () => `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const bytesToDataUrl = (bytes, mime) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([bytes], { type: mime }));
});

// Pixel distance from the sheet's top/left edge to the start of band `index`.
const bandStartPx = (index, sizeFor) => {
    let px = 0;
    for (let i = 0; i < index; i++) px += sizeFor(i);
    return px;
};

// Inverse of bandStartPx: which band a pixel position falls in, and how far
// into it — clamped to the last band so an overhang stays anchored in-sheet.
const pxToBandAnchor = (px, sizeFor, count) => {
    let index = 0, start = 0;
    while (index < count - 1 && start + sizeFor(index) <= px) {
        start += sizeFor(index);
        index++;
    }
    return { index, offsetPx: Math.max(0, px - start) };
};

// Reads a worksheet's floating pictures into this app's media items.
// `colWidthPx`/`rowHeightPx` are the imported sheet's own sizes, used to turn
// a two-cell anchor (tl + br, no explicit size) into a pixel width/height.
const extractWorksheetImages = async (workbook, worksheet, colWidthPx, rowHeightPx) => {
    const media = [];
    let skippedUnsupported = 0, skippedTooLarge = 0, maxRow = 0, maxCol = 0;
    const srcCache = new Map(); // one picture can be placed several times

    for (const image of worksheet.getImages()) {
        const tl = image.range?.tl;
        const medium = workbook.getImage(image.imageId);
        if (!tl || !medium) continue;

        let src = srcCache.get(image.imageId);
        if (src === undefined) {
            src = null;
            const mime = IMPORTABLE_IMAGE_MIME[String(medium.extension || "").toLowerCase()];
            const byteLength = medium.buffer ? medium.buffer.length : Math.floor(((medium.base64 || "").length * 3) / 4);
            if (!mime || (!medium.buffer && !medium.base64)) skippedUnsupported++;
            else if (byteLength > MEDIA_MAX_BYTES) skippedTooLarge++;
            else if (medium.buffer) src = await bytesToDataUrl(medium.buffer, mime);
            else src = medium.base64.startsWith("data:") ? medium.base64 : `data:${mime};base64,${medium.base64}`;
            srcCache.set(image.imageId, src);
        }
        if (!src) continue;

        const offsetX = (tl.nativeColOff || 0) / EMU_PER_PX;
        const offsetY = (tl.nativeRowOff || 0) / EMU_PER_PX;
        let width, height;
        if (image.range.ext?.width && image.range.ext?.height) {
            ({ width, height } = image.range.ext);
        } else if (image.range.br) {
            const br = image.range.br;
            width = bandStartPx(br.nativeCol, colWidthPx) + (br.nativeColOff || 0) / EMU_PER_PX - bandStartPx(tl.nativeCol, colWidthPx) - offsetX;
            height = bandStartPx(br.nativeRow, rowHeightPx) + (br.nativeRowOff || 0) / EMU_PER_PX - bandStartPx(tl.nativeRow, rowHeightPx) - offsetY;
        }

        media.push({
            id: newMediaId(),
            type: "image",
            src,
            row: tl.nativeRow,
            col: tl.nativeCol,
            offsetX: Math.round(offsetX),
            offsetY: Math.round(offsetY),
            width: Math.max(MEDIA_MIN_SIZE, Math.round(width || 280)),
            height: Math.max(MEDIA_MIN_SIZE, Math.round(height || 200)),
        });
        maxRow = Math.max(maxRow, tl.nativeRow + 1);
        maxCol = Math.max(maxCol, tl.nativeCol + 1);
    }
    return { media, skippedUnsupported, skippedTooLarge, maxRow, maxCol };
};

// Puts a copy on the system clipboard from outside a copy event (a ribbon or menu
// button). Best effort: this route needs a secure page and the browser's leave, and
// resolves to whether it worked. Ctrl+C doesn't come through here — see the
// clipboard effect in ExcelClone.
// Puts a copy made in the grid on the system clipboard — through the copy/cut event's
// own `clipboardData` when there is one, otherwise the Clipboard API — and keeps
// note of it in `ownClipRef` so a paste can tell it's still there (see isOwnClip).
// Whether it was written there at once, which is when the event's default must be
// prevented.
const writeOwnClip = (ownClipRef, payload, clipboardData) => {
    const own = { id: payload.id, text: payload.text, written: false };
    ownClipRef.current = own;
    if (clipboardData) {
        try {
            clipboardData.setData("text/plain", payload.text);
            if (payload.html) clipboardData.setData("text/html", payload.html);
            own.written = true;
        } catch {
            // Left unwritten: pasting inside the grid still works.
        }
        return own.written;
    }
    writeSystemClipboard(payload).then((ok) => { if (ok) own.written = true; });
    return false;
};

const writeSystemClipboard = async ({ text, html }) => {
    try {
        if (html && navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
            await navigator.clipboard.write([new ClipboardItem({
                "text/plain": new Blob([text], { type: "text/plain" }),
                "text/html": new Blob([html], { type: "text/html" }),
            })]);
            return true;
        }
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Not allowed here: the copy still works inside the grid.
    }
    return false;
};

const loadImageElement = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    // Remote URLs need CORS approval or the canvas below is tainted and
    // toDataURL throws; data: URLs are same-origin and don't need it.
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image failed to load"));
    img.src = src;
});

const canvasPng = (img, sx, sy, sw, sh) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw));
    canvas.height = Math.max(1, Math.round(sh));
    canvas.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
};

// The bitmap a shape's text is drawn into is this many times the shape's size, so
// the letters stay sharp in the exported file.
const SHAPE_TEXT_EXPORT_SCALE = 2;

// A shape goes into the exported file as a picture, so its text has to be part of
// that picture: drawn here over the shape, in the same box, font and alignment
// the grid shows it in, clipped to that box as it is there.
const drawShapeText = async (picture, item) => {
    try {
        const img = await loadImageElement(picture.base64);
        const scale = SHAPE_TEXT_EXPORT_SCALE;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(picture.width * scale));
        canvas.height = Math.max(1, Math.round(picture.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);

        const [top, right, bottom, left] = shapeTextInset(item);
        const boxX = (picture.width * left) / 100, boxY = (picture.height * top) / 100;
        const boxW = picture.width * (1 - (left + right) / 100), boxH = picture.height * (1 - (top + bottom) / 100);
        ctx.beginPath();
        ctx.rect(boxX, boxY, boxW, boxH);
        ctx.clip();

        const style = shapeTextStyleOf(item);
        const fontSize = style.fontSize || SHAPE_TEXT_FONT_SIZE;
        const lineHeight = fontSize * SHAPE_TEXT_LINE_HEIGHT;
        const pageFont = getComputedStyle(document.body).fontFamily || "sans-serif";
        ctx.font = `${style.italic ? "italic " : ""}${style.bold ? "bold " : ""}${fontSize}px ${style.fontFamily ? `"${style.fontFamily}", ` : ""}${pageFont}`;
        ctx.fillStyle = ctx.strokeStyle = style.color;
        ctx.lineWidth = Math.max(1, fontSize / 14);
        ctx.textBaseline = "middle";
        ctx.textAlign = style.align;
        const anchorX = style.align === "left" ? boxX : style.align === "right" ? boxX + boxW : boxX + boxW / 2;

        const lines = wrapTextLines((text) => ctx.measureText(text).width, item.text, boxW);
        const textHeight = lines.length * lineHeight;
        const firstTop = style.valign === "top" ? boxY : style.valign === "bottom" ? boxY + boxH - textHeight : boxY + (boxH - textHeight) / 2;
        lines.forEach((line, i) => {
            const middle = firstTop + i * lineHeight + lineHeight / 2;
            ctx.fillText(line, anchorX, middle);
            if (!line || !(style.underline || style.strike)) return;
            const lineW = ctx.measureText(line).width;
            const lineX = style.align === "left" ? anchorX : style.align === "right" ? anchorX - lineW : anchorX - lineW / 2;
            const rule = (y) => { ctx.beginPath(); ctx.moveTo(lineX, y); ctx.lineTo(lineX + lineW, y); ctx.stroke(); };
            if (style.strike) rule(middle);
            if (style.underline) rule(middle + fontSize * 0.55);
            if (style.underline === "double") rule(middle + fontSize * 0.55 + ctx.lineWidth * 2);
        });
        return { ...picture, base64: canvas.toDataURL("image/png"), extension: "png" };
    } catch {
        return picture; // the shape still goes out, without its text
    }
};

// Turns an image media item into something ExcelJS can embed, matching how
// the grid draws it: Excel stretches a picture to its box, so a cropped item
// (which the grid stretches to fill the box) is cut down to its crop region
// first, and an uncropped one (drawn object-contain) is shrunk to its
// letterboxed size and shifted by (dx, dy) to where it actually shows.
// ExcelJS only embeds PNG/JPEG/GIF, so anything else is re-encoded as PNG.
// Returns null for items that can't be exported (video, a remote image
// without CORS, a broken src). This is the item as it would look unrotated;
// prepareImageForExport below applies its rotation.
const prepareUprightImage = async (item) => {
    // A shape goes out as a picture of itself at its current size.
    if (item.type === "shape") {
        const width = item.width || SHAPE_DEFAULT_SIZE, height = item.height || SHAPE_DEFAULT_SIZE;
        const picture = await prepareUprightImage({ ...item, type: "image", crop: undefined, width, height, src: shapeDataUrl(item, width, height) });
        return picture && shapeTextInset(item) && item.text?.trim() ? drawShapeText(picture, item) : picture;
    }
    if (item.type !== "image" || !item.src) return null;
    try {
        const img = await loadImageElement(item.src);
        const boxW = item.width || 280;
        const boxH = item.height || 200;
        const naturalW = img.naturalWidth || boxW;
        const naturalH = img.naturalHeight || boxH;
        const crop = item.crop;

        if (crop && (crop.x !== 0 || crop.y !== 0 || crop.w !== 1 || crop.h !== 1)) {
            const base64 = canvasPng(img, crop.x * naturalW, crop.y * naturalH, crop.w * naturalW, crop.h * naturalH);
            return { base64, extension: "png", width: boxW, height: boxH, dx: 0, dy: 0 };
        }

        const scale = Math.min(boxW / naturalW, boxH / naturalH);
        const width = naturalW * scale, height = naturalH * scale;
        const directFormat = /^data:image\/(png|jpe?g|gif);base64,/i.exec(item.src);
        const base64 = directFormat ? item.src : canvasPng(img, 0, 0, naturalW, naturalH);
        const extension = directFormat ? directFormat[1].toLowerCase().replace("jpg", "jpeg") : "png";
        return { base64, extension, width, height, dx: (boxW - width) / 2, dy: (boxH - height) / 2 };
    } catch {
        return null;
    }
};

// The longest side, in pixels, of the bitmap a rotated picture is redrawn into.
const MAX_ROTATED_EXPORT_PX = 4096;

// The exported file has no way (through ExcelJS) to say "this picture is turned
// 30 degrees", so a rotated item goes out already turned: redrawn into the upright
// rectangle that encloses it, transparent at the corners. It keeps the centre it
// has on the sheet, and as much of the original's resolution as fits.
const prepareImageForExport = async (item) => {
    const upright = await prepareUprightImage(item);
    const rotation = item.type === "video" ? 0 : normalizeAngle(item.rotation);
    if (!upright || !rotation) return upright;
    try {
        const img = await loadImageElement(upright.base64);
        const bounds = rotatedBounds(upright.width, upright.height, rotation);
        const sourceScale = Math.max(1, (img.naturalWidth || upright.width) / upright.width);
        const scale = Math.min(sourceScale, MAX_ROTATED_EXPORT_PX / Math.max(bounds.width, bounds.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bounds.width * scale));
        canvas.height = Math.max(1, Math.round(bounds.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(img, (-upright.width * scale) / 2, (-upright.height * scale) / 2, upright.width * scale, upright.height * scale);
        return {
            base64: canvas.toDataURL("image/png"),
            extension: "png",
            width: bounds.width,
            height: bounds.height,
            dx: upright.dx + (upright.width - bounds.width) / 2,
            dy: upright.dy + (upright.height - bounds.height) / 2,
        };
    } catch {
        return null;
    }
};

// One row of the grid. The grid redraws on every scroll step, selection change
// and mouse move, and almost none of those change what most rows show, so a row
// is redrawn only when one of its props has changed: `shared` (what every row
// depends on — the sheet's cells, values, merges, the rendered columns…) or the
// few things that differ row to row. `renderRow` is a ref to ExcelClone's own
// row-drawing function, which is not a prop that changes; it reads the grid's
// current state when called.
const GridRow = React.memo(function GridRow({ rowIdx, renderRow }) {
    return renderRow.current(rowIdx);
});

// `scrollPageFirst`: on a page that scrolls around the grid (a meeting's page),
// scrolling down over the grid moves the page first, until it's at its end, and
// only then the grid; the grid is sized to fill the page's height there.
const ExcelClone = forwardRef(function ExcelClone({ sectionId, meetingId, readOnly = false, onDataChange, scrollPageFirst = false, initialWorkbookBuffer = null, onSaveToPtm = null, isSavingToPtm = false, saveToPtmLabel = "Save To PTM" }, ref) {
    const { data: sectionSheetData, isLoading: isSectionLoading } = useGetDailyMeetingSheetQuery(sectionId, { skip: !sectionId || !!meetingId });
    const { data: meetingSheetData, isLoading: isMeetingLoading, refetch: refetchMeeting } = useGetDailyMorningMeetingDetailQuery(meetingId, { skip: !meetingId });
    const [saveSectionSheet, { isLoading: isSavingSection }] = useSaveDailyMeetingSheetMutation();
    const [saveMeetingSheet, { isLoading: isSavingMeetingFull }] = useSaveDailyMorningMeetingSheetMutation();
    const [saveMeetingSheetPatch, { isLoading: isSavingMeetingPatch }] = useSaveDailyMorningMeetingSheetPatchMutation();
    const isSavingMeeting = isSavingMeetingFull || isSavingMeetingPatch;

    const sheetData = meetingId ? meetingSheetData : sectionSheetData;
    const isLoading = meetingId ? isMeetingLoading : isSectionLoading;
    const isSaving = meetingId ? isSavingMeeting : isSavingSection;

    const [sheets, setSheetsState] = useState({ [DEFAULT_SHEET_NAME]: emptySheet() });
    const [activeSheetName, setActiveSheetName] = useState(DEFAULT_SHEET_NAME);
    const [isDirty, setIsDirty] = useState(false);
    const loadedRef = useRef(false);
    const prevIdsRef = useRef({ sectionId, meetingId });
    // What the server offers for the meeting that is loaded (see the load effect).
    const [sheetFeatures, setSheetFeatures] = useState({ liveSync: false });
    const [reloadNonce, setReloadNonce] = useState(0); // bumped to load the workbook again

    const [activeCell, setActiveCell] = useState("A1");
    // `selection` is the active range (fill handle, paste target, bounds-based
    // commands). `extraRanges` holds the earlier ranges of a Ctrl+click
    // multi-selection. Plain setSelection() drops them, so every existing
    // caller keeps its single-range behavior; only the Ctrl/Shift paths use
    // setSelectionRaw to move the active range while keeping the others.
    const [selection, setSelectionRaw] = useState({ start: "A1", end: "A1" });
    const [extraRanges, setExtraRanges] = useState([]);
    const setSelection = useCallback((value) => {
        setExtraRanges((prev) => (prev.length ? [] : prev));
        setSelectionRaw(value);
    }, []);
    const [selectedMediaId, setSelectedMediaId] = useState(null);
    const [editingShapeId, setEditingShapeId] = useState(null); // the shape whose text is being typed
    const [editingCell, setEditingCell] = useState(null);
    const [editValue, setEditValue] = useState("");
    const [hoveredCell, setHoveredCell] = useState(null);
    const [gridlinesVisible, setGridlinesVisible] = useState(true);
    const [isFormulaBarExpanded, setIsFormulaBarExpanded] = useState(false);
    const [isToolbarExpanded, setIsToolbarExpanded] = useState(true);
    const [isFullScreen, setIsFullScreen] = useState(false);
    const [fitToScreen, setFitToScreen] = useState(true); // full screen fits the data to the screen (see below)
    const [coordInputValue, setCoordInputValue] = useState("A1");

    const [fillPreview, setFillPreview] = useState(null); // { axis: 'vertical'|'horizontal', extraCount }
    const [renamingSheet, setRenamingSheet] = useState(null);
    const [draggedSheet, setDraggedSheet] = useState(null); // the tab being dragged to a new place
    const [sheetDropTarget, setSheetDropTarget] = useState(null); // { name, position: "before" | "after" } — where it would land
    const [renameValue, setRenameValue] = useState("");

    const [showFindReplace, setShowFindReplace] = useState(false);
    const [findText, setFindText] = useState("");
    const [replaceText, setReplaceText] = useState("");
    const [matchIndex, setMatchIndex] = useState(0);

    // What was last copied or cut in the grid: `kind` "cells" ({ cellsByRelPos,
    // height, width, type, sourceBounds, media, ... }: see copySelection) or "media"
    // (one picture, shape or video: { type, sourceSheetName, sourceId, item }).
    const [clipboard, setClipboard] = useState(null);
    // The same copy as it went to the system clipboard — { id, text, written } — so a
    // paste can tell whether it is still what's there (see isOwnClip).
    const ownClipRef = useRef(null);
    const pendingClipEvent = useRef(null); // "copy" | "cut": Ctrl+C/X pressed, the browser's event not yet seen
    const [formatPainterStyle, setFormatPainterStyle] = useState(null);
    const [borderWeight, setBorderWeight] = useState("thin");
    // Conditional formatting dialogs.
    const [cfQuickKind, setCfQuickKind] = useState(null); // "gt" | "top" | … (see QuickRuleDialog)
    const [cfNewRule, setCfNewRule] = useState(null); // the rule the New Formatting Rule dialog starts from
    const [cfManagerOpen, setCfManagerOpen] = useState(false);

    const [selectedTableStyleKey, setSelectedTableStyleKey] = useState(TABLE_STYLE_PRESETS[0].key);
    const [tableFiltersEnabled, setTableFiltersEnabled] = useState(true);
    const [filterPopover, setFilterPopover] = useState(null); // { tableId, colIdx, anchorRect } — the open AutoFilter dropdown

    const [resizePreview, setResizePreview] = useState(null); // { type: 'col'|'row', index, size }

    const [createPivotDialogOpen, setCreatePivotDialogOpen] = useState(false);
    const [pivotPanelOpen, setPivotPanelOpen] = useState(true);

    // Keyboard-driven dialogs & view toggles.
    const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
    const [goToOpen, setGoToOpen] = useState(false);
    const [pasteSpecialOpen, setPasteSpecialOpen] = useState(false);
    const [formatCellsOpen, setFormatCellsOpen] = useState(false);
    const [formatCellsTab, setFormatCellsTab] = useState(null);
    const [ribbonTab, setRibbonTab] = useState("home"); // "home" | "insert" | "view"
    // The Shape Format tab is there only while a shape is selected; this is whether
    // it is the tab in front. Home or Insert, whichever was, comes back when it goes.
    const [shapeTabOpen, setShapeTabOpen] = useState(false);
    const [lastShapeFill, setLastShapeFill] = useState(SHAPE_DEFAULT_FILL);
    const [lastShapeOutline, setLastShapeOutline] = useState(SHAPE_STROKE);
    // Last colours picked, applied by the split buttons' faces (Excel starts with yellow fill / red font).
    const [lastFillColor, setLastFillColor] = useState("#FFFF00");
    const [lastFontColor, setLastFontColor] = useState("#FF0000");
    const [insertDeleteMode, setInsertDeleteMode] = useState(null); // "insert" | "delete" | null
    const [unhideSheetOpen, setUnhideSheetOpen] = useState(false);
    const [showFormulas, setShowFormulas] = useState(false); // Ctrl+`
    const [recalcSeed, setRecalcSeed] = useState(0); // F9 bumps this to re-roll RAND and refresh NOW/TODAY
    const [findOptions, setFindOptions] = useState({ matchCase: false, entireCell: false, allSheets: false });
    const findInputRef = useRef(null);
    const replaceInputRef = useRef(null);
    // Alt-key "key tip" sequences (Alt+H, W …): the letters typed so far and
    // when the sequence started, so a stale half-typed sequence expires.
    const keyTipRef = useRef(null); // { keys: string, at: number } | null

    // Grid zoom, applied via CSS `zoom` directly on gridContainerRef (the
    // scroll container itself, not a child wrapper). Because the scaled
    // element and the scrollable element are one and the same, its own
    // scrollTop/scrollLeft/clientHeight/clientWidth stay in the same authored,
    // unzoomed coordinate space as rowOffsets/colOffsets/cell sizes — no
    // conversion needed there. The only places that still need to know about
    // `zoom` explicitly are ones converting real screen pixels (mouse-drag
    // deltas for resize/media gestures) into that authored space.
    // Each sheet keeps its own zoom, saved with the workbook as `sheet.zoom`
    // (left out at 100%), and is shown at it whenever it is opened, in view
    // mode too. Set through setZoom further down, which also records it on the
    // sheet. Read from the sheet only on opening it, so a co-editor zooming
    // their own view doesn't move yours.
    const [zoom, setZoomState] = useState(1.0); // 1.0 = 100%

    // Row virtualization: only rows within [scrollTop, scrollTop+viewportHeight]
    // (plus a buffer) are rendered, so a 5000+-row sheet doesn't put 5000+ <tr>s
    // in the DOM. Tracked as state (not read straight off the DOM at render time)
    // so scrolling/resizing the container actually triggers a re-render. Both
    // scroll offsets are held snapped (snapScroll), not to the pixel.
    const [scrollTop, setScrollTop] = useState(0);
    const [viewportHeight, setViewportHeight] = useState(0);
    const [scrollLeft, setScrollLeft] = useState(0);
    const [viewportWidth, setViewportWidth] = useState(0);
    const isScrollingRef = useRef(false); // true while the grid is being scrolled, and for a moment after
    const [scrollIdleTick, setScrollIdleTick] = useState(0); // bumped each time scrolling stops
    // How far scrolling has taken the grid past the saved sheet (see rowCount below),
    // for the sheet named: another sheet starts again from its own saved size.
    const [viewSize, setViewSize] = useState({ sheet: null, rows: 0, cols: 0 });
    const lastScrolledCellRef = useRef(null); // last activeCell we auto-scrolled into view, so a resize-triggered rowOffsets/colOffsets change doesn't re-trigger a scroll jump

    // Import/export progress dialog. { title, label, current, total, unit?, onCancel? } | null —
    // total === 0 means an indeterminate phase (spinner only), since ExcelJS
    // doesn't expose progress callbacks for its own parse/write step. `unit` names
    // what current/total count ("rows" by default); `onCancel` adds a Cancel button.
    const [ioProgress, setIoProgress] = useState(null);

    const [imagePopoverOpen, setImagePopoverOpen] = useState(false);
    const [videoPopoverOpen, setVideoPopoverOpen] = useState(false);
    const [shapesPopoverOpen, setShapesPopoverOpen] = useState(false);
    const [imageUrlDraft, setImageUrlDraft] = useState("");
    const [videoUrlDraft, setVideoUrlDraft] = useState("");
    const mediaImageInputRef = useRef(null);
    const mediaVideoInputRef = useRef(null);

    const isSelecting = useRef(false);
    const isSelectingRowHeader = useRef(false);
    const isSelectingColHeader = useRef(false);
    const headerSelectAnchor = useRef(null);
    const isFilling = useRef(false);
    const fileInputRef = useRef(null);
    const fillSourceRange = useRef(null);
    const resizeRef = useRef(null); // { type, index, startPos, startSize, currentSize }
    const gridContainerRef = useRef(null);
    const rootRef = useRef(null);

    // Formula "point mode" — clicking/dragging cells while typing a formula
    // inserts their reference instead of committing the edit and navigating away.
    const cellEditInputRef = useRef(null);
    const formulaBarInputRef = useRef(null);
    const cellEditOverlayRef = useRef(null); // the colored FormulaTextOverlay behind each input
    const formulaBarOverlayRef = useRef(null);
    const activeEditInputRef = useRef(null); // whichever of the two above last had focus
    const cursorPosRef = useRef({ start: 0, end: 0 });
    // Part of a cell's text can have a style of its own (richText.js). While a cell
    // is edited, `editRichRef` is its runs for the text as typed so far:
    // { text, runs } | null. `richRangeRef` is the text that was selected in the
    // editor when a ribbon control took the focus from it — the characters the next
    // font change is meant for, instead of the whole cell:
    // { sheet, cellId, start, end, text } | null.
    const editRichRef = useRef(null);
    const richRangeRef = useRef(null);
    const isPointingFormula = useRef(false);
    const pointModeAnchor = useRef(null); // cellId the point-mode drag started from
    const formulaInsertRange = useRef(null); // { start, end } in editValue currently occupied by the last-inserted reference
    const editSessionRef = useRef(null); // cell id of the edit in progress; cleared the moment it's committed or cancelled
    const editOriginRef = useRef("cell"); // where the current edit started: "cell" or the formula "bar"

    const historyPast = useRef([]);
    const historyFuture = useRef([]);
    const [, setHistoryTick] = useState(0);
    const bumpHistory = useCallback(() => setHistoryTick((t) => t + 1), []);

    // Latest values for the debounced chart save below, which fires from a
    // timer (or on unmount) and so can't rely on a render's closure.
    // The one way `sheets` is ever changed, so sheetsRef always holds the latest
    // workbook synchronously. Updates are computed from it on the spot instead
    // of in a state-updater callback: that lets each update return its own undo
    // record, and lets two updates in the same tick build on one another.
    const sheetsRef = useRef(sheets);
    const setSheets = useCallback((next) => {
        sheetsRef.current = next;
        setSheetsState(next);
    }, []);
    const saveFnsRef = useRef({ saveSectionSheet, saveMeetingSheet, saveMeetingSheetPatch });
    saveFnsRef.current = { saveSectionSheet, saveMeetingSheet, saveMeetingSheetPatch };
    const chartSaveRef = useRef(null); // { timer, meetingId, sectionId, activeSheet } | null
    const broadcastNowRef = useRef(false); // next onDataChange skips the debounce (chart edits)

    // Saves the workbook for a queued chart change right away. The target ids
    // are the ones captured when the change was queued, so a flush triggered
    // by switching meetings still writes to the meeting the chart belongs to.
    // A meeting's sheet carries a server-side `version` that every save bumps;
    // sending the one this grid loaded lets the server reject a save that would
    // overwrite another tab's/user's newer copy (409). Saves run one at a time
    // so a queued chart save and a manual Save can't race each other and trip
    // that check against their own previous write.
    //
    // When the server offers it, a meeting save sends a patch — just the cells and
    // sheet settings that differ from the workbook the server holds — instead of
    // the whole workbook. That workbook is tracked per meeting next to its version:
    // set when the sheet loads, moved forward by each successful save. Anything a
    // patch can't express (sheets added/removed/renamed, a bulk rewrite) and any
    // patch the server won't take is saved in full, exactly as before.
    const meetingVersionsRef = useRef({}); // meetingId -> last version seen from the server
    // With live co-editing on (see useSheetLiveSync.js), other people's saves arrive
    // while this grid is open and move that tracked workbook and version forward too.
    // They go through the same queue as the saves here, so the two never interleave.
    // And a save that finds someone else got in first is no longer simply refused: what
    // they saved is fetched and taken in, the workbook being saved is carried over it
    // (keeping this user's changes), and the save is sent again.
    const savedWorkbooksRef = useRef({}); // meetingId -> { sheets, patchSave, liveSync }: the workbook at that version
    const saveQueueRef = useRef(Promise.resolve());
    const clientIdRef = useRef(null); // names this grid in its saves; see useSheetLiveSync.js
    if (!clientIdRef.current) clientIdRef.current = newClientId();
    const catchUpRef = useRef(null); // set below, once the live-sync hook has run
    const enqueueSaveTask = useCallback((task) => {
        const result = saveQueueRef.current.then(task, task);
        saveQueueRef.current = result.catch(() => {});
        return result;
    }, []);
    const saveWorkbook = useCallback(({ meetingId: targetMeetingId, sectionId: targetSectionId, sheets, activeSheet }) => {
        const run = async () => {
            let snapshot = sheets;
            if (!targetMeetingId) {
                const tooLarge = tooLargeToSave(snapshot);
                if (tooLarge) throw tooLarge;
                return saveFnsRef.current.saveSectionSheet({ sectionId: targetSectionId, sheets: snapshot, activeSheet }).unwrap();
            }
            const clientId = clientIdRef.current;

            let res = null;
            for (let attempt = 0; ; attempt++) {
                const version = meetingVersionsRef.current[targetMeetingId];
                const saved = savedWorkbooksRef.current[targetMeetingId];
                try {
                    res = null;
                    if (saved?.patchSave && version != null) {
                        let patch = diffWorkbook(saved.sheets, snapshot, { activeSheet });
                        // e.g. an embedded image: that's a full save's worth of bytes anyway.
                        if (patch && JSON.stringify(patch).length > MAX_PATCH_CHARS) patch = null;
                        if (patch) {
                            try {
                                res = await saveFnsRef.current.saveMeetingSheetPatch({
                                    meetingId: targetMeetingId, patch, version, sheets: snapshot, activeSheet, clientId
                                }).unwrap();
                            } catch (err) {
                                // Rejected as a patch (not as a save): send the whole workbook.
                                // A version conflict or a network failure is a real failure.
                                if (![400, 404, 413].includes(err?.status)) throw err;
                            }
                        }
                    }
                    if (!res) {
                        const tooLarge = tooLargeToSave(snapshot);
                        if (tooLarge) throw tooLarge;
                        res = await saveFnsRef.current.saveMeetingSheet({
                            meetingId: targetMeetingId, sheets: snapshot, activeSheet, version, clientId
                        }).unwrap();
                    }
                    break;
                } catch (err) {
                    // 409: someone else saved first. Take in what they saved and try
                    // again on top of it — unless that isn't possible (live co-editing
                    // is off, or they replaced the whole workbook), which is a failure
                    // the user has to resolve by reloading, as it always was.
                    if (err?.status !== 409 || !saved?.liveSync || !catchUpRef.current || attempt >= MAX_SAVE_RETRIES) throw err;
                    let missed = null;
                    try {
                        missed = await catchUpRef.current(targetMeetingId);
                    } catch {
                        throw err;
                    }
                    if (!missed) throw err;
                    snapshot = rebaseSnapshot(snapshot, saved.sheets, missed);
                }
            }
            if (res?.data?.version != null) meetingVersionsRef.current[targetMeetingId] = res.data.version;
            const tracked = savedWorkbooksRef.current[targetMeetingId];
            if (tracked) savedWorkbooksRef.current[targetMeetingId] = { ...tracked, sheets: snapshot };
            return res;
        };
        return enqueueSaveTask(run);
    }, [enqueueSaveTask]);
    // Whether everything in `snapshot` (a workbook that was just saved) is all there is
    // to save: nothing was edited meanwhile. With live co-editing the workbook on
    // screen can have moved on without any new edit — by taking in other people's
    // saves — so for a meeting this compares against what the server now holds.
    const nothingLeftToSave = useCallback((snapshot, targetMeetingId) => (
        sheetsRef.current === snapshot
        || (!!targetMeetingId && isWorkbookSaved(savedWorkbooksRef.current[targetMeetingId]?.sheets, sheetsRef.current))
    ), []);
    const saveErrorMessage = (err, fallback) => ((err?.status === 409 || err?.tooLarge) && err.message ? err.message : fallback);

    const flushChartSave = useCallback(async () => {
        const pending = chartSaveRef.current;
        if (!pending) return;
        clearTimeout(pending.timer);
        chartSaveRef.current = null;
        const snapshot = sheetsRef.current;
        try {
            await saveWorkbook({ meetingId: pending.meetingId, sectionId: pending.sectionId, sheets: snapshot, activeSheet: pending.activeSheet });
            // Edits made while the request was in flight are still unsaved.
            if (nothingLeftToSave(snapshot, pending.meetingId)) setIsDirty(false);
        } catch (err) {
            toast.error(saveErrorMessage(err, "Failed to save chart settings."));
        }
    }, [saveWorkbook, nothingLeftToSave]);

    // Don't drop a queued chart save when the grid unmounts mid-debounce.
    useEffect(() => () => { flushChartSave(); }, [flushChartSave]);

    useEffect(() => {
        if (sheetData?.data && !loadedRef.current) {
            const loadedSheets = sheetData.data.sheets && Object.keys(sheetData.data.sheets).length > 0
                ? sheetData.data.sheets
                : { [DEFAULT_SHEET_NAME]: emptySheet() };
            // Older saved sheets predate the `media` field — backfill it so
            // `.map`/`.push` on sheet.media never has to null-check callers.
            const sanitizedSheets = Object.fromEntries(
                Object.entries(loadedSheets).map(([name, sheet]) => [name, { ...sheet, media: sheet.media || [] }])
            );
            setSheets(sanitizedSheets);
            const openSheetName = sheetData.data.activeSheet && sanitizedSheets[sheetData.data.activeSheet] ? sheetData.data.activeSheet : Object.keys(sanitizedSheets)[0];
            setActiveSheetName(openSheetName);
            // Set here too: the sheet opened may have the same name as the one shown before.
            setZoomState(sanitizedSheets[openSheetName]?.zoom || 1);
            // Taken only at load: a later background refetch must not move the
            // version forward while the grid still holds the older sheets.
            if (meetingId && sheetData.data.version != null) meetingVersionsRef.current[meetingId] = sheetData.data.version;
            // Likewise the workbook patches are diffed against: what the server holds at that version.
            const capabilities = (meetingId && sheetData.data.capabilities) || {};
            const patchSave = !!capabilities.patchSave;
            // Builds on patch saves: without them every save is the whole workbook.
            const liveSync = patchSave && !!capabilities.liveSync;
            if (meetingId) savedWorkbooksRef.current[meetingId] = { sheets: sanitizedSheets, patchSave, liveSync };
            setSheetFeatures({ liveSync });
            loadedRef.current = true;
            historyPast.current = [];
            historyFuture.current = [];
            bumpHistory();
        }
    }, [sheetData, bumpHistory, meetingId, setSheets, reloadNonce]);

    // Reset load-guard and local state only when switching to a DIFFERENT
    // section's sheet/meeting on an already-mounted instance. Without the
    // prevIdsRef guard this fired unconditionally on mount too — and since
    // RTK Query can already have this meeting's data cached (no network
    // round trip), the load effect above and this one could both fire in the
    // same commit, with this one running second and wiping out what was just
    // loaded, so a saved sheet appeared blank the next time it was opened.
    useEffect(() => {
        const prev = prevIdsRef.current;
        if (prev.sectionId !== sectionId || prev.meetingId !== meetingId) {
            flushChartSave();
            loadedRef.current = false;
            setSheetFeatures({ liveSync: false });
            setIsDirty(false);
            setActiveCell("A1");
            setSelection({ start: "A1", end: "A1" });
            setEditingCell(null);
            setClipboard(null);
            setViewMediaSizes({});
            setFormatPainterStyle(null);
            setSheets({ [DEFAULT_SHEET_NAME]: emptySheet() });
            setActiveSheetName(DEFAULT_SHEET_NAME);
            setZoomState(1);
            historyPast.current = [];
            historyFuture.current = [];
            bumpHistory();
            prevIdsRef.current = { sectionId, meetingId };
        }
    }, [sectionId, meetingId, bumpHistory, flushChartSave, setSheets]);

    // --- Live co-editing ---

    // Someone replaced the whole workbook (or too much was missed to catch up on): it
    // has to be loaded again. Done at once when nothing here is unsaved; otherwise the
    // user decides, since reloading drops their unsaved edits.
    const handleReloadNeeded = useCallback(({ userName } = {}) => {
        const targetMeetingId = meetingId;
        if (!targetMeetingId) return;
        const reload = async () => {
            try {
                await refetchMeeting();
            } catch {
                return;
            }
            if (prevIdsRef.current.meetingId !== targetMeetingId) return; // moved on meanwhile
            loadedRef.current = false;
            setIsDirty(false);
            setReloadNonce((n) => n + 1);
        };
        if (isWorkbookSaved(savedWorkbooksRef.current[targetMeetingId]?.sheets, sheetsRef.current)) {
            reload();
            return;
        }
        toast.warning(`${userName || "Someone"} saved changes that replaced this whole spreadsheet.`, {
            id: `sheet-reload-${targetMeetingId}`,
            description: "Reload to get them. Your unsaved edits here will be lost.",
            duration: Infinity,
            action: { label: "Reload", onClick: reload },
        });
    }, [meetingId, refetchMeeting]);

    const livePosition = useMemo(
        () => ({ sheet: activeSheetName, cell: activeCell, start: selection.start, end: selection.end }),
        [activeSheetName, activeCell, selection]
    );
    const { peers: livePeers, catchUpNow } = useSheetLiveSync({
        enabled: !!meetingId && sheetFeatures.liveSync,
        meetingId,
        clientId: clientIdRef.current,
        meetingVersionsRef, savedWorkbooksRef, sheetsRef, setSheets,
        enqueue: enqueueSaveTask,
        onReloadNeeded: handleReloadNeeded,
        position: livePosition,
    });
    catchUpRef.current = catchUpNow;

    // What people wrote on this meeting's cells. Where each comment sits is part of
    // the workbook (a sheet's `commentAnchors`); see useSheetComments.js.
    const authUser = useSelector((state) => state.auth?.user);
    const comments = useSheetComments({ meetingId });
    const commentThreads = comments.threads;

    // Undo/redo restore `sheets` but not `activeSheetName`, so undoing an
    // import, rename, or new sheet can leave the active name pointing at a
    // sheet that no longer exists — fall back to the first tab instead of
    // rendering a blank, unsaveable placeholder grid.
    useEffect(() => {
        if (!sheets[activeSheetName]) {
            const firstSheetName = Object.keys(sheets)[0];
            if (firstSheetName) setActiveSheetName(firstSheetName);
        }
    }, [sheets, activeSheetName]);

    const activeSheet = sheets[activeSheetName] || emptySheet();
    const cells = activeSheet.cells;
    // The sheet's saved size, and the grid as drawn (rowCount/columnCount, what
    // the rest of this component works in): the saved size, as far as scrolling
    // has taken it (viewSize), and some way past the cursor, the selection and a
    // fill being dragged, so moving any of them on never meets an edge. That last
    // part is worked out here rather than in an effect, so a jump (Ctrl+Down, Go To)
    // lands on a row that is already drawn. A whole-row/column selection runs to the
    // GRID_MAX_* end and is cut to the drawn grid (selectionBounds), so its far end
    // doesn't count.
    const savedRowCount = activeSheet.rowCount;
    const savedColumnCount = activeSheet.columnCount;
    const anchorReach = useMemo(() => {
        let rows = 0, cols = 0;
        const take = (id) => {
            const ref = id && parseCellRef(id);
            if (!ref) return;
            if (ref.row < GRID_MAX_ROWS - 1) rows = Math.max(rows, ref.row + 1);
            if (ref.col < GRID_MAX_COLS - 1) cols = Math.max(cols, ref.col + 1);
        };
        take(activeCell);
        take(editingCell);
        for (const range of [selection, ...extraRanges]) { take(range.start); take(range.end); }
        const src = fillSourceRange.current;
        if (src && fillPreview?.axis === "vertical") rows = Math.max(rows, src.maxRow + fillPreview.extraCount + 1);
        if (src && fillPreview?.axis === "horizontal") cols = Math.max(cols, src.maxCol + fillPreview.extraCount + 1);
        return { rows, cols };
    }, [activeCell, editingCell, selection, extraRanges, fillPreview]);
    const scrolledSize = viewSize.sheet === activeSheetName ? viewSize : { rows: 0, cols: 0 };
    const rowCount = Math.max(scrolledSize.rows, viewExtent({ current: 0, saved: savedRowCount, reach: anchorReach.rows, chunk: VIEW_ROW_CHUNK, max: GRID_MAX_ROWS, idle: true }));
    const columnCount = Math.max(scrolledSize.cols, viewExtent({ current: 0, saved: savedColumnCount, reach: anchorReach.cols, chunk: VIEW_COL_CHUNK, max: GRID_MAX_COLS, idle: true }));
    // A whole-row or whole-column selection runs to the end of the grid (GRID_MAX_*);
    // it is cut here to the rows and columns drawn, so it keeps covering them all as
    // the grid grows, and what acts on the selection only goes as far as they do.
    const drawnBounds = useCallback((range) => {
        const b = rangeBounds(range);
        return b && { ...b, maxRow: Math.min(b.maxRow, rowCount - 1), maxCol: Math.min(b.maxCol, columnCount - 1) };
    }, [rowCount, columnCount]);
    const drawnRange = useCallback((range) => {
        const b = drawnBounds(range);
        return b ? { start: getCellId(b.minRow, b.minCol), end: getCellId(b.maxRow, b.maxCol) } : range;
    }, [drawnBounds]);
    const storedConditionalRules = activeSheet.conditionalRules;
    const conditionalRules = useMemo(() => normalizeRules(storedConditionalRules), [storedConditionalRules]);
    const merges = activeSheet.merges || EMPTY_LIST;
    const columnWidths = activeSheet.columnWidths || EMPTY_MAP;
    const rowHeights = activeSheet.rowHeights || EMPTY_MAP;
    // Freeze Panes (View tab): the first `rows` rows and `cols` columns stay put
    // while the rest of the sheet scrolls. Stored on the sheet as { rows, cols }.
    const freezeRows = Math.max(0, Math.min(activeSheet.freeze?.rows || 0, activeSheet.rowCount || 0));
    const freezeCols = Math.max(0, Math.min(activeSheet.freeze?.cols || 0, activeSheet.columnCount || 0));
    const tables = activeSheet.tables || EMPTY_LIST;
    const media = activeSheet.media || EMPTY_LIST;
    // View mode: sizes this viewer has given pictures to see them better, by sheet
    // name and item id. Only for drawing them: everything else (saving, copying,
    // exporting) reads `media`, so these never leave the screen.
    const [viewMediaSizes, setViewMediaSizes] = useState({});
    const viewSizes = readOnly ? viewMediaSizes[activeSheetName] : undefined;
    const shownMedia = useMemo(() => withViewSizes(media, viewSizes), [media, viewSizes]);
    useEffect(() => { if (!readOnly) setViewMediaSizes({}); }, [readOnly]);
    const hiddenRows = activeSheet.hiddenRows || EMPTY_LIST; // manually hidden (Ctrl+9), unlike filter-hidden rows
    const hiddenCols = activeSheet.hiddenCols || EMPTY_LIST;
    const pivotConfig = activeSheet.pivotConfig || null;
    const commentAnchors = activeSheet.commentAnchors || EMPTY_ANCHORS; // { cellId: thread id }
    // Pivot sheets are fully computed from their source — direct cell edits,
    // ribbon formatting, merges, sorting, and structural row/col changes are
    // all disabled on them, matching Excel's own pivot table protection.
    const isSheetReadOnly = readOnly || !!pivotConfig;

    const columns = useMemo(() => Array.from({ length: columnCount }, (_, i) => indexToCol(i)), [columnCount]);
    const rows = useMemo(() => Array.from({ length: rowCount }, (_, i) => i), [rowCount]);
    // One evaluation feeds both the formatted grid text and the raw values
    // (status-bar totals, Paste Values). `recalcSeed` changes only on F9.
    const evaluation = useMemo(() => evaluateSheet(cells, { seed: recalcSeed }), [cells, recalcSeed]);
    const displayGrid = evaluation.display;
    const rawGrid = evaluation.raw;
    const hiddenColSet = useMemo(() => new Set(hiddenCols), [hiddenCols]);
    const manualHiddenRowSet = useMemo(() => new Set(hiddenRows), [hiddenRows]);

    // Broadcasts the live sheet + evaluated values to the parent (e.g. ExcelGraph),
    // so a chart above the grid can re-render as the user types.
    // `selection` rides along too, so the chart's "Use Selection" action can read
    // whatever range the user currently has drag-selected in the grid.
    // Debounced: a drag-select or held arrow key changes the selection many
    // times a second, and each broadcast re-renders the parent and its charts.
    // Chart edits skip the debounce — ExcelGraph builds its next chart list
    // from this snapshot, so it must not lag behind the change it just made.
    useEffect(() => {
        if (!onDataChange) return;
        // `selection` stays the active range for existing consumers; `ranges`
        // lists every range of a Ctrl+click multi-selection (active one last).
        // The saved size, as that is as far as the sheet holds anything; ranges as
        // drawn (a whole column runs to the last drawn row, not GRID_MAX_ROWS).
        const shownSelection = drawnRange(selection);
        const snapshot = {
            sheets, activeSheetName, displayGrid, rowCount: savedRowCount, columnCount: savedColumnCount,
            selection: shownSelection, ranges: [...extraRanges.map(drawnRange), shownSelection], activeCell,
        };
        if (broadcastNowRef.current) {
            broadcastNowRef.current = false;
            onDataChange(snapshot);
            return;
        }
        const timer = setTimeout(() => onDataChange(snapshot), DATA_BROADCAST_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [sheets, activeSheetName, displayGrid, savedRowCount, savedColumnCount, selection, extraRanges, drawnRange, activeCell, onDataChange]);

    // The selection is kept as rectangles only — never expanded into a list of
    // cell ids, which for a whole column or Ctrl+A on a large sheet would be
    // hundreds of thousands of strings rebuilt on every drag tick.
    // A range that covers part of a merged cell covers all of it, as in Excel: so
    // that clicking a merged cell selects (and copies, fills, formats) the whole of it.
    // Except a whole-row or whole-column selection (a header click): growing that
    // to a merge it crosses reaches further merges in the new rows/columns, and so
    // on, until the selection swallowed the whole sheet. It stays the rows or
    // columns that were picked.
    const growSelectionToMerges = useCallback((b) => {
        if (!b) return b;
        const fullColumns = b.minRow === 0 && b.maxRow >= rowCount - 1;
        const fullRows = b.minCol === 0 && b.maxCol >= columnCount - 1;
        return fullColumns || fullRows ? b : growBoundsToMerges(b, merges);
    }, [merges, rowCount, columnCount]);
    const selectionBounds = useMemo(() => growSelectionToMerges(drawnBounds(selection)), [selection, growSelectionToMerges, drawnBounds]);
    const extraBounds = useMemo(() => extraRanges.map(drawnBounds).filter(Boolean).map(growSelectionToMerges), [extraRanges, growSelectionToMerges, drawnBounds]);
    const allSelectionBounds = useMemo(() => (selectionBounds ? [...extraBounds, selectionBounds] : extraBounds), [extraBounds, selectionBounds]);
    const hasMultipleRanges = extraRanges.length > 0;
    const isCellSelected = (row, col) => {
        for (const b of allSelectionBounds) {
            if (row >= b.minRow && row <= b.maxRow && col >= b.minCol && col <= b.maxCol) return true;
        }
        return false;
    };

    // Maps every cell id covered by a merge (anchor included) to that merge,
    // so rendering can skip non-anchor cells and navigation can redirect off
    // of them (there's no <td> there any more to land on).
    const mergeMap = useMemo(() => {
        const map = {};
        for (const m of merges) {
            for (const id of expandRange(m.start, m.end)) map[id] = m;
        }
        return map;
    }, [merges]);

    const resolveToAnchor = useCallback((cellId) => {
        const merge = mergeMap[cellId];
        return merge ? merge.start : cellId;
    }, [mergeMap]);

    // Field list for the PivotTable panel — recomputed whenever the source
    // sheet's data or the pivot's own source range changes.
    const pivotSourceFields = useMemo(() => {
        if (!pivotConfig) return [];
        return getPivotSourceFields(sheets, pivotConfig.sourceSheet, pivotConfig.sourceRange, buildRawValueGrid);
    }, [pivotConfig, sheets]);

    // Re-show the fields panel whenever the user navigates onto a (different)
    // pivot sheet, even if they'd previously closed it on another one.
    useEffect(() => { if (pivotConfig) setPivotPanelOpen(true); }, [activeSheetName]); // eslint-disable-line react-hooks/exhaustive-deps

    // A media selection is scoped to the sheet it was made on — deselect when
    // switching away so a stray Delete press can't reach into another sheet.
    useEffect(() => { setSelectedMediaId(null); setEditingShapeId(null); }, [activeSheetName]);

    // Excel-style AutoFilter: a row is hidden if it sits in some table's data
    // range and fails at least one of that table's active column filters. Row
    // numbers aren't renumbered — the row is simply skipped when rendering,
    // same as Excel's filtered view.
    const filteredRows = useMemo(() => {
        const hidden = new Set(hiddenRows);
        let total = 0, shown = 0; // data rows of the tables being filtered, and how many of them pass
        for (const table of tables) {
            const filters = compileTableFilters(table);
            if (!filters) continue;
            const s = parseCellRef(table.range.start), e = parseCellRef(table.range.end);
            if (!s || !e) continue;
            const minRow = Math.min(s.row, e.row), maxRow = Math.max(s.row, e.row);
            for (let r = minRow + 1; r <= maxRow; r++) {
                const isVisible = filters.every(({ col, test }) => {
                    const id = getCellId(r, col);
                    return test(String(displayGrid[id] ?? ""), rawGrid[id]);
                });
                total++;
                if (isVisible) shown++; else hidden.add(r);
            }
        }
        return { hidden, total, shown };
    }, [tables, displayGrid, rawGrid, hiddenRows]);
    const hiddenRowSet = filteredRows.hidden;

    // The header cells of filter-enabled tables, each mapped to its table — the
    // cells that get an AutoFilter dropdown. Looked up once per rendered cell.
    const filterHeaderTables = useMemo(() => {
        const map = {};
        for (const t of tables) {
            if (!t.filtersEnabled) continue;
            const ts = parseCellRef(t.range.start), te = parseCellRef(t.range.end);
            if (!ts || !te) continue;
            const minRow = Math.min(ts.row, te.row);
            const minCol = Math.min(ts.col, te.col), maxCol = Math.max(ts.col, te.col);
            for (let c = minCol; c <= maxCol; c++) map[getCellId(minRow, c)] ??= t;
        }
        return map;
    }, [tables]);

    const isEditingFormula = !!editingCell && editValue.trim().startsWith("=");

    // The single-line editors scroll sideways once a formula outgrows them; the
    // overlay behind each has to scroll with it. onScroll covers caret moves, and
    // this effect covers the overlay mounting (or its text changing) while the
    // input is already scrolled, which fires no scroll event.
    const syncFormulaOverlayScroll = useCallback(() => {
        if (cellEditOverlayRef.current && cellEditInputRef.current) cellEditOverlayRef.current.scrollLeft = cellEditInputRef.current.scrollLeft;
        if (formulaBarOverlayRef.current && formulaBarInputRef.current) formulaBarOverlayRef.current.scrollLeft = formulaBarInputRef.current.scrollLeft;
    }, []);
    useLayoutEffect(() => {
        if (isEditingFormula) syncFormulaOverlayScroll();
    }, [isEditingFormula, editValue, editingCell, syncFormulaOverlayScroll]);

    // ---- Function AutoComplete + argument tip (see functionPrefixAt) ----
    // The caret, as state so the list follows it; cursorPosRef stays the
    // source for point mode, which must not re-render on every caret move.
    const [editCaret, setEditCaret] = useState(0);
    const trackEditorCaret = useCallback((e) => {
        cursorPosRef.current = { start: e.target.selectionStart, end: e.target.selectionEnd };
        // Caret moved away from the last clicked-in reference: the next click
        // inserts at the caret instead of replacing that reference.
        if (formulaInsertRange.current && e.target.selectionEnd !== formulaInsertRange.current.end) formulaInsertRange.current = null;
        setEditCaret(e.target.selectionEnd);
    }, []);
    const [fnSuggestDismissed, setFnSuggestDismissed] = useState(null); // token key Esc closed the list on
    const [fnSuggestPick, setFnSuggestPick] = useState({ key: null, index: 0 });
    useEffect(() => { setFnSuggestDismissed(null); }, [editingCell]);

    const editCaretPos = Math.min(editCaret, editValue.length);
    const fnToken = isEditingFormula ? functionPrefixAt(editValue, editCaretPos) : null;
    const fnTokenKey = fnToken ? `${fnToken.start}:${fnToken.prefix}` : null;
    const fnMatches = fnToken && fnTokenKey !== fnSuggestDismissed
        ? FUNCTION_LIST.filter((f) => f.name.startsWith(fnToken.prefix))
        : [];
    const fnPickIndex = fnSuggestPick.key === fnTokenKey ? Math.min(fnSuggestPick.index, fnMatches.length - 1) : 0;
    const argTipCall = isEditingFormula && !fnMatches.length ? enclosingFunctionAt(editValue, editCaretPos) : null;
    const argTip = argTipCall ? argumentTipParts(FUNCTION_BY_NAME.get(argTipCall.name), argTipCall.argIndex) : null;
    const showFormulaAssist = fnMatches.length > 0 || !!argTip;

    // Where the list/tip goes: under the editor, starting at the name being
    // typed (or the editor's left edge). Measured in screen space, since the
    // grid's CSS zoom applies to the in-cell editor but not to the popup.
    const [formulaAssistAnchor, setFormulaAssistAnchor] = useState(null);
    const formulaAssistStart = fnToken ? fnToken.start : null;
    useLayoutEffect(() => {
        if (!showFormulaAssist) { setFormulaAssistAnchor(null); return; }
        const measure = () => {
            const el = activeEditInputRef.current;
            if (!el?.isConnected) { setFormulaAssistAnchor(null); return; }
            const r = el.getBoundingClientRect();
            let x = r.left;
            if (formulaAssistStart !== null && !el.value.slice(0, formulaAssistStart).includes("\n")) {
                const style = getComputedStyle(el);
                const ctx = (measure.canvas ||= document.createElement("canvas")).getContext("2d");
                ctx.font = style.font;
                const scale = el.offsetWidth ? r.width / el.offsetWidth : 1;
                const textX = parseFloat(style.paddingLeft) + ctx.measureText(el.value.slice(0, formulaAssistStart)).width - el.scrollLeft;
                x = Math.min(r.left + textX * scale, r.right - 40);
            }
            const next = { x: Math.max(4, Math.min(x, window.innerWidth - 240)), y: r.bottom + 2 };
            setFormulaAssistAnchor((prev) => (prev && prev.x === next.x && prev.y === next.y ? prev : next));
        };
        measure();
        window.addEventListener("scroll", measure, true);
        window.addEventListener("resize", measure);
        return () => { window.removeEventListener("scroll", measure, true); window.removeEventListener("resize", measure); };
    }, [showFormulaAssist, editingCell, editValue, formulaAssistStart]);

    // Replaces the name being typed (and the rest of that word) with `name(`,
    // caret inside the parentheses, as Tab or a click on the list does in Excel.
    const acceptFunctionSuggestion = (name) => {
        if (!fnToken) return;
        const el = activeEditInputRef.current;
        let tail = editCaretPos;
        while (tail < editValue.length && /[A-Za-z0-9._]/.test(editValue[tail])) tail++;
        const hasParen = editValue[tail] === "(";
        const inserted = hasParen ? name : `${name}(`;
        const pos = fnToken.start + inserted.length + (hasParen ? 1 : 0);
        setEditValue(editValue.slice(0, fnToken.start) + inserted + editValue.slice(tail));
        formulaInsertRange.current = null;
        cursorPosRef.current = { start: pos, end: pos };
        setEditCaret(pos);
        requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(pos, pos); } });
    };

    // Maps every cell covered by a reference in the formula currently being
    // edited to that reference's color + which perimeter edges it sits on —
    // Excel's "range finder" highlighting, kept in sync with tokenizeFormulaForDisplay
    // so the grid border and the colored formula text always agree.
    const formulaRefBorderMap = useMemo(() => {
        if (!isEditingFormula) return EMPTY_MAP; // the same object while plain text is typed
        const map = {};
        const { refColorMap } = tokenizeFormulaForDisplay(editValue);
        for (const [key, color] of Object.entries(refColorMap)) {
            const [startRef, endRef] = key.includes(":") ? key.split(":") : [key, key];
            const s = parseCellRef(startRef), e = parseCellRef(endRef);
            if (!s || !e) continue;
            const minRow = Math.min(s.row, e.row), maxRow = Math.max(s.row, e.row);
            const minCol = Math.min(s.col, e.col), maxCol = Math.max(s.col, e.col);
            for (let r = minRow; r <= maxRow; r++) {
                for (let c = minCol; c <= maxCol; c++) {
                    map[getCellId(r, c)] = { color, top: r === minRow, bottom: r === maxRow, left: c === minCol, right: c === maxCol };
                }
            }
        }
        return map;
    }, [isEditingFormula, editValue]);

    // Live conditional-formatting overlay: re-evaluated from the current
    // values whenever they change, so edits to referenced cells update
    // highlighting immediately instead of baking in a one-time static color.
    // cellId -> { style, dataBar, icon }.
    const conditionalMap = useMemo(
        () => computeConditionalFormats(conditionalRules, { display: displayGrid, raw: rawGrid, cells, evaluateAt: evaluation.evaluateAt, spillAnchors: evaluation.spillAnchors }),
        [conditionalRules, displayGrid, rawGrid, cells, evaluation]
    );

    // The updater mutates a draft of the workbook; only what it actually touches
    // is copied, and everything else is shared with the previous state — see
    // workbookUpdate.js. An updater must make every change through the draft
    // it is given, and must replace a cell (`cells[id] = {...}`) instead of
    // editing one in place. The undo stack holds change records, not copies of
    // the workbook.
    // `history: false` makes a change that is saved but isn't a step of its own
    // to undo (the zoom, say) — an undo record restores only what it touched.
    const updateSheets = useCallback((updater, { history = true } = {}) => {
        // Every commit — a source-sheet edit, a pivot config change, an
        // import, a sheet rename — can affect a pivot sheet's output, so
        // recompute all of them rather than trying to track which commits
        // actually matter. Skipped outright when the workbook has none.
        const recomputePivots = (workbook) => {
            if (!Object.values(workbook).some((sheet) => sheet?.pivotConfig)) return workbook;
            const withPivots = { ...workbook };
            recomputePivotSheets(withPivots, buildRawValueGrid);
            return withPivots;
        };
        const { next, undo: record } = applyWorkbookUpdate(sheetsRef.current, (draft) => { updater(draft); fitSheetsToContent(draft); }, recomputePivots);
        if (!record) return; // the updater changed nothing

        if (history) {
            historyPast.current.push(record);
            if (historyPast.current.length > HISTORY_LIMIT) historyPast.current.shift();
            historyFuture.current = [];
            bumpHistory();
        }
        setSheets(next);
        setIsDirty(true);
    }, [bumpHistory, setSheets]);

    // Zoom: shown at once, and (in edit mode) recorded on the sheet so a save
    // keeps it. In view mode it changes only what this viewer sees.
    const setZoom = useCallback((value) => {
        setFitToScreen(false); // a zoom chosen by hand wins over full screen's fit
        const next = Math.round(clamp(Number(value) || 1, 0.1, 4.0) * 10) / 10;
        setZoomState(next);
        if (readOnly) return;
        const sheetName = activeSheetName;
        updateSheets((draft) => {
            const sheet = draft[sheetName];
            if (!sheet || (sheet.zoom || 1) === next) return;
            if (next === 1) delete sheet.zoom;
            else sheet.zoom = next;
        }, { history: false });
    }, [readOnly, activeSheetName, updateSheets]);
    const handleZoomIn = useCallback(() => setZoom(zoom + 0.1), [setZoom, zoom]);
    const handleZoomOut = useCallback(() => setZoom(zoom - 0.1), [setZoom, zoom]);
    // Opening a sheet (switching to it, or the workbook loading) shows it at its saved zoom.
    useEffect(() => {
        setZoomState(sheetsRef.current[activeSheetName]?.zoom || 1);
    }, [activeSheetName, sheetsRef]);

    const mutateActiveCells = useCallback((mutator) => {
        if (isSheetReadOnly) return;
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (!sheet) return;
            mutator(sheet.cells, sheet);
        });
    }, [updateSheets, activeSheetName, isSheetReadOnly]);

    // --- PivotTable creation & field configuration ---

    const openCreatePivotDialog = () => {
        if (isSheetReadOnly) return;
        if (!selectionBounds || selectionBounds.maxRow - selectionBounds.minRow < 1 || selectionBounds.maxCol - selectionBounds.minCol < 1) {
            toast.error("Select a range of at least 2 rows and 2 columns to create a PivotTable.");
            return;
        }
        setCreatePivotDialogOpen(true);
    };

    const createPivotTable = (sourceSheet, sourceRange) => {
        const [startRef, endRef] = (sourceRange || "").includes(":") ? sourceRange.split(":") : [sourceRange, sourceRange];
        const rangeValid = !!(parseCellRef((startRef || "").trim().toUpperCase()) && parseCellRef((endRef || "").trim().toUpperCase()));
        if (!sourceSheet || !sheets[sourceSheet] || !rangeValid) {
            toast.error("Enter a valid source sheet and range, e.g. A1:D15.");
            return;
        }
        let n = 1;
        let name = `Pivot Table ${n}`;
        while (sheets[name]) { n += 1; name = `Pivot Table ${n}`; }
        updateSheets((next) => {
            next[name] = { ...emptySheet(), pivotConfig: { sourceSheet, sourceRange: sourceRange.trim().toUpperCase(), rows: [], cols: [], values: [] } };
        });
        setActiveSheetName(name);
        setCreatePivotDialogOpen(false);
        toast.success(`Created "${name}" — check fields in the panel to build it out.`);
    };

    const updatePivotConfig = useCallback((patch) => {
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (!sheet?.pivotConfig) return;
            const resolved = typeof patch === "function" ? patch(sheet.pivotConfig) : patch;
            sheet.pivotConfig = { ...sheet.pivotConfig, ...resolved };
        });
    }, [updateSheets, activeSheetName]);

    const togglePivotZone = useCallback((field, zone, isNumeric) => {
        updatePivotConfig((cfg) => {
            if (zone === "values") {
                const exists = cfg.values.some((v) => v.field === field);
                return { values: exists ? cfg.values.filter((v) => v.field !== field) : [...cfg.values, { field, agg: isNumeric ? "sum" : "count" }] };
            }
            const list = cfg[zone] || [];
            const exists = list.includes(field);
            return { [zone]: exists ? list.filter((f) => f !== field) : [...list, field] };
        });
    }, [updatePivotConfig]);

    const changePivotAgg = useCallback((field, agg) => {
        updatePivotConfig((cfg) => ({ values: cfg.values.map((v) => (v.field === field ? { ...v, agg } : v)) }));
    }, [updatePivotConfig]);

    // --- Column/row resize (drag handles on the headers) ---

    // Hidden rows/columns (manual or filtered) take no space, so the cumulative
    // offsets below — and everything positioned from them — skip over them.
    const widthForCol = useCallback((colIdx) => {
        if (hiddenColSet.has(colIdx)) return 0;
        return resizePreview?.type === "col" && resizePreview.index === colIdx ? resizePreview.size : (columnWidths[colIdx] || DEFAULT_COLUMN_WIDTH);
    }, [resizePreview, columnWidths, hiddenColSet]);

    // Rows without a height of their own, sized to their Wrap Text and large-font
    // cells (see rowAutoHeight.js): { row: height } where that beats the default.
    const rowFitCache = useRef(new WeakMap());
    const contentHeights = useMemo(() => contentRowHeights({
        cells, display: displayGrid, columnWidths, rowHeights, mergeMap,
        defaultHeight: DEFAULT_ROW_HEIGHT, defaultColumnWidth: DEFAULT_COLUMN_WIDTH, measure: measureTextWidth, cache: rowFitCache.current,
    }), [cells, displayGrid, columnWidths, rowHeights, mergeMap]);

    const heightForRow = useCallback((rowIdx) => {
        if (hiddenRowSet.has(rowIdx)) return 0;
        return resizePreview?.type === "row" && resizePreview.index === rowIdx ? resizePreview.size : (rowHeights[rowIdx] || contentHeights[rowIdx] || DEFAULT_ROW_HEIGHT);
    }, [resizePreview, rowHeights, contentHeights, hiddenRowSet]);

    // Cumulative pixel offsets per column/row (including the fixed header
    // width/height), used to place floating media at its anchor cell and to
    // re-derive that anchor after a drag. Recomputed whenever a column/row
    // resize (even a live in-progress one) changes widthForCol/heightForRow,
    // so media tracks resizes the same frame the grid does.
    const colOffsets = useMemo(() => {
        const offsets = [ROW_HEADER_WIDTH];
        for (let i = 0; i < columnCount; i++) offsets.push(offsets[offsets.length - 1] + widthForCol(i));
        return offsets;
    }, [columnCount, widthForCol]);

    const rowOffsets = useMemo(() => {
        const offsets = [HEADER_ROW_HEIGHT];
        for (let i = 0; i < rowCount; i++) offsets.push(offsets[offsets.length - 1] + heightForRow(i));
        return offsets;
    }, [rowCount, heightForRow]);

    // fitCellEditor: the in-cell editor grows to fit what is typed, as in Excel.
    // A Wrap Text cell keeps its width and gets taller. Any other cell gets wider,
    // over its neighbours to the right, until it reaches the grid's right edge,
    // and from there wraps and gets taller. Never smaller than the cell itself.
    // Sizes are CSS px inside the grid's zoom; rects are screen px, hence `scale`.
    const editingCellWraps = !!(editingCell && cells[editingCell]?.wrap);
    const editingCellFontSize = editingCell ? cells[editingCell]?.fontSize : undefined;
    useLayoutEffect(() => {
        const el = cellEditInputRef.current;
        const td = el?.closest("td");
        const grid = gridContainerRef.current;
        if (!editingCell || !el || !td || !grid) return;
        const cellW = td.offsetWidth, cellH = td.offsetHeight;
        const tdRect = td.getBoundingClientRect();
        const scale = cellW ? tdRect.width / cellW : 1;
        const gridRight = grid.getBoundingClientRect().left + grid.clientWidth * scale;
        const maxW = Math.max(cellW, Math.floor((gridRight - tdRect.left) / scale) - 2);

        let width = cellW, wrap = editingCellWraps;
        el.style.height = `${cellH}px`;
        if (!wrap) {
            el.setAttribute("wrap", "off");
            el.style.width = `${cellW}px`;
            const needed = el.scrollWidth + 2;
            if (needed > maxW) { width = maxW; wrap = true; }
            else width = Math.max(cellW, needed);
        }
        el.setAttribute("wrap", wrap ? "soft" : "off");
        el.style.width = `${width}px`;
        el.style.height = `${cellH}px`;
        el.style.height = `${Math.max(cellH, el.scrollHeight)}px`;
        if (!wrap) el.scrollLeft = 0;

        const overlay = cellEditOverlayRef.current;
        if (overlay) {
            overlay.style.whiteSpace = wrap ? "pre-wrap" : "pre";
            overlay.style.overflowWrap = wrap ? "break-word" : "normal";
        }
    }, [editingCell, editValue, editingCellWraps, isEditingFormula, widthForCol, heightForRow, zoom, editingCellFontSize]);

    // Keeps the scroll position and viewport size in sync with the actual DOM so
    // virtualization can compute which rows and columns are visible. The offsets
    // are snapped before they reach state: a re-render here is of the whole
    // component, and one per scroll event left the grid drawing behind the scroll —
    // blank rows flashing in on a fast one.
    // The hover highlight is dropped while scrolling, since cells sliding under a
    // still pointer would otherwise each ask for a re-render of their own.
    // Re-run when loading finishes: while the sheet is loading a spinner is rendered
    // in place of the grid, so on a first open there is no grid element yet when this
    // first runs — and with nothing listening, the visible window never moved.
    useEffect(() => {
        const el = gridContainerRef.current;
        if (!el) return;
        let scrollEndTimer = null;
        const onScroll = () => {
            setScrollTop(snapScroll(el.scrollTop, SCROLL_STEP_Y));
            setScrollLeft(snapScroll(el.scrollLeft, SCROLL_STEP_X));
            isScrollingRef.current = true;
            setHoveredCell(null);
            clearTimeout(scrollEndTimer);
            scrollEndTimer = setTimeout(() => { isScrollingRef.current = false; setScrollIdleTick((t) => t + 1); }, 150);
        };
        el.addEventListener("scroll", onScroll, { passive: true });
        setScrollTop(snapScroll(el.scrollTop, SCROLL_STEP_Y));
        setScrollLeft(snapScroll(el.scrollLeft, SCROLL_STEP_X));
        setViewportHeight(el.clientHeight);
        setViewportWidth(el.clientWidth);
        const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setViewportHeight(entry.contentRect.height);
                setViewportWidth(entry.contentRect.width);
            }
        });
        ro.observe(el);
        return () => {
            el.removeEventListener("scroll", onScroll);
            clearTimeout(scrollEndTimer);
            isScrollingRef.current = false;
            ro.disconnect();
        };
    }, [isLoading]);

    // Visible row window for virtualization: the scroll-position -> row-index
    // binary search, padded by a buffer, then widened to fully contain any
    // merge that pokes into the window — merges never overlap each other, so a
    // single pass over them is enough (widening from a merge can't make the
    // window newly overlap a second one it didn't already touch).
    const visibleRowRange = useMemo(() => {
        if (rowCount === 0) return { startRow: 0, endRow: -1 };
        // Never from further down than the sheet goes. A filter can take most of a
        // long sheet's height away at once, and until the browser has reported
        // where that left the scroll, the last position known is past the end —
        // where there is nothing to draw.
        const viewTop = Math.min(scrollTop, Math.max(0, rowOffsets[rowCount] - viewportHeight));
        const viewBottom = viewTop + SCROLL_STEP_Y + viewportHeight;
        let startRow = clamp(bandIndexForPixel(rowOffsets, viewTop) - ROW_VIRTUALIZATION_BUFFER, 0, rowCount - 1);
        let endRow = clamp(bandIndexForPixel(rowOffsets, viewBottom) + ROW_VIRTUALIZATION_BUFFER, 0, rowCount - 1);
        for (const m of merges) {
            const s = parseCellRef(m.start), e = parseCellRef(m.end);
            if (!s || !e) continue;
            const minRow = Math.min(s.row, e.row), maxRow = Math.max(s.row, e.row);
            if (maxRow >= startRow && minRow <= endRow) {
                startRow = Math.min(startRow, minRow);
                endRow = Math.max(endRow, maxRow);
            }
        }
        return { startRow, endRow };
    }, [scrollTop, viewportHeight, rowOffsets, rowCount, merges]);

    // Visible column window, the same idea across: only these columns get a <th> and
    // a <td> per row; the ones to either side are stood in for by a single spacer
    // cell of their combined width. Without it every row drew every column, so a
    // sheet's width — an imported file can claim thousands of columns — decided how
    // long each keystroke took.
    // Widened to fully contain any merge that reaches into the visible rows and
    // columns: a merge's cells are drawn by its top-left cell alone, so that cell
    // has to be among the ones rendered. Widening can bring a further merge into the
    // window (unlike with rows alone), hence the loop.
    const visibleColRange = useMemo(() => {
        if (columnCount === 0) return { startCol: 0, endCol: -1 };
        const viewLeft = scrollLeft;
        const viewRight = scrollLeft + SCROLL_STEP_X + (viewportWidth || UNMEASURED_VIEWPORT_WIDTH);
        let startCol = clamp(bandIndexForPixel(colOffsets, viewLeft) - COL_VIRTUALIZATION_BUFFER, 0, columnCount - 1);
        let endCol = clamp(bandIndexForPixel(colOffsets, viewRight) + COL_VIRTUALIZATION_BUFFER, 0, columnCount - 1);
        if (merges.length > 0) {
            const { startRow, endRow } = visibleRowRange;
            const inRows = [];
            for (const m of merges) {
                const s = parseCellRef(m.start), e = parseCellRef(m.end);
                if (!s || !e) continue;
                const minRow = Math.min(s.row, e.row), maxRow = Math.max(s.row, e.row);
                if (maxRow >= startRow && minRow <= endRow) inRows.push({ minCol: Math.min(s.col, e.col), maxCol: Math.max(s.col, e.col) });
            }
            for (let widened = true; widened;) {
                widened = false;
                for (const m of inRows) {
                    if (m.maxCol < startCol || m.minCol > endCol) continue;
                    if (m.minCol < startCol) { startCol = m.minCol; widened = true; }
                    if (m.maxCol > endCol) { endCol = Math.min(m.maxCol, columnCount - 1); widened = true; }
                }
            }
        }
        return { startCol, endCol };
    }, [scrollLeft, viewportWidth, colOffsets, columnCount, merges, visibleRowRange]);

    // Scrolling near the end of the drawn grid draws more of it, before the end is
    // reached; once scrolling stops, what was drawn past the screen (and the saved
    // sheet, cursor and selection) is let go again.
    useEffect(() => {
        const idle = !isScrollingRef.current;
        setViewSize((prev) => {
            const current = prev.sheet === activeSheetName ? prev : { rows: 0, cols: 0 };
            const rows = viewExtent({ current: current.rows, saved: savedRowCount, reach: visibleRowRange.endRow + 1, chunk: VIEW_ROW_CHUNK, max: GRID_MAX_ROWS, idle });
            const cols = viewExtent({ current: current.cols, saved: savedColumnCount, reach: visibleColRange.endCol + 1, chunk: VIEW_COL_CHUNK, max: GRID_MAX_COLS, idle });
            return prev.sheet === activeSheetName && rows === prev.rows && cols === prev.cols ? prev : { sheet: activeSheetName, rows, cols };
        });
    }, [visibleRowRange.endRow, visibleColRange.endCol, activeSheetName, savedRowCount, savedColumnCount, scrollIdleTick]);
    // The column indexes to render (hidden ones left out), and the widths of the
    // spacers standing in for the columns before and after them.
    // Keyed on the two ends rather than the range object, which is rebuilt on every
    // vertical scroll step: the list is a dependency of every rendered row.
    // Frozen columns are always rendered, first, whatever the scroll; the left
    // spacer then stands in only for the scrollable columns scrolled past.
    const { startCol, endCol } = visibleColRange;
    const scrollStartCol = Math.max(startCol, freezeCols);
    const lastRenderedCol = Math.max(endCol, freezeCols - 1);
    const visibleCols = useMemo(() => {
        const list = [];
        for (let c = 0; c < freezeCols; c++) if (!hiddenColSet.has(c)) list.push(c);
        for (let c = scrollStartCol; c <= endCol; c++) if (!hiddenColSet.has(c)) list.push(c);
        return list;
    }, [freezeCols, scrollStartCol, endCol, hiddenColSet]);
    const frozenColsRendered = useMemo(() => visibleCols.filter((c) => c < freezeCols).length, [visibleCols, freezeCols]);
    const leftSpacerWidth = lastRenderedCol < 0 ? 0 : colOffsets[Math.min(scrollStartCol, lastRenderedCol + 1)] - colOffsets[freezeCols];
    const rightSpacerWidth = lastRenderedCol < 0 ? 0 : colOffsets[columnCount] - colOffsets[lastRenderedCol + 1];
    // The same for rows: frozen rows first, then the virtualized window below them.
    const scrollStartRow = Math.max(visibleRowRange.startRow, freezeRows);
    const lastRenderedRow = Math.max(visibleRowRange.endRow, freezeRows - 1);
    // Cells in a full-width row: the row header, the rendered columns and the spacers.
    const renderedColSpan = 1 + visibleCols.length + (leftSpacerWidth > 0 ? 1 : 0) + (rightSpacerWidth > 0 ? 1 : 0);

    // Keyboard navigation can move the active cell to a row/column that isn't
    // currently rendered at all (virtualized rows) or is just scrolled out of
    // view (columns, which aren't virtualized but can still be off-screen).
    // Guarded on activeCell itself (not just present in the deps array) so a
    // resize drag — which also changes rowOffsets/colOffsets — never jumps the
    // scroll position on its own.
    const scrollCellIntoView = useCallback((cellId) => {
        const el = gridContainerRef.current;
        const ref = parseCellRef(cellId);
        if (!el || !ref) return;

        // Frozen rows/columns never need scrolling to; the rest must clear the
        // headers and the frozen panes, which cover the top/left of the view.
        // (The offsets already count the header row / row-number column.)
        const viewTop = el.scrollTop;
        const headerHeight = rowOffsets[freezeRows] ?? HEADER_ROW_HEIGHT;
        const rowStart = rowOffsets[ref.row];
        const rowEnd = rowOffsets[ref.row + 1];
        if (ref.row < freezeRows) {
            // stays in view
        } else if (rowStart < viewTop + headerHeight) {
            el.scrollTop = Math.max(0, rowStart - headerHeight);
        } else if (rowEnd > viewTop + el.clientHeight) {
            el.scrollTop = rowEnd - el.clientHeight;
        }

        const viewLeft = el.scrollLeft;
        const headerWidth = colOffsets[freezeCols] ?? ROW_HEADER_WIDTH;
        const colStart = colOffsets[ref.col];
        const colEnd = colOffsets[ref.col + 1];
        if (ref.col < freezeCols) {
            // stays in view
        } else if (colStart < viewLeft + headerWidth) {
            el.scrollLeft = Math.max(0, colStart - headerWidth);
        } else if (colEnd > viewLeft + el.clientWidth) {
            el.scrollLeft = colEnd - el.clientWidth;
        }
    }, [rowOffsets, colOffsets, freezeRows, freezeCols]);

    useEffect(() => {
        if (lastScrolledCellRef.current === activeCell) return;
        lastScrolledCellRef.current = activeCell;
        scrollCellIntoView(activeCell);
    }, [activeCell, scrollCellIntoView]);

    // Dragging a column narrower stops where its text would start to be cut off
    // (see columnTextMinRef). A column that is already too narrow for its text
    // can only be widened.
    const startColumnResize = useCallback((e, colIdx) => {
        e.preventDefault();
        e.stopPropagation();
        const startSize = columnWidths[colIdx] || DEFAULT_COLUMN_WIDTH;
        const minSize = Math.max(MIN_COLUMN_WIDTH, Math.min(startSize, columnTextMinRef.current?.(colIdx) || 0));
        resizeRef.current = { type: "col", index: colIdx, startPos: e.clientX, startSize, currentSize: startSize, minSize };
        setResizePreview({ type: "col", index: colIdx, size: startSize });
    }, [columnWidths]);

    const startRowResize = useCallback((e, rowIdx) => {
        e.preventDefault();
        e.stopPropagation();
        const startSize = rowHeights[rowIdx] || contentHeights[rowIdx] || DEFAULT_ROW_HEIGHT;
        resizeRef.current = { type: "row", index: rowIdx, startPos: e.clientY, startSize, currentSize: startSize };
        setResizePreview({ type: "row", index: rowIdx, size: startSize });
    }, [rowHeights, contentHeights]);

    useEffect(() => {
        const onMouseMove = (e) => {
            const r = resizeRef.current;
            if (!r) return;
            // e.clientX/Y are real screen pixels (the zoomed render); startSize
            // and the resulting preview size are authored, unzoomed pixels.
            const delta = (r.type === "col" ? e.clientX - r.startPos : e.clientY - r.startPos) / zoom;
            const min = r.type === "col" ? (r.minSize ?? MIN_COLUMN_WIDTH) : MIN_ROW_HEIGHT;
            const newSize = Math.max(min, r.startSize + delta);
            resizeRef.current = { ...r, currentSize: newSize };
            setResizePreview({ type: r.type, index: r.index, size: newSize });
        };
        const onMouseUp = () => {
            const r = resizeRef.current;
            if (!r) return;
            // A click on the handle without dragging (each half of a
            // double-click-to-fit) isn't a resize: leave the sheet untouched.
            if (r.currentSize === r.startSize) {
                resizeRef.current = null;
                setResizePreview(null);
                return;
            }
            updateSheets((next) => {
                const sheet = next[activeSheetName];
                if (r.type === "col") {
                    if (!sheet.columnWidths) sheet.columnWidths = {};
                    sheet.columnWidths[r.index] = r.currentSize;
                } else {
                    if (!sheet.rowHeights) sheet.rowHeights = {};
                    sheet.rowHeights[r.index] = r.currentSize;
                }
            });
            resizeRef.current = null;
            setResizePreview(null);
        };
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
        return () => {
            window.removeEventListener("mousemove", onMouseMove);
            window.removeEventListener("mouseup", onMouseUp);
        };
    }, [updateSheets, activeSheetName, zoom]);

    // --- Cell comments ---
    // A commented cell only draws a corner marker. The thread itself is shown in one
    // floating card for the whole grid (CellCommentCard); `commentCard` says which
    // cell it is on. Hovering a commented cell shows it for as long as the mouse stays
    // on the cell or the card; opening it on purpose (Shift+F2, the menus, a click on
    // the card) pins it until it is closed.
    const [commentCard, setCommentCard] = useState(null); // { sheet, cellId, pinned }
    const commentHoverTimer = useRef(null);
    const commentCardHovered = useRef(false);
    const menuCommentCell = useRef(null); // the cell menu's "comment" was chosen for this cell
    const [, relayoutCommentCard] = useState(0);
    // Starting or removing a comment changes the sheet (its anchor), so it takes the
    // right to edit; replying and resolving don't.
    const canStartComment = !!meetingId && !readOnly;
    const isCommentAdmin = authUser?.role === "SUPERADMIN" || authUser?.role === "ADMIN" || authUser?.isAdmin === 1 || authUser?.isAdmin === true;
    const { refresh: refreshComments, createThread: createCommentThread, createThreads: createCommentThreads, deleteThread: deleteCommentThread } = comments;

    // A marker (and a card) needs both halves: the anchor in the workbook and the
    // thread from the server. An anchor whose thread was deleted shows nothing.
    const commentThreadAt = useCallback((cellId) => {
        const threadId = commentAnchors[cellId];
        return (threadId && commentThreads[threadId]) || null;
    }, [commentAnchors, commentThreads]);

    const closeCommentCard = useCallback(() => {
        clearTimeout(commentHoverTimer.current);
        commentCardHovered.current = false;
        setCommentCard(null);
    }, []);

    // Opens the card on a cell, pinned. Returns whether it did.
    const openComment = useCallback((cellId) => {
        const anchorId = resolveToAnchor(cellId);
        if (!meetingId) { toast.info("Comments are available on meeting sheets."); return false; }
        if (!commentThreadAt(anchorId) && !canStartComment) { toast.info("You can reply to comments on this sheet, but not start one."); return false; }
        clearTimeout(commentHoverTimer.current);
        setCommentCard({ sheet: activeSheetName, cellId: anchorId, pinned: true });
        // Without live co-editing nobody announces other people's replies.
        if (!sheetFeatures.liveSync) refreshComments();
        return true;
    }, [resolveToAnchor, meetingId, commentThreadAt, canStartComment, activeSheetName, sheetFeatures.liveSync, refreshComments]);

    // Hover: show the card after a moment on a commented cell, and take it away a
    // moment after the mouse has left both the cell and the card.
    const hoveredCellId = hoveredCell ? getCellId(hoveredCell.row, hoveredCell.col) : null;
    useEffect(() => {
        clearTimeout(commentHoverTimer.current);
        if (commentCard?.pinned) return undefined;
        if (hoveredCellId && commentThreadAt(hoveredCellId)) {
            if (commentCard?.cellId === hoveredCellId) return undefined;
            commentHoverTimer.current = setTimeout(() => {
                // Not in the middle of dragging out a selection, or typing in a cell.
                if (isSelecting.current || isFilling.current) return;
                setCommentCard({ sheet: activeSheetName, cellId: hoveredCellId, pinned: false });
            }, 350);
        } else if (commentCard) {
            commentHoverTimer.current = setTimeout(() => {
                if (!commentCardHovered.current) setCommentCard((card) => (card && !card.pinned ? null : card));
            }, 250);
        }
        return () => clearTimeout(commentHoverTimer.current);
    }, [hoveredCellId, commentCard, commentThreadAt, activeSheetName]);

    const holdCommentCard = useCallback(() => {
        commentCardHovered.current = true;
        clearTimeout(commentHoverTimer.current);
    }, []);
    const releaseCommentCard = useCallback(() => {
        commentCardHovered.current = false;
        clearTimeout(commentHoverTimer.current);
        commentHoverTimer.current = setTimeout(() => setCommentCard((card) => (card && !card.pinned ? null : card)), 250);
    }, []);
    const pinCommentCard = useCallback(() => setCommentCard((card) => (card ? { ...card, pinned: true } : card)), []);
    useEffect(() => () => clearTimeout(commentHoverTimer.current), []);

    // The card belongs to one sheet.
    useEffect(() => { setCommentCard((card) => (card && card.sheet !== activeSheetName ? null : card)); }, [activeSheetName]);

    // The card is placed in screen pixels, so anything that moves the cell on screen
    // without re-rendering the grid — the page scrolling, the window resizing — has
    // to place it again. (Capture: scroll events don't bubble.)
    const commentCardOpen = !!commentCard;
    useEffect(() => {
        if (!commentCardOpen) return undefined;
        const relayout = () => relayoutCommentCard((n) => n + 1);
        window.addEventListener("scroll", relayout, true);
        window.addEventListener("resize", relayout);
        return () => {
            window.removeEventListener("scroll", relayout, true);
            window.removeEventListener("resize", relayout);
        };
    }, [commentCardOpen]);

    // The thread is created first and anchored only once the server has it, so a
    // failed request leaves nothing behind on the sheet.
    const createComment = useCallback(async (cellId, text) => {
        const sheetName = activeSheetName;
        const threadId = newThreadId();
        const result = await createCommentThread({ threadId, sheetName, cellRef: cellId, text });
        if (!result) return false;
        updateSheets((next) => {
            const sheet = next[sheetName];
            if (!sheet) return;
            if (!sheet.commentAnchors) sheet.commentAnchors = {};
            sheet.commentAnchors[cellId] = threadId;
        });
        return true;
    }, [activeSheetName, createCommentThread, updateSheets]);

    const deleteComment = useCallback(async (cellId, threadId) => {
        const sheetName = activeSheetName;
        const result = await deleteCommentThread(threadId);
        if (!result) return false;
        updateSheets((next) => {
            const sheet = next[sheetName];
            if (sheet?.commentAnchors?.[cellId] === threadId) delete sheet.commentAnchors[cellId];
        });
        closeCommentCard();
        gridContainerRef.current?.focus({ preventScroll: true });
        return true;
    }, [activeSheetName, deleteCommentThread, updateSheets, closeCommentCard]);

    // Closed from inside the card (Escape, its close button), the keyboard goes back
    // to the grid; closed by a click elsewhere, it stays wherever that click put it.
    const handleCommentCardClose = useCallback((reason) => {
        closeCommentCard();
        if (reason !== "outside") gridContainerRef.current?.focus({ preventScroll: true });
    }, [closeCommentCard]);

    // --- Floating media (images/video) ---
    // Anchored to whatever cell is active at insert time, like Excel dropping
    // a picture near the current selection. Position/size then live on the
    // media item itself (row/col + pixel offset, width/height) and are only
    // ever touched again by a drag/resize gesture's onUpdate.

    // `extra` overrides the defaults — a shape passes its key and size here
    // and has no `src`.
    const handleInsertMedia = useCallback((type, src, extra) => {
        if (!src && type !== "shape") return;
        const anchor = parseCellRef(activeCell) || { row: 0, col: 0 };
        const newItem = {
            id: newMediaId(),
            type,
            src,
            row: anchor.row,
            col: anchor.col,
            offsetX: 8,
            offsetY: 8,
            width: 280,
            height: 200,
            ...extra,
        };
        setSelectedMediaId(newItem.id);
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (!sheet) return;
            if (!sheet.media) sheet.media = [];
            sheet.media.push(newItem);
        });
    }, [activeCell, activeSheetName, updateSheets]);

    // A video is uploaded to the server and the sheet keeps its URL (see
    // sheetMediaUpload.js); it's placed once the upload is done.
    const insertVideoFile = useCallback(async (file) => {
        const problem = videoFileProblem(file);
        if (problem) { toast.error(problem); return; }
        if (!meetingId && !sectionId) { toast.error("Save the sheet before adding a video file."); return; }
        const controller = new AbortController();
        const totalMb = Math.max(1, Math.ceil(file.size / (1024 * 1024)));
        const progress = (loadedMb) => setIoProgress({
            title: "Uploading Video", label: file.name, current: loadedMb, total: totalMb, unit: "MB", onCancel: () => controller.abort(),
        });
        progress(0);
        try {
            const uploaded = await uploadSheetVideo({
                meetingId, sectionId, file, signal: controller.signal,
                onProgress: (loaded) => progress(Math.min(totalMb, Math.floor(loaded / (1024 * 1024)))),
            });
            handleInsertMedia("video", uploaded.url, { name: uploaded.name });
        } catch (err) {
            if (!err.canceled) toast.error(err.message);
        } finally {
            setIoProgress(null);
        }
    }, [meetingId, sectionId, handleInsertMedia]);

    const handleInsertMediaFile = useCallback((type, file) => {
        if (!file) return;
        if (type === "video") { insertVideoFile(file); return; }
        if (file.size > MEDIA_MAX_BYTES) {
            toast.error("File is too large to embed (max 8MB).");
            return;
        }
        const reader = new FileReader();
        reader.onload = (evt) => handleInsertMedia(type, evt.target.result);
        reader.onerror = () => toast.error("Failed to read file.");
        reader.readAsDataURL(file);
    }, [handleInsertMedia, insertVideoFile]);

    const handleUpdateMedia = useCallback((id, patch) => {
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            const idx = (sheet?.media || []).findIndex((m) => m.id === id);
            if (idx === -1) return;
            sheet.media[idx] = { ...sheet.media[idx], ...patch };
        });
    }, [activeSheetName, updateSheets]);

    // View mode's resize (see viewMediaSizes); no patch puts the saved size back.
    const setViewMediaSize = (id, patch) => setViewMediaSizes((prev) => {
        const { [id]: _old, ...rest } = prev[activeSheetName] || {};
        return { ...prev, [activeSheetName]: patch ? { ...rest, [id]: patch } : rest };
    });

    const handleDeleteMedia = useCallback((id) => {
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (!sheet?.media) return;
            sheet.media = sheet.media.filter((m) => m.id !== id);
        });
        setSelectedMediaId((prev) => (prev === id ? null : prev));
    }, [activeSheetName, updateSheets]);

    const undo = useCallback(() => {
        if (historyPast.current.length === 0) return;
        const { next, inverse } = applyHistoryRecord(sheetsRef.current, historyPast.current.pop());
        historyFuture.current.push(inverse);
        if (historyFuture.current.length > HISTORY_LIMIT) historyFuture.current.shift();
        setSheets(next);
        setIsDirty(true);
        bumpHistory();
    }, [bumpHistory, setSheets]);

    const redo = useCallback(() => {
        if (historyFuture.current.length === 0) return;
        const { next, inverse } = applyHistoryRecord(sheetsRef.current, historyFuture.current.pop());
        historyPast.current.push(inverse);
        if (historyPast.current.length > HISTORY_LIMIT) historyPast.current.shift();
        setSheets(next);
        setIsDirty(true);
        bumpHistory();
    }, [bumpHistory, setSheets]);

    const commitEdit = useCallback(() => {
        // editSessionRef guards against the editor's onBlur re-committing (or
        // committing after Escape): Enter/Tab/Esc end the session and move
        // focus to the grid in the same tick, and that blur still sees the
        // pre-update `editingCell` in its closure.
        if (!editingCell || editSessionRef.current !== editingCell) return;
        editSessionRef.current = null;
        const cellId = editingCell;
        const value = editValue;
        // The styled parts of the text, moved along with what was typed. A formula
        // has none: what it shows is not what was typed.
        const editRich = editRichRef.current;
        editRichRef.current = null;
        const runs = editRich && typeof value === "string" && value !== "" && !isFormula(value)
            ? shiftRunsForEdit(editRich.runs, editRich.text, value)
            : undefined;
        mutateActiveCells((next, sheet) => {
            const { rich: _stale, ...kept } = next[cellId] || {};
            const merged = { ...kept, value };
            if (runs) merged.rich = { t: value, runs };
            // An Alt+Enter line break turns on Wrap Text, as in Excel, so the
            // second line is actually visible.
            if (typeof value === "string" && value.includes("\n") && !isFormula(value)) merged.wrap = true;
            const ref = parseCellRef(cellId);
            const width = columnWidths[ref?.col] || DEFAULT_COLUMN_WIDTH;
            if (ref && !mergeMap[cellId]) {
                if (wrapsToFit(merged, width)) merged.wrap = true;
                growRowToFit(sheet, ref.row, merged, width);
            }
            if (isBlankCell(merged)) delete next[cellId];
            else next[cellId] = merged;
        });
        setEditingCell(null);
        setEditValue("");
        formulaInsertRange.current = null;
    }, [editingCell, editValue, mutateActiveCells, mergeMap, columnWidths]);

    // The editor losing focus ends the edit. When what took the focus is a control
    // outside the grid (a ribbon button, the font size box) and some of the text was
    // selected, that selection is remembered: the control is about to be used on it.
    const handleEditorBlur = useCallback((e) => {
        const el = e.target, to = e.relatedTarget;
        if (editingCell && editSessionRef.current === editingCell
            && to && to !== cellEditInputRef.current && to !== formulaBarInputRef.current && !gridContainerRef.current?.contains(to)
            && el.selectionStart !== el.selectionEnd && typeof editValue === "string" && editValue !== "" && !isFormula(editValue)) {
            richRangeRef.current = {
                sheet: activeSheetName, cellId: editingCell, text: editValue,
                start: Math.min(el.selectionStart, el.selectionEnd), end: Math.max(el.selectionStart, el.selectionEnd),
            };
        }
        commitEdit();
    }, [editingCell, editValue, activeSheetName, commitEdit]);

    // As the text is typed, the runs follow it: each change is carried across while
    // it is still a single change (see shiftRunsForEdit).
    useEffect(() => {
        const editRich = editRichRef.current;
        if (!editingCell || !editRich || editRich.text === editValue) return;
        const runs = typeof editValue === "string" ? shiftRunsForEdit(editRich.runs, editRich.text, editValue) : undefined;
        editRichRef.current = runs ? { text: editValue, runs } : null;
    }, [editingCell, editValue]);

    // The remembered selection is for the very next thing done with the ribbon. Any
    // click or key in the grid, or moving to another cell or sheet, lets go of it.
    useEffect(() => {
        const forget = (e) => { if (gridContainerRef.current?.contains(e.target)) richRangeRef.current = null; };
        document.addEventListener("mousedown", forget, true);
        document.addEventListener("keydown", forget, true);
        return () => {
            document.removeEventListener("mousedown", forget, true);
            document.removeEventListener("keydown", forget, true);
        };
    }, []);
    useEffect(() => { richRangeRef.current = null; }, [activeCell, activeSheetName]);

    // `origin` "bar" = started by focusing the formula bar, which must keep
    // focus (the in-cell editor skips its autoFocus in that case).
    const startEditing = useCallback((cellId, initialValue, origin = "cell") => {
        editOriginRef.current = origin;
        setActiveCell(cellId);
        // Typing into a multi-cell selection keeps it (for Ctrl+Enter);
        // editing a cell outside it collapses the selection to that cell.
        const ref = parseCellRef(cellId);
        const insideSelection = selectionBounds && ref
            && ref.row >= selectionBounds.minRow && ref.row <= selectionBounds.maxRow
            && ref.col >= selectionBounds.minCol && ref.col <= selectionBounds.maxCol;
        if (!insideSelection) setSelection({ start: cellId, end: cellId });
        if (isSheetReadOnly) {
            toast.info("This is a PivotTable — edit the source data instead.");
            return;
        }
        editSessionRef.current = cellId;
        setEditingCell(cellId);
        setEditValue(initialValue !== undefined ? initialValue : (cells[cellId]?.value ?? ""));
        // Editing what is there keeps its styled parts; typing over it starts plain.
        const existingRuns = initialValue === undefined ? cellRuns(cells[cellId]) : undefined;
        editRichRef.current = existingRuns ? { text: cells[cellId].value, runs: existingRuns } : null;
        richRangeRef.current = null;
        formulaInsertRange.current = null;
    }, [cells, isSheetReadOnly, selectionBounds]);

    // A freshly opened in-cell editor puts the caret after the existing text
    // (or the character that was typed to open it), like Excel.
    useEffect(() => {
        if (!editingCell || editOriginRef.current === "bar") return;
        const el = cellEditInputRef.current;
        if (!el) return;
        const end = el.value.length;
        el.setSelectionRange(end, end);
        cursorPosRef.current = { start: end, end };
        setEditCaret(end);
    }, [editingCell]);

    const cancelEdit = useCallback(() => {
        editSessionRef.current = null;
        editRichRef.current = null;
        setEditingCell(null);
        setEditValue("");
        formulaInsertRange.current = null;
    }, []);

    // Excel "point mode": inserts `refText` at the current cursor position (or
    // replaces the span occupied by the last point-mode insertion, so dragging
    // to extend a single cell into a range replaces "A1" with "A1:B3" in place
    // rather than accumulating text) and refocuses whichever input the user was
    // typing in, caret placed right after the inserted reference.
    // `prefix` (Ctrl+click's ",") goes in front but stays outside the tracked
    // span, so dragging on from there replaces only the reference.
    const insertFormulaReference = useCallback((refText, prefix = "") => {
        setEditValue((prev) => {
            const range = formulaInsertRange.current;
            const at = range ? range.start : cursorPosRef.current.start;
            const end = range ? range.end : cursorPosRef.current.end;
            const next = prev.slice(0, at) + prefix + refText + prev.slice(end);
            const start = at + prefix.length;
            const newEnd = start + refText.length;
            formulaInsertRange.current = { start, end: newEnd };
            cursorPosRef.current = { start: newEnd, end: newEnd };
            setEditCaret(newEnd);
            requestAnimationFrame(() => {
                const el = activeEditInputRef.current || cellEditInputRef.current;
                if (el) { el.focus(); el.setSelectionRange(newEnd, newEnd); }
            });
            return next;
        });
    }, []);

    // --- Clipboard ---

    // Copies (or cuts) the active range. Inside the grid a paste works from
    // `clipboard`, which keeps formulas and formatting. The cells also go to the
    // system clipboard as text and a table, the way they are displayed, so they can
    // be pasted into other programs: through `clipboardData` when this is answering
    // the browser's own copy event, otherwise through the async clipboard API.
    // Returns whether the event's clipboard was filled.
    //
    // Whole rows or columns, and any block too large to walk cell by cell, are read
    // off the part of them that holds anything. `clipboard` still stands for the
    // whole selection (a paste empties the cells its blank part lands on); only what
    // goes to other programs stops at the last used row and column of whole rows or
    // columns, as it does out of Excel.
    const copySelection = useCallback((type, clipboardData) => {
        // A picture, shape or video selected: that's what's copied, not the cells.
        const selectedItem = selectedMediaId ? media.find((m) => m.id === selectedMediaId) : null;
        if (selectedItem) {
            if (type === "cut" && (readOnly || isSheetReadOnly)) {
                if (!readOnly) toast.info("This is a PivotTable — edit the source data instead.");
                return false;
            }
            setClipboard({ kind: "media", type, sourceSheetName: activeSheetName, sourceId: selectedItem.id, item: cloneMediaSnapshot(selectedItem) });
            return writeOwnClip(ownClipRef, buildMediaClipboardPayload(), clipboardData);
        }
        if (!selectionBounds) return false;
        if (hasMultipleRanges) toast.info("Copy works on one range at a time — only the active range was copied.");
        const { minRow, maxRow, minCol, maxCol } = selectionBounds;
        const height = maxRow - minRow + 1, width = maxCol - minCol + 1;
        const wholeLines = (minRow === 0 && maxRow === rowCount - 1) || (minCol === 0 && maxCol === columnCount - 1);
        const used = wholeLines || height * width > DENSE_WALK_CELLS
            ? usedBoundsWithin(selectionBounds, cellIdsOf(cells), evaluation.spillAnchors.keys())
            : selectionBounds;
        const lastShownRow = wholeLines ? (used ? used.maxRow : minRow) : maxRow;
        const lastShownCol = wholeLines ? (used ? used.maxCol : minCol) : maxCol;

        const cellsByRelPos = {};
        // Evaluated values as of the copy, for Paste Special > Values —
        // including spilled cells, which have no entry in `cells` at all.
        const valuesByRelPos = {};
        const blankRow = new Array(lastShownCol - minCol + 1).fill("");
        const shownRows = [];
        for (let r = minRow; r <= lastShownRow; r++) {
            if (!used || r < used.minRow || r > used.maxRow) { shownRows.push(blankRow); continue; }
            const shownRow = blankRow.slice();
            shownRows.push(shownRow);
            for (let c = used.minCol; c <= used.maxCol; c++) {
                const id = getCellId(r, c);
                shownRow[c - minCol] = String(displayGrid[id] ?? "");
                if (cells[id]) cellsByRelPos[`${r - minRow},${c - minCol}`] = cells[id];
                const hasValue = cells[id]?.value !== undefined && cells[id].value !== "";
                if (rawGrid[id] !== undefined && (hasValue || evaluation.spillAnchors.has(id))) {
                    valuesByRelPos[`${r - minRow},${c - minCol}`] = rawGrid[id];
                }
            }
        }
        // The merged cells inside the copy go with it, to a paste here and to other programs.
        const copiedMerges = mergesWithin(merges, selectionBounds);
        setClipboard({
            kind: "cells",
            cellsByRelPos, valuesByRelPos, height, width, type, sourceBounds: selectionBounds, sourceSheetName: activeSheetName,
            merges: copiedMerges,
            // The pictures, shapes and videos on the copied cells (by their top-left corner).
            media: mediaWithin(media, selectionBounds),
            // The comment threads on the copied cells; a paste gives each cell one of its own.
            commentsByRelPos: commentAnchorsInBlock(commentAnchors, selectionBounds),
        });

        // The table carries each cell's formatting as it looks now, conditional
        // formatting included, since no rule goes with it to another program.
        const payload = buildClipboardPayload(shownRows, (r, c) => {
            const id = getCellId(minRow + r, minCol + c);
            return cells[id] || conditionalMap[id] ? cellInlineCss(cells[id], conditionalMap[id]) : "";
        }, copiedMerges);
        return writeOwnClip(ownClipRef, payload, clipboardData);
    }, [selectionBounds, hasMultipleRanges, cells, rawGrid, evaluation, displayGrid, rowCount, columnCount, activeSheetName, commentAnchors, conditionalMap, merges, media, selectedMediaId, readOnly, isSheetReadOnly]);
    const copySelectionRef = useRef(copySelection);
    copySelectionRef.current = copySelection;

    // The comments on copied cells come along as threads of their own, each starting
    // with what the original said (see threadToCopyText). As with a comment typed in,
    // a thread is started on the server first and anchored once it is there — the
    // cells themselves don't wait for that, so the anchors are an undo step of their
    // own. A cell that no longer holds what was pasted by then gets no comment.
    const pasteCopiedComments = useCallback(async (sheetName, targetRow, targetCol, commentsByRelPos) => {
        if (!canStartComment) return;
        const wanted = [];
        for (const key of Object.keys(commentsByRelPos || {})) {
            const text = threadToCopyText(commentThreads[commentsByRelPos[key]]);
            if (!text) continue;
            const comma = key.indexOf(",");
            const cellRef = getCellId(targetRow + Number(key.slice(0, comma)), targetCol + Number(key.slice(comma + 1)));
            wanted.push({ threadId: newThreadId(), sheetName, cellRef, text });
        }
        if (!wanted.length) return;
        if (wanted.length > MAX_COPIED_COMMENTS) toast.info(`Only the first ${MAX_COPIED_COMMENTS} comments were copied along with the cells.`);
        const batch = wanted.slice(0, MAX_COPIED_COMMENTS);
        const forMeetingId = meetingId;
        const pastedCells = sheetsRef.current[sheetName]?.cells || {};
        const pasted = new Map(batch.map((item) => [item.threadId, { cellRef: item.cellRef, cell: pastedCells[item.cellRef] }]));

        const result = await createCommentThreads(batch);
        if (!result?.threads?.length || prevIdsRef.current.meetingId !== forMeetingId) return;
        updateSheets((next) => {
            const sheet = next[sheetName];
            if (!sheet) return;
            const now = plainOf(sheet.cells);
            for (const thread of result.threads) {
                const at = pasted.get(thread.id);
                if (!at || now[at.cellRef] !== at.cell) continue;
                if (!sheet.commentAnchors) sheet.commentAnchors = {};
                sheet.commentAnchors[at.cellRef] = thread.id;
            }
        });
    }, [canStartComment, commentThreads, meetingId, createCommentThreads, updateSheets]);

    // Pastes what was copied in the grid, formulas and formatting and all, with its
    // top-left cell on the selection's. The cells it lands on become what was copied,
    // blank where that was blank, and take its conditional formatting; a cut also
    // empties where it came from and takes the comments along. Only the cells that
    // exist are visited, so whole rows and columns cost what they hold.
    const handlePaste = useCallback(() => {
        if (!clipboard || !selectionBounds) return;
        if (clipboard.kind === "media") {
            if (readOnly) return;
            if (isSheetReadOnly) { toast.info("This is a PivotTable — edit the source data instead."); return; }
            const cut = clipboard.type === "cut";
            const sameSheet = clipboard.sourceSheetName === activeSheetName;
            // Pasted next to the item selected here, if one is (so pasting again and
            // again fans the copies out), otherwise on the active cell. A cut pasted
            // while its own original is still selected just stays where it was.
            const beside = selectedMediaId ? media.find((m) => m.id === selectedMediaId) || null : null;
            const placed = placeStandaloneMedia(clipboard.item, {
                row: selectionBounds.minRow, col: selectionBounds.minCol, beside,
                nudge: cut && sameSheet && beside?.id === clipboard.sourceId ? 0 : MEDIA_PASTE_NUDGE,
                maxRow: GRID_MAX_ROWS - 1, maxCol: GRID_MAX_COLS - 1, newId: newMediaId,
            });
            // One commit, so that one undo puts a cut back on the sheet it came from.
            updateSheets((workbook) => {
                const sheet = workbook[activeSheetName];
                if (!sheet) return;
                const fromSheet = sameSheet ? sheet : workbook[clipboard.sourceSheetName];
                if (cut && fromSheet?.media && !fromSheet.pivotConfig) {
                    const kept = removeMediaByIds(fromSheet.media, [clipboard.sourceId]);
                    if (kept !== fromSheet.media) fromSheet.media = kept;
                }
                if (!sheet.media) sheet.media = [];
                sheet.media.push(placed);
            });
            setSelectedMediaId(placed.id);
            if (cut) setClipboard(null);
            return;
        }
        const targetRow = selectionBounds.minRow, targetCol = selectionBounds.minCol;
        const src = clipboard.sourceBounds;
        const rowOffset = targetRow - src.minRow;
        const colOffset = targetCol - src.minCol;
        const target = { minRow: targetRow, maxRow: targetRow + clipboard.height - 1, minCol: targetCol, maxCol: targetCol + clipboard.width - 1 };
        const cut = clipboard.type === "cut";
        const sameSheet = clipboard.sourceSheetName === activeSheetName;

        if (isSheetReadOnly) return;
        updateSheets((workbook) => {
            const sheet = workbook[activeSheetName];
            if (!sheet) return;
            // The sheet the cells were copied on — another one by now, perhaps, or gone.
            const fromSheet = sameSheet ? sheet : workbook[clipboard.sourceSheetName];
            const moveFrom = cut && fromSheet && !fromSheet.pivotConfig ? fromSheet : null;
            const next = sheet.cells;
            // The source is emptied before anything is written, since a cut may land
            // partly on itself.
            if (moveFrom) clearCellBlock(moveFrom.cells, plainOf(moveFrom.cells), src);
            clearCellBlock(next, plainOf(next), target);
            for (const key of Object.keys(clipboard.cellsByRelPos)) {
                const sourceCell = clipboard.cellsByRelPos[key];
                const comma = key.indexOf(",");
                const targetId = getCellId(targetRow + Number(key.slice(0, comma)), targetCol + Number(key.slice(comma + 1)));
                const sourceIsFormula = typeof sourceCell.value === "string" && sourceCell.value.trim().startsWith("=");
                const newValue = sourceIsFormula ? adjustFormula(sourceCell.value, rowOffset, colOffset) : sourceCell.value;
                next[targetId] = { ...sourceCell, value: newValue };
            }

            // Merged cells go where the cells go: the ones the block lands on are
            // replaced by those copied, and a cut takes them away from where they were.
            const block = (b) => ({ row: b.minRow, col: b.minCol, height: clipboard.height, width: clipboard.width });
            if (moveFrom) moveFrom.merges = mergesAfterPaste(plainOf(moveFrom.merges) || [], [], block(src));
            sheet.merges = mergesAfterPaste(plainOf(sheet.merges) || [], clipboard.merges || [], block(target));

            // Conditional formatting goes where the cells go: stretched over them on
            // the same sheet, copied as rules of its own on another.
            const rules = normalizeRules(plainOf(sheet.conditionalRules));
            if (sameSheet) {
                let stamped = stampRules(rules, src, target);
                if (moveFrom && stamped.length) stamped = clearRulesFromBounds(stamped, subtractBounds(src, target));
                if (stamped !== rules) sheet.conditionalRules = stamped;
            } else if (fromSheet) {
                const fromRules = normalizeRules(plainOf(fromSheet.conditionalRules));
                const stamped = stampRules(rules, src, target, fromRules);
                if (stamped !== rules) sheet.conditionalRules = stamped;
                if (moveFrom && fromRules.length) moveFrom.conditionalRules = clearRulesFromBounds(fromRules, [src]);
            }

            // The pictures, shapes and videos on the copied cells go where the cells
            // go (a cut's originals taken away first, since it may land partly on
            // itself); those already where they land stay, as in Excel. A copy pasted
            // back onto itself changes nothing, so adds no second set on top.
            if (clipboard.media?.length && (cut || !sameSheet || rowOffset !== 0 || colOffset !== 0)) {
                if (moveFrom?.media) {
                    const kept = removeMediaByIds(moveFrom.media, clipboard.media.map((m) => m.sourceId));
                    if (kept !== moveFrom.media) moveFrom.media = kept;
                }
                sheet.media = pasteRangeMedia(sheet.media, clipboard.media, {
                    row: targetRow, col: targetCol, maxRow: GRID_MAX_ROWS - 1, maxCol: GRID_MAX_COLS - 1, newId: newMediaId,
                });
            }

            // A move takes the cells' comments along (a copy gives the new cells
            // comments of their own — see pasteCopiedComments).
            if (!moveFrom) return;
            const anchors = plainOf(moveFrom.commentAnchors);
            if (sameSheet) {
                const moved = anchors && moveCommentAnchorBlock(anchors, src, rowOffset, colOffset);
                if (moved && moved !== anchors) sheet.commentAnchors = moved;
                return;
            }
            const moving = commentAnchorsInBlock(anchors, src);
            const there = plainOf(sheet.commentAnchors);
            const landed = dropCommentAnchorBlock(there, target);
            if (Object.keys(moving).length === 0) {
                if (there && landed !== there) sheet.commentAnchors = landed;
                return;
            }
            moveFrom.commentAnchors = dropCommentAnchorBlock(anchors, src);
            const withMoved = { ...landed };
            for (const key of Object.keys(moving)) {
                const comma = key.indexOf(",");
                withMoved[getCellId(targetRow + Number(key.slice(0, comma)), targetCol + Number(key.slice(comma + 1)))] = moving[key];
            }
            sheet.commentAnchors = withMoved;
        });

        setSelection({
            start: getCellId(targetRow, targetCol),
            end: getCellId(targetRow + clipboard.height - 1, targetCol + clipboard.width - 1)
        });
        if (cut) setClipboard(null);
        else pasteCopiedComments(activeSheetName, targetRow, targetCol, clipboard.commentsByRelPos);
    }, [clipboard, selectionBounds, updateSheets, activeSheetName, isSheetReadOnly, setSelection, pasteCopiedComments, readOnly, selectedMediaId, media]);

    // Pastes cells copied in another program (Excel, Google Sheets, a text editor),
    // read from the clipboard's text: one line per row, tabs between cells. Values go
    // in exactly as if typed, so numbers, dates and formulas are understood the same
    // way, and each cell keeps the formatting it already has. Starts at the top-left
    // of the selection and grows the sheet if the block runs past its edge; a single
    // value fills the whole selection, as in Excel. One undo step.
    //
    // `html` is the table the same copy put on the clipboard, if it did. The cells'
    // look is taken from it — colours, fonts, borders, alignment, wrap, number format —
    // on top of the formatting each cell has, and so are its merged cells (replacing
    // any the pasted block overlaps, as in Excel) and the shapes Excel drew over it,
    // provided it has exactly the rows and columns the text has. The values always
    // come from the text.
    const pasteExternalText = useCallback((text, html = "") => {
        if (!selectionBounds) return;
        if (isSheetReadOnly) { if (!readOnly) toast.info("This is a PivotTable — edit the source data instead."); return; }
        const rows = parseDelimitedText(text);
        const { height, width } = gridSize(rows);
        if (height === 0 || width === 0) return;
        const single = height === 1 && width === 1;
        const targetRow = selectionBounds.minRow, targetCol = selectionBounds.minCol;
        const outHeight = single ? selectionBounds.maxRow - targetRow + 1 : height;
        const outWidth = single ? selectionBounds.maxCol - targetCol + 1 : width;
        if (outHeight * outWidth > MAX_PASTE_CELLS) {
            toast.error(`That is ${(outHeight * outWidth).toLocaleString()} cells — too many to paste at once (the limit is ${MAX_PASTE_CELLS.toLocaleString()}). Paste it in smaller blocks, or import the file.`);
            return;
        }
        const read = html && height * width <= MAX_STYLED_PASTE_CELLS ? readClipboardHtmlStyles(html) : null;
        const matched = read && read.height === height && read.width === width ? read : null;
        const styles = matched ? matched.styles : null;
        // A single value filling a selection doesn't bring its table's layout along.
        const layout = matched && !single ? matched : null;

        updateSheets((workbook) => {
            const sheet = workbook[activeSheetName];
            if (!sheet) return;
            if (targetRow + outHeight > sheet.rowCount) sheet.rowCount = targetRow + outHeight;
            if (targetCol + outWidth > sheet.columnCount) sheet.columnCount = targetCol + outWidth;
            const next = sheet.cells;
            for (let r = 0; r < outHeight; r++) {
                const sourceRow = single ? rows[0] : rows[r];
                for (let c = 0; c < outWidth; c++) {
                    const value = (single ? sourceRow[0] : sourceRow[c]) ?? "";
                    const style = styles ? pastedCellStyle(styles[single ? 0 : r][single ? 0 : c]) : null;
                    const id = getCellId(targetRow + r, targetCol + c);
                    const existing = next[id];
                    if (!existing && !style && value === "") continue;
                    const merged = { ...existing, ...style, value };
                    // A line break inside a value turns on Wrap Text, as typing one does.
                    if (value.includes("\n") && !isFormula(value)) merged.wrap = true;
                    if (isBlankCell(merged)) delete next[id]; else next[id] = merged;
                }
            }
            if (layout) {
                sheet.merges = mergesAfterPaste(plainOf(sheet.merges) || [], layout.merges, { row: targetRow, col: targetCol, height: outHeight, width: outWidth });
                const shapes = shapesForPaste(layout, {
                    row: targetRow, col: targetCol, minSize: MEDIA_MIN_SIZE,
                    widthOf: (col) => sheet.columnWidths?.[col] || DEFAULT_COLUMN_WIDTH,
                    heightOf: (row) => sheet.rowHeights?.[row] || contentHeights[row] || DEFAULT_ROW_HEIGHT,
                });
                if (shapes.length) {
                    if (!sheet.media) sheet.media = [];
                    for (const shape of shapes) sheet.media.push({ id: newMediaId(), ...shape });
                }
            }
        });
        if (layout?.skippedPictures) {
            const n = layout.skippedPictures;
            toast.info(`${n} picture${n === 1 ? " wasn't" : "s weren't"} pasted — Excel doesn't share pictures with the browser. Add ${n === 1 ? "it" : "them"} with Insert > Picture.`);
        }

        setSelectedMediaId(null);
        setSelection({ start: getCellId(targetRow, targetCol), end: getCellId(targetRow + outHeight - 1, targetCol + outWidth - 1) });
        // Something else has been copied since: a pending cut here is off.
        setClipboard((c) => (c?.type === "cut" ? null : c));
    }, [selectionBounds, isSheetReadOnly, readOnly, updateSheets, activeSheetName, setSelection, contentHeights]);

    // The Paste buttons. There is no paste event to read from here, so: what was
    // copied in the grid if anything was, otherwise the system clipboard's text where
    // the browser lets a page read it.
    const pasteFromButton = useCallback(async () => {
        if (clipboard) { handlePaste(); return; }
        let text = "";
        try {
            text = (await navigator.clipboard?.readText?.()) || "";
        } catch {
            text = "";
        }
        if (text !== "") pasteExternalText(text);
        else toast.info("Nothing copied here yet. To paste from another program, press Ctrl+V.");
    }, [clipboard, handlePaste, pasteExternalText]);

    const activateFormatPainter = useCallback(() => {
        const { value, ...styles } = cells[activeCell] || {};
        setFormatPainterStyle(styles);
    }, [cells, activeCell]);

    // Copy, cut and paste, through the browser's own clipboard events — the one route
    // to the system clipboard that works on any page without asking permission.
    useEffect(() => {
        // Someone typing in a field — the formula bar, a ribbon box, a comment,
        // another form on the page — is copying and pasting text there, not cells.
        const inField = (el) => !!el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);

        const onCopyOrCut = (e) => {
            const active = document.activeElement;
            if (inField(active) || !rootRef.current?.contains(active)) return;
            const type = e.type === "cut" ? "cut" : "copy";
            if (type === "cut" && readOnly) return;
            pendingClipEvent.current = null;
            if (copySelection(type, e.clipboardData)) e.preventDefault();
        };

        // What a paste is, in order:
        //   1. the grid's own copy, still on the clipboard   formulas and formatting, as before
        //   2. text from anywhere else                       cells, by rows and tabs, with the
        //                                                    colours of its HTML table if it has one
        //   3. a picture and no text                         a floating image
        // Text comes before pictures because a spreadsheet copies its cells as both:
        // Excel puts a picture of them on the clipboard next to their text.
        const onPaste = (e) => {
            if (readOnly || !e.clipboardData) return;
            const active = document.activeElement;
            if (inField(active)) return;
            if (active && active !== document.body && !rootRef.current?.contains(active)) return;

            const text = e.clipboardData.getData("text/plain");
            const html = e.clipboardData.getData("text/html");
            // Development aid: with localStorage "excelClone.captureClipboard" set to "1",
            // each paste's raw text and HTML is kept in window.__excelCloneClipboard, to
            // save as a test sample (server/test/fixtures/excel-clipboard).
            if (import.meta.env?.DEV) {
                try {
                    if (localStorage.getItem("excelClone.captureClipboard") === "1") {
                        window.__excelCloneClipboard = { text, html, types: [...(e.clipboardData.types || [])] };
                        console.info("Clipboard captured: copy(JSON.stringify(window.__excelCloneClipboard)) to save it.");
                    }
                } catch { /* storage blocked: nothing to capture */ }
            }
            if (clipboard && isOwnClip(ownClipRef.current, { text, html })) {
                e.preventDefault();
                handlePaste();
                return;
            }
            if (text !== "") {
                e.preventDefault();
                pasteExternalText(text, html);
                return;
            }
            const items = e.clipboardData.items || [];
            for (let i = 0; i < items.length; i++) {
                if (items[i].type.indexOf("image") === -1) continue;
                const file = items[i].getAsFile();
                if (!file) continue;
                e.preventDefault();
                handleInsertMediaFile("image", file);
                return;
            }
            // Nothing usable on the system clipboard: whatever was copied here.
            if (clipboard) {
                e.preventDefault();
                handlePaste();
            }
        };

        window.addEventListener("copy", onCopyOrCut);
        window.addEventListener("cut", onCopyOrCut);
        window.addEventListener("paste", onPaste);
        return () => {
            window.removeEventListener("copy", onCopyOrCut);
            window.removeEventListener("cut", onCopyOrCut);
            window.removeEventListener("paste", onPaste);
        };
    }, [clipboard, copySelection, handlePaste, pasteExternalText, handleInsertMediaFile, readOnly]);

    // Ctrl+C / Ctrl+X are left to the browser so that it raises the copy or cut event
    // handled above. Should that event not come (a browser that only raises it for
    // selected text), the copy is made anyway a moment later.
    const expectClipboardEvent = useCallback((type) => {
        pendingClipEvent.current = type;
        setTimeout(() => {
            if (pendingClipEvent.current !== type) return;
            pendingClipEvent.current = null;
            copySelectionRef.current(type);
        }, 80);
    }, []);

    const handleCellMouseDown = useCallback((cellId, e) => {
        // Point mode: while typing a formula, clicking another cell inserts its
        // reference instead of committing the edit and navigating away — matches
        // Excel's click-to-build-a-formula behavior. Clicking back into the cell
        // actually being edited (editingCell === cellId) is a normal text-cursor
        // click, not a reference insert.
        // A plain click replaces the reference the last click put in. As in Excel,
        // Ctrl+click keeps it and adds the new cell after a comma, and Shift+click
        // stretches it into a range from its first cell to this one.
        if (editingCell && editingCell !== cellId && editValue.trim().startsWith("=")) {
            // Keep the focus in the editor: left to itself the mousedown focuses
            // the grid, and the editor's blur would commit the formula half-typed.
            e?.preventDefault();
            const range = formulaInsertRange.current;
            isPointingFormula.current = true;
            if (e?.shiftKey && range) {
                const anchor = editValue.slice(range.start, range.end).split(":")[0];
                pointModeAnchor.current = anchor;
                insertFormulaReference(anchor === cellId ? cellId : `${anchor}:${cellId}`);
                return;
            }
            pointModeAnchor.current = cellId;
            if (e?.ctrlKey || e?.metaKey) {
                const at = range ? range.end : cursorPosRef.current.end;
                formulaInsertRange.current = null;
                cursorPosRef.current = { start: at, end: at };
                const needsComma = !/[=(,;+\-*/^&<>:]$/.test(editValue.slice(0, at).trimEnd());
                insertFormulaReference(cellId, needsComma ? "," : "");
                return;
            }
            insertFormulaReference(cellId);
            return;
        }
        if (editingCell && editingCell !== cellId) commitEdit();
        // Right-click opens the cell menu. On a cell that is already selected it
        // leaves the selection alone, so the menu acts on what was selected.
        if (e?.button === 2) {
            const ref = parseCellRef(cellId);
            const inSelection = !!ref && allSelectionBounds.some((b) => ref.row >= b.minRow && ref.row <= b.maxRow && ref.col >= b.minCol && ref.col <= b.maxCol);
            if (!inSelection) {
                setSelectedMediaId(null);
                setActiveCell(cellId);
                setSelection({ start: cellId, end: cellId });
            }
            return;
        }
        if (formatPainterStyle) {
            mutateActiveCells((next) => {
                const merged = { ...(next[cellId] || {}), ...formatPainterStyle };
                if (isBlankCell(merged)) delete next[cellId]; else next[cellId] = merged;
            });
            setFormatPainterStyle(null);
            return;
        }
        isSelecting.current = true;
        setSelectedMediaId(null);
        // Shift+click: stretch the active range to this cell; the active cell
        // and any other Ctrl-selected ranges stay as they are.
        if (e?.shiftKey) {
            e.preventDefault(); // no native text selection across the cells
            gridContainerRef.current?.focus();
            setSelectionRaw((prev) => ({ start: prev.start, end: cellId }));
            return;
        }
        if (e?.ctrlKey || e?.metaKey) {
            const isSingle = (r) => r.start === cellId && r.end === cellId;
            // Ctrl+click on an already-selected lone cell deselects it (as long
            // as another range remains to fall back on).
            if (extraRanges.length && isSingle(selection)) {
                const fallback = extraRanges[extraRanges.length - 1];
                isSelecting.current = false;
                setExtraRanges(extraRanges.slice(0, -1));
                setSelectionRaw(fallback);
                setActiveCell(fallback.start);
                return;
            }
            if (extraRanges.some(isSingle)) {
                isSelecting.current = false;
                setExtraRanges(extraRanges.filter((r) => !isSingle(r)));
                return;
            }
            setExtraRanges([...extraRanges, selection]);
            setActiveCell(cellId);
            setSelectionRaw({ start: cellId, end: cellId });
            return;
        }
        setActiveCell(cellId);
        setSelection({ start: cellId, end: cellId });
    }, [editingCell, editValue, commitEdit, formatPainterStyle, mutateActiveCells, insertFormulaReference, selection, extraRanges, setSelection, allSelectionBounds]);

    const handleFillHandleMouseDown = useCallback((e) => {
        e.stopPropagation();
        e.preventDefault();
        if (editingCell) commitEdit();
        if (!selectionBounds) return;
        fillSourceRange.current = selectionBounds;
        isFilling.current = true;
        setFillPreview({ axis: null, extraCount: 0 });
    }, [editingCell, commitEdit, selectionBounds]);

    const handleCellMouseEnter = useCallback((cellId, e) => {
        const ref = parseCellRef(cellId);
        if (!isScrollingRef.current) setHoveredCell(ref);

        if (isPointingFormula.current && e.buttons === 1 && pointModeAnchor.current) {
            const anchor = pointModeAnchor.current;
            insertFormulaReference(anchor === cellId ? cellId : `${anchor}:${cellId}`);
            return;
        }

        if (isFilling.current && e.buttons === 1) {
            const src = fillSourceRange.current;
            if (!src || !ref) return;
            setFillPreview(fillPreviewTo(src, ref.row, ref.col, rowCount, columnCount));
            return;
        }
        if (isSelecting.current && e.buttons === 1) {
            setSelectionRaw((prev) => ({ ...prev, end: cellId }));
        }
    }, [rowCount, columnCount, insertFormulaReference]);

    // Fills the row/column extension implied by the current drag, copying
    // formatting from and (for a single formula source) shifting relative
    // refs off the cell each new cell's position maps back to under a
    // repeating pattern of the original selection's length. Numbers continue
    // as a series (extrapolateSeries), and so does text Excel would continue —
    // weekdays, months, dates, quarters, "Item 1" (continueTextSeries); any
    // other text is copied.
    const applyFill = useCallback(() => {
        if (!fillPreview || !fillPreview.axis || fillPreview.extraCount <= 0) { setFillPreview(null); return; }
        const src = fillSourceRange.current;
        if (!src) { setFillPreview(null); return; }
        const { minRow, maxRow, minCol, maxCol } = src;
        const { axis, extraCount } = fillPreview;
        const filled = axis === "vertical"
            ? { minRow: maxRow + 1, maxRow: maxRow + extraCount, minCol, maxCol }
            : { minRow, maxRow, minCol: maxCol + 1, maxCol: maxCol + extraCount };

        if (!isSheetReadOnly) updateSheets((workbook) => {
            const sheet = workbook[activeSheetName];
            if (!sheet) return;
            const sheetCells = sheet.cells;
            const isNumericSource = (sourceCells) => sourceCells.length > 0 && sourceCells.every((c) => {
                const v = c?.value;
                return v !== undefined && v !== null && v !== "" && !isNaN(Number(v)) && !(typeof v === "string" && v.trim().startsWith("="));
            });

            if (axis === "vertical") {
                const patternLen = maxRow - minRow + 1;
                for (let col = minCol; col <= maxCol; col++) {
                    const sourceCellsForCol = [];
                    for (let r = minRow; r <= maxRow; r++) sourceCellsForCol.push(sheetCells[getCellId(r, col)]);
                    const seriesValues = isNumericSource(sourceCellsForCol)
                        ? extrapolateSeries(sourceCellsForCol.map((c) => c.value), extraCount)
                        : continueTextSeries(sourceCellsForCol.map((c) => c?.value), extraCount);

                    for (let i = 1; i <= extraCount; i++) {
                        const targetRow = maxRow + i;
                        const targetId = getCellId(targetRow, col);
                        const sourceRow = minRow + ((i - 1) % patternLen);
                        const sourceCell = sheetCells[getCellId(sourceRow, col)] || {};
                        const sourceIsFormula = typeof sourceCell.value === "string" && sourceCell.value.trim().startsWith("=");

                        let newValue;
                        if (sourceIsFormula) newValue = adjustFormula(sourceCell.value, targetRow - sourceRow, 0);
                        else if (seriesValues) newValue = seriesValues[i - 1];
                        else newValue = sourceCell.value ?? "";

                        sheetCells[targetId] = withFilledValue(sourceCell, newValue);
                    }
                }
            } else {
                const patternLen = maxCol - minCol + 1;
                for (let row = minRow; row <= maxRow; row++) {
                    const sourceCellsForRow = [];
                    for (let c = minCol; c <= maxCol; c++) sourceCellsForRow.push(sheetCells[getCellId(row, c)]);
                    const seriesValues = isNumericSource(sourceCellsForRow)
                        ? extrapolateSeries(sourceCellsForRow.map((c) => c.value), extraCount)
                        : continueTextSeries(sourceCellsForRow.map((c) => c?.value), extraCount);

                    for (let i = 1; i <= extraCount; i++) {
                        const targetCol = maxCol + i;
                        const targetId = getCellId(row, targetCol);
                        const sourceCol = minCol + ((i - 1) % patternLen);
                        const sourceCell = sheetCells[getCellId(row, sourceCol)] || {};
                        const sourceIsFormula = typeof sourceCell.value === "string" && sourceCell.value.trim().startsWith("=");

                        let newValue;
                        if (sourceIsFormula) newValue = adjustFormula(sourceCell.value, 0, targetCol - sourceCol);
                        else if (seriesValues) newValue = seriesValues[i - 1];
                        else newValue = sourceCell.value ?? "";

                        sheetCells[targetId] = withFilledValue(sourceCell, newValue);
                    }
                }
            }

            // The filled cells take the conditional formatting of the cells they
            // were filled from, as they take everything else.
            const rules = normalizeRules(plainOf(sheet.conditionalRules));
            const stamped = stampRules(rules, src, filled);
            if (stamped !== rules) sheet.conditionalRules = stamped;
        });

        setSelection(
            axis === "vertical"
                ? { start: getCellId(minRow, minCol), end: getCellId(maxRow + extraCount, maxCol) }
                : { start: getCellId(minRow, minCol), end: getCellId(maxRow, maxCol + extraCount) }
        );
        setFillPreview(null);
    }, [fillPreview, updateSheets, activeSheetName, isSheetReadOnly]);

    const applyFillRef = useRef(applyFill);
    useEffect(() => { applyFillRef.current = applyFill; }, [applyFill]);

    const fillPreviewCellIds = useMemo(() => {
        if (!fillPreview || !fillPreview.axis || fillPreview.extraCount <= 0) return new Set();
        const src = fillSourceRange.current;
        if (!src) return new Set();
        const ids = [];
        if (fillPreview.axis === "vertical") {
            for (let r = src.maxRow + 1; r <= src.maxRow + fillPreview.extraCount; r++) {
                for (let c = src.minCol; c <= src.maxCol; c++) ids.push(getCellId(r, c));
            }
        } else {
            for (let c = src.maxCol + 1; c <= src.maxCol + fillPreview.extraCount; c++) {
                for (let r = src.minRow; r <= src.maxRow; r++) ids.push(getCellId(r, c));
            }
        }
        return new Set(ids);
    }, [fillPreview]);

    useEffect(() => {
        const onMouseUp = () => {
            isSelecting.current = false;
            isSelectingRowHeader.current = false;
            isSelectingColHeader.current = false;
            headerSelectAnchor.current = null;
            isPointingFormula.current = false;
            pointModeAnchor.current = null;
            if (isFilling.current) {
                isFilling.current = false;
                applyFillRef.current();
            }
        };
        window.addEventListener("mouseup", onMouseUp);
        return () => window.removeEventListener("mouseup", onMouseUp);
    }, []);

    // Drag-selecting — or dragging the fill handle — to (or past) the grid's
    // edge keeps scrolling that way and extends the selection (or the fill) to
    // the cell under the pointer, like Excel. There is no end to drag into: the
    // drawn grid keeps going past the selection or the fill (see rowCount), and
    // nothing is saved until the fill or whatever acts on the selection writes.
    const dragScrollState = useRef(null);
    dragScrollState.current = { rowOffsets, colOffsets, rowCount, columnCount, zoom, freezeRows, freezeCols };
    useEffect(() => {
        let pointer = null, timer = null;
        const stop = () => { clearInterval(timer); timer = null; };
        const tick = () => {
            const el = gridContainerRef.current;
            const state = dragScrollState.current;
            if (!el || !pointer || !(isSelecting.current || isFilling.current)) { stop(); return; }
            const rect = el.getBoundingClientRect();
            const headerRight = rect.left + ROW_HEADER_WIDTH * state.zoom;
            const headerBottom = rect.top + HEADER_ROW_HEIGHT * state.zoom;
            const dx = pointer.x > rect.right - DRAG_SCROLL_EDGE ? 1 : pointer.x < headerRight ? -1 : 0;
            const dy = pointer.y > rect.bottom - DRAG_SCROLL_EDGE ? 1 : pointer.y < headerBottom ? -1 : 0;
            if (!dx && !dy) return;

            el.scrollLeft += dx * DRAG_SCROLL_STEP_X;
            el.scrollTop += dy * DRAG_SCROLL_STEP_Y;

            // The cell under the pointer, held just inside the visible grid. Over
            // a frozen pane that is the frozen cell itself: the scroll doesn't move it.
            const x = clamp(pointer.x, headerRight + 1, rect.right - DRAG_SCROLL_EDGE);
            const y = clamp(pointer.y, headerBottom + 1, rect.bottom - DRAG_SCROLL_EDGE);
            const { sheetX, sheetY } = unprojectViewportPoint((x - rect.left) / state.zoom, (y - rect.top) / state.zoom, {
                scrollLeft: el.scrollLeft,
                scrollTop: el.scrollTop,
                freezeX: state.freezeCols > 0 ? state.colOffsets[state.freezeCols] : null,
                freezeY: state.freezeRows > 0 ? state.rowOffsets[state.freezeRows] : null,
            });
            const col = clamp(bandIndexForPixel(state.colOffsets, sheetX), 0, state.columnCount - 1);
            const row = clamp(bandIndexForPixel(state.rowOffsets, sheetY), 0, state.rowCount - 1);
            if (isFilling.current) {
                const src = fillSourceRange.current;
                if (!src) return;
                const next = fillPreviewTo(src, row, col, state.rowCount, state.columnCount);
                setFillPreview((prev) => (prev && prev.axis === next.axis && prev.extraCount === next.extraCount ? prev : next));
                return;
            }
            const id = getCellId(row, col);
            setSelectionRaw((prev) => (prev.end === id ? prev : { ...prev, end: id }));
        };
        const onMouseMove = (e) => {
            if (!(isSelecting.current || isFilling.current) || e.buttons !== 1) { pointer = null; return; }
            pointer = { x: e.clientX, y: e.clientY };
            if (!timer) timer = setInterval(tick, DRAG_SCROLL_INTERVAL_MS);
        };
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", stop);
        return () => {
            window.removeEventListener("mousemove", onMouseMove);
            window.removeEventListener("mouseup", stop);
            stop();
        };
    }, []);

    // Header selections explicitly take keyboard focus (header mousedown is
    // preventDefault-ed so a drag doesn't start a text selection, which also
    // skips the browser's own focus move) so Delete/Backspace reach
    // handleKeyDown. They also drop any selected media item, which that
    // handler would otherwise delete instead of the selected cells' contents.
    // `extend` spans from headerSelectAnchor for a drag across headers.
    // `additive` (Ctrl+click on a header) keeps the current ranges and adds
    // this row/column as a new active range.
    const selectRow = useCallback((rowIdx, extend = false, additive = false) => {
        if (editingCell) commitEdit();
        const anchorRow = extend && headerSelectAnchor.current !== null ? headerSelectAnchor.current : rowIdx;
        const start = getCellId(Math.min(anchorRow, rowIdx), 0);
        const end = getCellId(Math.max(anchorRow, rowIdx), GRID_MAX_COLS - 1);
        setSelectedMediaId(null);
        setActiveCell(start);
        if (additive) setExtraRanges((prev) => [...prev, selection]);
        if (extend || additive) setSelectionRaw({ start, end });
        else setSelection({ start, end });
        gridContainerRef.current?.focus();
    }, [editingCell, commitEdit, selection, setSelection]);

    const selectColumn = useCallback((colIdx, extend = false, additive = false) => {
        if (editingCell) commitEdit();
        const anchorCol = extend && headerSelectAnchor.current !== null ? headerSelectAnchor.current : colIdx;
        const start = getCellId(0, Math.min(anchorCol, colIdx));
        const end = getCellId(GRID_MAX_ROWS - 1, Math.max(anchorCol, colIdx));
        setSelectedMediaId(null);
        setActiveCell(start);
        if (additive) setExtraRanges((prev) => [...prev, selection]);
        if (extend || additive) setSelectionRaw({ start, end });
        else setSelection({ start, end });
        gridContainerRef.current?.focus();
    }, [editingCell, commitEdit, selection, setSelection]);

    const selectAllCells = useCallback(() => {
        if (editingCell) commitEdit();
        const start = getCellId(0, 0);
        const end = getCellId(GRID_MAX_ROWS - 1, GRID_MAX_COLS - 1);
        setSelectedMediaId(null);
        setActiveCell(start);
        setSelection({ start, end });
        gridContainerRef.current?.focus();
    }, [editingCell, commitEdit]);

    // Right-click on a header opens the grid menu for that row/column. On one
    // that is already part of a whole-row/column selection it leaves the
    // selection alone, so the menu acts on everything that was selected.
    const handleRowHeaderMouseDown = useCallback((rowIdx, e) => {
        if (e.button === 2) {
            const inSelection = allSelectionBounds.some((b) => b.minCol === 0 && b.maxCol === columnCount - 1 && rowIdx >= b.minRow && rowIdx <= b.maxRow);
            if (!inSelection) selectRow(rowIdx);
            return;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        headerSelectAnchor.current = rowIdx;
        isSelectingRowHeader.current = true;
        selectRow(rowIdx, false, e.ctrlKey || e.metaKey);
    }, [selectRow, allSelectionBounds, columnCount]);

    const handleRowHeaderMouseEnter = useCallback((rowIdx) => {
        if (isSelectingRowHeader.current) selectRow(rowIdx, true);
    }, [selectRow]);

    const handleColHeaderMouseDown = useCallback((colIdx, e) => {
        if (e.button === 2) {
            const inSelection = allSelectionBounds.some((b) => b.minRow === 0 && b.maxRow === rowCount - 1 && colIdx >= b.minCol && colIdx <= b.maxCol);
            if (!inSelection) selectColumn(colIdx);
            return;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        headerSelectAnchor.current = colIdx;
        isSelectingColHeader.current = true;
        selectColumn(colIdx, false, e.ctrlKey || e.metaKey);
    }, [selectColumn, allSelectionBounds, rowCount]);

    const handleColHeaderMouseEnter = useCallback((colIdx) => {
        if (isSelectingColHeader.current) selectColumn(colIdx, true);
    }, [selectColumn]);

    const applyToSelection = useCallback((mutator) => {
        mutateActiveCells((next, sheet) => {
            const current = plainOf(next);
            allSelectionBounds.forEach((b, i) => {
                for (let r = b.minRow; r <= b.maxRow; r++) {
                    for (let c = b.minCol; c <= b.maxCol; c++) {
                        // A cell inside two overlapping ranges is handled once, by the first.
                        let seen = false;
                        for (let j = 0; j < i && !seen; j++) {
                            const p = allSelectionBounds[j];
                            seen = r >= p.minRow && r <= p.maxRow && c >= p.minCol && c <= p.maxCol;
                        }
                        if (seen) continue;
                        const id = getCellId(r, c);
                        const merged = mutator({ ...(current[id] || {}) }, id, sheet);
                        if (isBlankCell(merged)) {
                            if (current[id]) delete next[id];
                            continue;
                        }
                        for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
                        next[id] = merged;
                    }
                }
            });
        });
    }, [allSelectionBounds, mutateActiveCells]);

    // Excel's Delete/Backspace: clears cell contents but leaves formatting
    // (colors, borders, alignment, ...) in place, matching applyToSelection's
    // own blank-cell cleanup so a fully-cleared, unstyled cell drops out of
    // the sparse `cells` map entirely.
    const clearSelectedCells = useCallback(() => {
        applyToSelection((cell) => ({ ...cell, value: undefined }));
    }, [applyToSelection]);

    const activeCellData = cells[activeCell];

    // The selected shape, of any kind: what the Shape Format tab is for, and shows
    // for. Leaving the shape leaves the tab; selecting another one stays on it.
    // The picture, shape or video the grid's right-click menu is about, if any.
    const menuMediaItem = selectedMediaId ? media.find((m) => m.id === selectedMediaId) || null : null;
    const formatShape = selectedMediaId && !readOnly ? media.find((m) => m.id === selectedMediaId && m.type === "shape") || null : null;
    const hasFormatShape = !!formatShape;
    useEffect(() => { if (!hasFormatShape) setShapeTabOpen(false); }, [hasFormatShape]);
    const shownRibbonTab = shapeTabOpen && hasFormatShape ? "shape" : ribbonTab;
    const formatShapeIsLine = !!formatShape && !!(SHAPES_BY_KEY[formatShape.shape] || SHAPES_BY_KEY.rect).line;
    const applyShapeFormat = (patch) => {
        if (!formatShape) return;
        if (patch) handleUpdateMedia(formatShape.id, patch);
        else toast.info("A line is all outline: it has no fill, and can't go without its color.");
        focusGrid();
    };

    // While a shape that holds text is selected, the ribbon's font and alignment
    // controls show and change that text's style instead of the active cell's.
    const selectedShape = selectedMediaId ? media.find((m) => m.id === selectedMediaId && shapeTextInset(m)) || null : null;
    const textStyleSource = selectedShape ? { align: "center", ...selectedShape.textStyle } : activeCellData;
    const applyTextStyle = (mutator) => {
        if (!selectedShape) { applyToSelection(mutator); return; }
        if (readOnly) return;
        const set = Object.entries(mutator({ ...selectedShape.textStyle })).filter(([, value]) => value !== undefined && value !== false);
        handleUpdateMedia(selectedShape.id, { textStyle: set.length ? Object.fromEntries(set) : undefined });
    };

    // The characters a font change is for, when it is for part of a cell's text and
    // not the whole cell: the text that was selected in the editor when the ribbon
    // was reached for (richRangeRef), or that is selected in it right now (a
    // keyboard shortcut, which leaves the editor focused — the edit is ended first,
    // so the change shows). null when the change is for the selected cells as ever.
    const richTextTarget = () => {
        if (selectedShape || readOnly || isSheetReadOnly) return null;
        if (editingCell) {
            const el = activeEditInputRef.current;
            if (isEditingFormula || !el || document.activeElement !== el || el.selectionStart === el.selectionEnd || editValue === "") return null;
            const target = {
                sheet: activeSheetName, cellId: editingCell, text: editValue,
                start: Math.min(el.selectionStart, el.selectionEnd), end: Math.max(el.selectionStart, el.selectionEnd),
            };
            commitEdit();
            focusGrid();
            richRangeRef.current = target;
            return target;
        }
        const target = richRangeRef.current;
        if (!target || target.sheet !== activeSheetName || target.cellId !== activeCell || isMultiSelection) return null;
        return cells[target.cellId]?.value === target.text ? target : null;
    };
    // Applies a font change to those characters. `change` is the keys to set, or a
    // function of (the cell, its runs) that gives them — for a toggle, which has to
    // look at what the characters are now.
    const applyRichTextStyle = (target, change, fit = false) => {
        mutateActiveCells((next, sheet) => {
            const cell = next[target.cellId];
            if (!cell || cell.value !== target.text) return;
            const patch = typeof change === "function" ? change(cell, cellRuns(cell)) : change;
            const styled = withRunStyle(cell, target.start, target.end, patch);
            next[target.cellId] = fit ? fitToColumn(styled, target.cellId, sheet) : styled;
        });
    };
    // A font change for the whole of each selected cell (or the selected shape's
    // text): parts of a cell's text that had their own setting for `keys` give it up.
    // `id` and `sheet` are given for a cell, not for a shape.
    const applyFontStyle = (keys, mutator) => applyTextStyle((cell, id, sheet) => withoutRunKeys(mutator(cell, id, sheet), keys));
    // After a font change, a cell whose text no longer fits its column wraps, and
    // its row grows to show it, as with typed text (wrapsToFit, growRowToFit).
    const fitToColumn = (cell, id, sheet) => {
        const ref = id && parseCellRef(id);
        if (!ref || !sheet || mergeMap[id]) return cell;
        const width = columnWidths[ref.col] || DEFAULT_COLUMN_WIDTH;
        const fitted = wrapsToFit(cell, width) ? { ...cell, wrap: true } : cell;
        growRowToFit(sheet, ref.row, fitted, width);
        return fitted;
    };

    const toggleStyle = (key) => {
        const target = richTextTarget();
        if (target) {
            applyRichTextStyle(target, (cell, runs) => ({ [key]: !isRunStyleOn(runs, target.text.length, target.start, target.end, key, cell) }));
            return;
        }
        const currentlyOn = !!textStyleSource?.[key];
        applyFontStyle([key], (cell) => ({ ...cell, [key]: !currentlyOn }));
    };
    const setAlign = (align) => applyTextStyle((cell) => ({ ...cell, align }));
    const setValign = (valign) => applyTextStyle((cell) => ({ ...cell, valign }));
    const toggleWrap = () => {
        const currentlyOn = !!activeCellData?.wrap;
        applyToSelection((cell) => ({ ...cell, wrap: !currentlyOn }));
    };
    // Merges the current selection into one spanning cell (real colSpan/rowSpan,
    // not just alignment): the anchor (top-left) cell keeps its content and is
    // center-aligned; every other cell in the range is cleared, matching Excel's
    // own "merge discards the other cells' content" behavior. Clicking it again
    // on an already-merged range unmerges instead. Any existing merges that
    // overlap the new range are removed first so merges never overlap.
    const mergeCenter = () => {
        if (isSheetReadOnly) { toast.info("This is a PivotTable — edit the source data instead."); return; }
        if (!selectionBounds) return;
        if (hasMultipleRanges) { toast.error("Cannot merge multiple selections. Select a single block of cells."); return; }
        const { minRow, maxRow, minCol, maxCol } = selectionBounds;
        if (minRow === maxRow && minCol === maxCol) {
            setAlign("center");
            return;
        }
        const rangeStart = getCellId(minRow, minCol);
        const rangeEnd = getCellId(maxRow, maxCol);

        const existingExactMerge = merges.find((m) => m.start === rangeStart && m.end === rangeEnd);
        if (existingExactMerge) {
            updateSheets((next) => {
                const sheet = next[activeSheetName];
                sheet.merges = (sheet.merges || []).filter((m) => !(m.start === rangeStart && m.end === rangeEnd));
            });
            return;
        }

        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (!sheet.merges) sheet.merges = [];
            // Two rectangles share a cell exactly when they overlap on both axes.
            sheet.merges = sheet.merges.filter((m) => {
                const b = rangeBounds(m);
                return !b || b.maxRow < minRow || b.minRow > maxRow || b.maxCol < minCol || b.minCol > maxCol;
            });
            sheet.merges.push({ start: rangeStart, end: rangeEnd });

            const current = plainOf(sheet.cells);
            for (let r = minRow; r <= maxRow; r++) {
                for (let c = minCol; c <= maxCol; c++) {
                    const id = getCellId(r, c);
                    if (id !== rangeStart && current[id]) delete sheet.cells[id];
                }
            }
            const anchor = { ...(sheet.cells[rangeStart] || {}), align: "center", valign: sheet.cells[rangeStart]?.valign || "middle" };
            sheet.cells[rangeStart] = anchor;
            // Likewise only the top-left cell is left to carry a comment.
            const anchors = plainOf(sheet.commentAnchors);
            const kept = anchors && mergeCommentAnchors(anchors, selectionBounds);
            if (kept && kept !== anchors) sheet.commentAnchors = kept;
        });
        setActiveCell(rangeStart);
        setSelection({ start: rangeStart, end: rangeEnd });
    };
    // Unmerge Cells: drops every existing merge whose bounding box overlaps
    // the current selection, regardless of whether the selection exactly
    // matches a merge's own range — mirrors Excel's dedicated "Unmerge Cells"
    // command. (mergeCenter's own toggle above only unmerges on an exact
    // start/end match.) The freed-up cells keep whatever content they already
    // had (only the merge anchor ever holds content after a merge), so no
    // cell data needs clearing here.
    const unmergeCells = useCallback(() => {
        if (!selectionBounds) return;
        const { minRow, maxRow, minCol, maxCol } = selectionBounds;

        const intersecting = merges.filter((m) => {
            const s = parseCellRef(m.start), e = parseCellRef(m.end);
            if (!s || !e) return false;
            const mMinRow = Math.min(s.row, e.row), mMaxRow = Math.max(s.row, e.row);
            const mMinCol = Math.min(s.col, e.col), mMaxCol = Math.max(s.col, e.col);
            return minRow <= mMaxRow && maxRow >= mMinRow && minCol <= mMaxCol && maxCol >= mMinCol;
        });

        if (intersecting.length === 0) {
            toast.info("No merged cells found in selection");
            return;
        }

        const removeIds = new Set(intersecting.map((m) => `${m.start}:${m.end}`));
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            sheet.merges = (sheet.merges || []).filter((m) => !removeIds.has(`${m.start}:${m.end}`));
        });
        toast.success(`Unmerged ${intersecting.length} cell range${intersecting.length === 1 ? "" : "s"}`);
    }, [selectionBounds, merges, activeSheetName, updateSheets]);
    const setFontSize = (fontSize) => {
        const n = Number(fontSize);
        if (fontSize !== "" && fontSize != null && !(n >= 1 && n <= 409)) { toast.error("Font size must be a number between 1 and 409."); return; }
        const target = richTextTarget();
        if (target) { applyRichTextStyle(target, { fontSize: fontSize ? n : undefined }, true); return; }
        applyFontStyle(["fontSize"], (cell, id, sheet) => fitToColumn({ ...cell, fontSize: fontSize ? n : undefined }, id, sheet));
    };
    // Increase / Decrease Font Size step through the size list, like Excel.
    const stepFontSize = (dir) => {
        const current = textStyleSource?.fontSize || DEFAULT_FONT_SIZE;
        const next = dir > 0 ? FONT_SIZES.find((sz) => sz > current) : [...FONT_SIZES].reverse().find((sz) => sz < current);
        if (next) setFontSize(next);
    };
    const setUnderlineStyle = (kind) => {
        const target = richTextTarget();
        if (target) {
            applyRichTextStyle(target, (cell, runs) => ({ underline: isRunStyleOn(runs, target.text.length, target.start, target.end, "underline", cell) ? false : kind }));
            return;
        }
        const on = textStyleSource?.underline === kind || (kind === true && textStyleSource?.underline === true);
        applyFontStyle(["underline"], (cell) => ({ ...cell, underline: on ? undefined : kind }));
    };
    const adjustIndent = (delta) => applyToSelection((cell) => {
        const indent = Math.max(0, Math.min(MAX_INDENT, (cell.indent || 0) + delta));
        return { ...cell, indent: indent || undefined, align: indent && cell.align === "center" ? "left" : cell.align };
    });
    const setRotation = (rotation) => {
        const same = activeCellData?.rotation === rotation;
        applyToSelection((cell) => ({ ...cell, rotation: same ? undefined : rotation }));
    };
    // Home > Clear: formats keep only the value; all drops the cell entirely.
    const clearFormats = () => { if (guardEditable()) applyToSelection((cell) => ({ value: cell.value })); };
    const clearAll = () => { if (guardEditable()) applyToSelection(() => ({})); };
    const setFontFamily = (fontFamily) => {
        const target = richTextTarget();
        if (target) { applyRichTextStyle(target, { fontFamily: fontFamily || undefined }); return; }
        applyFontStyle(["fontFamily"], (cell) => ({ ...cell, fontFamily: fontFamily || undefined }));
    };
    const setBg = (bg) => applyToSelection((cell) => ({ ...cell, bg }));
    const setColor = (color) => {
        const target = richTextTarget();
        if (target) { applyRichTextStyle(target, { color }); return; }
        applyFontStyle(["color"], (cell) => ({ ...cell, color }));
    };
    // The ribbon's quick formats replace any format code set through Format Cells.
    const setNumberFormat = (fmt) => applyToSelection((cell) => ({ ...cell, numberFormat: fmt === "general" ? undefined : fmt, numberPattern: undefined }));
    const adjustDecimals = (delta) => applyToSelection((cell) => {
        const decimalPlaces = Math.max(0, (cell.decimalPlaces !== undefined ? cell.decimalPlaces : 2) + delta);
        return {
            ...cell,
            decimalPlaces,
            numberPattern: cell.numberPattern ? patternWithDecimals(cell.numberPattern, decimalPlaces) : undefined,
        };
    });
    const applyBorderPreset = (preset) => {
        if (!guardEditable() || !selectionBounds) return;
        const weight = preset.weight || borderWeight;
        if (preset.key === "none") { applyToSelection((cell) => ({ ...cell, border: undefined })); return; }
        if (preset.key === "all") { applyToSelection((cell) => ({ ...cell, border: { top: weight, bottom: weight, left: weight, right: weight } })); return; }
        const edges = preset.key === "outside" || preset.key === "thickOutside" ? ["top", "bottom", "left", "right"] : [preset.key];
        applyToSelection((cell, id) => {
            const { row, col } = parseCellRef(id);
            // Each selected range is outlined on its own perimeter.
            const onEdge = { top: false, bottom: false, left: false, right: false };
            for (const b of allSelectionBounds) {
                if (row < b.minRow || row > b.maxRow || col < b.minCol || col > b.maxCol) continue;
                if (row === b.minRow) onEdge.top = true;
                if (row === b.maxRow) onEdge.bottom = true;
                if (col === b.minCol) onEdge.left = true;
                if (col === b.maxCol) onEdge.right = true;
            }
            const border = { ...(cell.border || {}) };
            for (const side of edges) if (onEdge[side]) border[side] = weight;
            return { ...cell, border: Object.keys(border).length ? border : undefined };
        });
    };
    const [lastBorderPreset, setLastBorderPreset] = useState(BORDER_PRESETS[0]);
    const applyCellStylePreset = (preset) => applyToSelection((cell) => ({ ...cell, ...preset.style }));

    // Formats the current selection as a table: colors its first row as a header
    // and bands the remaining rows, using the chosen style preset. Registers a
    // `table` entry (range + style + filter state) on the sheet so the header
    // row can offer AutoFilter dropdowns when `filtersEnabled` is on. Re-applying
    // over the same exact range updates that table in place instead of stacking
    // a duplicate.
    const applyTable = (presetKey, filtersEnabled, bounds = selectionBounds) => {
        if (isSheetReadOnly) { toast.info("This is a PivotTable — edit the source data instead."); return; }
        if (!bounds) return;
        const preset = TABLE_STYLE_PRESETS.find((p) => p.key === presetKey) || TABLE_STYLE_PRESETS[0];
        const { minRow, maxRow, minCol, maxCol } = bounds;
        const rangeStart = getCellId(minRow, minCol);
        const rangeEnd = getCellId(maxRow, maxCol);

        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (!sheet.tables) sheet.tables = [];
            const existing = sheet.tables.find((t) => t.range.start === rangeStart && t.range.end === rangeEnd);
            const tableId = existing?.id || `table-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
            const table = {
                id: tableId,
                range: { start: rangeStart, end: rangeEnd },
                styleKey: preset.key,
                filtersEnabled,
                filters: filtersEnabled ? (existing?.filters || {}) : {},
            };
            sheet.tables = sheet.tables.filter((t) => t.id !== tableId);
            sheet.tables.push(table);

            for (let r = minRow; r <= maxRow; r++) {
                for (let c = minCol; c <= maxCol; c++) {
                    const id = getCellId(r, c);
                    const styled = r === minRow
                        ? { bold: true, bg: preset.header.bg, color: preset.header.color }
                        : { bg: (r - minRow) % 2 === 1 ? preset.bandB : preset.bandA, color: undefined, bold: false };
                    sheet.cells[id] = { ...(sheet.cells[id] || {}), ...styled };
                }
            }
        });
    };

    // --- AutoFilter (per-table column filter dropdowns) ---

    const openColumnFilter = (table, colIdx, button) => {
        setFilterPopover({ tableId: table.id, colIdx, anchorRect: button.getBoundingClientRect() });
    };
    const filterPopoverTable = filterPopover ? tables.find((t) => t.id === filterPopover.tableId) : null;
    // The open dropdown's list of values. Worked out when it opens (and when the
    // sheet's values change), not on every render of the grid behind it: a long
    // column is thousands of cells to read and sort.
    const filterPopoverColIdx = filterPopover ? filterPopover.colIdx : null;
    const filterPopoverValues = useMemo(
        () => (filterPopoverTable && filterPopoverColIdx !== null ? columnValueCounts(filterPopoverTable, filterPopoverColIdx, displayGrid) : EMPTY_LIST),
        [filterPopoverTable, filterPopoverColIdx, displayGrid]
    );
    useEffect(() => { setFilterPopover(null); }, [activeSheetName]);

    // Stores the column's filter (see tableFilter.js); null removes it.
    const applyColumnFilter = (filter) => {
        if (!filterPopover) return;
        const { tableId, colIdx } = filterPopover;
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            const table = (sheet.tables || []).find((t) => t.id === tableId);
            if (!table) return;
            if (!table.filters) table.filters = {};
            if (filter) table.filters[colIdx] = filter;
            else delete table.filters[colIdx];
        });
        setFilterPopover(null);
    };

    // The dropdown's Sort A to Z / Z to A: the table's data rows, header left in
    // place, ordered by the column the dropdown belongs to.
    const sortTableByColumn = (direction) => {
        if (!filterPopover || !filterPopoverTable) return;
        const s = parseCellRef(filterPopoverTable.range.start), e = parseCellRef(filterPopoverTable.range.end);
        setFilterPopover(null);
        if (!s || !e) return;
        const minRow = Math.min(s.row, e.row) + 1, maxRow = Math.max(s.row, e.row);
        if (minRow > maxRow) return;
        sortRange({ minRow, maxRow, minCol: Math.min(s.col, e.col), maxCol: Math.max(s.col, e.col) }, filterPopover.colIdx, direction);
    };

    // --- Conditional formatting ---

    // The selected areas as rule ranges (every Ctrl-selected range, like Excel).
    const selectionRuleRanges = () => allSelectionBounds.map(rangeOfBounds);

    // A new rule goes to the top of the list, so it wins over older ones.
    const addConditionalRule = (rule) => {
        if (readOnly) return;
        const ranges = rule.ranges?.length ? rule.ranges : selectionRuleRanges();
        if (!ranges.length) { toast.info("Select the cells to format first."); return; }
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            sheet.conditionalRules = [{ ...rule, id: rule.id || newRuleId(), ranges }, ...normalizeRules(plainOf(sheet.conditionalRules))];
        });
    };
    const clearConditionalRules = (scope) => {
        if (readOnly) return;
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            sheet.conditionalRules = scope === "sheet" ? [] : clearRulesFromBounds(normalizeRules(plainOf(sheet.conditionalRules)), allSelectionBounds);
        });
    };
    const openNewConditionalRule = (preset) => {
        const ranges = selectionRuleRanges();
        if (!ranges.length) { toast.info("Select the cells to format first."); return; }
        setCfNewRule({ ...blankRule(preset), id: newRuleId(), ranges });
    };
    // Every sheet's rules, for the Rules Manager's "Show formatting rules for" list.
    const conditionalRulesBySheet = useMemo(
        () => (cfManagerOpen ? Object.fromEntries(Object.keys(sheets).map((name) => [name, normalizeRules(sheets[name]?.conditionalRules)])) : {}),
        [cfManagerOpen, sheets]
    );
    const commitConditionalRules = (rulesBySheet) => {
        if (readOnly) return;
        const changed = Object.keys(rulesBySheet).filter((name) => sheets[name] && rulesBySheet[name] !== conditionalRulesBySheet[name]);
        if (!changed.length) return;
        updateSheets((next) => {
            for (const name of changed) if (next[name]) next[name].conditionalRules = rulesBySheet[name];
        });
    };

    // --- Insert / delete rows & columns ---
    // Shifts cell values, formatting, sizes and hidden flags, and repairs the
    // references in the sheet's formulas (shiftFormulaBands) so they keep
    // pointing at the cells they did before.

    // Re-keys a sparse { index: value } map / index list after inserting
    // (count > 0) or deleting (count < 0) bands at `at`.
    const shiftIndexMap = (map, at, count) => {
        const out = {};
        for (const [k, v] of Object.entries(map || {})) {
            const i = Number(k);
            if (count < 0 && i >= at && i < at - count) continue;
            out[i >= at ? i + count : i] = v;
        }
        return out;
    };
    const shiftIndexList = (list, at, count) => {
        if (!list) return list;
        const out = list.filter((i) => !(count < 0 && i >= at && i < at - count)).map((i) => (i >= at ? i + count : i));
        return out.length ? out : undefined;
    };
    // Shifts a start/end cell-id range along `axis`; returns normalized
    // bounds or null when the range was deleted entirely.
    const shiftRange = (startId, endId, axis, at, count) => {
        const s = parseCellRef(startId);
        const e = parseCellRef(endId);
        if (!s || !e) return null;
        let minRow = Math.min(s.row, e.row), maxRow = Math.max(s.row, e.row);
        let minCol = Math.min(s.col, e.col), maxCol = Math.max(s.col, e.col);
        const span = axis === "row" ? shiftSpan(minRow, maxRow, at, count) : shiftSpan(minCol, maxCol, at, count);
        if (!span) return null;
        if (axis === "row") [minRow, maxRow] = span; else [minCol, maxCol] = span;
        return { minRow, maxRow, minCol, maxCol };
    };

    const shiftBands = (axis, at, count) => {
        if (!guardEditable()) return;
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            const oldCells = plainOf(sheet.cells);
            const newCells = createCellMap(); // a plain object can't hold more than ~8.4M cells
            for (const id of cellIdsOf(oldCells)) {
                const ref = parseCellRef(id);
                const pos = axis === "row" ? ref.row : ref.col;
                if (count < 0 && pos >= at && pos < at - count) continue;
                const shifted = pos >= at ? pos + count : pos;
                const cell = oldCells[id];
                const value = shiftFormulaBands(cell.value, axis, at, count);
                newCells[axis === "row" ? getCellId(shifted, ref.col) : getCellId(ref.row, shifted)] = value === cell.value ? cell : { ...cell, value };
            }
            sheet.cells = newCells;
            if (axis === "row") {
                sheet.rowCount = Math.max(1, sheet.rowCount + count);
                sheet.rowHeights = shiftIndexMap(sheet.rowHeights, at, count);
                sheet.hiddenRows = shiftIndexList(sheet.hiddenRows, at, count);
            } else {
                sheet.columnCount = Math.max(1, sheet.columnCount + count);
                sheet.columnWidths = shiftIndexMap(sheet.columnWidths, at, count);
                sheet.hiddenCols = shiftIndexList(sheet.hiddenCols, at, count);
            }

            // Structural metadata anchored to cell coordinates moves with the
            // cells; anything whose range was deleted outright is dropped.
            const toIds = (b) => ({ start: getCellId(b.minRow, b.minCol), end: getCellId(b.maxRow, b.maxCol) });
            sheet.merges = (sheet.merges || []).flatMap((m) => {
                const b = shiftRange(m.start, m.end, axis, at, count);
                if (!b || (b.minRow === b.maxRow && b.minCol === b.maxCol)) return [];
                return [{ ...m, ...toIds(b) }];
            });
            sheet.tables = (sheet.tables || []).flatMap((t) => {
                const b = shiftRange(t.range.start, t.range.end, axis, at, count);
                if (!b) return [];
                // Filters are keyed by absolute column index.
                const filters = axis === "col" && t.filters ? shiftIndexMap(t.filters, at, count) : t.filters;
                return [{ ...t, range: toIds(b), filters }];
            });
            sheet.conditionalRules = normalizeRules(plainOf(sheet.conditionalRules)).flatMap((rule) => {
                const ranges = (rule.ranges || []).flatMap((range) => {
                    const b = shiftRange(range.start, range.end, axis, at, count);
                    return b ? [toIds(b)] : [];
                });
                if (!ranges.length) return [];
                // A rule's formulas are written for the top-left cell of its first
                // range. When that cell was deleted they are first re-read at the
                // cell that takes its place, then repaired like any other formula.
                const topLeft = (range) => {
                    const s = parseCellRef(range.start), e = parseCellRef(range.end);
                    return s && e ? { row: Math.min(s.row, e.row), col: Math.min(s.col, e.col) } : null;
                };
                const was = topLeft(rule.ranges[0]);
                const now = topLeft(ranges[0]);
                if (!was) return [{ ...rule, ranges }];
                const before = (pos) => (count < 0 && pos >= at ? pos - count : pos);
                const rowOffset = (axis === "row" ? before(now.row) : now.row) - was.row;
                const colOffset = (axis === "col" ? before(now.col) : now.col) - was.col;
                const formulas = {};
                for (const field of ["formula", "value", "value2"]) {
                    if (isFormula(rule[field])) formulas[field] = shiftFormulaBands(adjustFormula(rule[field], rowOffset, colOffset), axis, at, count);
                }
                return [{ ...rule, ...formulas, ranges }];
            });
            // Charts keep plotting the same cells (the sheet's `charts`, or the
            // single `chartConfig` of a sheet saved before there could be several).
            if (Array.isArray(sheet.charts)) sheet.charts = plainOf(sheet.charts).map((chart) => shiftChartBands(chart, axis, at, count));
            if (sheet.chartConfig) sheet.chartConfig = shiftChartBands(plainOf(sheet.chartConfig), axis, at, count);
            // Pivot sheets built from this sheet keep reading the same source cells.
            for (const other of Object.values(next)) {
                const pivot = other?.pivotConfig;
                if (!pivot || pivot.sourceSheet !== activeSheetName || typeof pivot.sourceRange !== "string") continue;
                const [startId, endId = startId] = pivot.sourceRange.split(":");
                const b = shiftRange(startId, endId, axis, at, count);
                if (b) other.pivotConfig = { ...pivot, sourceRange: `${getCellId(b.minRow, b.minCol)}:${getCellId(b.maxRow, b.maxCol)}` };
            }
            const key = axis === "row" ? "row" : "col";
            const limit = (axis === "row" ? sheet.rowCount : sheet.columnCount) - 1;
            sheet.media = (sheet.media || []).map((item) => {
                const pos = item[key] || 0;
                if (pos < at) return item;
                // Media anchored inside a deleted band snaps to the band's start.
                const shifted = count < 0 && pos < at - count ? at : pos + count;
                return { ...item, [key]: Math.max(0, Math.min(limit, shifted)) };
            });
            const anchors = plainOf(sheet.commentAnchors);
            const shiftedAnchors = anchors && shiftCommentAnchors(anchors, axis, at, count);
            if (shiftedAnchors && shiftedAnchors !== anchors) sheet.commentAnchors = shiftedAnchors;
        });

        // Keep the cursor and selection inside the resized grid.
        const clampId = (id) => {
            const ref = parseCellRef(id);
            if (!ref) return "A1";
            return getCellId(Math.min(ref.row, GRID_MAX_ROWS - 1), Math.min(ref.col, GRID_MAX_COLS - 1));
        };
        setActiveCell((prev) => clampId(prev));
        setSelection((prev) => ({ start: clampId(prev.start), end: clampId(prev.end) }));
    };
    const insertRows = (at, count = 1) => shiftBands("row", at, count);
    const deleteRows = (at, count = 1) => shiftBands("row", at, -Math.min(count, rowCount - 1));
    const insertColumns = (at, count = 1) => shiftBands("col", at, count);
    const deleteColumns = (at, count = 1) => shiftBands("col", at, -Math.min(count, columnCount - 1));
    const insertRowAt = (rowIdx) => insertRows(rowIdx, 1);
    const insertColumnAt = (colIdx) => insertColumns(colIdx, 1);

    // --- AutoSum & Sort ---

    const insertAutoSum = (fn) => {
        const ref = parseCellRef(activeCell);
        if (!ref) return;
        let r = ref.row - 1;
        const ids = [];
        while (r >= 0) {
            const id = getCellId(r, ref.col);
            if (!cells[id] || cells[id].value === undefined || cells[id].value === "") break;
            ids.unshift(id);
            r -= 1;
        }
        const formula = ids.length > 0 ? `=${fn}(${ids[0]}:${ids[ids.length - 1]})` : `=${fn}()`;
        startEditing(activeCell, formula);
    };

    // Sorts by raw cell value (not the rendered/formatted display), and — like
    // insert/delete — does not adjust formulas elsewhere that reference the
    // rows being reordered.
    const sortSelection = (direction) => {
        if (!selectionBounds) return;
        if (hasMultipleRanges) { toast.error("Cannot sort multiple selections. Select a single block of cells."); return; }
        sortRange(selectionBounds, selectionBounds.minCol, direction);
    };
    // Reorders the rows of a block of cells by their values in `sortCol`.
    const sortRange = ({ minRow, maxRow, minCol, maxCol }, sortCol, direction) => {
        if (isSheetReadOnly) { toast.info("This is a PivotTable — edit the source data instead."); return; }
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            const current = plainOf(sheet.cells);
            const rowsData = [];
            for (let r = minRow; r <= maxRow; r++) {
                const rowCells = {};
                for (let c = minCol; c <= maxCol; c++) rowCells[c] = current[getCellId(r, c)];
                rowsData.push({ cells: rowCells, fromRow: r });
            }
            const keyFor = ({ cells: rowCells }) => {
                const v = rowCells[sortCol]?.value;
                const num = parseFloat(v);
                return isNaN(num) ? String(v ?? "").toLowerCase() : num;
            };
            rowsData.sort((a, b) => {
                const ka = keyFor(a), kb = keyFor(b);
                if (typeof ka === "number" && typeof kb === "number") return direction === "asc" ? ka - kb : kb - ka;
                return direction === "asc" ? String(ka).localeCompare(String(kb)) : String(kb).localeCompare(String(ka));
            });
            const movedRows = new Map(); // the row a moved row came from -> where it is now
            rowsData.forEach(({ cells: rowCells, fromRow }, i) => {
                const targetRow = minRow + i;
                if (fromRow !== targetRow) movedRows.set(fromRow, targetRow);
                for (let c = minCol; c <= maxCol; c++) {
                    const id = getCellId(targetRow, c);
                    if (rowCells[c] === current[id]) continue; // already where it belongs
                    if (rowCells[c]) sheet.cells[id] = rowCells[c]; else delete sheet.cells[id];
                }
            });
            // Comments stay with the row they were written on.
            const anchors = plainOf(sheet.commentAnchors);
            const sortedAnchors = anchors && reorderCommentAnchorRows(anchors, { minCol, maxCol }, movedRows);
            if (sortedAnchors && sortedAnchors !== anchors) sheet.commentAnchors = sortedAnchors;
        });
    };

    // --- Coordinate box ---

    useEffect(() => { setCoordInputValue(activeCell); }, [activeCell]);

    const jumpToCoord = () => {
        const target = coordInputValue.trim().toUpperCase();
        const ref = parseCellRef(target);
        if (!ref || ref.row < 0 || ref.row >= rowCount || ref.col < 0 || ref.col >= columnCount) {
            toast.error("Invalid cell reference.");
            setCoordInputValue(activeCell);
            return;
        }
        const anchored = resolveToAnchor(target);
        setActiveCell(anchored);
        setSelection({ start: anchored, end: anchored });
    };

    // --- Sheet tabs ---

    const addSheet = () => {
        let n = Object.keys(sheets).length + 1;
        let name = `Sheet ${n}`;
        while (sheets[name]) { n += 1; name = `Sheet ${n}`; }
        updateSheets((next) => { next[name] = emptySheet(); });
        setActiveSheetName(name);
    };

    // The duplicate starts out pointing at the very same (immutable) sheet
    // object as the original; the two only diverge as each is edited, since
    // an edit copies what it touches instead of changing it in place.
    const copySheet = (name) => {
        if (!sheets[name]) return;
        const newName = getDuplicateSheetName(name, Object.keys(sheets));
        updateSheets((next) => {
            // Comments aren't duplicated: a thread sits on one cell of one sheet.
            const source = plainOf(next[name]);
            next[newName] = source.commentAnchors && Object.keys(source.commentAnchors).length > 0
                ? { ...source, commentAnchors: {} }
                : source;
        });
        setActiveSheetName(newName);
        toast.success(`Sheet "${name}" duplicated as "${newName}"`);
    };

    const switchSheet = (name) => {
        if (editingCell) commitEdit();
        setActiveSheetName(name);
        setActiveCell("A1");
        setSelection({ start: "A1", end: "A1" });
    };

    const startRenameSheet = (name) => { setRenamingSheet(name); setRenameValue(name); };

    const commitRenameSheet = () => {
        const oldName = renamingSheet;
        const newName = renameValue.trim();
        setRenamingSheet(null);
        if (!oldName || !newName || newName === oldName) return;
        if (sheets[newName]) { toast.error("A sheet with that name already exists."); return; }
        if (isIndexLikeName(newName)) { toast.error(`A sheet name can't be just a number — add a letter, like "Y${newName}".`); return; }
        updateSheets((next) => {
            // Under its new name the sheet would otherwise go to the end of the tabs.
            const order = Object.keys(next).map((name) => (name === oldName ? newName : name));
            next[newName] = next[oldName];
            delete next[oldName];
            renamePivotSourceReferences(next, oldName, newName);
            if (canOrderSheets(order)) reorderSheets(next, order);
        });
        if (activeSheetName === oldName) setActiveSheetName(newName);
    };

    // --- Reordering the sheet tabs ---
    // By dragging a tab, or from its menu (which is also how it is done by touch
    // or keyboard). A reorder is one undo step, and is saved as a whole workbook.

    // Puts `name` just before or after the sheet `target`.
    const placeSheet = (name, target, position) => {
        if (readOnly || name === target) return;
        const current = Object.keys(sheets);
        const order = current.filter((n) => n !== name);
        const at = order.indexOf(target);
        if (at === -1 || !current.includes(name)) return;
        order.splice(position === "after" ? at + 1 : at, 0, name);
        if (order.every((n, i) => n === current[i])) return;
        if (!canOrderSheets(order)) {
            const numbered = order.find(isIndexLikeName);
            toast.error(`Sheet "${numbered}" has a number for a name, which fixes where it sits. Rename it to move the tabs around it.`);
            return;
        }
        updateSheets((next) => reorderSheets(next, order));
    };
    // The tab menu's moves, counted in the tabs that are showing: a hidden sheet
    // in between is stepped over.
    const moveSheet = (name, where) => {
        const at = visibleSheetNames.indexOf(name);
        const last = visibleSheetNames.length - 1;
        if (at === -1) return;
        if (where === "left" && at > 0) placeSheet(name, visibleSheetNames[at - 1], "before");
        else if (where === "right" && at < last) placeSheet(name, visibleSheetNames[at + 1], "after");
        else if (where === "start" && at > 0) placeSheet(name, visibleSheetNames[0], "before");
        else if (where === "end" && at < last) placeSheet(name, visibleSheetNames[last], "after");
    };
    const endSheetDrag = () => { setDraggedSheet(null); setSheetDropTarget(null); };
    const handleSheetDragStart = (e, name) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", name); // Firefox starts no drag without data
        setDraggedSheet(name);
    };
    // Over the left half of a tab the sheet would land before it, over the right half after.
    const handleSheetDragOver = (e, name) => {
        if (!draggedSheet) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (name === draggedSheet) { if (sheetDropTarget) setSheetDropTarget(null); return; }
        const rect = e.currentTarget.getBoundingClientRect();
        const position = e.clientX < rect.left + rect.width / 2 ? "before" : "after";
        if (sheetDropTarget?.name !== name || sheetDropTarget.position !== position) setSheetDropTarget({ name, position });
    };
    const handleSheetDrop = (e, name) => {
        if (!draggedSheet) return;
        e.preventDefault();
        if (sheetDropTarget?.name === name) placeSheet(draggedSheet, name, sheetDropTarget.position);
        endSheetDrag();
    };

    const deleteSheet = (name) => {
        const names = Object.keys(sheets);
        if (names.length <= 1) { toast.error("A workbook needs at least one sheet."); return; }
        updateSheets((next) => { delete next[name]; });
        if (activeSheetName === name) {
            setActiveSheetName(names.find((n) => n !== name));
        }
    };

    // --- Find & replace ---
    // Searches what was typed (formula text, not results), like Excel's
    // default "Look in: Formulas". Options: match case, match the entire
    // cell, and search every visible sheet instead of just the active one.

    const findMatcher = useMemo(() => {
        if (!findText) return null;
        const { matchCase, entireCell } = findOptions;
        const needle = matchCase ? findText : findText.toLowerCase();
        return (text) => {
            const hay = matchCase ? text : text.toLowerCase();
            return entireCell ? hay === needle : hay.includes(needle);
        };
    }, [findText, findOptions]);

    const matches = useMemo(() => {
        if (!findMatcher) return [];
        const sheetNames = findOptions.allSheets ? Object.keys(sheets).filter((n) => !sheets[n].hidden) : [activeSheetName];
        const out = [];
        for (const name of sheetNames) {
            const sheetCells = sheets[name]?.cells || {};
            const ids = cellIdsOf(sheetCells).filter((id) => {
                const v = sheetCells[id]?.value;
                return v !== undefined && v !== null && v !== "" && findMatcher(String(v));
            });
            ids.sort((a, b) => {
                const ra = parseCellRef(a), rb = parseCellRef(b);
                return ra.row - rb.row || ra.col - rb.col;
            });
            for (const id of ids) out.push({ sheet: name, id });
        }
        return out;
    }, [sheets, activeSheetName, findMatcher, findOptions.allSheets]);

    useEffect(() => { setMatchIndex(0); }, [findText, findOptions]);

    const goToMatch = (idx) => {
        if (matches.length === 0) return;
        const wrapped = ((idx % matches.length) + matches.length) % matches.length;
        setMatchIndex(wrapped);
        const { sheet, id } = matches[wrapped];
        if (sheet !== activeSheetName) switchSheet(sheet);
        setActiveCell(id);
        setSelection({ start: id, end: id });
    };
    const findNext = () => goToMatch(matchIndex + 1);
    const findPrevious = () => goToMatch(matchIndex - 1);

    const replaceInText = (current, global) => {
        if (findOptions.entireCell) return replaceText;
        const re = new RegExp(escapeRegex(findText), `${global ? "g" : ""}${findOptions.matchCase ? "" : "i"}`);
        return current.replace(re, () => replaceText);
    };

    const replaceMatches = (targets) => {
        updateSheets((next) => {
            for (const { sheet, id } of targets) {
                const sheetObj = next[sheet];
                if (!sheetObj || sheetObj.pivotConfig) continue;
                const current = String(sheetObj.cells[id]?.value ?? "");
                const merged = { ...(sheetObj.cells[id] || {}), value: replaceInText(current, true) };
                if (isBlankCell(merged)) delete sheetObj.cells[id]; else sheetObj.cells[id] = merged;
            }
        });
    };

    const replaceOne = () => {
        if (readOnly || matches.length === 0) return;
        replaceMatches([matches[matchIndex]]);
        findNext();
    };

    const replaceAll = () => {
        if (readOnly || matches.length === 0) return;
        const count = matches.length;
        replaceMatches(matches);
        toast.success(`Replaced ${count} match${count === 1 ? "" : "es"}.`);
    };

    // --- Save / export / import ---

    const handleSave = async () => {
        // This saves the whole workbook, charts included — a queued chart save is redundant.
        if (chartSaveRef.current) {
            clearTimeout(chartSaveRef.current.timer);
            chartSaveRef.current = null;
        }
        try {
            await saveWorkbook({ meetingId, sectionId, sheets, activeSheet: activeSheetName });
            if (nothingLeftToSave(sheets, meetingId)) setIsDirty(false);
            toast.success("Spreadsheet saved successfully!");
        } catch (err) {
            toast.error(saveErrorMessage(err, "Failed to save spreadsheet. Please try again."));
        }
    };

    // Charts live under sheets[activeSheetName].charts (one sheet can hold several,
    // one per table), so persisting them reuses the same save-the-whole-workbook
    // endpoint as a normal cell edit — no separate backend route needed. Bypasses
    // the undo history (chart settings aren't something a user expects Ctrl+Z to
    // touch) and auto-saves so the chart layout survives a refresh without the
    // user hitting Save. The local state updates at once; the network save is
    // debounced so dragging a colour picker or flipping through chart types
    // sends one request instead of one per change.
    const persistCharts = useCallback((charts) => {
        if (readOnly) return;
        const current = sheetsRef.current;
        if (!current[activeSheetName]) return;
        broadcastNowRef.current = true;
        setSheets({ ...current, [activeSheetName]: { ...current[activeSheetName], charts } });
        clearTimeout(chartSaveRef.current?.timer);
        chartSaveRef.current = { meetingId, sectionId, activeSheet: activeSheetName, timer: setTimeout(flushChartSave, CHART_SAVE_DEBOUNCE_MS) };
    }, [activeSheetName, sectionId, meetingId, readOnly, flushChartSave, setSheets]);

    useImperativeHandle(ref, () => ({
        updateCharts: persistCharts,
    }), [persistCharts]);

    // Excel's column-width unit is "characters of the default font" rather
    // than pixels; ExcelJS surfaces widths/heights in those native units
    // (characters, points), so these two conversions are shared by both
    // import (Excel units -> px) and export (px -> Excel units). The 7px/char
    // + 5px padding and 96/72 dpi ratio are the standard approximations most
    // spreadsheet tooling uses for this — Excel doesn't expose an exact ratio.
    const excelWidthToPx = (chars) => Math.round(chars * 7 + 5);
    const pxToExcelWidth = (px) => Math.max(2, Math.round((px - 5) / 7));
    const excelHeightToPx = (points) => Math.round((points * 4) / 3);
    const pxToExcelHeight = (px) => Math.round((px * 3) / 4);

    const buildWorkbookBuffer = async () => {
        const ExcelJS = (await import("exceljs")).default;
        const workbook = new ExcelJS.Workbook();
        const sheetEntries = Object.entries(sheets);
        const totalRows = sheetEntries.reduce((sum, [, s]) => sum + (s.rowCount || 0), 0);
        const usedNames = new Set();
        let processedRows = 0;
        let skippedMedia = 0;
        const stopIfTrueBySheetId = {}; // ExcelJS worksheet id -> rule priorities flagged Stop If True

            for (let sheetIdx = 0; sheetIdx < sheetEntries.length; sheetIdx++) {
                const [sheetName, sheet] = sheetEntries[sheetIdx];
                const worksheet = workbook.addWorksheet(toUniqueExcelSheetName(sheetName, usedNames));
                const sheetCells = sheet.cells || {};
                const progressLabel = `Writing sheet ${sheetIdx + 1} of ${sheetEntries.length} ("${sheetName}")…`;

                for (let r = 0; r < sheet.rowCount; r++) {
                    for (let c = 0; c < sheet.columnCount; c++) {
                        const cellData = sheetCells[getCellId(r, c)];
                        if (!cellData) continue;
                        const excelCell = worksheet.getCell(r + 1, c + 1);
                        const raw = cellData.value;

                        if (typeof raw === "string" && raw.trim().startsWith("=")) {
                            excelCell.value = { formula: raw.trim().slice(1) };
                        } else if (raw !== undefined && raw !== "" && String(raw).trim() !== "" && !isNaN(Number(raw))) {
                            excelCell.value = Number(raw);
                        } else if (raw !== undefined && raw !== "") {
                            excelCell.value = raw;
                        }

                        const font = {};
                        if (cellData.bold) font.bold = true;
                        if (cellData.italic) font.italic = true;
                        if (cellData.underline) font.underline = cellData.underline === "double" ? "double" : true;
                        if (cellData.strike) font.strike = true;
                        if (cellData.fontSize) font.size = cellData.fontSize;
                        if (cellData.fontFamily) font.name = cellData.fontFamily;
                        if (cellData.color) font.color = { argb: `FF${cellData.color.replace("#", "").toUpperCase()}` };
                        if (Object.keys(font).length > 0) excelCell.font = font;

                        if (cellData.bg) {
                            excelCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${cellData.bg.replace("#", "").toUpperCase()}` } };
                        }

                        if (cellData.align || cellData.valign || cellData.wrap || cellData.indent || cellData.rotation) {
                            excelCell.alignment = {
                                horizontal: cellData.align, vertical: cellData.valign, wrapText: !!cellData.wrap,
                                ...(cellData.indent ? { indent: cellData.indent } : null),
                                ...(cellData.rotation ? { textRotation: cellData.rotation } : null),
                            };
                        }

                        if (cellData.border) {
                            const excelBorderStyle = (weight) => (weight === "thick" ? "medium" : weight === "double" ? "double" : "thin");
                            const b = {};
                            for (const side of ["top", "bottom", "left", "right"]) {
                                if (cellData.border[side]) b[side] = { style: excelBorderStyle(cellData.border[side]) };
                            }
                            excelCell.border = b;
                        }

                        if (cellData.numberFormat) {
                            const decimals = cellData.decimalPlaces !== undefined ? cellData.decimalPlaces : 2;
                            const decimalStr = decimals > 0 ? `.${"0".repeat(decimals)}` : "";
                            const fmtMap = {
                                number: `0${decimalStr}`,
                                comma: `#,##0${decimalStr}`,
                                currency: `"$"#,##0${decimalStr}`,
                                accounting: `"$"#,##0${decimalStr}`,
                                percentage: `0${decimalStr}%`,
                                scientific: `0${decimalStr}E+00`,
                                date: "yyyy-mm-dd",
                                time: "hh:mm:ss",
                                datetime: "yyyy-mm-dd hh:mm",
                                text: "@",
                            };
                            excelCell.numFmt = cellData.numberPattern || fmtMap[cellData.numberFormat] || "General";
                        }
                    }
                    processedRows++;
                    if ((r + 1) % IO_CHUNK_SIZE === 0 || r === sheet.rowCount - 1) {
                        setIoProgress({ title: "Exporting Spreadsheet", label: progressLabel, current: processedRows, total: totalRows });
                        await yieldToUI();
                    }
                }

                for (const [colIdxStr, width] of Object.entries(sheet.columnWidths || {})) {
                    worksheet.getColumn(Number(colIdxStr) + 1).width = pxToExcelWidth(width);
                }
                // Rows sized to their contents go out at that size too, as Excel
                // doesn't re-fit them when it opens the file.
                const sheetContentHeights = sheetName === activeSheetName ? contentHeights : contentRowHeights({
                    cells: sheetCells, display: evaluateSheet(sheetCells).display, columnWidths: sheet.columnWidths, rowHeights: sheet.rowHeights,
                    mergeMap: Object.fromEntries((sheet.merges || []).flatMap((m) => expandRange(m.start, m.end).map((id) => [id, m]))),
                    defaultHeight: DEFAULT_ROW_HEIGHT, defaultColumnWidth: DEFAULT_COLUMN_WIDTH, measure: measureTextWidth,
                });
                for (const [rowIdxStr, height] of Object.entries({ ...sheetContentHeights, ...sheet.rowHeights })) {
                    worksheet.getRow(Number(rowIdxStr) + 1).height = pxToExcelHeight(height);
                }
                for (const m of sheet.merges || []) {
                    try { worksheet.mergeCells(`${m.start}:${m.end}`); } catch { /* malformed range — skip it rather than fail the whole export */ }
                }
                if (sheet.freeze?.rows > 0 || sheet.freeze?.cols > 0) {
                    const ySplit = sheet.freeze.rows || 0, xSplit = sheet.freeze.cols || 0;
                    worksheet.views = [{ state: "frozen", xSplit, ySplit, topLeftCell: getCellId(ySplit, xSplit) }];
                }
                // Comment threads go out as plain cell notes, one message per paragraph
                // (the file format's threaded comments aren't something ExcelJS writes).
                for (const [cellId, threadId] of Object.entries(sheet.commentAnchors || {})) {
                    const note = threadToNoteText(commentThreads[threadId]);
                    if (!note || !parseCellRef(cellId)) continue;
                    try { worksheet.getCell(cellId).note = note; } catch { /* a cell Excel's writer rejects — skip the note rather than fail the whole export */ }
                }
                for (const r of sheet.hiddenRows || []) worksheet.getRow(r + 1).hidden = true;
                for (const c of sheet.hiddenCols || []) worksheet.getColumn(c + 1).hidden = true;
                if (sheet.hidden) worksheet.state = "hidden";

                const conditional = rulesToExcel(sheet.conditionalRules);
                for (const block of conditional.blocks) {
                    try { worksheet.addConditionalFormatting(block); } catch { /* a rule Excel's writer rejects — skip it rather than fail the whole export */ }
                }
                if (conditional.stopIfTrue.length) stopIfTrueBySheetId[worksheet.id] = conditional.stopIfTrue;

                // Media is placed by absolute pixel position re-anchored against
                // this sheet's own sizes, since a drag can leave an item's offset
                // spanning past its anchor cell and Excel expects it within.
                const colWidthPx = (i) => sheet.columnWidths?.[i] || DEFAULT_COLUMN_WIDTH;
                const rowHeightPx = (i) => sheet.rowHeights?.[i] || sheetContentHeights[i] || DEFAULT_ROW_HEIGHT;
                for (const item of sheet.media || []) {
                    const prepared = await prepareImageForExport(item);
                    if (!prepared) { skippedMedia++; continue; }
                    const x = bandStartPx(item.col || 0, colWidthPx) + (item.offsetX || 0) + prepared.dx;
                    const y = bandStartPx(item.row || 0, rowHeightPx) + (item.offsetY || 0) + prepared.dy;
                    const colAnchor = pxToBandAnchor(x, colWidthPx, Math.max(sheet.columnCount, (item.col || 0) + 1));
                    const rowAnchor = pxToBandAnchor(y, rowHeightPx, Math.max(sheet.rowCount, (item.row || 0) + 1));
                    const imageId = workbook.addImage({ base64: prepared.base64, extension: prepared.extension });
                    worksheet.addImage(imageId, {
                        tl: {
                            nativeCol: colAnchor.index,
                            nativeColOff: Math.round(colAnchor.offsetPx * EMU_PER_PX),
                            nativeRow: rowAnchor.index,
                            nativeRowOff: Math.round(rowAnchor.offsetPx * EMU_PER_PX)
                        },
                        ext: { width: prepared.width, height: prepared.height },
                        editAs: "oneCell"
                    });
                }
            }

            // Open the exported file on the same tab the user was looking at.
            const activeTab = Math.max(0, sheetEntries.findIndex(([name]) => name === activeSheetName));
            workbook.views = [{ activeTab, firstSheet: 0, visibility: "visible" }];

            setIoProgress({ title: "Exporting Spreadsheet", label: "Generating file…", current: 0, total: 0 });
            let buffer = await workbook.xlsx.writeBuffer();
            // ExcelJS has no "Stop If True" for conditional formatting; it is set in the file's XML.
            if (Object.keys(stopIfTrueBySheetId).length) {
                try {
                    const JSZip = (await import("jszip")).default;
                    const zip = await JSZip.loadAsync(buffer);
                    await writeStopIfTrue(zip, stopIfTrueBySheetId);
                    buffer = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
                } catch { /* the export is still good, just without the Stop If True flags */ }
            }
            return { buffer, skippedMedia };
    };

    const exportWorkbookBuffer = async () => {
        if (editingCell) commitEdit();
        try {
            const { buffer } = await buildWorkbookBuffer();
            return buffer;
        } finally {
            setIoProgress(null);
        }
    };

    // Writes every sheet in the workbook to its own worksheet, in tab order.
    const handleExport = async () => {
        setIoProgress({ title: "Exporting Spreadsheet", label: "Preparing workbook…", current: 0, total: 0 });
        try {
            const { buffer, skippedMedia } = await buildWorkbookBuffer();
            const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = meetingId ? `daily-meeting-${meetingId}.xlsx` : `daily-meeting-section-${sectionId}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            if (skippedMedia > 0) {
                toast.warning(`${skippedMedia} item${skippedMedia === 1 ? "" : "s"} (videos, or images that couldn't be loaded) ${skippedMedia === 1 ? "was" : "were"} left out of the Excel file.`);
            }
        } catch (err) {
            console.error("Excel export failed:", err);
            toast.error("Failed to export the spreadsheet.");
        } finally {
            setIoProgress(null);
        }
    };

    const handleImportClick = () => fileInputRef.current?.click();

    const importFromArrayBuffer = async (arrayBuffer, { silent = false } = {}) => {
        if (!silent) {
            setIoProgress({ title: "Importing Spreadsheet", label: "Parsing workbook…", current: 0, total: 0 });
        }
        try {
            const ExcelJS = (await import("exceljs")).default;
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.load(arrayBuffer);
            const worksheets = workbook.worksheets || [];
            if (worksheets.length === 0) throw new Error("No worksheet found in file");

            const totalRows = worksheets.reduce((sum, ws) => sum + (ws.rowCount || 0), 0);
            const importedSheets = {};
            const usedNames = new Set();
            let processedRows = 0;
            let importedImageCount = 0, skippedUnsupportedImages = 0, skippedLargeImages = 0;
            let importedRuleCount = 0, skippedRuleCount = 0, approximatedRuleCount = 0;
            // ExcelJS doesn't read "Stop If True" on conditional formatting; it comes from the file's XML.
            let stopIfTrueBySheet = {};
            try {
                const JSZip = (await import("jszip")).default;
                stopIfTrueBySheet = await readStopIfTrue(await JSZip.loadAsync(arrayBuffer));
            } catch { /* conditional formatting still loads, just without Stop If True flags */ }

                for (let wsIdx = 0; wsIdx < worksheets.length; wsIdx++) {
                    const worksheet = worksheets[wsIdx];
                    const sheetName = toUniqueExcelSheetName(worksheet.name || `Sheet ${wsIdx + 1}`, usedNames);
                    const progressLabel = `Reading sheet ${wsIdx + 1} of ${worksheets.length} ("${sheetName}")…`;
                    // A chunked map: a plain object can't hold more than ~8.4M cells.
                    const importedCells = createCellMap();
                    const importedColumnWidths = {};
                    const importedRowHeights = {};
                    const importedHiddenRows = [];
                    const importedHiddenCols = [];
                    let maxRow = 0, maxCol = 0;

                    const sheetRows = worksheet.rowCount || 0;
                    if (!silent) setIoProgress({ title: "Importing Spreadsheet", label: progressLabel, current: processedRows, total: totalRows });
                    for (let rowNumber = 1; rowNumber <= sheetRows; rowNumber++) {
                        const row = worksheet.getRow(rowNumber);
                        const rIdx = rowNumber - 1;
                        if (row.height) importedRowHeights[rIdx] = excelHeightToPx(row.height);
                        if (row.hidden) importedHiddenRows.push(rIdx);
                        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                            const cIdx = colNumber - 1;
                            const value = extractExcelCellValue(cell);
                            const style = extractExcelCellStyle(cell);
                            // Sparse storage: an empty cell is kept only if it carries
                            // formatting of its own. Nearly every Excel cell names the
                            // workbook's default font, which on an empty cell shows
                            // nothing — keeping those would store a blank object for
                            // every cell of a large sheet's used range.
                            if (value === "" && !hasOwnFormatting(style)) return;
                            importedCells[getCellId(rIdx, cIdx)] = { value, ...style };
                            maxRow = Math.max(maxRow, rIdx + 1);
                            maxCol = Math.max(maxCol, cIdx + 1);
                        });
                        processedRows++;
                        if (rowNumber % IO_CHUNK_SIZE === 0 || rowNumber === sheetRows) {
                            if (!silent) setIoProgress({ title: "Importing Spreadsheet", label: progressLabel, current: processedRows, total: totalRows });
                            await yieldToUI();
                        }
                    }

                    const totalCols = Math.max(worksheet.columnCount || 0, maxCol);
                    for (let i = 0; i < totalCols; i++) {
                        const col = worksheet.getColumn(i + 1);
                        if (col?.width) importedColumnWidths[i] = excelWidthToPx(col.width);
                        if (col?.hidden) importedHiddenCols.push(i);
                    }

                    const importedMerges = [];
                    for (const range of worksheet.model?.merges || []) {
                        const [start, end] = range.split(":");
                        if (parseCellRef(start) && parseCellRef(end)) importedMerges.push({ start, end });
                    }

                    if (!silent) setIoProgress({ title: "Importing Spreadsheet", label: `Reading images in "${sheetName}"…`, current: processedRows, total: totalRows });
                    const images = await extractWorksheetImages(
                        workbook,
                        worksheet,
                        (i) => importedColumnWidths[i] || DEFAULT_COLUMN_WIDTH,
                        (i) => importedRowHeights[i] || DEFAULT_ROW_HEIGHT
                    );
                    skippedUnsupportedImages += images.skippedUnsupported;
                    skippedLargeImages += images.skippedTooLarge;
                    importedImageCount += images.media.length;

                    const conditional = rulesFromExcel(worksheet.conditionalFormattings, {
                        resolveColor: parseExcelColor,
                        stopIfTrue: stopIfTrueBySheet[worksheet.name],
                    });
                    importedRuleCount += conditional.rules.length;
                    skippedRuleCount += conditional.skipped;
                    approximatedRuleCount += conditional.approximated;

                    const frozenView = (worksheet.views || []).find((v) => v?.state === "frozen" && (v.xSplit > 0 || v.ySplit > 0));
                    importedSheets[sheetName] = {
                        ...emptySheet(),
                        ...(frozenView && { freeze: { rows: Math.floor(frozenView.ySplit || 0), cols: Math.floor(frozenView.xSplit || 0) } }),
                        cells: importedCells,
                        conditionalRules: conditional.rules,
                        // Grown to cover picture anchors too, since media is
                        // positioned off the grid's row/column offsets.
                        rowCount: Math.max(DEFAULT_ROW_COUNT, maxRow, images.maxRow),
                        columnCount: Math.max(DEFAULT_COLUMN_COUNT, maxCol, images.maxCol),
                        merges: importedMerges,
                        columnWidths: importedColumnWidths,
                        rowHeights: importedRowHeights,
                        media: images.media,
                        ...(importedHiddenRows.length && { hiddenRows: importedHiddenRows }),
                        ...(importedHiddenCols.length && { hiddenCols: importedHiddenCols }),
                        ...(worksheet.state && worksheet.state !== "visible" && { hidden: true }),
                    };
                }

                // A workbook always keeps at least one visible sheet. Settled
                // before the commit below, which freezes the imported sheets.
                const importedNames = Object.keys(importedSheets);
                if (importedNames.every((name) => importedSheets[name].hidden)) delete importedSheets[importedNames[0]].hidden;
                setEditingCell(null);
                updateSheets((next) => {
                    for (const name of Object.keys(next)) delete next[name];
                    Object.assign(next, importedSheets);
                });
                setActiveSheetName(importedNames.find((name) => !importedSheets[name].hidden));
                setActiveCell("A1");
                setSelection({ start: "A1", end: "A1" });
                setSelectedMediaId(null);

                const count = worksheets.length;
                if (!silent) {
                    const imageNote = importedImageCount > 0 ? ` and ${importedImageCount} image${importedImageCount === 1 ? "" : "s"}` : "";
                    const ruleNote = importedRuleCount > 0 ? `${imageNote ? "," : " with"} ${importedRuleCount} conditional formatting rule${importedRuleCount === 1 ? "" : "s"}` : "";
                    const importedCellCount = countWorkbookCells(importedSheets);
                    const savable = importedCellCount <= MAX_SAVED_CELLS;
                    toast.success(`Imported ${count} sheet${count === 1 ? "" : "s"}${imageNote}${ruleNote}.${savable ? ` Click Save to persist ${count === 1 && !imageNote && !ruleNote ? "it" : "them"}.` : ""}`);
                    if (!savable) {
                        toast.warning(`This workbook has ${importedCellCount.toLocaleString()} cells. You can view and edit it, but it can't be saved — the limit is about ${MAX_SAVED_CELLS.toLocaleString()}.`);
                    }
                    if (skippedRuleCount > 0) {
                        toast.warning(`${skippedRuleCount} conditional formatting rule${skippedRuleCount === 1 ? " was" : "s were"} skipped — no equivalent here.`);
                    }
                    if (approximatedRuleCount > 0) {
                        toast.warning(`${approximatedRuleCount} conditional formatting rule${approximatedRuleCount === 1 ? " was" : "s were"} imported with a colour that couldn't be read from the file — check ${approximatedRuleCount === 1 ? "its" : "their"} formatting.`);
                    }
                    if (skippedUnsupportedImages > 0) {
                        toast.warning(`${skippedUnsupportedImages} image${skippedUnsupportedImages === 1 ? " was" : "s were"} skipped — format not supported in the browser (e.g. EMF/WMF/TIFF).`);
                    }
                    if (skippedLargeImages > 0) {
                        toast.warning(`${skippedLargeImages} image${skippedLargeImages === 1 ? " was" : "s were"} skipped — larger than 8MB.`);
                    }
                }
            } catch (err) {
                console.error("Excel import failed:", err);
                toast.error("Failed to read the Excel file.");
            } finally {
                setIoProgress(null);
            }
    };

    useEffect(() => {
        if (!initialWorkbookBuffer) return;
        let cancelled = false;
        (async () => {
            if (cancelled) return;
            await importFromArrayBuffer(initialWorkbookBuffer, { silent: true });
            if (!cancelled) {
                loadedRef.current = true;
                historyPast.current = [];
                historyFuture.current = [];
                bumpHistory();
                setIsDirty(false);
            }
        })();
        return () => { cancelled = true; };
    }, [initialWorkbookBuffer]); // eslint-disable-line react-hooks/exhaustive-deps

    // Reads every worksheet into its own sheet and replaces the whole workbook
    // with them in a single updateSheets call, so one Ctrl+Z undoes the import.
    const handleImportFile = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIoProgress({ title: "Importing Spreadsheet", label: "Reading file…", current: 0, total: 0 });
        const reader = new FileReader();
        reader.onload = async (evt) => {
            await importFromArrayBuffer(evt.target.result, { silent: false });
        };
        reader.readAsArrayBuffer(file);
        e.target.value = "";
    };

    // =====================================================================
    // Keyboard commands — Excel's shortcut set.
    //
    // One dispatcher (handleKeyDown) sits on the component root, so it sees
    // keys from the grid, the two cell editors and the ribbon alike; dialogs
    // stop their own keystrokes from bubbling up to it. Commands are plain
    // functions (not useCallback) because the dispatcher calls them at event
    // time, after every helper they depend on exists.
    // =====================================================================

    const focusGrid = () => requestAnimationFrame(() => gridContainerRef.current?.focus());

    // --- Full-screen view ---
    // FullScreenFrame moves the sheet's DOM between the page and a body-level
    // overlay, which resets the grid's scroll offset and drops focus — so the
    // offset is captured before the move and restored (and the grid refocused)
    // right after it. FullScreenFrame's own layout effect, which does the move,
    // runs before this one since it's a child.
    const savedGridScroll = useRef(null);
    const toggleFullScreen = useCallback((next) => {
        const el = gridContainerRef.current;
        savedGridScroll.current = el ? { top: el.scrollTop, left: el.scrollLeft } : null;
        setIsFullScreen((v) => (typeof next === "boolean" ? next : !v));
    }, []);
    const exitFullScreen = useCallback(() => toggleFullScreen(false), [toggleFullScreen]);
    useLayoutEffect(() => {
        const el = gridContainerRef.current;
        const saved = savedGridScroll.current;
        if (!el || !saved) return;
        el.scrollTop = saved.top;
        el.scrollLeft = saved.left;
        setScrollTop(snapScroll(el.scrollTop, SCROLL_STEP_Y));
        setScrollLeft(snapScroll(el.scrollLeft, SCROLL_STEP_X));
        savedGridScroll.current = null;
        el.focus({ preventScroll: true });
    }, [isFullScreen]);

    // In full screen the grid fills whatever height is left under the ribbon /
    // formula bar and above the sheet tabs, instead of the fixed inline cap.
    const [gridAreaEl, setGridAreaEl] = useState(null);
    const [gridAreaSize, setGridAreaSize] = useState({ width: 0, height: 0 });
    const gridAreaHeight = gridAreaSize.height;
    useEffect(() => {
        if (!gridAreaEl || !isFullScreen) return;
        const update = () => setGridAreaSize((prev) => (prev.width === gridAreaEl.clientWidth && prev.height === gridAreaEl.clientHeight
            ? prev : { width: gridAreaEl.clientWidth, height: gridAreaEl.clientHeight }));
        update();
        const ro = new ResizeObserver(update);
        ro.observe(gridAreaEl);
        return () => ro.disconnect();
    }, [gridAreaEl, isFullScreen]);

    // Full screen shows the sheet's data at the zoom that fits it to the screen (see
    // gridViewport.js), worked out again when the window or the data's extent
    // changes. That zoom is this viewer's only: it isn't saved to the sheet, and
    // leaving full screen goes back to the sheet's own. Choosing a zoom by hand (or
    // the Fit button) turns it off.
    useEffect(() => {
        if (isFullScreen) {
            setFitToScreen(true);
            // On a narrow screen the ribbon's rows would leave the grid little room.
            if (typeof window !== "undefined" && window.innerWidth < 768) setIsToolbarExpanded(false);
            return;
        }
        setZoomState(sheetsRef.current[activeSheetName]?.zoom || 1);
    }, [isFullScreen]); // eslint-disable-line react-hooks/exhaustive-deps
    // The used part of the sheet with its headers, in unzoomed pixels: through the
    // last value, merged cell and floating picture or shape.
    const fitContent = useMemo(() => {
        if (!isFullScreen) return null;
        const used = sheetUsedRange(cells);
        let lastRow = used.maxRow, lastCol = used.maxCol;
        for (const m of merges) {
            const end = parseCellRef(m.end);
            if (end) { lastRow = Math.max(lastRow, end.row); lastCol = Math.max(lastCol, end.col); }
        }
        for (const item of media) {
            const right = (colOffsets[item.col] ?? 0) + (item.offsetX || 0) + (item.width || 0);
            const bottom = (rowOffsets[item.row] ?? 0) + (item.offsetY || 0) + (item.height || 0);
            lastCol = Math.max(lastCol, bandIndexForPixel(colOffsets, right));
            lastRow = Math.max(lastRow, bandIndexForPixel(rowOffsets, bottom));
        }
        const cols = Math.min(columnCount, lastCol + 1), rows = Math.min(rowCount, lastRow + 1);
        return { width: colOffsets[cols] ?? colOffsets[colOffsets.length - 1], height: rowOffsets[rows] ?? rowOffsets[rowOffsets.length - 1] };
    }, [isFullScreen, cells, merges, media, colOffsets, rowOffsets, columnCount, rowCount]);
    useEffect(() => {
        if (!isFullScreen || !fitToScreen) return;
        const next = fitZoom({ width: gridAreaSize.width, height: gridAreaSize.height - 2 }, fitContent);
        if (next !== null) setZoomState(next);
    }, [isFullScreen, fitToScreen, gridAreaSize, fitContent]);
    const toggleFitToScreen = useCallback(() => {
        if (fitToScreen) {
            setFitToScreen(false);
            setZoomState(sheetsRef.current[activeSheetName]?.zoom || 1);
        } else {
            setFitToScreen(true);
        }
    }, [fitToScreen, activeSheetName, sheetsRef]);

    // On a page that scrolls around the grid (`scrollPageFirst`), the grid is as tall
    // as the page's visible height less the ribbon, formula bar and sheet tabs, so
    // that once the page has scrolled to its end the grid fills the screen.
    const [pageGridHeight, setPageGridHeight] = useState(0);
    useEffect(() => {
        const root = rootRef.current, grid = gridContainerRef.current;
        if (!scrollPageFirst || isFullScreen || !root || !grid || !gridAreaEl) return;
        const page = scrollParentOf(root);
        const update = () => {
            const chrome = root.getBoundingClientRect().height - grid.getBoundingClientRect().height;
            const next = Math.max(240, Math.floor(page.clientHeight - chrome - 16));
            setPageGridHeight((prev) => (prev === next ? prev : next));
        };
        update();
        const ro = new ResizeObserver(update);
        ro.observe(page);
        ro.observe(root);
        return () => ro.disconnect();
    }, [scrollPageFirst, isFullScreen, gridAreaEl]);
    // Scrolling down over the grid moves the page until it's at its end (see
    // pageShareOfScroll); scrolling up is the browser's own (grid first, then page).
    // A key that moves around the grid first brings the grid fully into view.
    useEffect(() => {
        const grid = gridContainerRef.current;
        if (!scrollPageFirst || isFullScreen || !grid || !gridAreaEl) return;
        const page = scrollParentOf(grid);
        const room = () => page.scrollHeight - page.clientHeight - page.scrollTop;
        const onWheel = (e) => {
            if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
            const share = pageShareOfScroll(wheelPixels(e, page.clientHeight), room());
            if (!share) return;
            e.preventDefault();
            page.scrollTop += share;
        };
        let lastY = null;
        const onTouchStart = (e) => { lastY = e.touches.length === 1 ? e.touches[0].clientY : null; };
        const onTouchMove = (e) => {
            if (lastY === null || e.touches.length !== 1) return;
            const y = e.touches[0].clientY;
            const share = pageShareOfScroll(lastY - y, room());
            lastY = y;
            if (!share) return;
            e.preventDefault();
            page.scrollTop += share;
        };
        const NAV_KEYS = new Set(["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End", "Enter", "Tab"]);
        const onKeyDown = (e) => {
            if (!NAV_KEYS.has(e.key)) return;
            const below = grid.getBoundingClientRect().bottom - page.getBoundingClientRect().bottom;
            if (below > 0) page.scrollTop += Math.min(below + 8, room());
        };
        grid.addEventListener("wheel", onWheel, { passive: false });
        grid.addEventListener("touchstart", onTouchStart, { passive: true });
        grid.addEventListener("touchmove", onTouchMove, { passive: false });
        grid.addEventListener("keydown", onKeyDown);
        return () => {
            grid.removeEventListener("wheel", onWheel);
            grid.removeEventListener("touchstart", onTouchStart);
            grid.removeEventListener("touchmove", onTouchMove);
            grid.removeEventListener("keydown", onKeyDown);
        };
    }, [scrollPageFirst, isFullScreen, gridAreaEl]);

    // The sheet tabs stay pinned to the bottom of a scrolling page (position: sticky),
    // which keeps clear of that page's own bottom padding and so leaves a strip of
    // the grid showing under them; this moves them down over that strip.
    const [tabBarBottom, setTabBarBottom] = useState(0);
    useEffect(() => {
        if (isFullScreen || !rootRef.current) return;
        const page = scrollParentOf(rootRef.current);
        setTabBarBottom(-(parseFloat(getComputedStyle(page).paddingBottom) || 0));
    }, [isFullScreen, isLoading]);
    // A horizontal scrollbar pinned above the sheet tabs, for while the grid's own
    // is out of sight below them (see useStickyHScroll).
    const { tabBarRef, proxyRef: hScrollProxyRef, bar: stickyHScroll } = useStickyHScroll({
        gridRef: gridContainerRef, rootRef, isFullScreen, isLoading, activeSheetName,
        contentWidth: colOffsets[columnCount], zoom,
    });
    // How far the pinned tabs are kept below the top of the grid: its column-header
    // row (A, B, C...) as drawn at the current zoom, plus its top border, and the
    // scrollbar pinned above them while it shows.
    const tabBarClearance = Math.ceil(HEADER_ROW_HEIGHT * zoom) + 1 + (stickyHScroll.visible ? stickyHScroll.height : 0);

    // -2 for the grid wrapper's top/bottom border.
    const gridMaxHeight = isFullScreen && gridAreaHeight > 0
        ? Math.max(120, gridAreaHeight - 2)
        : scrollPageFirst && pageGridHeight > 0 ? pageGridHeight : 560;

    const guardEditable = () => {
        if (readOnly) return false;
        if (isSheetReadOnly) { toast.info("This is a PivotTable — edit the source data instead."); return false; }
        return true;
    };

    const hasContentAt = (row, col) => {
        const v = displayGrid[getCellId(row, col)];
        return v !== undefined && v !== "";
    };
    // The cursor can go anywhere in the grid, not just as far as it is drawn: the
    // drawn grid follows it (see rowCount). Ctrl+Arrow past the data goes to the end.
    const inSheet = (row, col) => row >= 0 && row < Math.max(rowCount, GRID_MAX_ROWS) && col >= 0 && col < Math.max(columnCount, GRID_MAX_COLS);
    const isBandVisible = (row, col) => !hiddenRowSet.has(row) && !hiddenColSet.has(col);

    // Next visible cell in a direction (hidden rows/columns are skipped).
    const nextVisible = (row, col, dRow, dCol) => {
        let r = row + dRow, c = col + dCol;
        while (inSheet(r, c) && !isBandVisible(r, c)) { r += dRow; c += dCol; }
        return inSheet(r, c) ? { row: r, col: c } : null;
    };
    const stepFrom = (row, col, dRow, dCol, steps = 1) => {
        let pos = { row, col };
        for (let i = 0; i < steps; i++) {
            const next = nextVisible(pos.row, pos.col, dRow, dCol);
            if (!next) break;
            pos = next;
        }
        return pos;
    };

    // Ctrl+Arrow: from inside a block of data, jump to its last filled cell;
    // otherwise jump to the next filled cell, or the sheet edge if none.
    const edgeFrom = (row, col, dRow, dCol) => {
        const first = nextVisible(row, col, dRow, dCol);
        if (!first) return { row, col };
        if (hasContentAt(row, col) && hasContentAt(first.row, first.col)) {
            let pos = first;
            for (;;) {
                const next = nextVisible(pos.row, pos.col, dRow, dCol);
                if (!next || !hasContentAt(next.row, next.col)) return pos;
                pos = next;
            }
        }
        let pos = first;
        for (;;) {
            if (hasContentAt(pos.row, pos.col)) return pos;
            const next = nextVisible(pos.row, pos.col, dRow, dCol);
            if (!next) return pos;
            pos = next;
        }
    };

    // Calls `visit(id, row, col)` for every cell that can show something: one
    // with a typed value or formula, or one a formula spills into. Position
    // filters belong in `visit` ahead of any displayGrid read, so a pass over a
    // large sheet only formats the cells it actually needs.
    const forEachFilledCell = (visit) => {
        const emit = (id) => {
            const pos = cellPosOf(id);
            if (pos >= 0) {
                const col = pos % CELL_POS_STRIDE;
                visit(id, (pos - col) / CELL_POS_STRIDE, col);
                return;
            }
            const ref = parseCellRef(id);
            if (ref) visit(id, ref.row, ref.col);
        };
        forEachCellId(cells, (id, cell) => {
            const v = cell?.value;
            if (v !== undefined && v !== null && v !== "") emit(id);
        });
        for (const id of evaluation.spillAnchors.keys()) emit(id);
    };

    const lastUsedCell = () => {
        let maxRow = 0, maxCol = 0;
        forEachFilledCell((id, row, col) => {
            if (row <= maxRow && col <= maxCol) return;
            if (displayGrid[id] === "") return;
            if (row > maxRow) maxRow = row;
            if (col > maxCol) maxCol = col;
        });
        return { row: Math.min(maxRow, rowCount - 1), col: Math.min(maxCol, columnCount - 1) };
    };

    // Excel's "current region": the block around a cell bounded by empty
    // rows and columns (Ctrl+A, Ctrl+L and Ctrl+Shift+L all start from it).
    const currentRegion = (row, col) => {
        let top = row, bottom = row, left = col, right = col;
        const anyContent = (r1, r2, c1, c2) => {
            for (let r = Math.max(0, r1); r <= Math.min(rowCount - 1, r2); r++) {
                for (let c = Math.max(0, c1); c <= Math.min(columnCount - 1, c2); c++) if (hasContentAt(r, c)) return true;
            }
            return false;
        };
        for (let changed = true; changed;) {
            changed = false;
            if (top > 0 && anyContent(top - 1, top - 1, left - 1, right + 1)) { top--; changed = true; }
            if (bottom < rowCount - 1 && anyContent(bottom + 1, bottom + 1, left - 1, right + 1)) { bottom++; changed = true; }
            if (left > 0 && anyContent(top - 1, bottom + 1, left - 1, left - 1)) { left--; changed = true; }
            if (right < columnCount - 1 && anyContent(top - 1, bottom + 1, right + 1, right + 1)) { right++; changed = true; }
        }
        return { minRow: top, maxRow: bottom, minCol: left, maxCol: right };
    };

    // Selects a rectangle; the active cell can sit anywhere inside it (Ctrl+A
    // keeps it where it was, like Excel).
    const selectBounds = ({ minRow, maxRow, minCol, maxCol }, activeId = getCellId(minRow, minCol)) => {
        setSelectedMediaId(null);
        setActiveCell(activeId);
        setSelection({ start: getCellId(minRow, minCol), end: getCellId(maxRow, maxCol) });
    };
    const isMultiSelection = !!selectionBounds && (selectionBounds.minRow !== selectionBounds.maxRow || selectionBounds.minCol !== selectionBounds.maxCol);

    // Moves the active cell, or with `extend` moves the selection's far corner
    // while the active cell stays put (Shift+Arrow semantics).
    const moveTo = (pos, extend) => {
        const id = resolveToAnchor(getCellId(pos.row, pos.col));
        if (extend) {
            setSelectionRaw((prev) => ({ start: prev.start, end: id }));
            scrollCellIntoView(id);
            return;
        }
        setSelectedMediaId(null);
        setActiveCell(id);
        setSelection({ start: id, end: id });
    };

    const pageRows = () => Math.max(1, Math.floor((gridContainerRef.current?.clientHeight || 400) / DEFAULT_ROW_HEIGHT) - 1);
    const pageCols = () => Math.max(1, Math.floor(((gridContainerRef.current?.clientWidth || 800) - ROW_HEADER_WIDTH) / DEFAULT_COLUMN_WIDTH) - 1);

    // Ctrl+D / Ctrl+R: copy the top row (or left column) across the rest of
    // the selection — or from the row above / column left of a single-row
    // (single-column) selection. Relative references shift like the fill handle.
    const fillFromEdge = (direction) => {
        if (!guardEditable() || !selectionBounds) return;
        let { minRow, maxRow, minCol, maxCol } = selectionBounds;
        const down = direction === "down";
        if (down ? minRow === maxRow : minCol === maxCol) {
            if (down ? minRow === 0 : minCol === 0) return;
            if (down) minRow -= 1; else minCol -= 1;
        }
        mutateActiveCells((next) => {
            for (let r = minRow; r <= maxRow; r++) {
                if (hiddenRowSet.has(r)) continue;
                for (let c = minCol; c <= maxCol; c++) {
                    const srcRow = down ? minRow : r, srcCol = down ? c : minCol;
                    if (r === srcRow && c === srcCol) continue;
                    const targetId = getCellId(r, c);
                    const source = next[getCellId(srcRow, srcCol)];
                    if (!source) { delete next[targetId]; continue; }
                    next[targetId] = { ...source, value: isFormula(source.value) ? adjustFormula(source.value, r - srcRow, c - srcCol) : source.value };
                }
            }
        });
    };

    // Ctrl+Enter: the entry goes into every selected cell, formulas adjusted
    // relative to the cell being edited.
    const commitEditToSelection = () => {
        if (!editingCell) return;
        if (!selectionBounds || !isMultiSelection) { commitEdit(); focusGrid(); return; }
        const origin = parseCellRef(editingCell);
        const value = editValue;
        const { minRow, maxRow, minCol, maxCol } = selectionBounds;
        editSessionRef.current = null;
        mutateActiveCells((next, sheet) => {
            for (let r = minRow; r <= maxRow; r++) {
                for (let c = minCol; c <= maxCol; c++) {
                    if (hiddenRowSet.has(r) || hiddenColSet.has(c)) continue;
                    const id = getCellId(r, c);
                    const v = isFormula(value) ? adjustFormula(value, r - origin.row, c - origin.col) : value;
                    const merged = { ...(next[id] || {}), value: v };
                    if (!mergeMap[id]) {
                        if (wrapsToFit(merged, columnWidths[c] || DEFAULT_COLUMN_WIDTH)) merged.wrap = true;
                        growRowToFit(sheet, r, merged, columnWidths[c] || DEFAULT_COLUMN_WIDTH);
                    }
                    if (isBlankCell(merged)) delete next[id]; else next[id] = merged;
                }
            }
        });
        setEditingCell(null);
        setEditValue("");
        formulaInsertRange.current = null;
        focusGrid();
    };

    // Enter / Shift+Enter / Tab / Shift+Tab while editing.
    const commitAndMove = (dRow, dCol) => {
        const origin = parseCellRef(editingCell || activeCell);
        commitEdit();
        if (origin) moveTo(stepFrom(origin.row, origin.col, dRow, dCol), false);
        focusGrid();
    };

    const insertIntoEditor = (el, text) => {
        const start = el.selectionStart ?? editValue.length;
        const end = el.selectionEnd ?? start;
        setEditValue(editValue.slice(0, start) + text + editValue.slice(end));
        formulaInsertRange.current = null;
        requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + text.length, start + text.length); });
    };

    // --- Hide / unhide rows & columns ---

    const setHiddenBands = (key, indexes, hide) => {
        if (readOnly) return;
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            const set = new Set(sheet[key] || []);
            indexes.forEach((i) => (hide ? set.add(i) : set.delete(i)));
            if (set.size) sheet[key] = [...set].sort((a, b) => a - b);
            else delete sheet[key];
        });
    };
    const bandRange = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

    const hideSelectedRows = () => {
        if (readOnly || !selectionBounds) return;
        const { minRow, maxRow } = selectionBounds;
        const remaining = bandRange(0, rowCount - 1).filter((r) => (r < minRow || r > maxRow) && !hiddenRowSet.has(r));
        if (!remaining.length) { toast.error("You can't hide every row."); return; }
        setHiddenBands("hiddenRows", bandRange(minRow, maxRow), true);
        const landing = remaining.find((r) => r > maxRow) ?? remaining[remaining.length - 1];
        moveTo({ row: landing, col: parseCellRef(activeCell).col }, false);
    };
    const hideSelectedColumns = () => {
        if (readOnly || !selectionBounds) return;
        const { minCol, maxCol } = selectionBounds;
        const remaining = bandRange(0, columnCount - 1).filter((c) => (c < minCol || c > maxCol) && !hiddenColSet.has(c));
        if (!remaining.length) { toast.error("You can't hide every column."); return; }
        setHiddenBands("hiddenCols", bandRange(minCol, maxCol), true);
        const landing = remaining.find((c) => c > maxCol) ?? remaining[remaining.length - 1];
        moveTo({ row: parseCellRef(activeCell).row, col: landing }, false);
    };
    // The hidden rows/columns that the span min..max covers or sits right next
    // to, each taken as a whole run — with rows 1–4 hidden and row 5 selected,
    // all four come back, not just row 4.
    const hiddenBandsTouching = (list, min, max) => {
        const touching = [];
        let run = [];
        const flush = () => {
            if (run.length && run[0] <= max + 1 && run[run.length - 1] >= min - 1) touching.push(...run);
            run = [];
        };
        for (const i of [...list].sort((a, b) => a - b)) {
            if (run.length && i !== run[run.length - 1] + 1) flush();
            run.push(i);
        }
        flush();
        return touching;
    };
    // Unhides any hidden rows/columns inside or next to the selection — select
    // across the double-line marker (or the whole sheet) first, like Excel.
    const unhideSelectedRows = () => {
        if (!selectionBounds) return;
        const inside = hiddenBandsTouching(hiddenRows, selectionBounds.minRow, selectionBounds.maxRow);
        if (!inside.length) { toast.info("Select the rows on both sides of the hidden ones, then unhide."); return; }
        setHiddenBands("hiddenRows", inside, false);
    };
    const unhideSelectedColumns = () => {
        if (!selectionBounds) return;
        const inside = hiddenBandsTouching(hiddenCols, selectionBounds.minCol, selectionBounds.maxCol);
        if (!inside.length) { toast.info("Select the columns on both sides of the hidden ones, then unhide."); return; }
        setHiddenBands("hiddenCols", inside, false);
    };
    // The header arrows: unhides the whole run of hidden rows/columns that `index` is in.
    const unhideRun = (key, index) => {
        setHiddenBands(key, hiddenBandsTouching(key === "hiddenRows" ? hiddenRows : hiddenCols, index, index), false);
    };
    const unhideExpander = (key, index, glyph, position, title) => (
        <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); unhideRun(key, index); }}
            className={cn("absolute z-20 flex items-center justify-center w-3 h-3 text-[7px] leading-none text-indigo-600 bg-indigo-50 hover:bg-indigo-200 rounded-sm cursor-pointer", position)}
            title={title}
        >
            {glyph}
        </button>
    );

    // The narrowest column `colIdx` can be with none of its text cut off: the
    // widest text shown in it, plus the padding it's drawn with. A cell merged
    // across columns counts what its text needs beyond the merge's other columns.
    // Wrapped text grows its row instead, so it sets no minimum. Kept in a ref so
    // startColumnResize (above) can call it; it's read once per drag.
    const columnTextMinRef = useRef(null);
    columnTextMinRef.current = (colIdx) => {
        const needFor = (id) => {
            const cell = cells[id];
            if (cell?.wrap || cell?.rotation) return 0;
            const text = showFormulas && isFormula(cell?.value) ? cell.value : displayGrid[id];
            if (text === undefined || text === null || text === "") return 0;
            const runs = cell?.rich && text === cell.value ? cellRuns(cell) : undefined;
            const width = runs
                ? runSegments(cell.value, runs).reduce((sum, seg) => sum + measureShownText(seg.text, { ...cell, ...Object.fromEntries(Object.entries(seg.style || {}).filter(([, v]) => v !== undefined)) }), 0)
                : measureShownText(text, cell);
            // px-1.5 each side, ~9px per indent level, a conditional-format icon's
            // strip, an AutoFilter button, and 2px for the border and rounding.
            const padding = 12 + (cell?.indent || 0) * 9 + (conditionalMap[id]?.icon ? 16 : 0) + (filterHeaderTables[id] ? 16 : 0) + 2;
            return width + padding;
        };
        let need = 0;
        forEachFilledCell((id, row, col) => {
            if (col !== colIdx || hiddenRowSet.has(row) || mergeMap[id]) return;
            need = Math.max(need, needFor(id));
        });
        for (const m of merges) {
            const s = parseCellRef(m.start), e = parseCellRef(m.end);
            if (!s || !e || colIdx < s.col || colIdx > e.col) continue;
            let others = 0;
            for (let c = s.col; c <= e.col; c++) if (c !== colIdx) others += widthForCol(c);
            need = Math.max(need, needFor(m.start) - others);
        }
        return Math.ceil(need);
    };

    // --- AutoFit ---

    const autoFitColumnRange = (minCol, maxCol) => {
        if (readOnly) return;
        const widest = {};
        forEachFilledCell((id, row, col) => {
            if (col < minCol || col > maxCol || hiddenRowSet.has(row) || mergeMap[id]) return;
            const text = displayGrid[id];
            if (text === "") return;
            // Indent adds 9px of padding per level when the cell is drawn.
            const indent = (cells[id]?.indent || 0) * 9;
            widest[col] = Math.max(widest[col] || 0, measureTextWidth(text, cells[id]) + indent);
        });
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            sheet.columnWidths = { ...(sheet.columnWidths || {}) };
            for (let c = minCol; c <= maxCol; c++) {
                if (widest[c] === undefined) delete sheet.columnWidths[c];
                else sheet.columnWidths[c] = clamp(Math.ceil(widest[c]) + 16, MIN_COLUMN_WIDTH, 600);
            }
        });
    };

    const autoFitColumns = () => {
        if (!selectionBounds) return;
        autoFitColumnRange(selectionBounds.minCol, selectionBounds.maxCol);
    };

    // Double-clicking a column's right border fits it to its contents, like
    // Excel. When that column is part of a whole-column selection, every
    // selected column is fitted.
    const handleColumnBorderDoubleClick = (colIdx) => {
        const b = selectionBounds;
        const inColumnSelection = b && b.minRow === 0 && b.maxRow === rowCount - 1 && colIdx >= b.minCol && colIdx <= b.maxCol;
        if (inColumnSelection) autoFitColumnRange(b.minCol, b.maxCol);
        else autoFitColumnRange(colIdx, colIdx);
    };

    // AutoFit Row Height drops the rows' own heights, so they go back to being
    // sized to what they hold (see contentHeights) and keep following it.
    const autoFitRowRange = (minRow, maxRow) => {
        if (readOnly) return;
        if (!Object.keys(rowHeights).some((r) => Number(r) >= minRow && Number(r) <= maxRow)) return;
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            sheet.rowHeights = { ...(sheet.rowHeights || {}) };
            for (const r of Object.keys(sheet.rowHeights)) if (Number(r) >= minRow && Number(r) <= maxRow) delete sheet.rowHeights[r];
        });
    };

    const autoFitRows = () => {
        if (!selectionBounds) return;
        autoFitRowRange(selectionBounds.minRow, selectionBounds.maxRow);
    };

    // Double-clicking a row's bottom border fits it to its contents; when that
    // row is part of a whole-row selection, every selected row is fitted.
    const handleRowBorderDoubleClick = (rowIdx) => {
        const b = selectionBounds;
        const inRowSelection = b && b.minCol === 0 && b.maxCol === columnCount - 1 && rowIdx >= b.minRow && rowIdx <= b.maxRow;
        if (inRowSelection) autoFitRowRange(b.minRow, b.maxRow);
        else autoFitRowRange(rowIdx, rowIdx);
    };

    // --- View: Freeze Panes ---
    // Rows above and columns left of the active cell stay in view while the rest
    // scrolls. Unlike Excel, which freezes what is on screen above the cell, this
    // always counts from row 1 / column A, so what is frozen doesn't depend on
    // where the sheet happened to be scrolled.
    const isFrozen = freezeRows > 0 || freezeCols > 0;
    const setFreeze = (rowsToFreeze, colsToFreeze) => {
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (rowsToFreeze > 0 || colsToFreeze > 0) sheet.freeze = { rows: rowsToFreeze, cols: colsToFreeze };
            else delete sheet.freeze;
        });
    };
    const freezePanesAtActiveCell = () => {
        if (isFrozen) { setFreeze(0, 0); return; }
        const ref = parseCellRef(activeCell);
        if (!ref) return;
        if (ref.row === 0 && ref.col === 0) {
            toast.info("Select the cell below the rows and to the right of the columns you want to freeze.");
            return;
        }
        setFreeze(ref.row, ref.col);
    };

    // --- Sheets: navigation, hide / unhide ---

    const visibleSheetNames = Object.keys(sheets).filter((name) => !sheets[name]?.hidden);
    const hiddenSheetNames = Object.keys(sheets).filter((name) => sheets[name]?.hidden);

    const switchSheetBy = (delta) => {
        if (visibleSheetNames.length < 2) return;
        const idx = visibleSheetNames.indexOf(activeSheetName);
        switchSheet(visibleSheetNames[(idx + delta + visibleSheetNames.length) % visibleSheetNames.length]);
        focusGrid();
    };

    const hideSheet = (name) => {
        if (readOnly) return;
        if (visibleSheetNames.length <= 1) { toast.error("A workbook needs at least one visible sheet."); return; }
        updateSheets((next) => { next[name].hidden = true; });
        if (name === activeSheetName) switchSheet(visibleSheetNames.find((n) => n !== name));
    };
    const unhideSheet = (name) => {
        if (readOnly) return;
        updateSheets((next) => { delete next[name].hidden; });
        switchSheet(name);
    };

    // --- Tables & AutoFilter ---

    const tableAt = (row, col) => tables.find((t) => {
        const s = parseCellRef(t.range.start), e = parseCellRef(t.range.end);
        return s && e && row >= Math.min(s.row, e.row) && row <= Math.max(s.row, e.row) && col >= Math.min(s.col, e.col) && col <= Math.max(s.col, e.col);
    });
    // The range a table/filter command acts on, like Excel: a single cell
    // grows to the data region around it; a selected header row (a slice such
    // as A1:D1, or the whole row via its row number) grows down to the last
    // contiguous data row; any taller selection is used exactly as selected.
    const regionForCommand = () => {
        const ref = parseCellRef(activeCell);
        if (!isMultiSelection) return currentRegion(ref.row, ref.col);
        if (selectionBounds.minRow !== selectionBounds.maxRow) return selectionBounds;
        const headerRow = selectionBounds.minRow;
        let { minCol, maxCol } = selectionBounds;
        if (minCol === 0 && maxCol === columnCount - 1) {
            // Whole row: narrow to the run of filled header cells around the
            // active column, or the first such run if that cell is empty.
            let start = hasContentAt(headerRow, ref.col) ? ref.col : -1;
            for (let c = 0; start < 0 && c < columnCount; c++) if (hasContentAt(headerRow, c)) start = c;
            if (start < 0) return selectionBounds;
            minCol = maxCol = start;
            while (minCol > 0 && hasContentAt(headerRow, minCol - 1)) minCol--;
            while (maxCol < columnCount - 1 && hasContentAt(headerRow, maxCol + 1)) maxCol++;
        }
        let maxRow = headerRow;
        const rowHasData = (r) => {
            for (let c = minCol; c <= maxCol; c++) if (hasContentAt(r, c)) return true;
            return false;
        };
        while (maxRow < rowCount - 1 && rowHasData(maxRow + 1)) maxRow++;
        return { minRow: headerRow, maxRow, minCol, maxCol };
    };

    // Ctrl+L / Ctrl+T: format the selection (or the data region around the
    // active cell) as a table with filter buttons.
    const formatAsTableShortcut = () => {
        if (!guardEditable()) return;
        const bounds = regionForCommand();
        if (bounds.minRow === bounds.maxRow) { toast.info("Select a range with a header row to format as a table."); return; }
        applyTable(selectedTableStyleKey, true, bounds);
        selectBounds(bounds);
    };

    // Ctrl+Shift+L: turn filter buttons on/off for the table under the
    // cursor, or add plain (unstyled) AutoFilter to the current region.
    const toggleAutoFilter = () => {
        if (!guardEditable()) return;
        const ref = parseCellRef(activeCell);
        const table = tableAt(ref.row, ref.col);
        if (table) {
            updateSheets((next) => {
                const sheet = next[activeSheetName];
                const t = (sheet.tables || []).find((x) => x.id === table.id);
                if (!t) return;
                // A plain AutoFilter is nothing but its filter buttons, so
                // turning it off removes it; a styled table just loses them.
                if (!t.styleKey && t.filtersEnabled) {
                    sheet.tables = sheet.tables.filter((x) => x.id !== table.id);
                    return;
                }
                t.filtersEnabled = !t.filtersEnabled;
                if (!t.filtersEnabled) t.filters = {};
            });
            return;
        }
        const bounds = regionForCommand();
        if (bounds.minRow === bounds.maxRow) { toast.info("Select a range with a header row to add filters."); return; }
        updateSheets((next) => {
            const sheet = next[activeSheetName];
            if (!sheet.tables) sheet.tables = [];
            sheet.tables.push({
                id: `table-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                range: { start: getCellId(bounds.minRow, bounds.minCol), end: getCellId(bounds.maxRow, bounds.maxCol) },
                styleKey: null,
                filtersEnabled: true,
                filters: {},
            });
        });
    };

    // --- Insert / delete from the keyboard (Ctrl++ / Ctrl+-) ---

    const isFullRows = () => selectionBounds && selectionBounds.minCol === 0 && selectionBounds.maxCol === columnCount - 1;
    const isFullColumns = () => selectionBounds && selectionBounds.minRow === 0 && selectionBounds.maxRow === rowCount - 1;
    const runInsertDelete = (mode, kind) => {
        if (!selectionBounds) return;
        const { minRow, maxRow, minCol, maxCol } = selectionBounds;
        if (kind === "rows") (mode === "insert" ? insertRows : deleteRows)(minRow, maxRow - minRow + 1);
        else (mode === "insert" ? insertColumns : deleteColumns)(minCol, maxCol - minCol + 1);
    };
    const insertDeleteShortcut = (mode) => {
        if (!guardEditable() || !selectionBounds) return;
        if (isFullRows()) runInsertDelete(mode, "rows");
        else if (isFullColumns()) runInsertDelete(mode, "cols");
        else setInsertDeleteMode(mode);
    };

    // --- Formatting shortcuts ---

    const applyFormatShortcut = (numberFormat, decimalPlaces) => {
        if (!guardEditable()) return;
        applyToSelection((cell) => ({
            ...cell,
            numberFormat: numberFormat === "general" ? undefined : numberFormat,
            numberPattern: undefined,
            decimalPlaces: decimalPlaces ?? cell.decimalPlaces,
        }));
    };

    const applyFormatCellsPatch = (patch) => {
        if (!guardEditable()) return;
        applyToSelection((cell) => {
            const next = { ...cell, ...patch };
            for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
            return next;
        });
        focusGrid();
    };

    // --- Paste Special ---

    const applyPasteSpecial = ({ paste, operation, skipBlanks, transpose }) => {
        focusGrid();
        if (!clipboard) { toast.info("Copy some cells first (Ctrl+C)."); return; }
        if (clipboard.kind === "media") { toast.info("Paste Special works with cells. To paste a picture or shape, use Paste (Ctrl+V)."); return; }
        if (clipboard.type === "cut") { toast.error("Paste Special works with copied cells, not cut ones."); return; }
        if (!guardEditable() || !selectionBounds) return;
        const { height, width, cellsByRelPos, valuesByRelPos = {}, sourceBounds } = clipboard;
        const outHeight = transpose ? width : height, outWidth = transpose ? height : width;
        const targetRow = selectionBounds.minRow, targetCol = selectionBounds.minCol;
        const OPS = {
            add: [(a, b) => a + b, "+"],
            subtract: [(a, b) => a - b, "-"],
            multiply: [(a, b) => a * b, "*"],
            divide: [(a, b) => (b === 0 ? null : a / b), "/"],
        };
        const asText = (v) => (v === true ? "TRUE" : v === false ? "FALSE" : v === null || v === undefined ? undefined : String(v));

        mutateActiveCells((next, sheet) => {
            // "All" and "Formats" bring the copied cells' merges along (turned, for Transpose).
            if ((paste === "all" || paste === "formats") && operation === "none") {
                const copied = (clipboard.merges || []).map((m) => (transpose ? { row: m.col, col: m.row, rowSpan: m.colSpan, colSpan: m.rowSpan } : m));
                sheet.merges = mergesAfterPaste(plainOf(sheet.merges) || [], copied, { row: targetRow, col: targetCol, height: outHeight, width: outWidth });
            }
            // "All" (as it is, not turned) brings the pictures, shapes and videos on the
            // copied cells too — except onto the cells they were copied from.
            const ontoItself = clipboard.sourceSheetName === activeSheetName && targetRow === sourceBounds.minRow && targetCol === sourceBounds.minCol;
            if (paste === "all" && operation === "none" && !transpose && clipboard.media?.length && !ontoItself) {
                sheet.media = pasteRangeMedia(sheet.media, clipboard.media, {
                    row: targetRow, col: targetCol, maxRow: GRID_MAX_ROWS - 1, maxCol: GRID_MAX_COLS - 1, newId: newMediaId,
                });
            }
            for (let r = 0; r < outHeight; r++) {
                for (let c = 0; c < outWidth; c++) {
                    const [sr, sc] = transpose ? [c, r] : [r, c];
                    const key = `${sr},${sc}`;
                    const src = cellsByRelPos[key];
                    const srcValue = valuesByRelPos[key];
                    const srcIsBlank = (src?.value === undefined || src?.value === "") && srcValue === undefined;
                    if (skipBlanks && srcIsBlank) continue;

                    const tRow = targetRow + r, tCol = targetCol + c;
                    const id = getCellId(tRow, tCol);
                    const existing = next[id] || {};
                    const { value: _unused, ...srcFormat } = src || {};
                    let result;

                    if (paste === "formats") {
                        result = { ...srcFormat, value: existing.value };
                    } else {
                        let newValue;
                        if (paste === "values") newValue = asText(srcValue);
                        else if (src?.value !== undefined && src.value !== "") {
                            newValue = isFormula(src.value)
                                ? adjustFormula(src.value, tRow - (sourceBounds.minRow + sr), tCol - (sourceBounds.minCol + sc))
                                : src.value;
                        } else newValue = asText(srcValue); // spilled result: paste as a value

                        if (operation !== "none") {
                            if (typeof srcValue !== "number") continue; // text/blank sources leave the target alone
                            const [fn, symbol] = OPS[operation];
                            const targetRaw = existing.value;
                            if (isFormula(targetRaw)) {
                                newValue = `=(${String(targetRaw).trim().slice(1)})${symbol}${srcValue}`;
                            } else {
                                const current = targetRaw === undefined || targetRaw === "" ? 0 : Number(rawGrid[id]);
                                if (!Number.isFinite(current)) continue;
                                const combined = fn(current, srcValue);
                                if (combined === null) { newValue = "#DIV/0!"; }
                                else newValue = String(parseFloat(combined.toPrecision(15)));
                            }
                            result = { ...existing, value: newValue };
                        } else {
                            // "All" brings the source formatting along; formulas/values keep the target's.
                            result = paste === "all" ? { ...srcFormat, value: newValue } : { ...existing, value: newValue };
                        }
                    }
                    if (isBlankCell(result)) delete next[id]; else next[id] = result;
                }
            }
        });
        setSelection({ start: getCellId(targetRow, targetCol), end: getCellId(targetRow + outHeight - 1, targetCol + outWidth - 1) });
    };

    // --- Go To (Ctrl+G / F5) ---

    const goToReference = (text) => {
        const cleaned = String(text).trim().toUpperCase().replace(/\$/g, "");
        const [a, b = a] = cleaned.split(":");
        const s = parseCellRef(a || ""), e = parseCellRef(b || "");
        if (!s || !e) return "Enter a cell like B12 or a range like A1:D20.";
        const maxRow = Math.max(s.row, e.row), maxCol = Math.max(s.col, e.col);
        // The drawn grid grows to take in the selection (see rowCount); only the
        // grid's own end is a limit.
        const lastRow = Math.max(rowCount, GRID_MAX_ROWS), lastCol = Math.max(columnCount, GRID_MAX_COLS);
        if (maxRow >= lastRow || maxCol >= lastCol) return `That's outside the sheet (last cell ${indexToCol(lastCol - 1)}${lastRow}).`;
        const bounds = { minRow: Math.min(s.row, e.row), maxRow, minCol: Math.min(s.col, e.col), maxCol };
        selectBounds(bounds);
        requestAnimationFrame(() => scrollCellIntoView(getCellId(bounds.minRow, bounds.minCol)));
        focusGrid();
        return null;
    };

    // --- Print (Ctrl+P): just the used range of the active sheet ---

    const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
    const printActiveSheet = () => {
        const { row: lastRow, col: lastCol } = lastUsedCell();
        let html = "<table><colgroup>";
        for (let c = 0; c <= lastCol; c++) if (!hiddenColSet.has(c)) html += `<col style="width:${widthForCol(c)}px">`;
        html += "</colgroup><tbody>";
        for (let r = 0; r <= lastRow; r++) {
            if (hiddenRowSet.has(r)) continue;
            html += `<tr style="height:${heightForRow(r)}px">`;
            for (let c = 0; c <= lastCol; c++) {
                if (hiddenColSet.has(c)) continue;
                const id = getCellId(r, c);
                const merge = mergeMap[id];
                if (merge && merge.start !== id) continue;
                const cell = cells[id];
                let spanAttrs = "";
                if (merge) {
                    const ms = parseCellRef(merge.start), me = parseCellRef(merge.end);
                    spanAttrs = ` rowspan="${me.row - ms.row + 1}" colspan="${me.col - ms.col + 1}"`;
                }
                const style = cellInlineCss(cell, conditionalMap[id], { numeric: typeof rawGrid[id] === "number", layout: true });
                const text = showFormulas && isFormula(cell?.value) ? cell.value : (displayGrid[id] ?? "");
                html += `<td${spanAttrs} style="${style}">${escapeHtml(text)}</td>`;
            }
            html += "</tr>";
        }
        html += "</tbody></table>";

        const iframe = document.createElement("iframe");
        iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
        document.body.appendChild(iframe);
        const doc = iframe.contentDocument;
        doc.open();
        doc.write(`<!doctype html><html><head><title>${escapeHtml(activeSheetName)}</title><style>
            body{font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;margin:16px;color:#0f172a}
            h1{font-size:14px;margin:0 0 8px}
            table{border-collapse:collapse;table-layout:fixed}
            td{padding:2px 6px;overflow:hidden;${gridlinesVisible ? "outline:1px solid #e2e8f0;" : ""}}
        </style></head><body><h1>${escapeHtml(activeSheetName)}</h1>${html}</body></html>`);
        doc.close();
        const cleanup = () => setTimeout(() => iframe.remove(), 500);
        iframe.contentWindow.addEventListener("afterprint", cleanup);
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(cleanup, 60000);
    };

    // --- Find panel openers ---

    const openFind = (focusReplace) => {
        setShowFindReplace(true);
        requestAnimationFrame(() => {
            const el = focusReplace && !readOnly ? replaceInputRef.current : findInputRef.current;
            el?.focus();
            el?.select();
        });
    };

    // --- Alt key tips (Alt+H, W · Alt+H, M, C · Alt+H, O, I/A · Alt+O, H, R/H/U) ---

    const KEY_TIP_TIMEOUT_MS = 3000;
    const [keyTipKeys, setKeyTipKeys] = useState(null);
    const KEY_TIP_COMMANDS = {
        HW: () => { if (guardEditable()) toggleWrap(); },
        HMC: () => { if (guardEditable()) mergeCenter(); },
        HOI: autoFitColumns,
        HOA: autoFitRows,
        // View > Freeze Panes, as Excel's Alt+W, F then F / R / C.
        WFF: () => { if (!readOnly) freezePanesAtActiveCell(); },
        WFR: () => { if (!readOnly) setFreeze(1, 0); },
        WFC: () => { if (!readOnly) setFreeze(0, 1); },
        OHR: () => { if (!readOnly) startRenameSheet(activeSheetName); },
        OHH: () => hideSheet(activeSheetName),
        OHU: () => { if (!readOnly) setUnhideSheetOpen(true); },
    };
    const endKeyTips = () => { keyTipRef.current = null; setKeyTipKeys(null); };
    const feedKeyTip = (letter) => {
        const keys = (keyTipRef.current?.keys || "") + letter;
        const command = KEY_TIP_COMMANDS[keys];
        if (command) { endKeyTips(); command(); return; }
        if (Object.keys(KEY_TIP_COMMANDS).some((k) => k.startsWith(keys))) {
            keyTipRef.current = { keys, at: Date.now() };
            setKeyTipKeys(keys);
            return;
        }
        endKeyTips();
    };

    const todayText = () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    const timeText = () => {
        const d = new Date();
        return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };

    // --- The dispatcher ---

    // Ctrl+D with a picture, shape or video selected: a copy of it, just below and
    // to the right, selected in its place (as in Excel).
    const duplicateSelectedMedia = () => {
        const item = selectedMediaId ? media.find((m) => m.id === selectedMediaId) : null;
        if (!item || !guardEditable()) return;
        const placed = placeStandaloneMedia(cloneMediaSnapshot(item), {
            row: item.row ?? 0, col: item.col ?? 0, beside: item,
            maxRow: GRID_MAX_ROWS - 1, maxCol: GRID_MAX_COLS - 1, newId: newMediaId,
        });
        updateSheets((workbook) => {
            const sheet = workbook[activeSheetName];
            if (!sheet) return;
            if (!sheet.media) sheet.media = [];
            sheet.media.push(placed);
        });
        setSelectedMediaId(placed.id);
    };

    const handleKeyDown = (e) => {
        if (e.defaultPrevented || e.nativeEvent?.isComposing) return;
        const target = e.target;
        // Dialogs, open menus and dropdowns keep their own keyboard handling.
        if (target?.closest?.('[data-excel-dialog], [role="dialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper]')) return;

        const ctrl = e.ctrlKey || e.metaKey;
        const { shiftKey: shift, altKey: alt, key, code } = e;
        const handled = () => { e.preventDefault(); e.stopPropagation(); };
        const isEditor = target === cellEditInputRef.current || target === formulaBarInputRef.current;
        const isOtherField = !isEditor && (["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName) || target?.isContentEditable);
        const onGrid = !!gridContainerRef.current && (target === gridContainerRef.current || gridContainerRef.current.contains(target)) && !isEditor;

        // Key-tip sequence in progress: plain letters continue it.
        if (keyTipRef.current && !ctrl) {
            if (Date.now() - keyTipRef.current.at > KEY_TIP_TIMEOUT_MS || key === "Escape") { endKeyTips(); if (key === "Escape") { handled(); return; } }
            else if (/^Key[A-Z]$/.test(code)) { handled(); feedKeyTip(code.slice(3)); return; }
            else if (!["Alt", "Shift", "Control", "Meta"].includes(key)) endKeyTips();
        }

        // ---- Workbook-level shortcuts: work from anywhere in the sheet ----
        if (key === "F1" && !ctrl && !shift) { handled(); setCheatSheetOpen(true); return; }
        if (key === "F1" && ctrl) { handled(); if (!readOnly) setIsToolbarExpanded((v) => !v); return; }
        if (ctrl && !alt && code === "KeyS") {
            handled();
            if (readOnly) return;
            if (editingCell) commitEdit();
            if (shift) handleExport(); else handleSave();
            return;
        }
        if (ctrl && !shift && !alt && code === "KeyP") { handled(); if (editingCell) commitEdit(); printActiveSheet(); return; }

        if (isOtherField) {
            // Other text fields (Name box, find inputs, sheet rename, ...) keep
            // their normal typing; only Ctrl+F/H jumps between find inputs.
            if (ctrl && !shift && (code === "KeyF" || code === "KeyH")) { handled(); openFind(code === "KeyH"); }
            return;
        }

        // ---- While editing a cell ----
        // The function list, when open, takes the arrows, Tab and Esc first.
        // Enter still commits the cell as typed, as in Excel.
        if (isEditor && fnMatches.length && !ctrl && !alt) {
            if (key === "ArrowDown" || key === "ArrowUp") {
                handled();
                const step = key === "ArrowDown" ? 1 : -1;
                setFnSuggestPick({ key: fnTokenKey, index: (fnPickIndex + step + fnMatches.length) % fnMatches.length });
                return;
            }
            if (key === "Tab" && !shift) { handled(); acceptFunctionSuggestion(fnMatches[fnPickIndex].name); return; }
            if (key === "Escape") { handled(); setFnSuggestDismissed(fnTokenKey); return; }
        }
        if (isEditor) {
            if (key === "Enter" && alt) { handled(); insertIntoEditor(target, "\n"); return; }
            if (key === "Enter" && ctrl) { handled(); commitEditToSelection(); return; }
            if (key === "Enter") { handled(); commitAndMove(shift ? -1 : 1, 0); return; }
            if (key === "Tab") { handled(); commitAndMove(0, shift ? -1 : 1); return; }
            if (key === "Escape") { handled(); cancelEdit(); focusGrid(); return; }
            if (key === "F4" && isFormula(editValue)) {
                handled();
                const result = cycleReferenceAt(editValue, target.selectionStart ?? editValue.length);
                if (result) {
                    setEditValue(result.text);
                    formulaInsertRange.current = null;
                    requestAnimationFrame(() => { target.focus(); target.setSelectionRange(result.start, result.end); });
                }
                return;
            }
            if (ctrl && code === "Semicolon") { handled(); insertIntoEditor(target, shift ? timeText() : todayText()); return; }
            return; // everything else is ordinary typing
        }

        const ref = parseCellRef(activeCell);
        if (!ref) return;
        const edit = !readOnly; // mutating commands are skipped entirely in view mode

        // ---- Shortcuts that work with focus on the grid or on a ribbon control ----
        if (ctrl && alt && !shift && code === "KeyV") { handled(); if (edit) setPasteSpecialOpen(true); return; }
        if (ctrl && !alt) {
            switch (code) {
                // Not handled(): the default has to go ahead for the copy/cut event to fire.
                case "KeyC": if (!shift) { expectClipboardEvent("copy"); return; } break;
                case "KeyX": if (!shift && edit) { expectClipboardEvent("cut"); return; } break;
                case "KeyZ": if (edit) { handled(); if (shift) redo(); else undo(); return; } break;
                case "KeyY": if (!shift && edit) { handled(); redo(); return; } break;
                case "KeyF": handled(); if (shift) { if (edit) setFormatCellsOpen(true); } else openFind(false); return;
                case "KeyH": if (!shift) { handled(); openFind(true); return; } break;
                case "KeyG": if (!shift) { handled(); setGoToOpen(true); return; } break;
                case "KeyO": if (!shift) { handled(); if (edit) handleImportClick(); return; } break;
                case "KeyB": if (!shift) { handled(); if (guardEditable()) toggleStyle("bold"); return; } break;
                case "KeyI": if (!shift) { handled(); if (guardEditable()) toggleStyle("italic"); return; } break;
                case "KeyU": if (!shift) { handled(); if (guardEditable()) toggleStyle("underline"); return; } break;
                case "KeyD": if (!shift) { handled(); if (selectedMediaId) { if (edit) duplicateSelectedMedia(); } else fillFromEdge("down"); return; } break;
                case "KeyR": if (!shift) { handled(); fillFromEdge("right"); return; } break;
                case "KeyL": handled(); if (shift) toggleAutoFilter(); else formatAsTableShortcut(); return;
                case "KeyT": if (!shift) { handled(); formatAsTableShortcut(); return; } break;
                case "KeyA": if (!shift) {
                    handled();
                    const region = currentRegion(ref.row, ref.col);
                    const regionIsCurrent = selectionBounds && region.minRow === selectionBounds.minRow && region.maxRow === selectionBounds.maxRow
                        && region.minCol === selectionBounds.minCol && region.maxCol === selectionBounds.maxCol;
                    const regionIsSingle = region.minRow === region.maxRow && region.minCol === region.maxCol;
                    if (regionIsCurrent || regionIsSingle) selectAllCells(); else selectBounds(region, activeCell);
                    return;
                } break;
                case "Backquote": handled(); if (shift) applyFormatShortcut("general"); else setShowFormulas((v) => !v); return;
                case "Digit1": handled(); if (shift) applyFormatShortcut("comma", 2); else if (edit) setFormatCellsOpen(true); return;
                case "Digit2": if (shift) { handled(); applyFormatShortcut("time"); return; } break;
                case "Digit3": if (shift) { handled(); applyFormatShortcut("date"); return; } break;
                case "Digit4": if (shift) { handled(); applyFormatShortcut("currency", 2); return; } break;
                case "Digit5": handled(); if (shift) applyFormatShortcut("percentage", 2); else if (guardEditable()) toggleStyle("strike"); return;
                case "Digit6": if (shift) { handled(); applyFormatShortcut("scientific", 2); return; } break;
                case "Digit9": handled(); if (shift) unhideSelectedRows(); else hideSelectedRows(); return;
                case "Digit0": handled(); if (shift) unhideSelectedColumns(); else hideSelectedColumns(); return;
                case "Equal": if (shift) { handled(); insertDeleteShortcut("insert"); return; } break;
                case "NumpadAdd": handled(); insertDeleteShortcut("insert"); return;
                case "Minus":
                case "NumpadSubtract": if (!shift) { handled(); insertDeleteShortcut("delete"); return; } break;
                case "Semicolon": handled(); if (guardEditable()) startEditing(activeCell, shift ? timeText() : todayText()); return;
                case "Space": handled(); if (shift) selectAllCells(); else selectColumn(ref.col); return;
                case "PageUp": handled(); switchSheetBy(-1); return;
                case "PageDown": handled(); switchSheetBy(1); return;
                default: break;
            }
        }
        if (ctrl && alt) {
            if (code === "PageUp") { handled(); switchSheetBy(-1); return; }
            if (code === "PageDown") { handled(); switchSheetBy(1); return; }
            if (code === "Digit9") { handled(); hideSelectedRows(); return; }
        }
        if (alt && !ctrl) {
            if (shift && code === "Digit5") { handled(); if (guardEditable()) toggleStyle("strike"); return; }
            if (shift && key === "F1") { handled(); if (edit) addSheet(); return; }
            if (!shift && code === "Equal") { handled(); if (guardEditable()) insertAutoSum("SUM"); return; }
            if (!shift && (code === "KeyH" || code === "KeyO")) {
                handled();
                keyTipRef.current = { keys: code.slice(3), at: Date.now() };
                setKeyTipKeys(code.slice(3));
                return;
            }
        }
        if (key === "F11" && shift) { handled(); if (edit) addSheet(); return; }
        if (key === "F9") { handled(); setRecalcSeed((s) => s + 1); return; }
        if (key === "F5" && !ctrl) { handled(); setGoToOpen(true); return; }

        // ---- Grid-only keys (arrows, typing, Enter, Delete…) ----
        if (!onGrid) return;

        // A selected shape takes Enter and F2 as "type in me", like Excel.
        if (selectedShape && !ctrl && !alt && (key === "Enter" || key === "F2")) {
            handled();
            if (edit) setEditingShapeId(selectedShape.id);
            return;
        }

        // Extending a whole-row/column selection keeps it whole along the way it
        // isn't moving; along the way it is, it moves from the last drawn row/column.
        const selectionEnd = parseCellRef(selection.end);
        const cursor = shift && selectionEnd
            ? { row: key === "ArrowUp" || key === "ArrowDown" ? Math.min(selectionEnd.row, rowCount - 1) : selectionEnd.row,
                col: key === "ArrowLeft" || key === "ArrowRight" ? Math.min(selectionEnd.col, columnCount - 1) : selectionEnd.col }
            : ref;
        const arrow = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
        if (arrow && !alt) {
            handled();
            const pos = ctrl ? edgeFrom(cursor.row, cursor.col, arrow[0], arrow[1]) : stepFrom(cursor.row, cursor.col, arrow[0], arrow[1]);
            moveTo(pos, shift);
            return;
        }
        switch (key) {
            case "Home":
                handled();
                moveTo(ctrl ? { row: 0, col: 0 } : { row: cursor.row, col: 0 }, shift);
                return;
            case "End":
                if (ctrl) { handled(); moveTo(lastUsedCell(), shift); }
                return;
            case "PageDown":
            case "PageUp": {
                handled();
                const dir = key === "PageDown" ? 1 : -1;
                const pos = alt ? stepFrom(cursor.row, cursor.col, 0, dir, pageCols()) : stepFrom(cursor.row, cursor.col, dir, 0, pageRows());
                moveTo(pos, shift);
                if (shift) scrollCellIntoView(getCellId(pos.row, pos.col));
                return;
            }
            case "Tab":
                handled();
                moveTo(stepFrom(ref.row, ref.col, 0, shift ? -1 : 1), false);
                return;
            case "Enter":
                handled();
                if (alt || ctrl) return;
                moveTo(stepFrom(ref.row, ref.col, shift ? -1 : 1, 0), false);
                return;
            case "F2":
                handled();
                if (shift) openComment(activeCell); // Shift+F2: comment on this cell
                else if (edit) startEditing(activeCell);
                return;
            case "Escape":
                handled();
                // Nothing left to clear → Escape leaves full screen, so a first
                // press collapses the selection and a second one exits.
                if (isFullScreen && selection.start === activeCell && selection.end === activeCell && !hasMultipleRanges
                    && clipboard?.type !== "cut" && !formatPainterStyle && !selectedMediaId) {
                    exitFullScreen();
                    return;
                }
                setSelection({ start: activeCell, end: activeCell });
                setClipboard((c) => (c?.type === "cut" ? null : c));
                setFormatPainterStyle(null);
                setSelectedMediaId(null);
                return;
            case "Delete":
            case "Backspace":
                handled();
                if (selectedMediaId) { if (edit) handleDeleteMedia(selectedMediaId); return; }
                if (edit && !isSheetReadOnly) clearSelectedCells();
                else if (edit) guardEditable();
                return;
            default: break;
        }
        if (key === " " && shift && !ctrl && !alt) { handled(); selectRow(ref.row); return; }
        if (edit && key.length === 1 && !ctrl && !alt) {
            handled();
            startEditing(activeCell, key);
        }
    };

    // Status bar: quick totals for a multi-cell selection (visible cells only).
    // Computed from a deferred copy of the selection, so totalling a very large
    // range never holds up the selection highlight itself while dragging.
    const statsBounds = useDeferredValue(allSelectionBounds);
    const selectionStats = useMemo(() => {
        const inEarlier = (row, col, upTo) => {
            for (let j = 0; j < upTo; j++) {
                const p = statsBounds[j];
                if (row >= p.minRow && row <= p.maxRow && col >= p.minCol && col <= p.maxCol) return true;
            }
            return false;
        };
        let area = 0;
        for (const b of statsBounds) area += (b.maxRow - b.minRow + 1) * (b.maxCol - b.minCol + 1);
        if (area < 2) return null;

        let count = 0, numericCount = 0, sum = 0, min = Infinity, max = -Infinity;
        const add = (id, row, col) => {
            if (hiddenRowSet.has(row) || hiddenColSet.has(col)) return;
            const typed = cells[id]?.value;
            if ((typed === undefined || typed === "") && !evaluation.spillAnchors.has(id)) return;
            const v = rawGrid[id];
            if (v === undefined) return;
            count++;
            if (typeof v === "number" && Number.isFinite(v)) {
                numericCount++;
                sum += v;
                if (v < min) min = v;
                if (v > max) max = v;
            }
        };
        if (area <= SELECTION_SCAN_LIMIT) {
            statsBounds.forEach((b, i) => {
                for (let r = b.minRow; r <= b.maxRow; r++) {
                    for (let c = b.minCol; c <= b.maxCol; c++) {
                        if (!inEarlier(r, c, i)) add(getCellId(r, c), r, c); // overlapping ranges count once
                    }
                }
            });
        } else {
            const visit = (id) => {
                const pos = cellPosOf(id);
                if (pos < 0) return;
                const col = pos % CELL_POS_STRIDE, row = (pos - col) / CELL_POS_STRIDE;
                if (inEarlier(row, col, statsBounds.length)) add(id, row, col);
            };
            forEachCellId(cells, visit);
            for (const id of evaluation.spillAnchors.keys()) if (!Object.prototype.hasOwnProperty.call(cells, id)) visit(id);
        }
        if (!count) return null;
        return { count, numericCount, sum, min, max, average: numericCount ? sum / numericCount : null };
    }, [statsBounds, rawGrid, cells, evaluation, hiddenRowSet, hiddenColSet]);
    const formatStat = (n) => n.toLocaleString(undefined, { maximumFractionDigits: 4 });


    // --- Drawing the rows ---
    // Each row is a GridRow, which redraws only when its props change (see GridRow).
    // What follows is what those props are made from, and the function that draws
    // a row when one does.

    // Rows holding the top-left cell of a merge that runs on below them: the
    // bottom edge of such a cell's selection border depends on where the selection
    // ends, not just on whether this row is its last.
    const tallMergeRows = useMemo(() => {
        const set = new Set();
        for (const m of merges) {
            const s = parseCellRef(m.start), e = parseCellRef(m.end);
            if (s && e && s.row !== e.row) set.add(Math.min(s.row, e.row));
        }
        return set;
    }, [merges]);
    // Everything a row draws from that is the same for every row. Its identity is
    // what matters — a new one means "redraw every row".
    const hasLeftSpacer = leftSpacerWidth > 0, hasRightSpacer = rightSpacerWidth > 0, isPaintingFormat = !!formatPainterStyle;
    const frozenRowOffsets = freezeRows ? rowOffsets : null, frozenColOffsets = freezeCols ? colOffsets : null;
    const rowShared = useMemo(() => ({}), [ // eslint-disable-line react-hooks/exhaustive-deps
        cells, displayGrid, mergeMap, conditionalMap, formulaRefBorderMap, commentAnchors, commentThreads, filterHeaderTables,
        fillPreviewCellIds, hiddenRowSet, hiddenColSet, manualHiddenRowSet, visibleCols, hasLeftSpacer, hasRightSpacer,
        gridlinesVisible, showFormulas, readOnly, isPaintingFormat,
        // Frozen cells stick at offsets taken from these, so a resize moves them all.
        freezeRows, freezeCols, frozenColsRendered, frozenRowOffsets, frozenColOffsets,
    ]);
    // How the selection and the active cell fall on a row, as a string: the columns
    // each selected range covers there and whether the row is that range's first or
    // last, so that dragging a selection one row further changes it for two rows
    // only. A row in tallMergeRows gets the ranges whole.
    const activeCellRef = parseCellRef(activeCell);
    const rowSelectionKey = (rowIdx) => {
        let key = activeCellRef?.row === rowIdx ? `@${activeCellRef.col}` : "";
        const whole = tallMergeRows.has(rowIdx);
        for (const b of allSelectionBounds) {
            if (rowIdx < b.minRow || rowIdx > b.maxRow) continue;
            key += `|${b === selectionBounds ? "a" : "x"}${b.minCol}:${b.maxCol}`;
            key += whole ? `:${b.minRow}:${b.maxRow}` : `${rowIdx === b.minRow ? "t" : ""}${rowIdx === b.maxRow ? "b" : ""}`;
        }
        return key;
    };
    const editingRow = editingCell ? parseCellRef(editingCell)?.row ?? -1 : -1;
    // A row that was not redrawn keeps the handlers it was drawn with, which close
    // over the selection as it was then. Reaching them through this ref instead
    // means every row always calls the current ones.
    const rowHandlers = useRef(null);
    rowHandlers.current = {
        handleRowHeaderMouseDown, handleRowHeaderMouseEnter, startRowResize, handleCellMouseDown, handleCellMouseEnter,
        startEditing, openColumnFilter, handleFillHandleMouseDown, commitEdit, handleEditorBlur, handleRowBorderDoubleClick,
    };
    // A cell in a frozen row and/or column sticks to the top/left, just past the
    // headers (the offsets already count them), on an opaque backdrop so what
    // scrolls under it doesn't show through. Collapsed table borders don't move
    // with a sticky cell, so it draws its gridlines itself, plus Excel's darker
    // line along the freeze. The one being edited is lifted above the other
    // frozen cells, so its editor can grow over them.
    const frozenCellStyle = (rowIdx, colIdx, spanRowEnd, spanColEnd, isEditing, bg) => {
        const inRows = rowIdx < freezeRows, inCols = colIdx < freezeCols;
        if (!inRows && !inCols) return null;
        const lastRow = inRows && spanRowEnd >= freezeRows - 1;
        const lastCol = inCols && spanColEnd >= freezeCols - 1;
        const shadows = [
            lastRow ? `inset 0 -2px 0 0 ${FREEZE_LINE_COLOR}` : gridlinesVisible && `inset 0 -1px 0 0 ${GRIDLINE_COLOR}`,
            lastCol ? `inset -2px 0 0 0 ${FREEZE_LINE_COLOR}` : gridlinesVisible && `inset -1px 0 0 0 ${GRIDLINE_COLOR}`,
        ].filter(Boolean);
        return {
            position: "sticky",
            ...(inRows && { top: rowOffsets[rowIdx] }),
            ...(inCols && { left: colOffsets[colIdx] }),
            // See GRID_Z: above the body's media, below the frozen panes' own media.
            zIndex: inRows && inCols
                ? (isEditing ? GRID_Z.FROZEN_CORNER_EDIT : GRID_Z.FROZEN_CORNER)
                : (isEditing ? GRID_Z.FROZEN_CELL_EDIT : GRID_Z.FROZEN_CELL),
            // White underneath the fill, so even a see-through fill hides the
            // media scrolling under the pane.
            backgroundColor: "#ffffff",
            backgroundImage: bg ? `linear-gradient(${bg}, ${bg})` : undefined,
            boxShadow: shadows.join(", ") || undefined,
        };
    };
    const renderRowRef = useRef(null);
    renderRowRef.current = (rowIdx) => {
        const renderCell = (colIdx) => {
            const cellId = getCellId(rowIdx, colIdx);
            const merge = mergeMap[cellId];
            // Cells covered by a merge but not its anchor render nothing —
            // the anchor's <td> below spans over them via colSpan/rowSpan.
            if (merge && merge.start !== cellId) return null;

            const cell = cells[cellId];
            const isActive = activeCell === cellId;
            const isInRange = isCellSelected(rowIdx, colIdx);
            const isEditing = editingCell === cellId;
            const isFillCorner = selectionBounds && rowIdx === selectionBounds.maxRow && colIdx === selectionBounds.maxCol;
            const isFillPreviewCell = fillPreviewCellIds.has(cellId);
            const conditional = conditionalMap[cellId];
            const conditionalStyle = conditional?.style;
            // Parts of the text in a style of their own — only where the cell
            // shows its text as typed (not a number or date shown in a format).
            const richRuns = cell?.rich && displayGrid[cellId] === cell.value ? cellRuns(cell) : undefined;
            // Spans count only rendered rows/columns, so a merge that
            // covers hidden ones doesn't push the rest of the row over.
            const mergeSpan = merge ? (() => {
                const s = parseCellRef(merge.start), e = parseCellRef(merge.end);
                let rowSpan = 0, colSpan = 0;
                for (let r = s.row; r <= e.row; r++) if (!hiddenRowSet.has(r)) rowSpan++;
                for (let c = s.col; c <= e.col; c++) if (!hiddenColSet.has(c)) colSpan++;
                return { rowSpan: Math.max(1, rowSpan), colSpan: Math.max(1, colSpan), rowEnd: e.row, colEnd: e.col };
            })() : null;
            // The most the cell's text may take up: its row(s), less the 1px the
            // collapsed border takes. A <td>'s height is only a minimum, so taller
            // text would stretch the row past rowOffsets — and the virtualization
            // spacers, sized from rowOffsets, would then jump the view on scroll.
            // Clipped instead, as Excel clips text to a row's height.
            const textMaxHeight = Math.max(0, (rowOffsets[(mergeSpan ? mergeSpan.rowEnd : rowIdx) + 1] ?? rowOffsets[rowCount]) - rowOffsets[rowIdx] - 1);
            // Perimeter border for a multi-cell selection: only true on the
            // outer-facing sides of the selection rectangle, accounting for
            // this cell's merge span if it has one.
            const isMultiSelection = selectionBounds && (selectionBounds.minRow !== selectionBounds.maxRow || selectionBounds.minCol !== selectionBounds.maxCol);
            const spanRowEnd = mergeSpan ? mergeSpan.rowEnd : rowIdx;
            const spanColEnd = mergeSpan ? mergeSpan.colEnd : colIdx;
            const inActiveRange = rowIdx >= selectionBounds?.minRow && rowIdx <= selectionBounds?.maxRow
                && colIdx >= selectionBounds?.minCol && colIdx <= selectionBounds?.maxCol;
            let selectionEdges = isMultiSelection && inActiveRange ? {
                top: rowIdx === selectionBounds.minRow,
                bottom: spanRowEnd === selectionBounds.maxRow,
                left: colIdx === selectionBounds.minCol,
                right: spanColEnd === selectionBounds.maxCol
            } : null;
            // The other Ctrl-selected ranges each get their own perimeter.
            if (isInRange) {
                for (const b of extraBounds) {
                    if (rowIdx < b.minRow || rowIdx > b.maxRow || colIdx < b.minCol || colIdx > b.maxCol) continue;
                    selectionEdges = {
                        top: selectionEdges?.top || rowIdx === b.minRow,
                        bottom: selectionEdges?.bottom || spanRowEnd === b.maxRow,
                        left: selectionEdges?.left || colIdx === b.minCol,
                        right: selectionEdges?.right || spanColEnd === b.maxCol
                    };
                }
            }
            const formulaRefEdges = formulaRefBorderMap[cellId];
            const commentThreadId = commentAnchors[cellId];
            const commentThread = commentThreadId ? commentThreads[commentThreadId] : null;
            // AutoFilter dropdown: only the header row of a filter-enabled table gets one.
            const filterTable = filterHeaderTables[cellId];
            const columnHasActiveFilter = filterTable && isFilterActive(filterTable.filters?.[colIdx]);

            return (
                <td
                    key={cellId}
                    rowSpan={mergeSpan?.rowSpan}
                    colSpan={mergeSpan?.colSpan}
                    onMouseDown={(e) => rowHandlers.current.handleCellMouseDown(cellId, e)}
                    onMouseEnter={(e) => rowHandlers.current.handleCellMouseEnter(cellId, e)}
                    onDoubleClick={readOnly ? undefined : () => rowHandlers.current.startEditing(cellId)}
                    className={cn(
                        "p-0 relative",
                        gridlinesVisible ? "border border-slate-200" : "border border-transparent",
                        isActive && "outline outline-2 outline-indigo-500 -outline-offset-2",
                        isFillPreviewCell && "outline outline-1 outline-dashed outline-indigo-400 -outline-offset-1",
                        formatPainterStyle && "cursor-copy"
                    )}
                    style={{
                        height: heightForRow(rowIdx),
                        verticalAlign: cell?.valign || "middle",
                        backgroundColor: conditionalStyle?.bg || cell?.bg,
                        ...frozenCellStyle(rowIdx, colIdx, spanRowEnd, spanColEnd, isEditing, conditionalStyle?.bg || cell?.bg)
                    }}
                >
                    {conditional?.dataBar && !isEditing && (
                        <div className="absolute inset-y-[3px] left-[2px] right-[2px] pointer-events-none">
                            <div
                                className="h-full"
                                style={{
                                    width: `${conditional.dataBar.pct * 100}%`,
                                    background: conditional.dataBar.gradient
                                        ? `linear-gradient(90deg, ${conditional.dataBar.color}, ${conditional.dataBar.color}22)`
                                        : conditional.dataBar.color
                                }}
                            />
                        </div>
                    )}
                    {conditionalStyle?.borderColor && (
                        <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: `inset 0 0 0 1px ${conditionalStyle.borderColor}` }} />
                    )}
                    <CellBorderOverlay border={cell?.border} />
                    {isInRange && !isActive && (
                        <div className="absolute inset-0 bg-indigo-500/15 pointer-events-none" />
                    )}
                    {selectionEdges && <SelectionRangeBorder {...selectionEdges} />}
                    {formulaRefEdges && <FormulaRefHighlight {...formulaRefEdges} />}
                    {/* This cell has a comment: a corner triangle, nothing more.
                        The thread opens in the one shared card. */}
                    {commentThread && (
                        <span
                            className={cn(
                                "absolute top-0 right-0 w-0 h-0 border-l-[7px] border-l-transparent border-t-[7px] pointer-events-none z-[1]",
                                commentThread.status === "resolved" ? "border-t-emerald-500" : "border-t-amber-500"
                            )}
                        />
                    )}
                    {filterTable && (
                        <button
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => { e.stopPropagation(); rowHandlers.current.openColumnFilter(filterTable, colIdx, e.currentTarget); }}
                            className={cn(
                                // z-[4]: above the cell's own overlays, below frozen panes and media (GRID_Z) scrolling over it.
                                "absolute right-0.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] flex items-center justify-center rounded z-[4] cursor-pointer",
                                // The header may be any colour — a styled table's dark band or a
                                // plain AutoFilter range's own cell styling — so the button brings
                                // its own backing rather than relying on the cell's. A column that
                                // is being filtered gets a solid one, to stand out from the rest.
                                columnHasActiveFilter
                                    ? "bg-indigo-600 text-white shadow-sm ring-1 ring-white hover:bg-indigo-700"
                                    : "bg-white/90 text-slate-700 ring-1 ring-slate-300 hover:bg-white hover:text-slate-900"
                            )}
                            title={columnHasActiveFilter ? "This column is filtered — sort and filter" : "Sort and filter this column"}
                        >
                            {columnHasActiveFilter ? <IconFilterFilled className="w-3 h-3" /> : <IconFilter className="w-3 h-3" strokeWidth={2.25} />}
                        </button>
                    )}
                    {isEditing ? (
                        // Sized by fitCellEditor: it grows past the cell (over its
                        // neighbours) as the text does, so the backdrop is its own.
                        <div
                            // GRID_Z.CELL_EDITOR: above pictures in the body, below the frozen panes.
                            className="absolute left-0 top-0 z-[8] outline outline-2 outline-indigo-500 -outline-offset-2"
                            style={{ backgroundColor: cell?.bg || "#ffffff" }}
                        >
                            {isEditingFormula && <FormulaTextOverlay ref={cellEditOverlayRef} text={editValue} className="px-1.5 py-[6px] text-xs leading-4" style={cellEditorFontStyle(cell)} />}
                            {/* A textarea (not an input) so Alt+Enter can add a line
                                break. Enter/Tab/Esc/F4/Ctrl+Enter are handled by the
                                sheet-level key handler (handleKeyDown). Its width,
                                height and wrap are set by fitCellEditor. */}
                            <textarea
                            ref={cellEditInputRef}
                            autoFocus={editOriginRef.current !== "bar"}
                            rows={1}
                            className={cn(
                                "block px-1.5 py-[6px] text-xs leading-4 outline-none border-none relative resize-none overflow-hidden bg-transparent",
                                // Transparent text so the colored-reference overlay behind it shows.
                                isEditingFormula && "text-transparent caret-slate-900"
                            )}
                            style={{ ...cellEditorFontStyle(cell), color: isEditingFormula ? undefined : cell?.color || undefined }}
                            value={editValue}
                            onChange={(e) => { setEditValue(e.target.value); setEditCaret(e.target.selectionEnd); formulaInsertRange.current = null; }}
                            onSelect={trackEditorCaret}
                            onFocus={(e) => { activeEditInputRef.current = e.target; }}
                            onScroll={syncFormulaOverlayScroll}
                            onBlur={(e) => rowHandlers.current.handleEditorBlur(e)}
                            />
                        </div>
                    ) : (
                        <div
                            className={cn("px-1.5 text-xs relative", cell?.wrap ? "whitespace-pre-wrap break-words overflow-hidden" : "truncate")}
                            style={{
                                ...(conditional ? conditionalCellStyle(cell, conditional) : cellStyleFor(cell)),
                                ...(richRuns && { textDecorationLine: "none" }),
                                maxHeight: textMaxHeight,
                            }}
                        >
                            {conditional?.icon && <CfIcon {...conditional.icon} className="absolute left-1 top-1/2 -translate-y-1/2 w-3.5 h-3.5" />}
                            {richRuns
                                ? runSegments(cell.value, richRuns).map((segment, i) => <span key={i} style={runSpanStyle(segment.style, cell)}>{segment.text}</span>)
                                : showFormulas && isFormula(cell?.value) ? cell.value : (displayGrid[cellId] ?? "")}
                        </div>
                    )}
                    {isFillCorner && !isEditing && !readOnly && (
                        <div
                            onMouseDown={(e) => rowHandlers.current.handleFillHandleMouseDown(e)}
                            className="absolute -right-[3px] -bottom-[3px] w-[7px] h-[7px] bg-indigo-600 border border-white cursor-crosshair z-[8]"
                            title="Drag to fill"
                        />
                    )}
                </td>
            );
        };
        return (
            <tr key={rowIdx}>
                <td
                    onMouseDown={(e) => rowHandlers.current.handleRowHeaderMouseDown(rowIdx, e)}
                    onMouseEnter={() => rowHandlers.current.handleRowHeaderMouseEnter(rowIdx)}
                    className={cn(
                        "sticky left-0 z-[30] border border-slate-200 text-[11px] font-semibold text-center cursor-pointer hover:bg-slate-200 select-none",
                        (hoveredCell?.row === rowIdx || allSelectionBounds.some((b) => rowIdx >= b.minRow && rowIdx <= b.maxRow))
                            ? "bg-indigo-100 text-indigo-700"
                            : "bg-slate-100 text-slate-500",
                        manualHiddenRowSet.has(rowIdx - 1) && "border-t-2 border-t-indigo-400"
                    )}
                    style={{
                        width: ROW_HEADER_WIDTH, height: heightForRow(rowIdx),
                        // A frozen row's number stays at the top with it, over the ones scrolling under.
                        ...(rowIdx < freezeRows && { top: rowOffsets[rowIdx], zIndex: GRID_Z.ROW_HEADER_FROZEN }),
                    }}
                    title={manualHiddenRowSet.has(rowIdx - 1) ? "Hidden row(s) above — select across them and press Ctrl+Shift+9 to unhide" : undefined}
                >
                    {/* Clipped like a cell's text (see textMaxHeight): a short row's number would stretch it. */}
                    <div className="overflow-hidden" style={{ maxHeight: Math.max(0, heightForRow(rowIdx) - 1) }}>{rowIdx + 1}</div>
                    {/* Manually hidden rows only — a filtered-out row comes back through its filter. */}
                    {!readOnly && manualHiddenRowSet.has(rowIdx - 1) && unhideExpander("hiddenRows", rowIdx - 1, "▼", "right-0 top-0", "Unhide row(s)")}
                    {!readOnly && manualHiddenRowSet.has(rowIdx + 1) && unhideExpander("hiddenRows", rowIdx + 1, "▲", "right-0 bottom-0", "Unhide row(s)")}
                    <div
                        onMouseDown={(e) => rowHandlers.current.startRowResize(e, rowIdx)}
                        onDoubleClick={(e) => { e.stopPropagation(); rowHandlers.current.handleRowBorderDoubleClick(rowIdx); }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-0 left-0 w-full h-1.5 cursor-row-resize hover:bg-indigo-400/60 z-10"
                        title="Drag to resize row, double-click to fit it to its contents"
                    />
                </td>
                {visibleCols.slice(0, frozenColsRendered).map(renderCell)}
                {leftSpacerWidth > 0 && <td key="left-spacer" style={{ padding: 0, border: "none" }} />}
                {visibleCols.slice(frozenColsRendered).map(renderCell)}
                {rightSpacerWidth > 0 && <td key="right-spacer" style={{ padding: 0, border: "none" }} />}
            </tr>
        );
    };

    const defaultPivotSourceRange = selectionBounds
        ? `${getCellId(selectionBounds.minRow, selectionBounds.minCol)}:${getCellId(selectionBounds.maxRow, selectionBounds.maxCol)}`
        : "";

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-16">
                <IconLoader2 className="w-6 h-6 animate-spin text-indigo-500" />
            </div>
        );
    }

    // Where the comment card goes: the commented cell's box in screen pixels, worked
    // out the same way a mouse position is turned into a cell (offsets are unzoomed).
    // Nothing while that cell is scrolled out from under the grid's viewport.
    const commentCardView = (() => {
        const el = gridContainerRef.current;
        if (!commentCard || commentCard.sheet !== activeSheetName || !el) return null;
        const { cellId } = commentCard;
        const start = parseCellRef(cellId);
        if (!start || start.row >= rowCount || start.col >= columnCount) return null;
        const thread = commentThreadAt(cellId);
        // No thread: the box to start one, which only an opened (not hovered) card shows.
        if (!thread && !(commentCard.pinned && canStartComment)) return null;
        const merge = mergeMap[cellId];
        const end = (merge && parseCellRef(merge.end)) || start;
        const maxRow = Math.min(end.row, rowCount - 1), maxCol = Math.min(end.col, columnCount - 1);
        const box = el.getBoundingClientRect();
        const rect = {
            left: box.left + (colOffsets[start.col] - el.scrollLeft) * zoom,
            right: box.left + (colOffsets[maxCol + 1] - el.scrollLeft) * zoom,
            top: box.top + (rowOffsets[start.row] - el.scrollTop) * zoom,
            bottom: box.top + (rowOffsets[maxRow + 1] - el.scrollTop) * zoom,
        };
        if (rect.bottom <= box.top + HEADER_ROW_HEIGHT * zoom || rect.top >= box.bottom
            || rect.right <= box.left + ROW_HEADER_WIDTH * zoom || rect.left >= box.right) return null;
        // Its place on the sheet reaches other people with the next save.
        const savedAnchor = savedWorkbooksRef.current[meetingId]?.sheets?.[activeSheetName]?.commentAnchors?.[cellId];
        return { cellId, thread, rect, label: merge ? `${merge.start}:${merge.end}` : cellId, unsaved: !!thread && savedAnchor !== thread.id };
    })();

    return (
        <FullScreenFrame isFullScreen={isFullScreen} onExit={exitFullScreen} title="Spreadsheet" icon={IconTable}>
        <div
            className={cn("w-full", isFullScreen && "flex-1 min-h-0 flex flex-col [&>*]:shrink-0 bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden")}
            ref={rootRef}
            onKeyDown={handleKeyDown}
        >
            {!readOnly && (
            <>
            {/* Quick access row */}
            <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 border-b border-slate-200 bg-white rounded-t-lg">
                <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" onClick={undo} disabled={historyPast.current.length === 0} title="Undo (Ctrl+Z)">
                    <IconArrowBackUp className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer" onClick={redo} disabled={historyFuture.current.length === 0} title="Redo (Ctrl+Y)">
                    <IconArrowForwardUp className="w-4 h-4" />
                </Button>
                <div className="flex-1" />
                {keyTipKeys && (
                    <span className="text-[11px] font-mono px-2 py-1 rounded bg-slate-800 text-white" title="Keep typing the key-tip letters (Esc cancels)">
                        Alt+{keyTipKeys.split("").join(", ")} …
                    </span>
                )}
                <Button
                    variant="ghost" size="sm" className={cn("h-8 cursor-pointer", showFormulas && "bg-indigo-100 text-indigo-700 hover:bg-indigo-100")}
                    onClick={() => setShowFormulas((v) => !v)} title="Show formulas instead of results (Ctrl+`)"
                >
                    <IconMathFunction className="w-4 h-4" /> Formulas
                </Button>
                <Button variant="ghost" size="sm" className="h-8 cursor-pointer" onClick={printActiveSheet} title="Print this sheet (Ctrl+P)">
                    <IconPrinter className="w-4 h-4" /> Print
                </Button>
                <Button
                    variant="ghost" size="sm" className={cn("h-8 cursor-pointer", !gridlinesVisible && "bg-indigo-100 text-indigo-700 hover:bg-indigo-100")}
                    onClick={() => setGridlinesVisible((v) => !v)} title="Toggle gridlines"
                >
                    <IconBorderAll className="w-4 h-4" /> Gridlines
                </Button>
                <Button
                    variant="ghost" size="sm" className={cn("h-8 cursor-pointer", showFindReplace && "bg-indigo-100 text-indigo-700 hover:bg-indigo-100")}
                    onClick={() => setShowFindReplace((v) => !v)} title="Find & replace"
                >
                    <IconSearch className="w-4 h-4" /> Find
                </Button>
                <Button variant="outline" size="sm" className="h-8 cursor-pointer" onClick={handleImportClick} disabled={!!ioProgress} title="Import from Excel">
                    <IconUpload className="w-4 h-4" /> Import
                </Button>
                <input ref={fileInputRef} type="file" accept=".xlsx" className="hidden" onChange={handleImportFile} />
                <Button variant="outline" size="sm" className="h-8 cursor-pointer" onClick={handleExport} disabled={!!ioProgress} title="Export to Excel">
                    <IconDownload className="w-4 h-4" /> Export
                </Button>
                {typeof onSaveToPtm === "function" && (
                    <Button
                        size="sm"
                        className="h-8 cursor-pointer bg-[#217346] hover:bg-[#1a5c38] text-white font-semibold"
                        onClick={async () => {
                            try {
                                const buffer = await exportWorkbookBuffer();
                                await onSaveToPtm(buffer);
                            } catch (err) {
                                console.error("Save To PTM failed:", err);
                                toast.error("Failed to prepare Excel file for PTM.");
                            }
                        }}
                        disabled={isSavingToPtm || !!ioProgress}
                        title="Save changes back to PTM Deliverable cell"
                    >
                        <IconDeviceFloppy className="w-4 h-4" /> {isSavingToPtm ? "Saving..." : saveToPtmLabel}
                    </Button>
                )}
                <div className="w-[1px] h-6 bg-slate-200 mx-1 shrink-0" />
                <Button variant="ghost" size="icon" className="h-8 w-8 cursor-pointer text-slate-500 hover:bg-slate-100 shrink-0" onClick={() => setCheatSheetOpen(true)} title="Shortcuts & functions cheat sheet (F1)">
                    <IconHelpCircle className="w-4 h-4" />
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 cursor-pointer text-slate-500 hover:bg-slate-100 shrink-0"
                    onClick={() => setIsToolbarExpanded((v) => !v)}
                    title={isToolbarExpanded ? "Collapse ribbon (Ctrl+F1)" : "Expand ribbon (Ctrl+F1)"}
                >
                    {isToolbarExpanded ? <IconChevronUp className="w-4 h-4" /> : <IconChevronDown className="w-4 h-4" />}
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 cursor-pointer text-slate-500 hover:bg-slate-100 shrink-0"
                    onClick={() => toggleFullScreen()}
                    title={isFullScreen ? "Exit full screen (Esc)" : "Full screen"}
                >
                    {isFullScreen ? <IconMinimize className="w-4 h-4" /> : <IconMaximize className="w-4 h-4" />}
                </Button>
            </div>

            {/* Ribbon tabs — Home mirrors Excel's Home tab; Insert holds PivotTable / media */}
            <div className="flex items-end gap-1 px-2 border-b border-slate-200 bg-white select-none">
                {[["home", "Home"], ["insert", "Insert"], ["view", "View"], ...(hasFormatShape ? [["shape", "Shape Format"]] : [])].map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => {
                            if (key === "shape") setShapeTabOpen(true);
                            else { setRibbonTab(key); setShapeTabOpen(false); }
                            setIsToolbarExpanded(true);
                        }}
                        className={cn(
                            "relative px-3 pt-1.5 pb-2 text-[13px] cursor-pointer rounded-t-sm hover:bg-slate-100",
                            shownRibbonTab === key && isToolbarExpanded ? "text-[#107C41] font-semibold" : "text-slate-600",
                            // A tab that comes and goes with what is selected is set apart from the fixed ones.
                            key === "shape" && "bg-amber-50 hover:bg-amber-100"
                        )}
                    >
                        {label}
                        {shownRibbonTab === key && isToolbarExpanded && <span className="absolute left-2 right-2 bottom-0 h-[3px] rounded-full bg-[#107C41]" />}
                    </button>
                ))}
            </div>

            {/* Ribbon */}
            <div className={cn(
                "transition-all duration-300 ease-in-out overflow-hidden",
                isToolbarExpanded ? "max-h-[160px] opacity-100" : "max-h-0 opacity-0"
            )}>
            {shownRibbonTab === "shape" ? (
            <div className="flex items-stretch border-b border-slate-200 bg-[#f8f8f8] overflow-x-auto themed-scrollbar">
                {/* Shape Format: the selected shape's colours, as Excel has them. The face
                    of each button puts on the colour last picked; the arrow opens the rest. */}
                <RibbonGroup label="Shape Styles">
                    <RibbonStack className="justify-center gap-1.5">
                        <RibbonRow>
                            <RibbonSplit
                                title={formatShapeIsLine ? "Shape Fill (a line has no fill)" : "Shape Fill"}
                                disabled={formatShapeIsLine}
                                onClick={() => applyShapeFormat(shapeFillPatch(formatShape, lastShapeFill, formatShapeIsLine))}
                                face={
                                    <span className="flex items-center gap-1.5">
                                        <span className="flex flex-col items-center leading-none">
                                            <IconBucketDroplet className="w-4 h-4" strokeWidth={1.5} />
                                            <span className="block w-4 h-[4px] -mt-px" style={{ backgroundColor: lastShapeFill }} />
                                        </span>
                                        <span className="text-xs">Shape Fill</span>
                                    </span>
                                }
                                contentClassName="w-auto p-1"
                            >
                                <ColorPalette
                                    onPick={(c) => { setLastShapeFill(c); applyShapeFormat(shapeFillPatch(formatShape, c, formatShapeIsLine)); }}
                                    autoLabel="No Fill"
                                    autoIcon={IconX}
                                    onAuto={() => applyShapeFormat(shapeFillPatch(formatShape, "none", formatShapeIsLine))}
                                    value={/^#[0-9a-f]{6}$/i.test(formatShape?.fill || "") ? formatShape.fill : SHAPE_DEFAULT_FILL}
                                />
                            </RibbonSplit>
                        </RibbonRow>
                        <RibbonRow>
                            <RibbonSplit
                                title={formatShapeIsLine ? "Shape Outline (the line's color and weight)" : "Shape Outline"}
                                onClick={() => applyShapeFormat(shapeOutlinePatch(formatShape, lastShapeOutline, formatShapeIsLine))}
                                face={
                                    <span className="flex items-center gap-1.5">
                                        <span className="flex flex-col items-center leading-none">
                                            <IconSquare className="w-4 h-4" strokeWidth={1.5} />
                                            <span className="block w-4 h-[4px] -mt-px" style={{ backgroundColor: lastShapeOutline }} />
                                        </span>
                                        <span className="text-xs">Shape Outline</span>
                                    </span>
                                }
                                contentClassName="w-auto p-1"
                            >
                                <ColorPalette
                                    onPick={(c) => { setLastShapeOutline(c); applyShapeFormat(shapeOutlinePatch(formatShape, c, formatShapeIsLine)); }}
                                    autoLabel="No Outline"
                                    autoIcon={IconX}
                                    onAuto={() => applyShapeFormat(shapeOutlinePatch(formatShape, "none", formatShapeIsLine))}
                                    value={(() => {
                                        const current = formatShapeIsLine ? formatShape?.fill : formatShape?.stroke;
                                        return /^#[0-9a-f]{6}$/i.test(current || "") ? current : formatShapeIsLine ? SHAPE_DEFAULT_FILL : SHAPE_STROKE;
                                    })()}
                                />
                                <MenuSeparator />
                                <MenuSub label="Weight" contentClassName="w-36">
                                    {SHAPE_OUTLINE_WEIGHTS.map((w) => (
                                        <MenuItem
                                            key={w.value}
                                            label={w.label}
                                            checked={formatShape?.strokeWidth === w.value}
                                            onClick={() => applyShapeFormat({ strokeWidth: w.value })}
                                        />
                                    ))}
                                </MenuSub>
                            </RibbonSplit>
                        </RibbonRow>
                    </RibbonStack>
                </RibbonGroup>
            </div>
            ) : ribbonTab === "home" ? (
            <div className="flex items-stretch border-b border-slate-200 bg-[#f8f8f8] overflow-x-auto themed-scrollbar">
                {/* File */}
                <RibbonGroup label="File">
                    <RibbonBtn large title="Save (Ctrl+S)" onClick={handleSave} disabled={isSaving}>
                        {isSaving
                            ? <IconLoader2 className="w-8 h-8 animate-spin text-indigo-600" strokeWidth={1.4} />
                            : <IconDeviceFloppy className="w-8 h-8 text-indigo-600" strokeWidth={1.4} />}
                        <span className="text-xs">{isSaving ? "Saving…" : `Save${isDirty ? " *" : ""}`}</span>
                    </RibbonBtn>
                </RibbonGroup>

                {/* Clipboard */}
                <RibbonGroup label="Clipboard" onLauncher={() => setPasteSpecialOpen(true)} launcherTitle="Paste Special (Ctrl+Alt+V)">
                    <RibbonSplit
                        large
                        title="Paste (Ctrl+V)"
                        onClick={pasteFromButton}
                        face={<><IconClipboardText className="w-8 h-8 text-amber-700" strokeWidth={1.4} /><span className="text-xs">Paste</span></>}
                        menuTitle="Paste options"
                    >
                        <MenuItem icon={IconClipboard} label="Paste" shortcut="Ctrl+V" onClick={pasteFromButton} />
                        <MenuItem icon={IconClipboardList} label="Paste Special..." shortcut="Ctrl+Alt+V" onClick={() => setPasteSpecialOpen(true)} disabled={!clipboard || clipboard.kind === "media"} />
                    </RibbonSplit>
                    <RibbonStack>
                        <RibbonBtn title="Cut (Ctrl+X)" onClick={() => copySelection("cut")}><IconScissors className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                        <RibbonDropdown title="Copy (Ctrl+C)" trigger={<IconCopy className="w-4 h-4" strokeWidth={1.5} />}>
                            <MenuItem icon={IconCopy} label="Copy" shortcut="Ctrl+C" onClick={() => copySelection("copy")} />
                            <MenuItem icon={IconScissors} label="Cut" shortcut="Ctrl+X" onClick={() => copySelection("cut")} />
                        </RibbonDropdown>
                        <RibbonBtn title="Format Painter — click a cell to apply" active={!!formatPainterStyle} onClick={activateFormatPainter}>
                            <IconBrush className="w-4 h-4 text-amber-600" strokeWidth={1.5} />
                        </RibbonBtn>
                    </RibbonStack>
                </RibbonGroup>

                {/* Font */}
                <RibbonGroup label="Font" onLauncher={() => { setFormatCellsTab("font"); setFormatCellsOpen(true); }} launcherTitle="Format Cells: Font (Ctrl+Shift+F)">
                    <RibbonStack className="gap-1.5 justify-start pt-1">
                        <RibbonRow className="gap-1">
                            <RibbonCombo
                                className="w-[140px]"
                                title="Font"
                                value={textStyleSource?.fontFamily || ""}
                                placeholder="Aptos Narrow"
                                options={FONT_FAMILIES}
                                onCommit={setFontFamily}
                                renderOption={(f) => <span style={{ fontFamily: `${f}, sans-serif` }} className="text-[13px]">{f}</span>}
                            />
                            <RibbonCombo
                                className="w-[58px]"
                                title="Font Size"
                                value={textStyleSource?.fontSize ?? DEFAULT_FONT_SIZE}
                                options={FONT_SIZES}
                                onCommit={setFontSize}
                                inputMode="numeric"
                            />
                            <RibbonBtn title="Increase Font Size" onClick={() => stepFontSize(1)}>
                                <span className="text-[15px] leading-none text-slate-700">A<sup className="text-[9px] -top-1.5 relative">^</sup></span>
                            </RibbonBtn>
                            <RibbonBtn title="Decrease Font Size" onClick={() => stepFontSize(-1)}>
                                <span className="text-[12px] leading-none text-slate-700">A<sup className="text-[8px] relative -top-1">ˇ</sup></span>
                            </RibbonBtn>
                        </RibbonRow>
                        <RibbonRow className="gap-0.5">
                            <RibbonBtn title="Bold (Ctrl+B)" active={!!textStyleSource?.bold} onClick={() => toggleStyle("bold")}><IconBold className="w-4 h-4" /></RibbonBtn>
                            <RibbonBtn title="Italic (Ctrl+I)" active={!!textStyleSource?.italic} onClick={() => toggleStyle("italic")}><IconItalic className="w-4 h-4" /></RibbonBtn>
                            <RibbonSplit
                                title="Underline (Ctrl+U)"
                                active={!!textStyleSource?.underline}
                                onClick={() => setUnderlineStyle(true)}
                                face={<IconUnderline className="w-4 h-4" />}
                                contentClassName="w-48"
                            >
                                <MenuItem label="Underline" checked={textStyleSource?.underline === true} icon={IconUnderline} onClick={() => setUnderlineStyle(true)} />
                                <MenuItem label="Double Underline" checked={textStyleSource?.underline === "double"} onClick={() => setUnderlineStyle("double")} style={{ textDecoration: "underline double" }} />
                                <MenuSeparator />
                                <MenuItem label="Strikethrough" checked={!!textStyleSource?.strike} icon={IconStrikethrough} shortcut="Ctrl+5" onClick={() => toggleStyle("strike")} />
                            </RibbonSplit>
                            <RibbonDivider />
                            <RibbonSplit
                                title={lastBorderPreset.label}
                                onClick={() => applyBorderPreset(lastBorderPreset)}
                                face={<lastBorderPreset.icon className="w-4 h-4" strokeWidth={1.5} />}
                                menuTitle="Borders"
                            >
                                <MenuHeader>Borders</MenuHeader>
                                {BORDER_PRESETS.map((preset, i) => preset ? (
                                    <MenuItem key={preset.key} icon={preset.icon} label={preset.label} onClick={() => { setLastBorderPreset(preset); applyBorderPreset(preset); }} />
                                ) : <MenuSeparator key={`sep-${i}`} />)}
                                <MenuHeader>Line Style</MenuHeader>
                                {BORDER_WEIGHTS.map((w) => (
                                    <MenuItem key={w.value} label={w.label} checked={borderWeight === w.value} onClick={() => setBorderWeight(w.value)} />
                                ))}
                                <MenuSeparator />
                                <MenuItem icon={IconBorderAll} label="More Borders..." onClick={() => { setFormatCellsTab("border"); setFormatCellsOpen(true); }} />
                            </RibbonSplit>
                            <RibbonDivider />
                            <ColorSplitButton
                                title="Fill Color"
                                icon={<IconBucketDroplet className="w-4 h-4" strokeWidth={1.5} />}
                                color={lastFillColor}
                                value={activeCellData?.bg}
                                onApply={(c) => { setLastFillColor(c); setBg(c); }}
                                autoLabel="No Fill"
                                onAuto={() => setBg(undefined)}
                                autoIcon={IconX}
                            />
                            <ColorSplitButton
                                title="Font Color"
                                icon={<span className="text-[14px] font-semibold leading-[14px] text-slate-800">A</span>}
                                color={lastFontColor}
                                value={textStyleSource?.color}
                                onApply={(c) => { setLastFontColor(c); setColor(c); }}
                                autoLabel="Automatic"
                                onAuto={() => setColor(undefined)}
                            />
                        </RibbonRow>
                    </RibbonStack>
                </RibbonGroup>

                {/* Alignment */}
                <RibbonGroup label="Alignment" onLauncher={() => { setFormatCellsTab("alignment"); setFormatCellsOpen(true); }} launcherTitle="Format Cells: Alignment">
                    <RibbonStack className="gap-1.5 justify-start pt-1">
                        <RibbonRow>
                            <RibbonBtn title="Top Align" active={textStyleSource?.valign === "top"} onClick={() => setValign("top")}><IconLayoutAlignTop className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                            <RibbonBtn title="Middle Align" active={!textStyleSource?.valign || textStyleSource?.valign === "middle"} onClick={() => setValign("middle")}><IconLayoutAlignMiddle className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                            <RibbonBtn title="Bottom Align" active={textStyleSource?.valign === "bottom"} onClick={() => setValign("bottom")}><IconLayoutAlignBottom className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                            <RibbonDropdown title="Orientation" trigger={<IconTextOrientation className="w-4 h-4 text-slate-700" strokeWidth={1.5} />} contentClassName="w-60">
                                {ORIENTATION_OPTIONS.map((o) => (
                                    <MenuItem key={o.value} label={o.label} checked={activeCellData?.rotation === o.value} onClick={() => setRotation(o.value)} />
                                ))}
                                <MenuSeparator />
                                <MenuItem icon={IconTextOrientation} label="Format Cell Alignment" onClick={() => { setFormatCellsTab("alignment"); setFormatCellsOpen(true); }} />
                            </RibbonDropdown>
                        </RibbonRow>
                        <RibbonRow>
                            <RibbonBtn title="Align Left" active={textStyleSource?.align === "left" || !textStyleSource?.align} onClick={() => setAlign("left")}><IconAlignLeft className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                            <RibbonBtn title="Center" active={textStyleSource?.align === "center"} onClick={() => setAlign("center")}><IconAlignCenter className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                            <RibbonBtn title="Align Right" active={textStyleSource?.align === "right"} onClick={() => setAlign("right")}><IconAlignRight className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                            <RibbonBtn title="Decrease Indent" disabled={!activeCellData?.indent} onClick={() => adjustIndent(-1)}><IconIndentDecrease className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                            <RibbonBtn title="Increase Indent" onClick={() => adjustIndent(1)}><IconIndentIncrease className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                        </RibbonRow>
                    </RibbonStack>
                    <RibbonDivider />
                    <RibbonStack className="gap-1.5 justify-start pt-1">
                        <RibbonRow>
                            <RibbonBtn title="Wrap Text" active={!!activeCellData?.wrap} onClick={toggleWrap}><IconTextWrap className="w-4 h-4" strokeWidth={1.5} /></RibbonBtn>
                        </RibbonRow>
                        <RibbonRow>
                            <RibbonSplit title="Merge & Center" onClick={mergeCenter} face={<IconArrowAutofitWidth className="w-4 h-4 text-blue-700" strokeWidth={1.5} />} menuTitle="Merge options" contentClassName="w-48">
                                <MenuItem icon={IconArrowAutofitWidth} label="Merge & Center" onClick={mergeCenter} />
                                <MenuItem icon={IconLayoutGrid} label="Unmerge Cells" onClick={unmergeCells} />
                            </RibbonSplit>
                        </RibbonRow>
                    </RibbonStack>
                </RibbonGroup>

                {/* Number */}
                <RibbonGroup label="Number" onLauncher={() => { setFormatCellsTab("number"); setFormatCellsOpen(true); }} launcherTitle="Format Cells: Number">
                    <RibbonStack className="gap-1 justify-start pt-1">
                        <RibbonDropdown
                            title="Number Format"
                            buttonClassName="w-[118px] justify-between border border-slate-300 bg-white hover:bg-white hover:border-slate-400"
                            trigger={<span className="flex-1 text-left text-xs text-slate-800 truncate">{NUMBER_FORMATS.find((f) => f.value === (activeCellData?.numberFormat || "general"))?.label || NUMBER_FORMAT_LABELS[activeCellData?.numberFormat] || "General"}</span>}
                            contentClassName="w-52 max-h-80 overflow-y-auto"
                        >
                            {NUMBER_FORMATS.map((f) => (
                                <MenuItem key={f.value} label={f.label} checked={(activeCellData?.numberFormat || "general") === f.value} onClick={() => setNumberFormat(f.value)} />
                            ))}
                            <MenuSeparator />
                            <MenuItem label="More Number Formats..." onClick={() => { setFormatCellsTab("number"); setFormatCellsOpen(true); }} />
                        </RibbonDropdown>
                        <RibbonRow className="gap-0.5">
                            <RibbonSplit title="Accounting Number Format" onClick={() => setNumberFormat("accounting")} face={<IconCash className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />} contentClassName="w-52">
                                <MenuItem label="Accounting" checked={activeCellData?.numberFormat === "accounting"} onClick={() => setNumberFormat("accounting")} />
                                <MenuItem label="Currency" checked={activeCellData?.numberFormat === "currency"} onClick={() => setNumberFormat("currency")} />
                                <MenuSeparator />
                                <MenuItem label="More Accounting Formats..." onClick={() => { setFormatCellsTab("number"); setFormatCellsOpen(true); }} />
                            </RibbonSplit>
                            <RibbonBtn title="Percent Style (Ctrl+Shift+%)" onClick={() => setNumberFormat("percentage")}><IconPercentage className="w-4 h-4" strokeWidth={1.75} /></RibbonBtn>
                            <RibbonBtn title="Comma Style" onClick={() => setNumberFormat("comma")}><span className="text-[17px] font-bold leading-none -mt-1.5">,</span></RibbonBtn>
                        </RibbonRow>
                        <RibbonRow className="gap-0.5">
                            <RibbonBtn title="Increase Decimal" onClick={() => adjustDecimals(1)}><DecimalIcon increase /></RibbonBtn>
                            <RibbonBtn title="Decrease Decimal" onClick={() => adjustDecimals(-1)}><DecimalIcon /></RibbonBtn>
                        </RibbonRow>
                    </RibbonStack>
                </RibbonGroup>

                {/* Styles */}
                <RibbonGroup label="Styles">
                    <RibbonStack className="items-start">
                        <RibbonDropdown title="Conditional Formatting" trigger={<><CondFormatIcon /><span className="text-xs">Conditional Formatting</span></>} contentClassName="w-60">
                            <ConditionalFormatMenu
                                onQuick={setCfQuickKind}
                                onAddRule={addConditionalRule}
                                onNewRule={openNewConditionalRule}
                                onClear={clearConditionalRules}
                                onManage={() => setCfManagerOpen(true)}
                            />
                        </RibbonDropdown>
                        <RibbonDropdown title="Format as Table (Ctrl+T)" trigger={<><FormatTableIcon /><span className="text-xs">Format as Table</span></>} contentClassName="w-64 p-2">
                            <MenuClose>{(close) => (
                                <div className="space-y-2">
                                    <div className="text-[11px] font-semibold text-slate-500">Table Styles</div>
                                    <div className="grid grid-cols-4 gap-1.5">
                                        {TABLE_STYLE_PRESETS.map((preset) => (
                                            <button
                                                key={preset.key}
                                                title={preset.label}
                                                onClick={() => setSelectedTableStyleKey(preset.key)}
                                                className={cn(
                                                    "rounded p-0.5 cursor-pointer border",
                                                    selectedTableStyleKey === preset.key ? "border-indigo-500 ring-1 ring-indigo-300" : "border-transparent hover:border-slate-200"
                                                )}
                                            >
                                                <TableStyleSwatch preset={preset} />
                                            </button>
                                        ))}
                                    </div>
                                    <label className="flex items-center gap-2 px-1 pt-1 cursor-pointer">
                                        <Checkbox checked={tableFiltersEnabled} onCheckedChange={(v) => setTableFiltersEnabled(!!v)} />
                                        <span className="text-xs text-slate-700 select-none">My table has filter buttons</span>
                                    </label>
                                    <Button
                                        size="sm"
                                        className="w-full h-7 text-xs cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white"
                                        onClick={() => { applyTable(selectedTableStyleKey, tableFiltersEnabled, regionForCommand()); close(); }}
                                    >
                                        Apply
                                    </Button>
                                </div>
                            )}</MenuClose>
                        </RibbonDropdown>
                        <RibbonDropdown title="Cell Styles" trigger={<><CellStylesIcon /><span className="text-xs">Cell Styles</span></>} contentClassName="w-72 p-2">
                            <MenuClose>{(close) => (
                                <div className="grid grid-cols-3 gap-1.5">
                                    {CELL_STYLE_PRESETS.map((preset) => (
                                        <button
                                            key={preset.key}
                                            className="h-8 px-2 text-xs text-left border border-slate-200 hover:outline hover:outline-2 hover:outline-amber-400 cursor-pointer truncate"
                                            style={{
                                                backgroundColor: preset.style.bg || "#fff",
                                                color: preset.style.color || "#0f172a",
                                                fontWeight: preset.style.bold ? 700 : 400,
                                                borderTop: preset.style.border?.top ? "2px solid #334155" : undefined,
                                            }}
                                            onClick={() => { applyCellStylePreset(preset); close(); }}
                                        >
                                            {preset.label}
                                        </button>
                                    ))}
                                </div>
                            )}</MenuClose>
                        </RibbonDropdown>
                    </RibbonStack>
                </RibbonGroup>

                {/* Cells */}
                <RibbonGroup label="Cells">
                    <RibbonStack className="items-start">
                        <RibbonSplit title="Insert (Ctrl++)" onClick={() => insertDeleteShortcut("insert")} disabled={isSheetReadOnly} face={<><IconTablePlus className="w-4 h-4 text-blue-700" strokeWidth={1.5} /><span className="text-xs ml-1">Insert</span></>}>
                            <MenuItem icon={IconTablePlus} label="Insert Cells..." shortcut="Ctrl++" onClick={() => setInsertDeleteMode("insert")} />
                            <MenuItem icon={IconRowInsertTop} label="Insert Sheet Rows" onClick={() => runInsertDelete("insert", "rows")} />
                            <MenuItem icon={IconColumnInsertLeft} label="Insert Sheet Columns" onClick={() => runInsertDelete("insert", "cols")} />
                            <MenuSeparator />
                            <MenuItem icon={IconRowInsertBottom} label="Insert Row Below" onClick={() => insertRowAt(parseCellRef(activeCell).row + 1)} />
                            <MenuItem icon={IconColumnInsertRight} label="Insert Column Right" onClick={() => insertColumnAt(parseCellRef(activeCell).col + 1)} />
                            <MenuSeparator />
                            <MenuItem icon={IconTable} label="Insert Sheet" shortcut="Shift+F11" onClick={addSheet} />
                        </RibbonSplit>
                        <RibbonSplit title="Delete (Ctrl+-)" onClick={() => insertDeleteShortcut("delete")} disabled={isSheetReadOnly} face={<><IconTableMinus className="w-4 h-4 text-red-600" strokeWidth={1.5} /><span className="text-xs ml-1">Delete</span></>}>
                            <MenuItem icon={IconTableMinus} label="Delete Cells..." shortcut="Ctrl+-" onClick={() => setInsertDeleteMode("delete")} />
                            <MenuItem icon={IconRowRemove} label="Delete Sheet Rows" onClick={() => runInsertDelete("delete", "rows")} />
                            <MenuItem icon={IconColumnRemove} label="Delete Sheet Columns" onClick={() => runInsertDelete("delete", "cols")} />
                            <MenuSeparator />
                            <MenuItem icon={IconTrash} label="Delete Sheet" onClick={() => deleteSheet(activeSheetName)} />
                        </RibbonSplit>
                        <RibbonDropdown title="Format" trigger={<><IconTableOptions className="w-4 h-4 text-slate-700" strokeWidth={1.5} /><span className="text-xs ml-1">Format</span></>} contentClassName="w-60">
                            <MenuHeader>Cell Size</MenuHeader>
                            <MenuItem label="AutoFit Row Height" shortcut="Alt+H, O, A" onClick={autoFitRows} />
                            <MenuItem label="AutoFit Column Width" shortcut="Alt+H, O, I" onClick={autoFitColumns} />
                            <MenuHeader>Visibility</MenuHeader>
                            <MenuItem label="Hide Rows" shortcut="Ctrl+9" onClick={hideSelectedRows} />
                            <MenuItem label="Unhide Rows" shortcut="Ctrl+Shift+9" onClick={unhideSelectedRows} />
                            <MenuItem label="Hide Columns" shortcut="Ctrl+0" onClick={hideSelectedColumns} />
                            <MenuItem label="Unhide Columns" shortcut="Ctrl+Shift+0" onClick={unhideSelectedColumns} />
                            <MenuHeader>Organize Sheets</MenuHeader>
                            <MenuItem label="Rename Sheet" shortcut="Alt+O, H, R" onClick={() => startRenameSheet(activeSheetName)} />
                            <MenuItem label="Hide Sheet" shortcut="Alt+O, H, H" onClick={() => hideSheet(activeSheetName)} />
                            <MenuItem label="Unhide Sheet..." shortcut="Alt+O, H, U" onClick={() => setUnhideSheetOpen(true)} disabled={hiddenSheetNames.length === 0} />
                            <MenuSeparator />
                            <MenuItem icon={IconTableOptions} label="Format Cells..." shortcut="Ctrl+1" onClick={() => setFormatCellsOpen(true)} />
                        </RibbonDropdown>
                    </RibbonStack>
                </RibbonGroup>

                {/* Editing */}
                <RibbonGroup label="Editing">
                    <RibbonStack className="items-start">
                        <RibbonSplit title="AutoSum (Alt+=)" onClick={() => insertAutoSum("SUM")} face={<IconSum className="w-4 h-4" strokeWidth={1.75} />} contentClassName="w-44">
                            {AUTOSUM_FUNCS.map((fn) => (
                                <MenuItem key={fn} label={fn === "SUM" ? "Sum" : fn === "AVERAGE" ? "Average" : fn === "COUNT" ? "Count Numbers" : fn === "MAX" ? "Max" : "Min"} onClick={() => insertAutoSum(fn)} />
                            ))}
                            <MenuSeparator />
                            <MenuItem label="More Functions... (VLOOKUP)" onClick={() => startEditing(activeCell, "=VLOOKUP(lookup_value, table_array, col_index_num, FALSE)")} />
                        </RibbonSplit>
                        <RibbonDropdown title="Fill" trigger={<IconArrowBarToDown className="w-4 h-4 text-blue-700" strokeWidth={1.5} />} contentClassName="w-44">
                            <MenuItem icon={IconArrowBarToDown} label="Down" shortcut="Ctrl+D" onClick={() => fillFromEdge("down")} />
                            <MenuItem icon={IconArrowBarToRight} label="Right" shortcut="Ctrl+R" onClick={() => fillFromEdge("right")} />
                        </RibbonDropdown>
                        <RibbonDropdown title="Clear" trigger={<IconEraser className="w-4 h-4 text-pink-500" strokeWidth={1.5} />} contentClassName="w-44">
                            <MenuItem icon={IconEraser} label="Clear All" onClick={clearAll} />
                            <MenuItem icon={IconClearFormatting} label="Clear Formats" onClick={clearFormats} />
                            <MenuItem label="Clear Contents" shortcut="Del" onClick={() => { if (guardEditable()) clearSelectedCells(); }} />
                        </RibbonDropdown>
                    </RibbonStack>
                    <RibbonDropdown large title="Sort & Filter" trigger={<><SortFilterIcon /><span className="text-xs leading-tight text-center">Sort &amp;<br />Filter <IconChevronDown className="w-3 h-3 inline text-slate-500" /></span></>} contentClassName="w-52">
                        <MenuItem icon={IconSortAscending} label="Sort A to Z" onClick={() => sortSelection("asc")} />
                        <MenuItem icon={IconSortDescending} label="Sort Z to A" onClick={() => sortSelection("desc")} />
                        <MenuSeparator />
                        <MenuItem icon={IconFilter} label="Filter" shortcut="Ctrl+Shift+L" onClick={toggleAutoFilter} />
                    </RibbonDropdown>
                    <RibbonDropdown large title="Find & Select" trigger={<><IconSearch className="w-7 h-7 text-slate-700" strokeWidth={1.4} /><span className="text-xs leading-tight text-center">Find &amp;<br />Select <IconChevronDown className="w-3 h-3 inline text-slate-500" /></span></>} contentClassName="w-48" align="end">
                        <MenuItem icon={IconSearch} label="Find..." shortcut="Ctrl+F" onClick={() => openFind(false)} />
                        <MenuItem icon={IconReplace} label="Replace..." shortcut="Ctrl+H" onClick={() => openFind(true)} disabled={readOnly} />
                        <MenuItem icon={IconArrowForward} label="Go To..." shortcut="Ctrl+G" onClick={() => setGoToOpen(true)} />
                    </RibbonDropdown>
                </RibbonGroup>
            </div>
            ) : ribbonTab === "view" ? (
            <div className="flex items-stretch border-b border-slate-200 bg-[#f8f8f8] overflow-x-auto themed-scrollbar">
                <RibbonGroup label="Window">
                    {/* Excel's Freeze Panes menu: each entry says what it keeps in view. */}
                    <RibbonDropdown
                        large
                        title="Freeze Panes — keep part of the sheet in view while the rest scrolls"
                        trigger={<>
                            <FreezePanesIcon className="w-8 h-8" />
                            <span className="text-xs leading-tight inline-flex items-center gap-0.5">
                                Freeze<br />Panes <IconChevronDown className="w-3 h-3 text-slate-500" />
                            </span>
                        </>}
                        contentClassName="w-80"
                    >
                        <MenuClose>
                            {(close) => [
                                isFrozen
                                    ? ["unfreeze", FreezePanesIcon, "Unfreeze Panes", "Unlock all rows and columns to scroll through the entire worksheet.", () => setFreeze(0, 0)]
                                    : ["panes", FreezePanesIcon, "Freeze Panes", "Keep rows and columns visible while the rest of the worksheet scrolls (based on current selection).", freezePanesAtActiveCell],
                                ["row", FreezeTopRowIcon, "Freeze Top Row", "Keep the top row visible while scrolling through the rest of the worksheet.", () => setFreeze(1, 0)],
                                ["col", FreezeFirstColumnIcon, "Freeze First Column", "Keep the first column visible while scrolling through the rest of the worksheet.", () => setFreeze(0, 1)],
                            ].map(([key, icon, label, description, run]) => (
                                <button
                                    key={key}
                                    type="button"
                                    className="w-full flex items-start gap-2.5 text-left px-2 py-1.5 rounded-sm hover:bg-slate-100 cursor-pointer"
                                    onClick={() => { close(); run(); }}
                                >
                                    {React.createElement(icon, { className: "w-8 h-8 shrink-0" })}
                                    <span className="min-w-0">
                                        <span className="block text-xs font-semibold text-slate-800">{label}</span>
                                        <span className="block text-[11px] leading-snug text-slate-500">{description}</span>
                                    </span>
                                </button>
                            ))}
                        </MenuClose>
                    </RibbonDropdown>
                </RibbonGroup>
            </div>
            ) : (
            <div className="flex items-stretch border-b border-slate-200 bg-[#f8f8f8] overflow-x-auto themed-scrollbar">
                <RibbonGroup label="Tables">
                    <RibbonBtn
                        className="h-full flex-col px-2 gap-1"
                        title={isSheetReadOnly ? "Switch to a non-PivotTable sheet to insert a PivotTable" : "Insert PivotTable from the current selection"}
                        disabled={isSheetReadOnly}
                        onClick={openCreatePivotDialog}
                    >
                        <IconTable className="w-7 h-7 text-emerald-700" strokeWidth={1.4} />
                        <span className="text-xs">PivotTable</span>
                    </RibbonBtn>
                    <RibbonBtn className="h-full flex-col px-2 gap-1" title="Table (Ctrl+T)" onClick={() => applyTable(selectedTableStyleKey, true, regionForCommand())}>
                        <FormatTableIcon className="w-7 h-7" />
                        <span className="text-xs">Table</span>
                    </RibbonBtn>
                </RibbonGroup>
                <RibbonGroup label="Comments">
                    <RibbonBtn
                        className="h-full flex-col px-2 gap-1"
                        title={!meetingId ? "Comments are available on meeting sheets" : "Comment on the selected cell (Shift+F2)"}
                        disabled={!meetingId}
                        onClick={() => openComment(activeCell)}
                    >
                        <IconMessagePlus className="w-7 h-7 text-amber-600" strokeWidth={1.4} />
                        <span className="text-xs">Comment</span>
                    </RibbonBtn>
                </RibbonGroup>
                <RibbonGroup label="Illustrations">
                    <Popover open={imagePopoverOpen} onOpenChange={setImagePopoverOpen}>
                        <PopoverTrigger asChild>
                            <RibbonBtn className="h-full flex-col px-2 gap-1" title="Insert picture">
                                <IconPhoto className="w-7 h-7 text-blue-700" strokeWidth={1.4} />
                                <span className="text-xs">Pictures <IconChevronDown className="w-3 h-3 inline text-slate-500" /></span>
                            </RibbonBtn>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-2 bg-white border border-slate-200 shadow-md rounded-lg space-y-2" align="start">
                            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide px-1">Image URL</div>
                            <div className="flex gap-1">
                                <input
                                    className="flex-1 h-7 text-xs border border-slate-200 rounded px-2"
                                    placeholder="https://…"
                                    value={imageUrlDraft}
                                    onChange={(e) => setImageUrlDraft(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter" && imageUrlDraft.trim()) { handleInsertMedia("image", imageUrlDraft.trim()); setImageUrlDraft(""); setImagePopoverOpen(false); } }}
                                />
                                <Button size="sm" className="h-7 text-xs cursor-pointer" disabled={!imageUrlDraft.trim()} onClick={() => { handleInsertMedia("image", imageUrlDraft.trim()); setImageUrlDraft(""); setImagePopoverOpen(false); }}>Add</Button>
                            </div>
                            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide px-1 pt-1">Or Upload</div>
                            <Button variant="outline" size="sm" className="w-full h-7 text-xs cursor-pointer" onClick={() => mediaImageInputRef.current?.click()}>
                                <IconUpload className="w-3.5 h-3.5" /> Choose Image File
                            </Button>
                            <input
                                ref={mediaImageInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => { const f = e.target.files?.[0]; if (f) { handleInsertMediaFile("image", f); setImagePopoverOpen(false); } e.target.value = ""; }}
                            />
                        </PopoverContent>
                    </Popover>
                    <Popover open={shapesPopoverOpen} onOpenChange={setShapesPopoverOpen}>
                        <PopoverTrigger asChild>
                            <RibbonBtn className="h-full flex-col px-2 gap-1" title="Insert shape">
                                <IconTriangleSquareCircle className="w-7 h-7 text-blue-700" strokeWidth={1.4} />
                                <span className="text-xs">Shapes <IconChevronDown className="w-3 h-3 inline text-slate-500" /></span>
                            </RibbonBtn>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 max-h-80 overflow-y-auto p-2 bg-white border border-slate-200 shadow-md rounded-lg space-y-2" align="start">
                            {SHAPE_GROUPS.map((group) => (
                                <div key={group.label}>
                                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide px-1 pb-1">{group.label}</div>
                                    <div className="grid grid-cols-8 gap-0.5">
                                        {group.shapes.map((shape) => (
                                            <button
                                                key={shape.key}
                                                type="button"
                                                title={shape.label}
                                                aria-label={shape.label}
                                                className="w-7 h-7 p-1 rounded-sm border border-transparent hover:border-indigo-300 hover:bg-indigo-50 cursor-pointer"
                                                onClick={() => {
                                                    if (!guardEditable()) return;
                                                    handleInsertMedia("shape", null, { shape: shape.key, width: shape.size?.[0] || SHAPE_DEFAULT_SIZE, height: shape.size?.[1] || SHAPE_DEFAULT_SIZE });
                                                    setShapesPopoverOpen(false);
                                                    setShapeTabOpen(true);
                                                }}
                                            >
                                                {/* A line or arrow is drawn in real pixels, so its menu picture is drawn
                                                    at about the size shown; at the usual size its head would shrink to a dot. */}
                                                <img src={shape.draw ? shapeDataUrl({ shape: shape.key }, SHAPE_MENU_ICON_SIZE, SHAPE_MENU_ICON_SIZE) : shapeDataUrl({ shape: shape.key })} alt="" className="w-full h-full" />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </PopoverContent>
                    </Popover>
                </RibbonGroup>
                <RibbonGroup label="Media">
                    <Popover open={videoPopoverOpen} onOpenChange={setVideoPopoverOpen}>
                        <PopoverTrigger asChild>
                            <RibbonBtn className="h-full flex-col px-2 gap-1" title="Insert video">
                                <IconVideo className="w-7 h-7 text-red-600" strokeWidth={1.4} />
                                <span className="text-xs">Video <IconChevronDown className="w-3 h-3 inline text-slate-500" /></span>
                            </RibbonBtn>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-2 bg-white border border-slate-200 shadow-md rounded-lg space-y-2" align="start">
                            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide px-1">Video URL</div>
                            <div className="flex gap-1">
                                <input
                                    className="flex-1 h-7 text-xs border border-slate-200 rounded px-2"
                                    placeholder="https://… (mp4, webm)"
                                    value={videoUrlDraft}
                                    onChange={(e) => setVideoUrlDraft(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter" && videoUrlDraft.trim()) { handleInsertMedia("video", videoUrlDraft.trim()); setVideoUrlDraft(""); setVideoPopoverOpen(false); } }}
                                />
                                <Button size="sm" className="h-7 text-xs cursor-pointer" disabled={!videoUrlDraft.trim()} onClick={() => { handleInsertMedia("video", videoUrlDraft.trim()); setVideoUrlDraft(""); setVideoPopoverOpen(false); }}>Add</Button>
                            </div>
                            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide px-1 pt-1">Or Upload</div>
                            <Button variant="outline" size="sm" className="w-full h-7 text-xs cursor-pointer" onClick={() => mediaVideoInputRef.current?.click()}>
                                <IconUpload className="w-3.5 h-3.5" /> Choose Video File
                            </Button>
                            <p className="text-[10px] text-slate-400 px-1">MP4, WebM, Ogg or QuickTime, up to {VIDEO_MAX_BYTES / (1024 * 1024)} MB</p>
                            <input
                                ref={mediaVideoInputRef}
                                type="file"
                                accept={SHEET_VIDEO_TYPES.join(",")}
                                className="hidden"
                                onChange={(e) => { const f = e.target.files?.[0]; if (f) { handleInsertMediaFile("video", f); setVideoPopoverOpen(false); } e.target.value = ""; }}
                            />
                        </PopoverContent>
                    </Popover>
                </RibbonGroup>
            </div>
            )}
            </div>
            </>
            )}

            {/* Find & replace panel */}
            {showFindReplace && (
                <div className="flex flex-wrap items-center gap-2 px-2 py-2 border-b border-slate-200 bg-amber-50/60">
                    <IconSearch className="w-4 h-4 text-slate-500 shrink-0" />
                    <input
                        ref={findInputRef}
                        className="h-7 text-xs border border-slate-200 rounded px-2 w-40"
                        placeholder="Find (Ctrl+F)"
                        value={findText}
                        onChange={(e) => setFindText(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); if (e.shiftKey) findPrevious(); else findNext(); }
                            else if (e.key === "Escape") { setShowFindReplace(false); gridContainerRef.current?.focus(); }
                        }}
                    />
                    {!readOnly && (
                        <input
                            ref={replaceInputRef}
                            className="h-7 text-xs border border-slate-200 rounded px-2 w-40"
                            placeholder="Replace with (Ctrl+H)"
                            value={replaceText}
                            onChange={(e) => setReplaceText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") { e.preventDefault(); replaceOne(); }
                                else if (e.key === "Escape") { setShowFindReplace(false); gridContainerRef.current?.focus(); }
                            }}
                        />
                    )}
                    <span className="text-[11px] text-slate-500 w-16">{matches.length ? `${matchIndex + 1}/${matches.length}` : "0 matches"}</span>
                    <Button variant="outline" size="sm" className="h-7 text-xs cursor-pointer" onClick={findPrevious} disabled={!matches.length} title="Find previous (Shift+Enter)">Previous</Button>
                    <Button variant="outline" size="sm" className="h-7 text-xs cursor-pointer" onClick={findNext} disabled={!matches.length} title="Find next (Enter)">Find Next</Button>
                    {!readOnly && (
                        <>
                            <Button variant="outline" size="sm" className="h-7 text-xs cursor-pointer" onClick={replaceOne} disabled={!matches.length}>Replace</Button>
                            <Button variant="outline" size="sm" className="h-7 text-xs cursor-pointer" onClick={replaceAll} disabled={!matches.length}>Replace All</Button>
                        </>
                    )}
                    {[["matchCase", "Match case"], ["entireCell", "Entire cell"], ["allSheets", "All sheets"]].map(([key, label]) => (
                        <label key={key} className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                            <Checkbox checked={findOptions[key]} onCheckedChange={(v) => setFindOptions((o) => ({ ...o, [key]: !!v }))} />
                            {label}
                        </label>
                    ))}
                    <Button variant="ghost" size="icon" className="h-7 w-7 ml-auto cursor-pointer" onClick={() => setShowFindReplace(false)}>
                        <IconX className="w-4 h-4" />
                    </Button>
                </div>
            )}

            {/* Formula bar */}
            <div className="flex items-start gap-1.5 px-2 py-1.5 border-b border-slate-200 bg-white">
                <input
                    className="text-xs font-mono font-semibold text-slate-600 w-16 h-7 shrink-0 border border-slate-200 rounded px-1.5 outline-none focus:border-indigo-400"
                    value={coordInputValue}
                    onChange={(e) => setCoordInputValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") jumpToCoord(); }}
                    onBlur={() => setCoordInputValue(activeCell)}
                    title="Type a cell reference and press Enter to jump there"
                />
                {!readOnly && (
                <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                    <Button variant="ghost" size="icon" className="h-6 w-6 cursor-pointer" onClick={cancelEdit} disabled={!editingCell} title="Cancel edit"><IconX className="w-3.5 h-3.5 text-red-500" /></Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6 cursor-pointer" onClick={commitEdit} disabled={!editingCell} title="Accept edit"><IconCheck className="w-3.5 h-3.5 text-green-600" /></Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6 cursor-pointer" onClick={() => startEditing(activeCell, "=SUM()")} title="Insert function"><span className="text-[10px] font-bold text-slate-500 italic">fx</span></Button>
                </div>
                )}
                {isFormulaBarExpanded ? (
                    // No colored-reference overlay here: this textarea wraps
                    // (unlike the single-line inputs below), and the overlay's
                    // whitespace-pre would drift out of alignment with wrapped
                    // lines. Point mode (click-to-insert-reference) still works.
                    <textarea
                        ref={formulaBarInputRef}
                        className="flex-1 text-xs font-mono outline-none px-1 py-1 border border-slate-200 rounded resize-none"
                        rows={3}
                        readOnly={readOnly}
                        value={editingCell === activeCell ? editValue : (cells[activeCell]?.value ?? "")}
                        onFocus={(e) => { activeEditInputRef.current = e.target; if (!readOnly && editingCell !== activeCell) startEditing(activeCell, undefined, "bar"); }}
                        onChange={(e) => { setEditValue(e.target.value); setEditCaret(e.target.selectionEnd); formulaInsertRange.current = null; }}
                        onSelect={trackEditorCaret}
                        onBlur={handleEditorBlur}
                        placeholder="Enter a value or formula, e.g. =SUM(A1:A5)"
                    />
                ) : (
                    <div className="relative flex-1">
                        {editingCell === activeCell && isEditingFormula && <FormulaTextOverlay ref={formulaBarOverlayRef} text={editValue} mono className="px-1 py-1 text-xs leading-4" />}
                        {/* One-line textarea rather than an input, so Alt+Enter can add a
                            line break here too; Enter/Tab/Esc/F4 go through handleKeyDown. */}
                        <textarea
                            ref={formulaBarInputRef}
                            rows={1}
                            wrap="off"
                            onScroll={syncFormulaOverlayScroll}
                            className={cn(
                                "block w-full text-xs leading-4 font-mono outline-none px-1 py-1 resize-none overflow-hidden",
                                editingCell === activeCell && isEditingFormula && "bg-transparent text-transparent caret-slate-900"
                            )}
                            readOnly={readOnly}
                            value={editingCell === activeCell ? editValue : (cells[activeCell]?.value ?? "")}
                            onFocus={(e) => { activeEditInputRef.current = e.target; if (!readOnly && editingCell !== activeCell) startEditing(activeCell, undefined, "bar"); }}
                            onChange={(e) => { setEditValue(e.target.value); setEditCaret(e.target.selectionEnd); formulaInsertRange.current = null; }}
                            onSelect={trackEditorCaret}
                            onBlur={handleEditorBlur}
                            placeholder="Enter a value or formula, e.g. =SUM(A1:A5)"
                        />
                    </div>
                )}
                <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 cursor-pointer" onClick={() => setIsFormulaBarExpanded((v) => !v)} title="Expand/collapse formula bar">
                    {isFormulaBarExpanded ? <IconChevronUp className="w-4 h-4" /> : <IconChevronDown className="w-4 h-4" />}
                </Button>
            </div>

            {/* Function AutoComplete list / argument tip under whichever editor is in
                use. A portal, so neither the grid's zoom nor its overflow clips it;
                mousedown is swallowed so the editor keeps focus (a blur commits). */}
            {formulaAssistAnchor && showFormulaAssist && createPortal(
                <div
                    className="fixed z-[60] text-xs select-none"
                    style={{ left: formulaAssistAnchor.x, top: formulaAssistAnchor.y }}
                    onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                >
                    {fnMatches.length > 0 ? (
                        <div className="flex items-start gap-1">
                            <ul role="listbox" aria-label="Functions" className="w-52 max-h-[220px] overflow-y-auto themed-scrollbar bg-white border border-slate-300 shadow-lg py-0.5">
                                {fnMatches.map((f, i) => (
                                    <li
                                        key={f.name}
                                        role="option"
                                        aria-selected={i === fnPickIndex}
                                        ref={i === fnPickIndex ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
                                        className={cn(
                                            "flex items-center gap-2 px-2 py-[3px] cursor-pointer",
                                            i === fnPickIndex ? "bg-[#cce4f7] text-slate-900" : "text-slate-700 hover:bg-slate-100"
                                        )}
                                        onClick={() => acceptFunctionSuggestion(f.name)}
                                    >
                                        <IconMathFunction className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                        <span className="font-medium">{f.name}</span>
                                    </li>
                                ))}
                            </ul>
                            <div className="max-w-64 bg-white border border-slate-300 shadow-md px-2 py-1.5 text-slate-700 leading-snug">
                                <div className="font-mono text-[11px] text-slate-900 mb-0.5">{fnMatches[fnPickIndex].syntax}</div>
                                {fnMatches[fnPickIndex].description}
                            </div>
                        </div>
                    ) : (
                        <div className="bg-[#fafafa] border border-slate-300 shadow-md px-2 py-1 text-slate-700 whitespace-nowrap">
                            <span>{argTip.name}(</span>
                            {argTip.params.map((p, i) => (
                                <span key={i}>
                                    {i > 0 && ", "}
                                    <span className={p.current ? "font-bold text-slate-900" : undefined}>{p.text}</span>
                                </span>
                            ))}
                            <span>)</span>
                        </div>
                    )}
                </div>,
                document.body
            )}

            {/* The grid and the sheet tabs under it, in a box of their own: the pinned
                tabs can't rise out of it, so they never cover the ribbon, the formula
                bar or (with the top inset, which the grid's negative margin takes back)
                the grid's column headers. Not a box at all in full screen. */}
            <div className={cn(isFullScreen && "contents")} style={isFullScreen ? undefined : { paddingTop: tabBarClearance }}>
            {/* Grid (+ PivotTable Fields panel, when a pivot sheet is active) */}
            <div ref={setGridAreaEl} className={cn("flex items-start gap-2", isFullScreen && "flex-1 min-h-0")} style={isFullScreen ? undefined : { marginTop: -tabBarClearance }}>
            <div className="border border-slate-200 rounded-lg overflow-hidden flex-1 min-w-0">
                {/* One menu for the whole grid rather than one per cell: a right-click
                    first selects the cell under it (handleCellMouseDown), and the menu
                    then acts on the active cell. While a cell is being edited the
                    browser's own menu (spelling, paste) is left alone. */}
                <ContextMenu>
                <ContextMenuTrigger asChild disabled={!!editingCell}>
                <div
                    ref={gridContainerRef}
                    className="overflow-auto outline-none select-none"
                    // isolation: the grid's z-indexes (GRID_Z) stay among themselves
                    // and never compete with the sheet tabs or toolbar outside it.
                    style={{ maxHeight: gridMaxHeight / zoom, zoom, overflowAnchor: "none", isolation: "isolate" }}
                    tabIndex={0}
                    onMouseLeave={() => setHoveredCell(null)}
                >
                <div className="relative">
                {/* Where the other people editing this meeting are (live co-editing):
                    their selection outlined in their colour, with their name. Below
                    the media, frozen panes and headers (GRID_Z), and never in the way of the mouse. */}
                {livePeers.map((peer) => {
                    if (peer.sheet !== activeSheetName) return null;
                    const bounds = rangeBounds({ start: peer.start, end: peer.end });
                    if (!bounds || bounds.minRow >= rowCount || bounds.minCol >= columnCount) return null;
                    const maxRow = Math.min(bounds.maxRow, rowCount - 1);
                    const maxCol = Math.min(bounds.maxCol, columnCount - 1);
                    const top = rowOffsets[bounds.minRow];
                    const left = colOffsets[bounds.minCol];
                    return (
                        <div
                            key={peer.socketId}
                            className="absolute pointer-events-none z-[5]"
                            style={{
                                top, left,
                                width: colOffsets[maxCol + 1] - left,
                                height: rowOffsets[maxRow + 1] - top,
                                border: `2px solid ${peer.color}`,
                            }}
                        >
                            <span
                                className="absolute left-[-2px] px-1 text-[10px] leading-4 text-white whitespace-nowrap rounded-sm"
                                style={{ background: peer.color, ...(bounds.minRow === 0 ? { top: "100%" } : { bottom: "100%" }) }}
                            >
                                {peer.userName}
                            </span>
                        </div>
                    );
                })}
                {shownMedia.map((item) => (
                    <DraggableMedia
                        key={item.id}
                        item={item}
                        colOffsets={colOffsets}
                        rowOffsets={rowOffsets}
                        columnCount={columnCount}
                        rowCount={rowCount}
                        readOnly={readOnly}
                        zoom={zoom}
                        isSelected={selectedMediaId === item.id}
                        freezeRows={freezeRows}
                        freezeCols={freezeCols}
                        gridRef={gridContainerRef}
                        isCut={clipboard?.kind === "media" && clipboard.type === "cut" && clipboard.sourceSheetName === activeSheetName && clipboard.sourceId === item.id}
                        onSelect={() => {
                            setSelectedMediaId(item.id);
                            // Route Delete/Backspace through handleKeyDown, which
                            // requires the grid container to hold focus — clicking a
                            // media item (a non-focusable div) wouldn't move focus there
                            // on its own. What was clicked is in view already, so
                            // nothing may scroll under a drag that starts here.
                            gridContainerRef.current?.focus({ preventScroll: true });
                        }}
                        onUpdate={(patch) => handleUpdateMedia(item.id, patch)}
                        canResize={!readOnly || item.type === "image"}
                        onResize={(patch) => (readOnly ? setViewMediaSize : handleUpdateMedia)(item.id, patch)}
                        onResetSize={viewSizes?.[item.id] ? () => setViewMediaSize(item.id, null) : null}
                        onDelete={() => handleDeleteMedia(item.id)}
                        isEditingText={editingShapeId === item.id}
                        onOpenFormat={() => { setSelectedMediaId(item.id); setShapeTabOpen(true); setIsToolbarExpanded(true); }}
                        onEditText={(on) => {
                            if (on) setSelectedMediaId(item.id);
                            setEditingShapeId((prev) => (on ? item.id : prev === item.id ? null : prev));
                        }}
                    />
                ))}
                <table
                    className="border-collapse"
                    style={{ tableLayout: "fixed", width: colOffsets[columnCount] }}
                >
                    <thead>
                        <tr>
                            <th
                                onClick={selectAllCells}
                                onMouseDown={(e) => { if (e.button === 2) selectAllCells(); }}
                                className="sticky top-0 left-0 z-[50] bg-slate-100 border border-slate-200 h-7 cursor-pointer hover:bg-slate-200 select-none"
                                style={{ width: ROW_HEADER_WIDTH }}
                                title="Select all cells"
                            />
                            {/* In a fixed-layout table the first row sets every column's
                                width, so the spacers get theirs here; the body rows'
                                spacer cells just line up under them. */}
                            {visibleCols.map((colIdx, i) => { const c = columns[colIdx]; return (
                                <React.Fragment key={c}>
                                {/* Frozen columns come first; the spacer for the scrolled-past ones follows them. */}
                                {i === frozenColsRendered && leftSpacerWidth > 0 && <th key="left-spacer" style={{ width: leftSpacerWidth, padding: 0, border: "none" }} />}
                                <th
                                    key={c}
                                    onMouseDown={(e) => handleColHeaderMouseDown(colIdx, e)}
                                    onMouseEnter={() => handleColHeaderMouseEnter(colIdx)}
                                    className={cn(
                                        "sticky top-0 z-[40] border border-slate-200 text-[11px] font-semibold h-7 cursor-pointer hover:bg-slate-200 select-none",
                                        (hoveredCell?.col === colIdx || allSelectionBounds.some((b) => colIdx >= b.minCol && colIdx <= b.maxCol))
                                            ? "bg-indigo-100 text-indigo-700"
                                            : "bg-slate-100 text-slate-600",
                                        // Marks where hidden columns sit, like Excel's double line.
                                        hiddenColSet.has(colIdx - 1) && "border-l-2 border-l-indigo-400"
                                    )}
                                    style={{
                                        width: widthForCol(colIdx),
                                        // A frozen column's letter stays at the left with it, over the ones scrolling under.
                                        ...(colIdx < freezeCols && { left: colOffsets[colIdx], zIndex: GRID_Z.COL_HEADER_FROZEN }),
                                    }}
                                    title={hiddenColSet.has(colIdx - 1) ? "Hidden column(s) to the left — select across them and press Ctrl+Shift+0 to unhide" : undefined}
                                >
                                    {c}
                                    {/* Google Sheets' arrows on either side of hidden columns: one click brings the run back. */}
                                    {!readOnly && hiddenColSet.has(colIdx - 1) && unhideExpander("hiddenCols", colIdx - 1, "▶", "left-0 top-1/2 -translate-y-1/2", "Unhide column(s)")}
                                    {!readOnly && hiddenColSet.has(colIdx + 1) && unhideExpander("hiddenCols", colIdx + 1, "◀", "right-0 top-1/2 -translate-y-1/2", "Unhide column(s)")}
                                    <div
                                        onMouseDown={(e) => startColumnResize(e, colIdx)}
                                        onClick={(e) => e.stopPropagation()}
                                        onDoubleClick={(e) => { e.stopPropagation(); handleColumnBorderDoubleClick(colIdx); }}
                                        className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-indigo-400/60 z-10"
                                        title="Drag to resize column · double-click to fit"
                                    />
                                </th>
                                </React.Fragment>
                            ); })}
                            {rightSpacerWidth > 0 && <th key="right-spacer" style={{ width: rightSpacerWidth, padding: 0, border: "none" }} />}
                        </tr>
                    </thead>
                    <tbody>
                        {/* Frozen rows first, always drawn; the spacer then stands in for
                            the scrollable rows scrolled past, above the drawn window. */}
                        {[...rows.slice(0, freezeRows), "top-spacer", ...rows.slice(scrollStartRow, visibleRowRange.endRow + 1)].map((rowIdx) => {
                            if (rowIdx === "top-spacer") {
                                const spacerHeight = rowOffsets[Math.min(scrollStartRow, lastRenderedRow + 1)] - rowOffsets[freezeRows];
                                return spacerHeight > 0 && (
                                    <tr key="top-spacer">
                                        <td colSpan={renderedColSpan} style={{ height: spacerHeight, padding: 0, border: "none" }} />
                                    </tr>
                                );
                            }
                            if (hiddenRowSet.has(rowIdx)) return null;
                            return (
                                <GridRow
                                    key={rowIdx}
                                    rowIdx={rowIdx}
                                    renderRow={renderRowRef}
                                    shared={rowShared}
                                    selectionKey={rowSelectionKey(rowIdx)}
                                    isHovered={hoveredCell?.row === rowIdx}
                                    height={heightForRow(rowIdx)}
                                    editingCell={editingRow === rowIdx ? editingCell : null}
                                    editValue={editingRow === rowIdx ? editValue : null}
                                />
                            );
                        })}
                        {lastRenderedRow < rowCount - 1 && (
                            <tr key="bottom-spacer">
                                <td colSpan={renderedColSpan} style={{ height: rowOffsets[rowCount] - rowOffsets[lastRenderedRow + 1], padding: 0, border: "none" }} />
                            </tr>
                        )}
                    </tbody>
                </table>
                </div>
                </div>
                </ContextMenuTrigger>
                <ContextMenuContent
                    className="w-56"
                    onCloseAutoFocus={(e) => {
                        // A comment is opened here, once the menu has let go of the
                        // keyboard, so that the card's text box can take it — and the
                        // grid isn't handed it back in the meantime.
                        const cellId = menuCommentCell.current;
                        if (!cellId) return;
                        menuCommentCell.current = null;
                        if (openComment(cellId)) e.preventDefault();
                    }}
                >
                    {!readOnly && (
                        <ContextMenuItem onClick={() => copySelection("cut")} className="cursor-pointer">
                            <IconScissors className="w-3.5 h-3.5" /> Cut
                        </ContextMenuItem>
                    )}
                    <ContextMenuItem onClick={() => copySelection("copy")} className="cursor-pointer">
                        <IconCopy className="w-3.5 h-3.5" /> Copy
                    </ContextMenuItem>
                    {!readOnly && (
                        <ContextMenuItem onClick={pasteFromButton} className="cursor-pointer">
                            <IconClipboard className="w-3.5 h-3.5" /> Paste
                        </ContextMenuItem>
                    )}
                    {/* A picture, shape or video right-clicked (selected by the click): the
                        row, column and comment actions are for cells, so they're left out. */}
                    {!readOnly && menuMediaItem && (
                        <>
                            <ContextMenuSeparator />
                            <ContextMenuItem onClick={() => handleDeleteMedia(menuMediaItem.id)} className="cursor-pointer">
                                <IconTrash className="w-3.5 h-3.5" /> Delete
                            </ContextMenuItem>
                        </>
                    )}
                    {!readOnly && !menuMediaItem && selectionBounds && (() => {
                        const { minRow, maxRow, minCol, maxCol } = selectionBounds;
                        const wholeRows = minCol === 0 && maxCol === columnCount - 1;
                        const wholeCols = minRow === 0 && maxRow === rowCount - 1;
                        // A row-header menu offers the row actions only and a column-header
                        // menu the column ones; a cell range or the whole sheet gets both.
                        const forRows = wholeRows || !wholeCols;
                        const forCols = wholeCols || !wholeRows;
                        const rowsNear = forRows ? hiddenBandsTouching(hiddenRows, minRow, maxRow) : [];
                        const colsNear = forCols ? hiddenBandsTouching(hiddenCols, minCol, maxCol) : [];
                        const item = (key, Icon, label, onClick) => (
                            <ContextMenuItem key={key} onClick={onClick} className="cursor-pointer">
                                <Icon className="w-3.5 h-3.5" /> {label}
                            </ContextMenuItem>
                        );
                        const rowSpan = maxRow - minRow + 1, colSpan = maxCol - minCol + 1;
                        const rowWord = rowSpan === 1 ? "1 row" : `${rowSpan} rows`;
                        const colWord = colSpan === 1 ? "1 column" : `${colSpan} columns`;
                        // As many rows/columns go in as are selected, like Excel and Sheets.
                        const structure = [
                            forRows && !wholeCols && item("insert-above", IconRowInsertTop, `Insert ${rowWord} above`, () => insertRows(minRow, rowSpan)),
                            forRows && !wholeCols && item("insert-below", IconRowInsertBottom, `Insert ${rowWord} below`, () => insertRows(maxRow + 1, rowSpan)),
                            forCols && !wholeRows && item("insert-left", IconColumnInsertLeft, `Insert ${colWord} left`, () => insertColumns(minCol, colSpan)),
                            forCols && !wholeRows && item("insert-right", IconColumnInsertRight, `Insert ${colWord} right`, () => insertColumns(maxCol + 1, colSpan)),
                            forRows && !wholeCols && rowSpan < rowCount && item("delete-rows", IconRowRemove, rowSpan === 1 ? `Delete row ${minRow + 1}` : `Delete rows ${minRow + 1}–${maxRow + 1}`, () => deleteRows(minRow, rowSpan)),
                            forCols && !wholeRows && colSpan < columnCount && item("delete-cols", IconColumnRemove, colSpan === 1 ? `Delete column ${columns[minCol]}` : `Delete columns ${columns[minCol]}–${columns[maxCol]}`, () => deleteColumns(minCol, colSpan)),
                        ].filter(Boolean);
                        const items = [
                            forRows && !wholeCols && item("hide-rows", IconEyeOff, minRow === maxRow ? `Hide row ${minRow + 1}` : `Hide rows ${minRow + 1}–${maxRow + 1}`, hideSelectedRows),
                            forCols && !wholeRows && item("hide-cols", IconEyeOff, minCol === maxCol ? `Hide column ${columns[minCol]}` : `Hide columns ${columns[minCol]}–${columns[maxCol]}`, hideSelectedColumns),
                            rowsNear.length > 0 && item("unhide-rows", IconEye, "Unhide rows", unhideSelectedRows),
                            colsNear.length > 0 && item("unhide-cols", IconEye, "Unhide columns", unhideSelectedColumns),
                            forRows && hiddenRows.length > rowsNear.length && item("unhide-all-rows", IconEye, "Unhide all rows", () => setHiddenBands("hiddenRows", hiddenRows, false)),
                            forCols && hiddenCols.length > colsNear.length && item("unhide-all-cols", IconEye, "Unhide all columns", () => setHiddenBands("hiddenCols", hiddenCols, false)),
                        ].filter(Boolean);
                        return (
                            <>
                                {structure.length > 0 && <ContextMenuSeparator />}
                                {structure}
                                {items.length > 0 && <ContextMenuSeparator />}
                                {items}
                            </>
                        );
                    })()}
                    {!!meetingId && !menuMediaItem && (() => {
                        const cellId = resolveToAnchor(activeCell);
                        const thread = commentThreadAt(cellId);
                        const open = () => { menuCommentCell.current = cellId; };
                        if (!thread) {
                            return (
                                <>
                                    <ContextMenuSeparator />
                                    <ContextMenuItem onClick={open} disabled={!canStartComment} className="cursor-pointer">
                                        <IconMessagePlus className="w-3.5 h-3.5" /> New Comment
                                    </ContextMenuItem>
                                </>
                            );
                        }
                        const resolved = thread.status === "resolved";
                        return (
                            <>
                                <ContextMenuSeparator />
                                <ContextMenuItem onClick={open} className="cursor-pointer">
                                    <IconMessage className="w-3.5 h-3.5" /> Open Comment
                                </ContextMenuItem>
                                <ContextMenuItem onClick={() => comments.setStatus(thread.id, resolved ? "open" : "resolved")} className="cursor-pointer">
                                    {resolved ? <IconArrowBackUp className="w-3.5 h-3.5" /> : <IconCheck className="w-3.5 h-3.5" />}
                                    {resolved ? "Reopen Comment" : "Resolve Comment"}
                                </ContextMenuItem>
                            </>
                        );
                    })()}
                </ContextMenuContent>
                </ContextMenu>
            </div>
            {pivotConfig && pivotPanelOpen && (
                <PivotPanel
                    pivotConfig={pivotConfig}
                    sourceFields={pivotSourceFields}
                    onToggleZone={togglePivotZone}
                    onChangeAgg={changePivotAgg}
                    onClose={() => setPivotPanelOpen(false)}
                />
            )}
            </div>

            {/* Sheet tabs + zoom controls. On a page that scrolls, they stay pinned to
                the bottom of the screen while the sheet is in view, rather than showing
                only once the page has scrolled down past the grid. */}
            <div
                ref={tabBarRef}
                className={cn("flex items-center justify-between gap-2 px-2 py-1.5 border-t border-slate-200 bg-slate-50 rounded-b-lg select-none", !isFullScreen && "sticky z-30")}
                style={isFullScreen ? undefined : { bottom: tabBarBottom }}
            >
            {!isFullScreen && <StickyHScrollbar proxyRef={hScrollProxyRef} bar={stickyHScroll} />}
            <div
                className="flex items-center gap-1 overflow-x-auto flex-1 min-w-0"
                // Out of the tab strip altogether: no tab is the landing place any more.
                onDragLeave={(e) => { if (sheetDropTarget && !e.currentTarget.contains(e.relatedTarget)) setSheetDropTarget(null); }}
            >
                {visibleSheetNames.map((name) => {
                    // Not while its name is being typed: dragging there selects text.
                    const canDrag = !readOnly && visibleSheetNames.length > 1 && renamingSheet !== name;
                    const dropSide = sheetDropTarget?.name === name ? sheetDropTarget.position : null;
                    const tabBadge = (
                        <div
                            className={cn(
                                "group relative flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer border shrink-0",
                                name === activeSheetName
                                    ? "bg-white border-slate-300 text-indigo-700 shadow-sm"
                                    : "bg-transparent border-transparent text-slate-500 hover:bg-slate-100",
                                draggedSheet === name && "opacity-40"
                            )}
                            onClick={() => switchSheet(name)}
                            onDoubleClick={readOnly ? undefined : () => startRenameSheet(name)}
                            draggable={canDrag}
                            onDragStart={canDrag ? (e) => handleSheetDragStart(e, name) : undefined}
                            onDragOver={(e) => handleSheetDragOver(e, name)}
                            onDrop={(e) => handleSheetDrop(e, name)}
                            onDragEnd={endSheetDrag}
                        >
                            {/* Where the dragged tab would land: a bar on that side of this one. */}
                            {dropSide && (
                                <span className={cn("absolute -top-0.5 -bottom-0.5 w-0.5 rounded bg-indigo-600 pointer-events-none", dropSide === "before" ? "left-0" : "right-0")} />
                            )}
                            {renamingSheet === name ? (
                                <input
                                    autoFocus
                                    className="w-20 text-xs px-1 py-0 border border-indigo-300 rounded outline-none"
                                    value={renameValue}
                                    onChange={(e) => setRenameValue(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") commitRenameSheet();
                                        else if (e.key === "Escape") setRenamingSheet(null);
                                    }}
                                    onBlur={commitRenameSheet}
                                />
                            ) : (
                                <span>{name}</span>
                            )}
                        </div>
                    );

                    if (readOnly) return <React.Fragment key={name}>{tabBadge}</React.Fragment>;

                    return (
                        <ContextMenu key={name}>
                            <ContextMenuTrigger asChild>{tabBadge}</ContextMenuTrigger>
                            <ContextMenuContent className="w-44">
                                <ContextMenuItem onClick={() => copySheet(name)} className="cursor-pointer">
                                    <IconCopy className="w-3.5 h-3.5" /> Copy Sheet
                                </ContextMenuItem>
                                <ContextMenuItem onClick={() => startRenameSheet(name)} className="cursor-pointer">
                                    <IconPencil className="w-3.5 h-3.5" /> Rename Sheet
                                </ContextMenuItem>
                                {visibleSheetNames.length > 1 && (
                                    <ContextMenuItem onClick={() => hideSheet(name)} className="cursor-pointer">
                                        <IconEyeOff className="w-3.5 h-3.5" /> Hide Sheet
                                    </ContextMenuItem>
                                )}
                                {hiddenSheetNames.length > 0 && (
                                    <ContextMenuItem onClick={() => setUnhideSheetOpen(true)} className="cursor-pointer">
                                        <IconEye className="w-3.5 h-3.5" /> Unhide Sheet…
                                    </ContextMenuItem>
                                )}
                                {visibleSheetNames.length > 1 && (() => {
                                    const isFirst = name === visibleSheetNames[0];
                                    const isLast = name === visibleSheetNames[visibleSheetNames.length - 1];
                                    return (
                                        <>
                                            <ContextMenuSeparator />
                                            <ContextMenuItem onClick={() => moveSheet(name, "left")} disabled={isFirst} className="cursor-pointer">
                                                <IconArrowLeft className="w-3.5 h-3.5" /> Move Left
                                            </ContextMenuItem>
                                            <ContextMenuItem onClick={() => moveSheet(name, "right")} disabled={isLast} className="cursor-pointer">
                                                <IconArrowRight className="w-3.5 h-3.5" /> Move Right
                                            </ContextMenuItem>
                                            <ContextMenuItem onClick={() => moveSheet(name, "start")} disabled={isFirst} className="cursor-pointer">
                                                <IconArrowBarToLeft className="w-3.5 h-3.5" /> Move to Start
                                            </ContextMenuItem>
                                            <ContextMenuItem onClick={() => moveSheet(name, "end")} disabled={isLast} className="cursor-pointer">
                                                <IconArrowBarToRight className="w-3.5 h-3.5" /> Move to End
                                            </ContextMenuItem>
                                        </>
                                    );
                                })()}
                                {Object.keys(sheets).length > 1 && (
                                    <>
                                        <ContextMenuSeparator />
                                        <ContextMenuItem onClick={() => deleteSheet(name)} variant="destructive" className="cursor-pointer">
                                            <IconX className="w-3.5 h-3.5" /> Delete Sheet
                                        </ContextMenuItem>
                                    </>
                                )}
                            </ContextMenuContent>
                        </ContextMenu>
                    );
                })}
                {!readOnly && (
                <button className="p-1.5 rounded-md hover:bg-slate-200 text-slate-500 shrink-0 cursor-pointer" onClick={addSheet} title="Add sheet (Shift+F11)">
                    <IconPlus className="w-4 h-4" />
                </button>
                )}
            </div>

            {/* Status bar: how much of the filtered tables is showing */}
            {filteredRows.total > 0 && (
                <div className="hidden md:block shrink-0 text-[11px] text-slate-600 tabular-nums">
                    <b className="font-semibold">{filteredRows.shown}</b> of <b className="font-semibold">{filteredRows.total}</b> rows shown
                </div>
            )}

            {/* Status bar: quick totals for a multi-cell selection */}
            {selectionStats && (
                <div className="hidden md:flex items-center gap-3 shrink-0 text-[11px] text-slate-600 tabular-nums">
                    {selectionStats.average !== null && <span>Average: <b className="font-semibold">{formatStat(selectionStats.average)}</b></span>}
                    <span>Count: <b className="font-semibold">{selectionStats.count}</b></span>
                    {selectionStats.numericCount > 0 && selectionStats.numericCount !== selectionStats.count && <span>Numerical Count: <b className="font-semibold">{selectionStats.numericCount}</b></span>}
                    {selectionStats.numericCount > 0 && <span>Min: <b className="font-semibold">{formatStat(selectionStats.min)}</b></span>}
                    {selectionStats.numericCount > 0 && <span>Max: <b className="font-semibold">{formatStat(selectionStats.max)}</b></span>}
                    {selectionStats.numericCount > 0 && <span>Sum: <b className="font-semibold">{formatStat(selectionStats.sum)}</b></span>}
                </div>
            )}

            {/* Zoom controls */}
            <div className="flex items-center gap-2 shrink-0 border-l border-slate-200 pl-3 text-slate-500 text-xs">
                <button
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                    onClick={handleZoomOut}
                    disabled={zoom <= 0.1}
                    title="Zoom out"
                >
                    <IconMinus className="w-3.5 h-3.5" />
                </button>
                <input
                    type="range"
                    min="0.1"
                    max="4.0"
                    step="0.1"
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                    className="w-20 accent-indigo-600 h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer"
                    title={`Zoom: ${Math.round(zoom * 100)}%`}
                />
                <button
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                    onClick={handleZoomIn}
                    disabled={zoom >= 4.0}
                    title="Zoom in"
                >
                    <IconPlus className="w-3.5 h-3.5" />
                </button>
                {isFullScreen && (
                    <button
                        className={cn(
                            "px-1.5 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition-colors",
                            fitToScreen ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-600 hover:bg-slate-200"
                        )}
                        onClick={toggleFitToScreen}
                        title={fitToScreen ? "Fitting the sheet's data to the screen. Click to go back to the sheet's own zoom" : "Fit the sheet's data to the screen"}
                    >
                        Fit
                    </button>
                )}
                <button
                    className="min-w-[40px] text-right font-medium hover:text-indigo-600 hover:underline cursor-pointer"
                    onClick={() => setZoom(1.0)}
                    title="Reset zoom to 100%"
                >
                    {Math.round(zoom * 100)}%
                </button>
                <button
                    className="p-1 rounded hover:bg-slate-200 text-slate-600 cursor-pointer transition-colors"
                    onClick={() => toggleFullScreen()}
                    title={isFullScreen ? "Exit full screen (Esc)" : "Full screen"}
                >
                    {isFullScreen ? <IconMinimize className="w-3.5 h-3.5" /> : <IconMaximize className="w-3.5 h-3.5" />}
                </button>
            </div>
            </div>
            </div>

            {/* Import/export progress — non-dismissible while active; ExcelJS gives no
                progress callback for its own parse/write step, so those phases show an
                indeterminate spinner, while the row-by-row work this component chunks
                itself (see IO_CHUNK_SIZE) drives a real percentage. */}
            {ioProgress && (
                <Dialog open onOpenChange={() => {}}>
                    <DialogContent className="max-w-sm">
                        <DialogHeader>
                            <DialogTitle>{ioProgress.title}</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-3">
                            <p className="text-sm text-slate-600">{ioProgress.label}</p>
                            {ioProgress.total > 0 ? (
                                <>
                                    <Progress value={Math.round((ioProgress.current / ioProgress.total) * 100)} />
                                    <p className="text-xs text-slate-400 text-right">{ioProgress.current.toLocaleString()} / {ioProgress.total.toLocaleString()} {ioProgress.unit || "rows"}</p>
                                </>
                            ) : (
                                <div className="flex justify-center py-2">
                                    <IconLoader2 className="w-5 h-5 animate-spin text-indigo-500" />
                                </div>
                            )}
                            {ioProgress.onCancel && (
                                <div className="flex justify-end">
                                    <Button variant="outline" size="sm" className="cursor-pointer" onClick={ioProgress.onCancel}>Cancel</Button>
                                </div>
                            )}
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            <CreatePivotDialog
                open={createPivotDialogOpen}
                onOpenChange={setCreatePivotDialogOpen}
                sheetNames={Object.keys(sheets)}
                defaultSourceSheet={activeSheetName}
                defaultSourceRange={defaultPivotSourceRange}
                onCreate={createPivotTable}
            />

            <CheatSheetDialog
                open={cheatSheetOpen}
                onOpenChange={(open) => { setCheatSheetOpen(open); if (!open) focusGrid(); }}
                canInsert={!readOnly && !isSheetReadOnly}
                onInsertFormula={(formula) => { setCheatSheetOpen(false); startEditing(activeCell, formula); }}
            />
            <GoToDialog
                open={goToOpen}
                onOpenChange={(open) => { setGoToOpen(open); if (!open) focusGrid(); }}
                defaultValue={selection.start === selection.end ? activeCell : `${drawnRange(selection).start}:${drawnRange(selection).end}`}
                onGo={goToReference}
            />
            <PasteSpecialDialog open={pasteSpecialOpen} onOpenChange={(open) => { setPasteSpecialOpen(open); if (!open) focusGrid(); }} onApply={applyPasteSpecial} />
            <FormatCellsDialog
                open={formatCellsOpen}
                onOpenChange={(open) => { setFormatCellsOpen(open); if (!open) { setFormatCellsTab(null); focusGrid(); } }}
                initialTab={formatCellsTab}
                cell={activeCellData}
                sampleValue={typeof rawGrid[activeCell] === "string" ? (parseDateTimeText(rawGrid[activeCell]) ?? rawGrid[activeCell]) : rawGrid[activeCell]}
                fontFamilies={FONT_FAMILIES}
                fontSizes={FONT_SIZES}
                borderWeights={BORDER_WEIGHTS}
                onApply={applyFormatCellsPatch}
            />
            <InsertDeleteDialog
                open={!!insertDeleteMode}
                mode={insertDeleteMode}
                onOpenChange={(open) => { if (!open) { setInsertDeleteMode(null); focusGrid(); } }}
                onChoose={(kind) => runInsertDelete(insertDeleteMode, kind)}
            />
            {filterPopover && filterPopoverTable && (() => {
                const { colIdx, anchorRect } = filterPopover;
                const headerRow = Math.min(parseCellRef(filterPopoverTable.range.start)?.row ?? 0, parseCellRef(filterPopoverTable.range.end)?.row ?? 0);
                return (
                    <TableFilterPopover
                        key={`${filterPopoverTable.id}:${colIdx}`}
                        anchorRect={anchorRect}
                        title={String(displayGrid[getCellId(headerRow, colIdx)] ?? "").trim() || `Column ${columns[colIdx]}`}
                        values={filterPopoverValues}
                        filter={filterPopoverTable.filters?.[colIdx]}
                        canSort={!isSheetReadOnly}
                        onSort={sortTableByColumn}
                        onApply={applyColumnFilter}
                        onClose={() => setFilterPopover(null)}
                    />
                );
            })()}
            <UnhideSheetDialog
                open={unhideSheetOpen}
                onOpenChange={setUnhideSheetOpen}
                hiddenSheets={hiddenSheetNames}
                onUnhide={unhideSheet}
            />
            <QuickRuleDialog
                kind={cfQuickKind}
                onOpenChange={(open) => { if (!open) { setCfQuickKind(null); focusGrid(); } }}
                onApply={addConditionalRule}
            />
            <NewRuleDialog
                rule={cfNewRule}
                onOpenChange={(open) => { if (!open) { setCfNewRule(null); focusGrid(); } }}
                onApply={addConditionalRule}
            />
            <RulesManagerDialog
                open={cfManagerOpen}
                onOpenChange={(open) => { setCfManagerOpen(open); if (!open) focusGrid(); }}
                rulesBySheet={conditionalRulesBySheet}
                activeSheetName={activeSheetName}
                selectionBounds={allSelectionBounds}
                selectionRanges={allSelectionBounds.map(rangeOfBounds)}
                onCommit={commitConditionalRules}
            />
            {commentCardView && (
                <CellCommentCard
                    rect={commentCardView.rect}
                    cellLabel={commentCardView.label}
                    thread={commentCardView.thread}
                    pinned={commentCard.pinned}
                    unsaved={commentCardView.unsaved}
                    currentUserId={authUser?.id}
                    isAdmin={isCommentAdmin}
                    canRemoveThread={canStartComment}
                    onCreate={(text) => createComment(commentCardView.cellId, text)}
                    onReply={(text) => comments.addReply(commentCardView.thread.id, text)}
                    onSetStatus={(status) => comments.setStatus(commentCardView.thread.id, status)}
                    onEditMessage={(messageId, text) => comments.editMessage(commentCardView.thread.id, messageId, text)}
                    onDeleteMessage={(messageId) => comments.deleteMessage(commentCardView.thread.id, messageId)}
                    onDeleteThread={() => deleteComment(commentCardView.cellId, commentCardView.thread.id)}
                    onClose={handleCommentCardClose}
                    onPin={pinCommentCard}
                    onPointerEnter={holdCommentCard}
                    onPointerLeave={releaseCommentCard}
                />
            )}
        </div>
        </FullScreenFrame>
    );
});

export default ExcelClone;
