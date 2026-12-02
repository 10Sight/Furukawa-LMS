export const SHIFT_DEFINITIONS = [
    { id: "A", label: "Shift A (06:00 - 14:30)", defaultWorkingHours: 7.67 },
    { id: "B", label: "Shift B (14:30 - 23:00)", defaultWorkingHours: 7.67 },
    { id: "C", label: "Shift C (23:00 - 06:00)", defaultWorkingHours: 6.5 },
];

export function formatYmd(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

/**
 * Production day runs 06:00 AM -> 06:00 AM next day:
 *   Shift A: 06:00 - 14:30
 *   Shift B: 14:30 - 23:00
 *   Shift C: 23:00 - 06:00 (00:00-05:59 belongs to previous calendar date's Shift C)
 */
export function getProductionDayAndShift(now = new Date()) {
    const totalMinutes = now.getHours() * 60 + now.getMinutes();

    if (totalMinutes >= 360 && totalMinutes < 870) {
        return { prodDate: formatYmd(now), shiftId: "A" };
    }
    if (totalMinutes >= 870 && totalMinutes < 1380) {
        return { prodDate: formatYmd(now), shiftId: "B" };
    }
    if (totalMinutes >= 1380) {
        return { prodDate: formatYmd(now), shiftId: "C" };
    }

    const prevDay = new Date(now);
    prevDay.setDate(prevDay.getDate() - 1);
    return { prodDate: formatYmd(prevDay), shiftId: "C" };
}

/**
 * Normalize machine identifiers like "C&C 14", "C&C-14", or "14" -> "C&C-14".
 */
export function normalizeMachineId(rawId) {
    const str = String(rawId || "").trim();
    const match = str.match(/(\d+)\s*$/);
    if (match) {
        return `C&C-${Number.parseInt(match[1], 10)}`;
    }
    return str;
}
