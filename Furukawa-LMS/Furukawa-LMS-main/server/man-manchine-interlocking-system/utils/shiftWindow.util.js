export const SHIFT_DEFINITIONS = [
    { id: "A", label: "Shift A (06:00 - 14:30)", startTime: "06:00", finishTime: "14:30", defaultWorkingHours: 7.67 },
    { id: "B", label: "Shift B (14:30 - 23:00)", startTime: "14:30", finishTime: "23:00", defaultWorkingHours: 7.67 },
    { id: "C", label: "Shift C (23:00 - 06:00)", startTime: "23:00", finishTime: "06:00", defaultWorkingHours: 6.5 },
];

/**
 * Return hourly column key ('h1'..'h8') within the given shift for a local timestamp.
 */
export function getShiftHourSlot(shiftId, now = new Date()) {
    const mins = now.getHours() * 60 + now.getMinutes();
    let elapsedMin = 0;
    if (shiftId === "A") {
        elapsedMin = Math.max(0, mins - 360); // 06:00
    } else if (shiftId === "B") {
        elapsedMin = Math.max(0, mins - 870); // 14:30
    } else {
        // Shift C starts at 23:00 (1380) and wraps past midnight
        elapsedMin = mins >= 1380 ? mins - 1380 : mins + (1440 - 1380);
    }
    const slotIndex = Math.min(8, Math.max(1, Math.floor(elapsedMin / 60) + 1));
    return `h${slotIndex}`;
}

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
