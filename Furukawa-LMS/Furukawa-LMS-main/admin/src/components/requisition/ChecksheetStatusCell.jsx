/**
 * Shared Status dropdown cell for General Test and Event Test checksheet rows
 * (`Not Started`, `In-Progress`, `Done` — all options controlled manually).
 */
export default function ChecksheetStatusCell({
    row = {},
    rowIndex = 0,
    readOnly = false,
    onRowChange,
}) {
    const rawStatus = String(row?.status || '').trim();
    const effectiveStatus = ['Not Started', 'In-Progress', 'Done'].includes(rawStatus)
        ? rawStatus
        : 'Not Started';
    const statusStyle =
        effectiveStatus === 'Done'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
            : effectiveStatus === 'In-Progress'
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-slate-50 text-slate-700 border-slate-300';

    const handleChange = (e) => {
        if (readOnly || !onRowChange) return;
        onRowChange(rowIndex, 'status', e.target.value);
    };

    return (
        <>
            <select
                disabled={readOnly}
                value={effectiveStatus}
                onChange={handleChange}
                aria-label={`Row ${rowIndex + 1} status`}
                className={`w-full h-[26px] rounded border px-1 text-[11.5px] font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed print:hidden ${statusStyle}`}
            >
                <option value="Not Started">Not Started</option>
                <option value="In-Progress">In-Progress</option>
                <option value="Done">Done</option>
            </select>
            <span className="hidden print:inline text-[12px] font-medium text-black">
                {effectiveStatus}
            </span>
        </>
    );
}
