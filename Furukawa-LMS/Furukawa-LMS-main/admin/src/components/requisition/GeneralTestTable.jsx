import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import DatePickerInput from './DatePickerInput';
import TimePickerInput from './TimePickerInput';
import AutoResizeCell from './AutoResizeCell';
import SignatureCell from './SignatureCell';
import ApprovedByCell from './ApprovedByCell';
import AcceptUnacceptedCell from './AcceptUnacceptedCell';
import ChecksheetStatusCell from './ChecksheetStatusCell';
import { RECEIVED_BY_OPTIONS, RECEIVED_BY_NAME_OPTIONS } from '../../utils/requisition/topicStore';

export default function GeneralTestTable({
    sheetType = 'Sheet 1',
    unit = 'Bawal',
    formData = {},
    rows = [],
    onFormChange,
    onRowChange,
    onAddRow,
    onDeleteRow,
    searchQuery = '',
    hasCompanyHeader = false,
    approverName = 'Authorized User',
    canApprove = false,
    canAccept,
    readOnly = false,
    receiverNames = [],
}) {
    const resolvedCanAccept = canAccept !== undefined ? canAccept : !canApprove;
    // Dropdown list for Received By (Fixed Role / Designation)
    const receivedByList = React.useMemo(() => {
        return Array.from(new Set([
            ...RECEIVED_BY_OPTIONS,
            ...(formData.receivedBy ? [formData.receivedBy] : [])
        ]));
    }, [formData.receivedBy]);

    // Dropdown list for Received By Name (portal users + defaults)
    const receivedByNameList = React.useMemo(() => {
        const dynamicNames = Array.isArray(receiverNames) && receiverNames.length > 0
            ? receiverNames
            : RECEIVED_BY_NAME_OPTIONS;
        return Array.from(new Set([
            ...dynamicNames,
            ...(formData.receivedByName ? [formData.receivedByName] : [])
        ]));
    }, [receiverNames, formData.receivedByName]);

    // S.No. table displays active rows, defaulting to 5 rows
    const displayRows = React.useMemo(() => {
        if (Array.isArray(rows) && rows.length > 0) {
            const isRowEmpty = (r) => {
                if (!r) return true;
                const { sNo, ...rest } = r;
                return Object.values(rest).every((v) => !v || String(v).trim() === '');
            };

            const isAllBlank = rows.every(isRowEmpty);
            if (isAllBlank) {
                return Array.from({ length: 5 }, (_, idx) => ({
                    sNo: `${idx + 1}`,
                    characteristics: '',
                    specified: '',
                    actual: '',
                    status: '',
                    machineName: '',
                    remarks: '',
                }));
            }

            // If rows have more than 5 rows, trim trailing empty rows (minimum 5 rows)
            if (rows.length > 5) {
                let lastFilledIdx = -1;
                for (let i = rows.length - 1; i >= 0; i--) {
                    if (!isRowEmpty(rows[i])) {
                        lastFilledIdx = i;
                        break;
                    }
                }
                const targetCount = Math.max(5, lastFilledIdx + 1);
                if (targetCount < rows.length) {
                    return rows.slice(0, targetCount).map((r, idx) => ({ ...r, sNo: `${idx + 1}` }));
                }
            }
            return rows;
        }
        return Array.from({ length: 5 }, (_, idx) => ({
            sNo: `${idx + 1}`,
            characteristics: '',
            specified: '',
            actual: '',
            status: '',
            machineName: '',
            remarks: '',
        }));
    }, [rows]);

    const handleAdd = (idx) => {
        if (readOnly) return;
        if (onAddRow) {
            onAddRow(idx);
        }
    };

    const handleDelete = (idx) => {
        if (readOnly) return;
        if (onDeleteRow) {
            onDeleteRow(idx);
        }
    };

    const isRowMatch = (row) => {
        if (!searchQuery) return false;
        const q = searchQuery.toLowerCase();
        return (
            (row.sNo && row.sNo.toLowerCase().includes(q)) ||
            (row.characteristics && row.characteristics.toLowerCase().includes(q)) ||
            (row.specified && row.specified.toLowerCase().includes(q)) ||
            (row.actual && row.actual.toLowerCase().includes(q)) ||
            (row.status && row.status.toLowerCase().includes(q)) ||
            (row.machineName && row.machineName.toLowerCase().includes(q)) ||
            (row.remarks && row.remarks.toLowerCase().includes(q))
        );
    };

    const handleCellClick = (e) => {
        if (readOnly) return;
        const el = e.currentTarget.querySelector('textarea, input, select');
        if (el && document.activeElement !== el) {
            el.focus();
        }
    };

    const safeFormChange = (field, val) => {
        if (!readOnly && onFormChange) onFormChange(field, val);
    };

    return (
        <table
            className="w-full border-collapse border-0 table-fixed text-[13.5px] leading-tight select-text"
            style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontFamily: "Arial, 'Segoe UI', Helvetica, sans-serif",
            }}
        >
            {/* 8 Columns: S.No, Characteristics, Specified, Actual, Status, Machine Name, Remarks, Actions */}
            <colgroup>
                <col style={{ width: '5%' }} />
                <col style={{ width: '24%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '11.5%' }} />
                <col style={{ width: '5.5%' }} />
            </colgroup>

            <tbody>
                {/* TOP HEADER ROW: FURUKAWA MINDA ELECTRIC PVT. LTD. */}
                <tr style={{ height: '26px' }}>
                    <td
                        colSpan={8}
                        className="border-b border-black px-3 py-1 text-right align-middle font-bold text-[14px] sm:text-[15px] uppercase tracking-wide text-black bg-white"
                    >
                        FURUKAWA MINDA ELECTRIC PVT. LTD.
                    </td>
                </tr>

                {/* ROW 1 & 2: Header Title + Date / Time Box */}
                <tr style={{ height: '24px' }}>
                    {/* Main Slip Title - spans 6 columns and 2 rows */}
                    <td
                        colSpan={6}
                        rowSpan={2}
                        className="border-b border-r border-black p-1 text-center align-middle font-bold text-[18px] sm:text-[20px] tracking-wide text-black bg-white"
                    >
                        Q.A. LAB REQUISITION SLIP
                    </td>
                    {/* Date Field */}
                    <td
                        colSpan={2}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                        style={{ height: '22px' }}
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none pr-1">
                                Date:
                            </span>
                            <DatePickerInput
                                value={formData.date || ''}
                                onChange={(val) => safeFormChange('date', val)}
                                disabled={readOnly}
                            />
                        </div>
                    </td>
                </tr>
                <tr style={{ height: '24px' }}>
                    {/* Time Field */}
                    <td
                        colSpan={2}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                        style={{ height: '22px' }}
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none pr-1">
                                Time:
                            </span>
                            <TimePickerInput
                                value={formData.time || ''}
                                onChange={(val) => safeFormChange('time', val)}
                                disabled={readOnly}
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 3: Project Name & Submission Frequency */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={5}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Project Name :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.projectName || ''}
                                onChange={(e) => safeFormChange('projectName', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                    <td
                        colSpan={3}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Submission Frequency :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.submissionFrequency || ''}
                                onChange={(e) => safeFormChange('submissionFrequency', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 4: Part Name & Part No. */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={5}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Part Name :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.partName || ''}
                                onChange={(e) => safeFormChange('partName', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                    <td
                        colSpan={3}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Part No. :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.partNo || ''}
                                onChange={(e) => safeFormChange('partNo', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 5: Product Type : */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={8}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Product Type :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.productType || ''}
                                onChange={(e) => safeFormChange('productType', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 6: Lot No : & Nos. of Sample : */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={5}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Lot No :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.lotNo || ''}
                                onChange={(e) => safeFormChange('lotNo', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                    <td
                        colSpan={3}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Nos. of Sample :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.nosOfSample || ''}
                                onChange={(e) => safeFormChange('nosOfSample', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 7: Requested Name : & Received By : */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Requested Name :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.requestedName || ''}
                                onChange={(e) => safeFormChange('requestedName', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5 gap-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Received By :
                            </span>
                            <select
                                disabled={readOnly}
                                value={formData.receivedBy || ''}
                                onChange={(e) => safeFormChange('receivedBy', e.target.value)}
                                aria-label="Received By Role"
                                className="flex-1 min-w-0 h-[22px] bg-transparent border border-slate-300/80 rounded px-1 text-black font-normal text-[12.5px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed print:hidden"
                            >
                                <option value="">Select Role</option>
                                {receivedByList.map((role) => (
                                    <option key={role} value={role}>
                                        {role}
                                    </option>
                                ))}
                            </select>
                            <select
                                disabled={readOnly}
                                value={formData.receivedByName || ''}
                                onChange={(e) => safeFormChange('receivedByName', e.target.value)}
                                aria-label="Received By Name"
                                className="flex-1 min-w-0 h-[22px] bg-transparent border border-slate-300/80 rounded px-1 text-black font-normal text-[12.5px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed print:hidden"
                            >
                                <option value="">Select Name</option>
                                {receivedByNameList.map((name) => (
                                    <option key={name} value={name}>
                                        {name}
                                    </option>
                                ))}
                            </select>
                            <span className="hidden print:inline text-[13px] text-black">
                                {[formData.receivedBy, formData.receivedByName].filter(Boolean).join(' - ')}
                            </span>
                        </div>
                    </td>
                </tr>

                {/* ROW 8: Purpose:- */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={8}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Purpose:-
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.purpose || ''}
                                onChange={(e) => safeFormChange('purpose', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 9: Table Header Row */}
                <tr style={{ height: '32px' }} className="font-medium text-[13px] text-center bg-slate-50/60">
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        S. No.
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Characteristics
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Specified
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Actual
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Status
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Machine Name
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Remarks
                    </td>
                    <td className="border-b border-black p-1 text-center align-middle font-normal select-none">
                        Actions
                    </td>
                </tr>

                {/* S.No. Data Rows */}
                {displayRows.length === 0 ? (
                    <tr>
                        <td
                            colSpan={8}
                            className="border-b border-black py-5 text-center text-slate-500 bg-slate-50/40"
                        >
                            <div className="flex flex-col items-center justify-center gap-1.5 py-1">
                                <span className="text-xs text-slate-500 font-medium">No rows in table.</span>
                                {!readOnly && (
                                    <button
                                        type="button"
                                        onClick={() => handleAdd(0)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer shadow-2xs"
                                    >
                                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                        <span>Add Row</span>
                                    </button>
                                )}
                            </div>
                        </td>
                    </tr>
                ) : (
                    displayRows.map((row, idx) => {
                        const matched = isRowMatch(row);
                        return (
                            <tr
                                key={idx}
                                className={matched ? 'bg-amber-100/70 transition-colors' : 'hover:bg-blue-50/20'}
                            >
                                {/* S. No. */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-middle text-center cursor-text"
                                    style={{ verticalAlign: 'middle' }}
                                >
                                    <AutoResizeCell
                                        value={row.sNo || `${idx + 1}`}
                                        placeholder={`${idx + 1}`}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'sNo', e.target.value)}
                                        textAlign="center"
                                        className="text-[14.5px] font-medium"
                                        style={{ fontSize: '14.5px', fontWeight: 500 }}
                                        ariaLabel={`Row ${idx + 1} serial number`}
                                    />
                                </td>

                                {/* Characteristics */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-top cursor-text"
                                >
                                    <AutoResizeCell
                                        value={row.characteristics || ''}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'characteristics', e.target.value)}
                                        textAlign="left"
                                        ariaLabel={`Row ${idx + 1} characteristics`}
                                    />
                                </td>

                                {/* Specified */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-top cursor-text"
                                >
                                    <AutoResizeCell
                                        value={row.specified || ''}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'specified', e.target.value)}
                                        textAlign="left"
                                        ariaLabel={`Row ${idx + 1} specified`}
                                    />
                                </td>

                                {/* Actual */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-top cursor-text"
                                >
                                    <AutoResizeCell
                                        value={row.actual || ''}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'actual', e.target.value)}
                                        textAlign="left"
                                        ariaLabel={`Row ${idx + 1} actual`}
                                    />
                                </td>

                                {/* Status */}
                                <td className="border-b border-r border-black p-1 align-middle text-center">
                                    <ChecksheetStatusCell
                                        row={row}
                                        rowIndex={idx}
                                        readOnly={readOnly}
                                        onRowChange={onRowChange}
                                    />
                                </td>

                                {/* Machine Name */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-top cursor-text"
                                >
                                    <AutoResizeCell
                                        value={row.machineName || ''}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'machineName', e.target.value)}
                                        textAlign="left"
                                        ariaLabel={`Row ${idx + 1} machine name`}
                                    />
                                </td>

                                {/* Remarks */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-top cursor-text"
                                >
                                    <AutoResizeCell
                                        value={row.remarks || ''}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'remarks', e.target.value)}
                                        textAlign="left"
                                        ariaLabel={`Row ${idx + 1} remarks`}
                                    />
                                </td>

                                {/* Actions Column */}
                                <td className="border-b border-black p-1 align-top text-center bg-white">
                                    {readOnly ? (
                                        <span className="text-[10px] text-slate-400 font-medium select-none">Locked</span>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center gap-1 py-1">
                                            <button
                                                type="button"
                                                onClick={() => handleAdd(idx)}
                                                className="w-6 h-6 rounded border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-500 hover:text-blue-600 flex items-center justify-center transition-colors cursor-pointer shadow-2xs group focus:outline-none"
                                                title="Insert row below"
                                                aria-label={`Insert row below row ${idx + 1}`}
                                            >
                                                <Plus className="w-3.5 h-3.5 stroke-[2] text-slate-500 group-hover:text-blue-600 transition-colors" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(idx)}
                                                className="w-6 h-6 rounded border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-400 text-slate-500 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer shadow-2xs group focus:outline-none"
                                                title="Delete row"
                                                aria-label={`Delete row ${idx + 1}`}
                                            >
                                                <Trash2 className="w-3.5 h-3.5 stroke-[1.8] text-slate-500 group-hover:text-rose-600 transition-colors" />
                                            </button>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        );
                    })
                )}

                {/* FOOTER SECTION: 4 Distinct Columns (Deptt:, REQUEST BY:, APPROVED BY:, ACCEPTATION:) */}
                <tr className="p-0 border-0">
                    <td colSpan={8} className="p-0 border-0" style={{ padding: 0 }}>
                        <table
                            className="w-full border-collapse border-0 table-fixed text-[13.5px] leading-tight select-text text-black m-0"
                            style={{
                                borderCollapse: 'collapse',
                                fontFamily: "Arial, 'Segoe UI', Helvetica, sans-serif",
                            }}
                        >
                            <colgroup>
                                <col style={{ width: '18%' }} />
                                <col style={{ width: '22%' }} />
                                <col style={{ width: '36%' }} />
                                <col style={{ width: '24%' }} />
                            </colgroup>
                            <tbody>
                                {/* FOOTER ROW 1: Headers */}
                                <tr style={{ height: '26px' }} className="text-[12.5px] sm:text-[13px] font-medium bg-slate-50/40">
                                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal">
                                        Deptt:
                                    </td>
                                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal tracking-wide">
                                        REQUEST BY:
                                    </td>
                                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal tracking-wide">
                                        APPROVED BY:
                                    </td>
                                    <td className="border-b border-black p-1 text-center align-middle font-normal tracking-wide">
                                        ACCEPTATION:
                                    </td>
                                </tr>

                                {/* FOOTER ROW 2: Cells underneath Deptt, Request By, Approved By, and Acceptation */}
                                <tr style={{ height: '48px' }}>
                                    <td
                                        onClick={handleCellClick}
                                        className="border-b border-r border-black p-0 align-bottom cursor-text"
                                    >
                                        <SignatureCell
                                            value={formData.deptt || ''}
                                            disabled={readOnly}
                                            onChange={(e) => safeFormChange('deptt', e.target.value)}
                                            minHeight={46}
                                            ariaLabel="Department"
                                        />
                                    </td>
                                    <td
                                        onClick={handleCellClick}
                                        className="border-b border-r border-black p-0 align-bottom cursor-text"
                                    >
                                        <SignatureCell
                                            value={formData.requestBy || ''}
                                            disabled={readOnly}
                                            onChange={(e) => safeFormChange('requestBy', e.target.value)}
                                            minHeight={46}
                                            ariaLabel="Requested by"
                                        />
                                    </td>
                                    <td className="border-b border-r border-black p-0 align-middle">
                                        <ApprovedByCell
                                            formData={formData}
                                            approverName={approverName}
                                            onFormChange={onFormChange}
                                            minHeight={46}
                                            canApprove={canApprove}
                                            readOnly={readOnly}
                                        />
                                    </td>
                                    <td className="border-b border-black p-0 align-middle">
                                        <AcceptUnacceptedCell
                                            formData={formData}
                                            actorName={approverName}
                                            onFormChange={onFormChange}
                                            canAccept={resolvedCanAccept}
                                            readOnly={readOnly}
                                        />
                                    </td>
                                </tr>

                                {/* FOOTER ROW 3: Document Control Metadata */}
                                <tr style={{ height: '24px' }} className="text-[11px] sm:text-[12px] bg-white">
                                    <td className="border-r border-black px-1.5 py-0.5 align-middle text-left font-normal select-none">
                                        FRM/QA/087
                                    </td>
                                    <td className="border-r border-black px-0.5 py-0.5 align-middle text-center font-normal select-none">
                                        REV.NO.:00
                                    </td>
                                    <td colSpan={2} className="px-0.5 py-0.5 align-middle text-center font-normal select-none whitespace-nowrap">
                                        Rev. Date 19.1.11
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
            </tbody>
        </table>
    );
}
