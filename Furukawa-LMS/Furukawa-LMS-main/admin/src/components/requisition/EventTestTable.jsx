import React from 'react';
import { Plus, Trash2, Paperclip, ChevronDown, X, AlertTriangle, Loader2 } from 'lucide-react';
import DatePickerInput from './DatePickerInput';
import TimePickerInput from './TimePickerInput';
import AutoResizeCell from './AutoResizeCell';
import SignatureCell from './SignatureCell';
import ApprovedByCell from './ApprovedByCell';
import AcceptUnacceptedCell from './AcceptUnacceptedCell';
import QALabUploadModal from './QALabUploadModal';
import QALabFilePreviewModal from './QALabFilePreviewModal';
import ChecksheetStatusCell from './ChecksheetStatusCell';
import requisitionApi from '../../utils/requisition/requisitionApi';
import { getMediaUrl } from '../../utils/mediaUtils';
import {
    RECEIVED_BY_OPTIONS,
    RECEIVED_BY_NAME_OPTIONS,
} from '../../utils/requisition/topicStore';

export default function EventTestTable({
    unit = 'Bawal',
    formData = {},
    rows = [],
    onFormChange,
    onRowChange,
    onAddRow,
    onDeleteRow,
    searchQuery = '',
    approverName = 'Authorized User',
    canApprove = false,
    canAccept,
    readOnly = false,
    receiverNames = [],
    testingMethodFiles = [],
    supplierReportFiles = [],
    showToast,
}) {
    const resolvedCanAccept = canAccept !== undefined ? canAccept : !canApprove;
    const [attachmentModalField, setAttachmentModalField] = React.useState(null);
    const [descriptionModalField, setDescriptionModalField] = React.useState(null);
    const [descriptionDraft, setDescriptionDraft] = React.useState('');
    const [previewAttachment, setPreviewAttachment] = React.useState(null);
    const [deleteConfirmTarget, setDeleteConfirmTarget] = React.useState(null);
    const [deletingAttachment, setDeletingAttachment] = React.useState(false);
    const [openSubMenuField, setOpenSubMenuField] = React.useState(null);

    React.useEffect(() => {
        if (!openSubMenuField) return undefined;
        const handleOutside = (e) => {
            if (!e.target.closest?.('[data-attachment-submenu="true"]')) {
                setOpenSubMenuField(null);
            }
        };
        const handleEscape = (e) => {
            if (e.key === 'Escape') setOpenSubMenuField(null);
        };
        document.addEventListener('mousedown', handleOutside);
        window.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            window.removeEventListener('keydown', handleEscape);
        };
    }, [openSubMenuField]);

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
                    requiredTest: '',
                    standardName: '',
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
            requiredTest: '',
            standardName: '',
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
            (row.requiredTest && row.requiredTest.toLowerCase().includes(q)) ||
            (row.standardName && row.standardName.toLowerCase().includes(q)) ||
            (row.actual && row.actual.toLowerCase().includes(q)) ||
            (row.status && row.status.toLowerCase().includes(q)) ||
            (row.machineName && row.machineName.toLowerCase().includes(q)) ||
            (row.remarks && row.remarks.toLowerCase().includes(q))
        );
    };

    const handleCheckboxToggle = (field) => {
        if (readOnly) return;
        onFormChange(field, !formData[field]);
    };

    const handleCellClick = (e) => {
        if (readOnly) return;
        const el = e.currentTarget.querySelector('textarea, input');
        if (el && document.activeElement !== el) {
            el.focus();
        }
    };

    const safeFormChange = (field, val) => {
        if (!readOnly && onFormChange) onFormChange(field, val);
    };

    const handleOpenAttachmentPreview = (attachment) => {
        if (!attachment?.fileUrl) return;
        const resolvedUrl = getMediaUrl(attachment.fileUrl);
        const rawFmt = String(attachment.format || '').trim().toUpperCase();
        const fname = String(attachment.fileName || attachment.name || '').toLowerCase();
        let fmt = rawFmt;
        if (!fmt || fmt === 'FILE') {
            if (/\.pdf$/.test(fname)) fmt = 'PDF';
            else if (/\.(jpe?g|png|webp|svg)$/.test(fname)) fmt = 'IMAGE';
            else if (/\.(xlsx?|csv)$/.test(fname)) fmt = 'EXCEL';
            else if (/\.(pptx?)$/.test(fname)) fmt = 'PPT';
            else fmt = 'FILE';
        }
        setPreviewAttachment({
            ...attachment,
            fmt,
            resolvedUrl,
            displayName: attachment.name || attachment.fileName || 'Attachment',
        });
    };

    const getAttachmentMetaKeys = (field) => ({
        attachField: field === 'testingMethod' ? 'testingMethodAttachment' : 'supplierInspectionReportAttachment',
        subField: field === 'testingMethod' ? 'testingMethodSubOption' : 'supplierInspectionReportSubOption',
    });

    const handleAttachmentDropdownChange = (field, nextVal) => {
        if (readOnly) return;
        const { attachField, subField } = getAttachmentMetaKeys(field);
        if (nextVal === 'NO' || nextVal === '') {
            setOpenSubMenuField((prev) => (prev === field ? null : prev));
            safeFormChange({
                [field]: nextVal,
                [attachField]: null,
                [subField]: '',
            });
        } else {
            safeFormChange(field, nextVal);
            if (nextVal === 'YES') {
                setOpenSubMenuField(field);
            }
        }
    };

    const openDescriptionOnlyModal = (field) => {
        const { attachField } = getAttachmentMetaKeys(field);
        const curr = formData[attachField];
        setDescriptionDraft(curr?.description && curr.description !== 'N/A' ? curr.description : '');
        setDescriptionModalField(field);
    };

    const handleAttachmentSubOptionChange = (field, subVal) => {
        if (readOnly) return;
        const { attachField, subField } = getAttachmentMetaKeys(field);
        setOpenSubMenuField(null);
        if (subVal === 'N/A') {
            safeFormChange({
                [subField]: 'N/A',
                [attachField]: {
                    name: 'N/A',
                    description: 'N/A',
                    fileUrl: '',
                    format: 'N/A',
                },
            });
        } else if (subVal === 'OTHER') {
            safeFormChange(subField, 'OTHER');
            openDescriptionOnlyModal(field);
        } else if (subVal === 'ATTACH') {
            safeFormChange(subField, 'ATTACH');
            setAttachmentModalField(field);
        } else {
            safeFormChange({
                [subField]: '',
                [attachField]: null,
            });
        }
    };

    const handleConfirmPermanentDelete = async () => {
        if (!deleteConfirmTarget || deletingAttachment) return;
        const { attachField, subField, attachment } = deleteConfirmTarget;
        setDeletingAttachment(true);
        try {
            if (
                attachment?.source === 'upload' &&
                attachment?.fileUrl &&
                String(attachment.fileUrl).startsWith('/uploads/requisition/')
            ) {
                try {
                    await requisitionApi.deleteAttachment(attachment.fileUrl);
                } catch (err) {
                    console.warn('[EventTestTable] Disk file delete failed:', err);
                }
            }
            safeFormChange({
                [attachField]: null,
                [subField]: '',
            });
            showToast?.('Attachment permanently deleted.');
            setDeleteConfirmTarget(null);
        } finally {
            setDeletingAttachment(false);
        }
    };

    const activeAttachmentFieldName = attachmentModalField === 'testingMethod'
        ? 'testingMethodAttachment'
        : 'supplierInspectionReportAttachment';
    const activeAttachmentSubFieldName = attachmentModalField === 'testingMethod'
        ? 'testingMethodSubOption'
        : 'supplierInspectionReportSubOption';
    const activeAttachmentSectionTitle = attachmentModalField === 'testingMethod'
        ? 'Testing Method'
        : 'Supplier Inspection Report';
    const activeExistingFiles = attachmentModalField === 'testingMethod'
        ? testingMethodFiles
        : supplierReportFiles;

    const renderYesNoDropdown = (field, ariaLabel) => {
        const value = formData[field] || '';
        return (
            <div className="flex items-center font-normal text-black">
                <select
                    disabled={readOnly}
                    value={value}
                    onChange={(e) => safeFormChange(field, e.target.value)}
                    aria-label={ariaLabel}
                    className="h-[22px] bg-white border border-slate-300 rounded px-1.5 text-black font-semibold text-[12px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed print:hidden"
                >
                    <option value="">Select</option>
                    <option value="YES">YES</option>
                    <option value="NO">NO</option>
                </select>
                <span className="hidden print:inline text-[13px] font-medium text-black">
                    {value}
                </span>
            </div>
        );
    };

    const renderYesNoAttachmentControls = (field, attachField, ariaLabel) => {
        const value = formData[field] || '';
        const { subField } = getAttachmentMetaKeys(field);
        const subValue = formData[subField] || '';
        const attachment = formData[attachField];
        const hasFile = Boolean(attachment?.fileUrl);
        const hasDescriptionOnly = Boolean(!hasFile && attachment?.description);

        return (
            <div className="flex items-center gap-1.5 font-normal text-black flex-wrap">
                <select
                    disabled={readOnly}
                    value={value}
                    onChange={(e) => handleAttachmentDropdownChange(field, e.target.value)}
                    aria-label={ariaLabel}
                    className="h-[22px] bg-white border border-slate-300 rounded px-1.5 text-black font-semibold text-[12px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed print:hidden"
                >
                    <option value="">Select</option>
                    <option value="YES">YES</option>
                    <option value="NO">NO</option>
                </select>

                {value === 'YES' && (
                    <div className="flex items-center gap-1 flex-wrap print:hidden">
                        {!hasFile && !hasDescriptionOnly && (
                            <div className="relative" data-attachment-submenu="true">
                                <button
                                    type="button"
                                    disabled={readOnly}
                                    onClick={() =>
                                        setOpenSubMenuField((prev) => (prev === field ? null : field))
                                    }
                                    aria-label={`${ariaLabel} menu`}
                                    aria-expanded={openSubMenuField === field}
                                    title="Attach File, N/A, or Other"
                                    className="h-[22px] bg-white border border-slate-300 rounded px-1.5 text-slate-700 font-medium text-[11.5px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1 hover:bg-slate-50"
                                >
                                    {subValue === 'ATTACH' ? (
                                        <span>Attach File</span>
                                    ) : subValue === 'OTHER' ? (
                                        <span>Other</span>
                                    ) : subValue === 'N/A' ? (
                                        <span>N/A</span>
                                    ) : null}
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                                </button>

                                {openSubMenuField === field && !readOnly && (
                                    <div className="absolute left-0 top-full mt-1 z-40 w-32 bg-white rounded-lg border border-slate-200 shadow-lg py-1 text-[11.5px] font-medium">
                                        <button
                                            type="button"
                                            onClick={() => handleAttachmentSubOptionChange(field, 'ATTACH')}
                                            className="w-full text-left px-3 py-1.5 text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer block"
                                        >
                                            Attach File
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleAttachmentSubOptionChange(field, 'N/A')}
                                            className="w-full text-left px-3 py-1.5 text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer block"
                                        >
                                            N/A
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleAttachmentSubOptionChange(field, 'OTHER')}
                                            className="w-full text-left px-3 py-1.5 text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer block"
                                        >
                                            Other
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {hasFile && (
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => handleOpenAttachmentPreview(attachment)}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-semibold max-w-[140px] truncate cursor-pointer"
                                    title={attachment.description ? `${attachment.name || attachment.fileName} — ${attachment.description}` : `Open ${attachment.name || 'attachment'}`}
                                >
                                    <Paperclip className="w-3 h-3 flex-shrink-0" />
                                    <span className="truncate">
                                        {attachment.name || attachment.fileName || 'Attachment'}
                                    </span>
                                </button>
                                {!readOnly && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setDeleteConfirmTarget({
                                                field,
                                                attachField,
                                                subField,
                                                attachment,
                                            })
                                        }
                                        className="w-5 h-5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer transition-colors"
                                        title="Delete attached file"
                                        aria-label={`Remove ${ariaLabel} attachment`}
                                    >
                                        <X className="w-3 h-3 stroke-[2.4]" />
                                    </button>
                                )}
                            </div>
                        )}

                        {hasDescriptionOnly && (
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    disabled={readOnly}
                                    onClick={() => {
                                        if (subValue === 'OTHER' || attachment.format === 'OTHER') {
                                            openDescriptionOnlyModal(field);
                                        }
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-[11px] font-medium max-w-[160px] truncate cursor-pointer disabled:cursor-default"
                                    title={attachment.description}
                                >
                                    <span className="truncate">
                                        {subValue === 'OTHER' || attachment.format === 'OTHER'
                                            ? `Other: ${attachment.description}`
                                            : attachment.description && attachment.description !== 'N/A'
                                                ? `N/A: ${attachment.description}`
                                                : 'N/A'}
                                    </span>
                                </button>
                                {!readOnly && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setDeleteConfirmTarget({
                                                field,
                                                attachField,
                                                subField,
                                                attachment,
                                            })
                                        }
                                        className="w-5 h-5 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer transition-colors"
                                        title="Delete description/attachment"
                                        aria-label={`Remove ${ariaLabel} attachment`}
                                    >
                                        <X className="w-3 h-3 stroke-[2.4]" />
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                )}

                <span className="hidden print:inline text-[13px] font-medium text-black">
                    {value}
                </span>
            </div>
        );
    };

    return (
        <>
        <table
            className="w-full border-collapse border-0 table-fixed text-[13.5px] leading-tight select-text text-black"
            style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontFamily: "Arial, 'Segoe UI', Helvetica, sans-serif",
            }}
        >
            {/* 8 Columns aligned cleanly with the 50% center divider (Cols 1-4 = 50%, Cols 5-8 = 50%):
                Left half (50%): S. No. (5%) + Required test (14%) + Standard Name (16%) + Actual (15%)
                Right half (50%): Status (12%) + Machine Name (14%) + Remarks (18%) + Actions (6%)
            */}
            <colgroup>
                <col style={{ width: '5%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '6%' }} />
            </colgroup>

            <tbody>
                {/* TOP HEADER ROW: FURUKAWA MINDA ELECTRIC PVT. LTD. */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={8}
                        className="border-b border-black px-3 py-1 text-right align-middle font-bold text-[14px] sm:text-[15px] uppercase tracking-wide text-black bg-white"
                    >
                        FURUKAWA MINDA ELECTRIC PVT. LTD.
                    </td>
                </tr>

                {/* HEADER SECTION (Row 1: Main Title + 2-Row Date/Time, Row 2: 4 Option Boxes with ☐) */}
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
                                <col style={{ width: '7%' }} />
                                <col style={{ width: '18%' }} />
                                <col style={{ width: '7%' }} />
                                <col style={{ width: '18%' }} />
                                <col style={{ width: '7%' }} />
                                <col style={{ width: '18%' }} />
                                <col style={{ width: '7%' }} />
                            </colgroup>
                            <tbody>
                                {/* ROW 1: Main Title (Row 1) + Date/Time 2-Row Box on Top-Right */}
                                <tr>
                                    <td
                                        colSpan={6}
                                        rowSpan={2}
                                        className="border-b border-r border-black p-2 text-center align-middle font-bold text-[21px] sm:text-[23px] tracking-wide text-black bg-white"
                                        style={{ height: '56px' }}
                                    >
                                        Requisition slip for QA Lab
                                    </td>
                                    {/* Date */}
                                    <td
                                        colSpan={2}
                                        className="border-b border-black p-0 align-middle text-[13.5px]"
                                        style={{ height: '28px' }}
                                    >
                                        <div className="flex items-center h-full px-2">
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
                                <tr>
                                    {/* Time */}
                                    <td
                                        colSpan={2}
                                        className="border-b border-black p-0 align-middle text-[13.5px]"
                                        style={{ height: '28px' }}
                                    >
                                        <div className="flex items-center h-full px-2">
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

                                {/* ROW 2: Selection Checkboxes: New Development ☐ | CARV ☐ | Running Part ☐ | New applicator ☐ */}
                                <tr style={{ height: '34px' }}>
                                    {/* New Development Label */}
                                    <td
                                        onClick={() => handleCheckboxToggle('newDevelopment')}
                                        className="border-b border-r border-black px-2 py-0.5 text-left align-middle select-none text-[13.5px] sm:text-[12.5px] cursor-pointer hover:bg-slate-50 transition-colors"
                                    >
                                        <span className="font-normal text-black leading-[1.15] block">
                                            New<br />Development
                                        </span>
                                    </td>
                                    {/* New Development Checkbox Box (☐) */}
                                    <td
                                        onClick={() => handleCheckboxToggle('newDevelopment')}
                                        className="border-b border-r border-black p-0 text-center align-middle cursor-pointer hover:bg-slate-50 transition-colors"
                                        title="Toggle New Development"
                                    >
                                        <span className={`text-[18px] sm:text-[19px] leading-none select-none ${formData.newDevelopment ? 'text-blue-600 font-bold' : 'text-slate-800'}`}>
                                            {formData.newDevelopment ? '☑' : '☐'}
                                        </span>
                                    </td>

                                    {/* CARV Label */}
                                    <td
                                        onClick={() => handleCheckboxToggle('carv')}
                                        className="border-b border-r border-black px-2 py-0.5 text-center align-middle select-none text-[13.5px] sm:text-[12.5px] cursor-pointer hover:bg-slate-50 transition-colors"
                                    >
                                        <span className="font-normal text-black">CARV</span>
                                    </td>
                                    {/* CARV Checkbox Box (☐) */}
                                    <td
                                        onClick={() => handleCheckboxToggle('carv')}
                                        className="border-b border-r border-black p-0 text-center align-middle cursor-pointer hover:bg-slate-50 transition-colors"
                                        title="Toggle CARV"
                                    >
                                        <span className={`text-[18px] sm:text-[19px] leading-none select-none ${formData.carv ? 'text-blue-600 font-bold' : 'text-slate-800'}`}>
                                            {formData.carv ? '☑' : '☐'}
                                        </span>
                                    </td>

                                    {/* Running Part Label */}
                                    <td
                                        onClick={() => handleCheckboxToggle('runningPart')}
                                        className="border-b border-r border-black px-2 py-0.5 text-left align-middle select-none text-[13.5px] sm:text-[12.5px] cursor-pointer hover:bg-slate-50 transition-colors"
                                    >
                                        <span className="font-normal text-black">Running Part</span>
                                    </td>
                                    {/* Running Part Checkbox Box (☐) */}
                                    <td
                                        onClick={() => handleCheckboxToggle('runningPart')}
                                        className="border-b border-r border-black p-0 text-center align-middle cursor-pointer hover:bg-slate-50 transition-colors"
                                        title="Toggle Running Part"
                                    >
                                        <span className={`text-[18px] sm:text-[19px] leading-none select-none ${formData.runningPart ? 'text-blue-600 font-bold' : 'text-slate-800'}`}>
                                            {formData.runningPart ? '☑' : '☐'}
                                        </span>
                                    </td>

                                    {/* New applicator Label */}
                                    <td
                                        onClick={() => handleCheckboxToggle('newApplicator')}
                                        className="border-b border-r border-black px-2 py-0.5 text-left align-middle select-none text-[13.5px] sm:text-[12.5px] cursor-pointer hover:bg-slate-50 transition-colors"
                                    >
                                        <span className="font-normal text-black">New applicator</span>
                                    </td>
                                    {/* New applicator Checkbox Box (☐) */}
                                    <td
                                        onClick={() => handleCheckboxToggle('newApplicator')}
                                        className="border-b border-black p-0 text-center align-middle cursor-pointer hover:bg-slate-50 transition-colors"
                                        title="Toggle New applicator"
                                    >
                                        <span className={`text-[18px] sm:text-[19px] leading-none select-none ${formData.newApplicator ? 'text-blue-600 font-bold' : 'text-slate-800'}`}>
                                            {formData.newApplicator ? '☑' : '☐'}
                                        </span>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>

                {/* ROW 3: Project Name : | Submission Frequency : */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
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
                        colSpan={4}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                        style={{ width: '50%' }}
                    >
                        <div className="flex items-center h-full px-1.5" style={{ minWidth: 0 }}>
                            <span className="font-normal text-black whitespace-nowrap select-none flex-shrink-0">
                                Submission Frequency :
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.submissionFrequency || ''}
                                onChange={(e) => safeFormChange('submissionFrequency', e.target.value)}
                                className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 4: Part Name : | Part No. : */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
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
                        colSpan={4}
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

                {/* ROW 5: Product Type : | No of Cavity: */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]"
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
                    <td
                        colSpan={4}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                No of Cavity:
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.noOfCavity || ''}
                                onChange={(e) => safeFormChange('noOfCavity', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 6: Lot No: | Nos. of Sample : */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]">
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Lot No:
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
                        colSpan={4}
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

                {/* ROW 7: Lot Date: | Manufacturing Location: */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none pr-1">
                                Lot Date:
                            </span>
                            <DatePickerInput
                                value={formData.lotDate || ''}
                                onChange={(val) => safeFormChange('lotDate', val)}
                                disabled={readOnly}
                            />
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Manufacturing Location:
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.manufacturingLocation || ''}
                                onChange={(e) => safeFormChange('manufacturingLocation', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 8: Material Name: | Material Grade/Class: */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Material Name:
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.materialName || ''}
                                onChange={(e) => safeFormChange('materialName', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Material Grade/Class:
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.materialGradeClass || ''}
                                onChange={(e) => safeFormChange('materialGradeClass', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* ROW 9: FME Unique part: YES / NO | FAS Unique part: YES / NO */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                FME Unique part:
                            </span>
                            {renderYesNoDropdown('fmeUniquePart', 'FME Unique part')}
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                FAS Unique part:
                            </span>
                            {renderYesNoDropdown('fasUniquePart', 'FAS Unique part')}
                        </div>
                    </td>
                </tr>

                {/* ROW 10: Customer directed part: YES / NO | Supplier Inspection report: YES / NO */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                Customer directed part:
                            </span>
                            {renderYesNoDropdown('customerDirectedPart', 'Customer directed part')}
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black px-1.5 py-0.5 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between gap-1.5 h-full select-none flex-wrap">
                            <span className="font-normal text-black whitespace-nowrap">
                                Supplier Inspection report:
                            </span>
                            {renderYesNoAttachmentControls('supplierInspectionReport', 'supplierInspectionReportAttachment', 'Supplier Inspection report')}
                        </div>
                    </td>
                </tr>

                {/* ROW 11: MTC received: YES / NO | (blank cell) */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                MTC received:
                            </span>
                            {renderYesNoDropdown('mtcReceived', 'MTC received')}
                        </div>
                    </td>
                    <td colSpan={4} className="border-b border-black p-0"></td>
                </tr>

                {/* ROW 12: Part applicability matrix Received: YES / NO | Testing standard Received YES / NO */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                Part applicability matrix Received:
                            </span>
                            {renderYesNoDropdown('partApplicabilityMatrixReceived', 'Part applicability matrix Received')}
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                Testing standard Received
                            </span>
                            {renderYesNoDropdown('testingStandardReceived', 'Testing standard Received')}
                        </div>
                    </td>
                </tr>

                {/* ROW 13: Testing method YES / NO | Jig/Fixture requirement YES / NO */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black px-1.5 py-0.5 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between gap-1.5 h-full select-none flex-wrap">
                            <span className="font-normal text-black whitespace-nowrap">
                                Testing method
                            </span>
                            {renderYesNoAttachmentControls('testingMethod', 'testingMethodAttachment', 'Testing method')}
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                Jig/Fixture requirement
                            </span>
                            {renderYesNoDropdown('jigFixtureRequirement', 'Jig/Fixture requirement')}
                        </div>
                    </td>
                </tr>

                {/* ROW 14: PPAP Doc applicable: YES / NO | PPAP Doc Received: YES / NO */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={4}
                        className="border-b border-r border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                PPAP Doc applicable:
                            </span>
                            {renderYesNoDropdown('ppapDocApplicable', 'PPAP Doc applicable')}
                        </div>
                    </td>
                    <td
                        colSpan={4}
                        className="border-b border-black px-1.5 py-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center justify-between h-full select-none">
                            <span className="font-normal text-black whitespace-nowrap">
                                PPAP Doc Received:
                            </span>
                            {renderYesNoDropdown('ppapDocReceived', 'PPAP Doc Received')}
                        </div>
                    </td>
                </tr>

                {/* ROW 15: Requested Name : | Received By : */}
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
                                className="flex-1 min-w-0 h-[22px] bg-transparent border border-slate-300/80 rounded px-1 text-black font-normal text-[12.5px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-default print:hidden"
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
                                className="flex-1 min-w-0 h-[22px] bg-transparent border border-slate-300/80 rounded px-1 text-black font-normal text-[12.5px] focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-default print:hidden"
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

                {/* ROW 16: Purpose for testing:- (full width) */}
                <tr style={{ height: '28px' }}>
                    <td
                        colSpan={8}
                        className="border-b border-black p-0 align-middle text-[13.5px]"
                    >
                        <div className="flex items-center h-full px-1.5">
                            <span className="font-normal text-black whitespace-nowrap select-none">
                                Purpose for testing:-
                            </span>
                            <input
                                type="text"
                                readOnly={readOnly}
                                value={formData.purposeForTesting || ''}
                                onChange={(e) => safeFormChange('purposeForTesting', e.target.value)}
                                className="w-full h-full bg-transparent border-0 outline-none px-1.5 text-black font-normal text-[13.5px] focus:bg-blue-50/50"
                            />
                        </div>
                    </td>
                </tr>

                {/* TABLE HEADER ROW: S. No. | Required test | Standard Name/Drawing/MISP/ISP | Actual | Status | Machine Name | Remarks | Actions */}
                <tr style={{ height: '32px' }} className="font-medium text-[13px] text-center bg-slate-50/40">
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        S. No.
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Required test
                    </td>
                    <td className="border-b border-r border-black p-1 text-center align-middle font-normal select-none">
                        Standard Name/Drawing/MISP/ISP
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

                                {/* Required test */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-top cursor-text"
                                >
                                    <AutoResizeCell
                                        value={row.requiredTest || ''}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'requiredTest', e.target.value)}
                                        textAlign="left"
                                        ariaLabel={`Row ${idx + 1} required test`}
                                    />
                                </td>

                                {/* Standard Name/Drawing/MISP/ISP */}
                                <td
                                    onClick={handleCellClick}
                                    className="border-b border-r border-black p-0 align-top cursor-text"
                                >
                                    <AutoResizeCell
                                        value={row.standardName || ''}
                                        disabled={readOnly}
                                        onChange={(e) => !readOnly && onRowChange(idx, 'standardName', e.target.value)}
                                        textAlign="left"
                                        ariaLabel={`Row ${idx + 1} standard name`}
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
                                                className="w-6 h-6 rounded-md border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-500 hover:text-blue-600 flex items-center justify-center transition-colors cursor-pointer shadow-2xs group focus:outline-none"
                                                title="Insert row below"
                                                aria-label={`Insert row below row ${idx + 1}`}
                                            >
                                                <Plus className="w-3.5 h-3.5 stroke-[2] text-slate-500 group-hover:text-blue-600 transition-colors" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(idx)}
                                                className="w-6 h-6 rounded-md border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-400 text-slate-500 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer shadow-2xs group focus:outline-none"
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

                {/* FOOTER SECTION: 6 Distinct Columns (Deptt:, REQUEST BY:, CHECKED BY:, VERIFIED BY:, APPROVED BY:, ACCEPTATION:) */}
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
                                <col style={{ width: '10%' }} />
                                <col style={{ width: '14%' }} />
                                <col style={{ width: '15%' }} />
                                <col style={{ width: '16%' }} />
                                <col style={{ width: '24%' }} />
                                <col style={{ width: '21%' }} />
                            </colgroup>
                            <tbody>
                                {/* 1. HEADER LABEL ROW */}
                                <tr style={{ height: '28px' }} className="text-[12px] sm:text-[12.5px] font-medium">
                                    <td className="border-t border-b border-r border-black px-1.5 py-1 text-center align-middle font-normal select-none">
                                        Deptt:
                                    </td>
                                    <td className="border-t border-b border-r border-black px-1.5 py-1 text-center align-middle font-normal tracking-wide select-none">
                                        REQUEST BY:
                                    </td>
                                    <td className="border-t border-b border-r border-black px-1.5 py-1 text-center align-middle font-normal tracking-wide select-none">
                                        CHECKED BY:
                                    </td>
                                    <td className="border-t border-b border-r border-black px-1.5 py-1 text-center align-middle font-normal tracking-wide select-none">
                                        VERIFIED BY:
                                    </td>
                                    <td className="border-t border-b border-r border-black px-1.5 py-1 text-center align-middle font-normal tracking-wide select-none">
                                        APPROVED BY:
                                    </td>
                                    <td className="border-t border-b border-black px-1.5 py-1 text-center align-middle font-normal tracking-wide select-none">
                                        ACCEPTATION:
                                    </td>
                                </tr>

                                {/* 2. SIGNATURE, APPROVAL & ACCEPTANCE BOXES */}
                                <tr style={{ height: '65px' }}>
                                    {/* Deptt */}
                                    <td
                                        onClick={handleCellClick}
                                        className="border-b border-r border-black p-0 align-bottom cursor-text"
                                    >
                                        <SignatureCell
                                            value={formData.deptt || ''}
                                            disabled={readOnly}
                                            onChange={(e) => safeFormChange('deptt', e.target.value)}
                                            minHeight={65}
                                            ariaLabel="Department"
                                        />
                                    </td>

                                    {/* REQUEST BY */}
                                    <td
                                        onClick={handleCellClick}
                                        className="border-b border-r border-black p-0 align-bottom cursor-text"
                                    >
                                        <SignatureCell
                                            value={formData.requestBy || ''}
                                            disabled={readOnly}
                                            onChange={(e) => safeFormChange('requestBy', e.target.value)}
                                            minHeight={65}
                                            ariaLabel="Requested by"
                                        />
                                    </td>

                                    {/* CHECKED BY */}
                                    <td
                                        onClick={handleCellClick}
                                        className="border-b border-r border-black p-0 align-bottom cursor-text"
                                    >
                                        <SignatureCell
                                            value={formData.checkedBy || ''}
                                            disabled={readOnly}
                                            onChange={(e) => safeFormChange('checkedBy', e.target.value)}
                                            minHeight={65}
                                            ariaLabel="Checked by"
                                        />
                                    </td>

                                    {/* VERIFIED BY */}
                                    <td
                                        onClick={handleCellClick}
                                        className="border-b border-r border-black p-0 align-bottom cursor-text"
                                    >
                                        <SignatureCell
                                            value={formData.verifiedBy && formData.verifiedBy !== 'Pankaj Kamra' ? formData.verifiedBy : ''}
                                            disabled={readOnly}
                                            onChange={(e) => safeFormChange('verifiedBy', e.target.value)}
                                            minHeight={65}
                                            ariaLabel="Verified by"
                                        />
                                    </td>

                                    {/* APPROVED BY */}
                                    <td className="border-b border-r border-black p-0 align-middle">
                                        <ApprovedByCell
                                            formData={formData}
                                            approverName={approverName}
                                            onFormChange={onFormChange}
                                            minHeight={65}
                                            canApprove={canApprove}
                                            readOnly={readOnly}
                                        />
                                    </td>

                                    {/* ACCEPTATION (underneath ACCEPTATION column) */}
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

                                {/* 3. DOCUMENT CONTROL ROW (BOTTOM ROW) */}
                                <tr style={{ height: '24px' }} className="text-[11px] sm:text-[12px] bg-white">
                                    {/* Column 1 (under Deptt): FRM/QA/087 */}
                                    <td className="border-r border-black px-1.5 py-0.5 align-middle text-left font-normal select-none whitespace-nowrap">
                                        FRM/QA/087
                                    </td>
                                    {/* Column 2 (under REQUEST BY): blank */}
                                    <td className="border-r border-black p-0"></td>
                                    {/* Column 3 (under CHECKED BY): REV.NO.:00 */}
                                    <td className="border-r border-black px-1.5 py-0.5 align-middle text-left font-normal select-none whitespace-nowrap">
                                        REV.NO.:00
                                    </td>
                                    {/* Column 4 (under VERIFIED BY): blank */}
                                    <td className="border-r border-black p-0"></td>
                                    {/* Column 5 & 6 (under APPROVED BY / ACCEPTATION): Rev. Date 19.1.11 */}
                                    <td className="border-r border-black p-0"></td>
                                    <td className="px-1.5 py-0.5 align-middle text-left font-normal select-none whitespace-nowrap">
                                        Rev. Date 19.1.11
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </td>
                </tr>
            </tbody>
        </table>

        {/* Other Details Description Box Modal */}
        {descriptionModalField && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 no-print"
                onClick={() => setDescriptionModalField(null)}
            >
                <div
                    className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden text-left"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900">
                            {descriptionModalField === 'testingMethod'
                                ? 'Testing Method — Other Details'
                                : 'Supplier Inspection Report — Other Details'}
                        </h3>
                        <button
                            type="button"
                            onClick={() => setDescriptionModalField(null)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const { attachField, subField } = getAttachmentMetaKeys(descriptionModalField);
                            const trimmedDesc = descriptionDraft.trim();
                            safeFormChange({
                                [subField]: 'OTHER',
                                [attachField]: {
                                    name: 'Other',
                                    description: trimmedDesc || 'Other',
                                    fileUrl: '',
                                    format: 'OTHER',
                                },
                            });
                            showToast?.('Other details saved.');
                            setDescriptionModalField(null);
                        }}
                        className="p-5 space-y-4"
                    >
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                Description *
                            </label>
                            <textarea
                                rows={4}
                                required
                                autoFocus
                                value={descriptionDraft}
                                onChange={(e) => setDescriptionDraft(e.target.value)}
                                placeholder="Enter description..."
                                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setDescriptionModalField(null)}
                                className="px-4 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs sm:text-sm font-medium cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                            >
                                Save
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        )}

        {/* Attachment Upload / Existing Picker Modal (opened when Attach File is clicked) */}
        <QALabUploadModal
            isOpen={Boolean(attachmentModalField)}
            onClose={() => setAttachmentModalField(null)}
            sectionTitle={activeAttachmentSectionTitle}
            existingFiles={activeExistingFiles}
            enableDescription={false}
            onSelectExisting={(selectedMeta) => {
                safeFormChange({
                    [activeAttachmentSubFieldName]: 'ATTACH',
                    [activeAttachmentFieldName]: selectedMeta,
                });
                showToast?.(`Attached "${selectedMeta.name || selectedMeta.fileName}"`);
            }}
            onUploaded={(uploadedMeta) => {
                safeFormChange({
                    [activeAttachmentSubFieldName]: 'ATTACH',
                    [activeAttachmentFieldName]: uploadedMeta,
                });
            }}
            showToast={showToast}
        />

        {/* Permanent Delete Attachment Confirmation Modal (Yes / No) */}
        {deleteConfirmTarget && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 no-print"
                onClick={() => !deletingAttachment && setDeleteConfirmTarget(null)}
            >
                <div
                    className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm overflow-hidden text-left"
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="px-5 py-4 bg-rose-50/70 border-b border-rose-100 flex items-start gap-3">
                        <div className="p-2 rounded-xl bg-rose-100 text-rose-600 flex-shrink-0">
                            <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">
                                Permanently Delete Attachment?
                            </h3>
                            <p className="text-xs text-slate-600 mt-1 break-words">
                                Do you want to permanently delete{' '}
                                <span className="font-semibold text-slate-800">
                                    {deleteConfirmTarget.attachment?.name ||
                                        deleteConfirmTarget.attachment?.fileName ||
                                        'this attachment'}
                                </span>
                                ?
                            </p>
                        </div>
                    </div>
                    <div className="px-5 py-3.5 flex items-center justify-end gap-2 bg-white">
                        <button
                            type="button"
                            disabled={deletingAttachment}
                            onClick={() => setDeleteConfirmTarget(null)}
                            className="px-4 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                            No
                        </button>
                        <button
                            type="button"
                            disabled={deletingAttachment}
                            onClick={handleConfirmPermanentDelete}
                            className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                            {deletingAttachment ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>Yes</span>
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* Full Display Attachment Preview Modal */}
        <QALabFilePreviewModal
            item={previewAttachment}
            onClose={() => setPreviewAttachment(null)}
        />
        </>
    );
}
