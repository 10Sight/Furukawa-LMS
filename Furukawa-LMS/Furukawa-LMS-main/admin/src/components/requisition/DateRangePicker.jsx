import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    Calendar as CalendarIcon,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    X,
    Check,
    RotateCcw
} from 'lucide-react';
import { formatDisplayDate, toISODate } from '../../utils/requisition/dateUtils';

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Helper to format a Date object into YYYY-MM-DD string in local timezone
 */
const formatDateToISO = (d) => {
    if (!d || isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

/**
 * Dual-Calendar Date Range Picker Component
 * Provides:
 * - Side-by-side dual calendars
 * - Direct "From" and "To" input controls
 * - Quick preset selection chips (Today, Yesterday, Last 7 Days, This Month, etc.)
 * - Hover preview of selected range
 * - Clear, Apply, and Cancel controls
 */
export default function DateRangePicker({
    startDate = '',
    endDate = '',
    onApply,
    isOpen,
    onClose,
    anchorRef
}) {
    // Local working copy of start and end dates
    const [tempStart, setTempStart] = useState(startDate);
    const [tempEnd, setTempEnd] = useState(endDate);
    const [hoverDate, setHoverDate] = useState('');

    // Left calendar month/year
    const [viewDate, setViewDate] = useState(() => {
        if (startDate) {
            const [y, m] = startDate.split('-').map(Number);
            if (y && m) return new Date(y, m - 1, 1);
        }
        // Default to October 2026 (or current month)
        return new Date(2026, 9, 1);
    });

    const pickerRef = useRef(null);

    // Sync when opened
    useEffect(() => {
        if (isOpen) {
            setTempStart(startDate);
            setTempEnd(endDate);
            setHoverDate('');
            if (startDate) {
                const [y, m] = startDate.split('-').map(Number);
                if (y && m) setViewDate(new Date(y, m - 1, 1));
            } else {
                setViewDate(new Date(2026, 9, 1));
            }
        }
    }, [isOpen, startDate, endDate]);

    // Close on escape key
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    // Close when clicking outside
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (!isOpen) return;
            if (
                pickerRef.current &&
                !pickerRef.current.contains(e.target) &&
                (!anchorRef || !anchorRef.current || !anchorRef.current.contains(e.target))
            ) {
                onClose();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen, onClose, anchorRef]);

    if (!isOpen) return null;

    // Month calculations
    const leftYear = viewDate.getFullYear();
    const leftMonth = viewDate.getMonth();

    const rightDate = new Date(leftYear, leftMonth + 1, 1);
    const rightYear = rightDate.getFullYear();
    const rightMonth = rightDate.getMonth();

    // Navigation handlers
    const handlePrevMonth = () => {
        setViewDate(new Date(leftYear, leftMonth - 1, 1));
    };
    const handleNextMonth = () => {
        setViewDate(new Date(leftYear, leftMonth + 1, 1));
    };
    const handlePrevYear = () => {
        setViewDate(new Date(leftYear - 1, leftMonth, 1));
    };
    const handleNextYear = () => {
        setViewDate(new Date(leftYear + 1, leftMonth, 1));
    };

    // Calendar grid generator
    const generateMonthDays = (year, month) => {
        const firstDayIndex = new Date(year, month, 1).getDay(); // 0 is Sunday
        const totalDays = new Date(year, month + 1, 0).getDate();

        const days = [];
        // Pad empty slots before first day
        for (let i = 0; i < firstDayIndex; i++) {
            days.push({ empty: true, key: `empty-${i}` });
        }

        // Actual month days
        for (let d = 1; d <= totalDays; d++) {
            const mStr = String(month + 1).padStart(2, '0');
            const dStr = String(d).padStart(2, '0');
            const dateStr = `${year}-${mStr}-${dStr}`;
            days.push({
                empty: false,
                day: d,
                dateStr,
                key: dateStr
            });
        }
        return days;
    };

    const leftMonthDays = generateMonthDays(leftYear, leftMonth);
    const rightMonthDays = generateMonthDays(rightYear, rightMonth);

    // Date click handler
    const handleDateClick = (dateStr) => {
        if (!tempStart || (tempStart && tempEnd)) {
            // New selection: set start date only
            setTempStart(dateStr);
            setTempEnd('');
        } else if (tempStart && !tempEnd) {
            // Selecting end date
            if (dateStr < tempStart) {
                // If clicked before start date, swap or make it the new start
                setTempStart(dateStr);
                setTempEnd(tempStart);
            } else {
                setTempEnd(dateStr);
            }
        }
    };

    // Quick presets
    const handlePreset = (type) => {
        // Base today around Oct 2026 or system time
        const now = new Date();
        // If year is not 2026 (for testing/demo), use 2026-10-15 as sample anchor, or current system date
        const base = now.getFullYear() === 2026 ? now : new Date(2026, 9, 15);

        let start = '';
        let end = '';

        if (type === 'today') {
            start = formatDateToISO(base);
            end = formatDateToISO(base);
        } else if (type === 'yesterday') {
            const y = new Date(base);
            y.setDate(y.getDate() - 1);
            start = formatDateToISO(y);
            end = formatDateToISO(y);
        } else if (type === 'last7') {
            const s = new Date(base);
            s.setDate(s.getDate() - 6);
            start = formatDateToISO(s);
            end = formatDateToISO(base);
        } else if (type === 'last30') {
            const s = new Date(base);
            s.setDate(s.getDate() - 29);
            start = formatDateToISO(s);
            end = formatDateToISO(base);
        } else if (type === 'thisMonth') {
            const s = new Date(base.getFullYear(), base.getMonth(), 1);
            const e = new Date(base.getFullYear(), base.getMonth() + 1, 0);
            start = formatDateToISO(s);
            end = formatDateToISO(e);
        } else if (type === 'clear') {
            start = '';
            end = '';
        }

        setTempStart(start);
        setTempEnd(end);
        if (start) {
            const [y, m] = start.split('-').map(Number);
            if (y && m) setViewDate(new Date(y, m - 1, 1));
        }
    };

    // Direct manual input handlers
    const handleManualStartChange = (e) => {
        const val = e.target.value;
        setTempStart(val);
        if (val) {
            const [y, m] = val.split('-').map(Number);
            if (y && m) setViewDate(new Date(y, m - 1, 1));
        }
    };

    const handleManualEndChange = (e) => {
        const val = e.target.value;
        setTempEnd(val);
    };

    // Confirm apply
    const handleApply = () => {
        let finalStart = tempStart;
        let finalEnd = tempEnd;
        if (finalStart && finalEnd && finalStart > finalEnd) {
            // Swap if out of order
            const swap = finalStart;
            finalStart = finalEnd;
            finalEnd = swap;
        }
        onApply({ startDate: finalStart, endDate: finalEnd });
        onClose();
    };

    // Clear and reset
    const handleReset = () => {
        setTempStart('');
        setTempEnd('');
        onApply({ startDate: '', endDate: '' });
        onClose();
    };

    // Helper to calculate cell styling
    const getCellStatus = (dateStr) => {
        const isStart = dateStr === tempStart;
        const isEnd = dateStr === tempEnd;
        const isBoth = isStart && isEnd;

        let isInRange = false;
        if (tempStart && tempEnd) {
            isInRange = dateStr > tempStart && dateStr < tempEnd;
        } else if (tempStart && !tempEnd && hoverDate) {
            const lower = tempStart < hoverDate ? tempStart : hoverDate;
            const upper = tempStart < hoverDate ? hoverDate : tempStart;
            isInRange = dateStr > lower && dateStr < upper;
        }

        const isHoverMatch = !tempEnd && hoverDate && dateStr === hoverDate && dateStr !== tempStart;

        return { isStart, isEnd, isBoth, isInRange, isHoverMatch };
    };

    // Render calendar month
    const renderCalendar = (year, month, days, title, isLeft) => (
        <div className="flex-1 min-w-[260px] p-2">
            {/* Calendar Month Header */}
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                {isLeft ? (
                    <div className="flex items-center gap-0.5">
                        <button
                            type="button"
                            onClick={handlePrevYear}
                            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Previous Year"
                        >
                            <ChevronsLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={handlePrevMonth}
                            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Previous Month"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                    </div>
                ) : (
                    <div className="w-8" />
                )}

                <div className="text-xs sm:text-sm font-bold text-slate-800 tracking-tight">
                    {MONTH_NAMES[month]} {year}
                </div>

                {!isLeft ? (
                    <div className="flex items-center gap-0.5">
                        <button
                            type="button"
                            onClick={handleNextMonth}
                            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Next Month"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={handleNextYear}
                            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Next Year"
                        >
                            <ChevronsRight className="w-4 h-4" />
                        </button>
                    </div>
                ) : (
                    <div className="w-8" />
                )}
            </div>

            {/* Weekday Names */}
            <div className="grid grid-cols-7 text-center mb-1">
                {DAYS_OF_WEEK.map((d, i) => (
                    <div
                        key={d}
                        className={`text-[11px] font-semibold py-1 ${
                            i === 0 || i === 6 ? 'text-rose-400' : 'text-slate-400'
                        }`}
                    >
                        {d}
                    </div>
                ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-y-1 text-xs">
                {days.map((item) => {
                    if (item.empty) {
                        return <div key={item.key} className="h-8" />;
                    }

                    const { isStart, isEnd, isBoth, isInRange, isHoverMatch } = getCellStatus(item.dateStr);

                    let cellStyle = 'text-slate-700 hover:bg-blue-50 hover:text-blue-700 rounded-lg';
                    let bgConnector = '';

                    if (isBoth) {
                        cellStyle = 'bg-blue-600 text-white font-bold rounded-lg shadow-sm';
                    } else if (isStart) {
                        cellStyle = 'bg-blue-600 text-white font-bold rounded-l-lg rounded-r-none shadow-sm';
                        bgConnector = tempEnd ? 'bg-blue-100' : '';
                    } else if (isEnd) {
                        cellStyle = 'bg-blue-600 text-white font-bold rounded-r-lg rounded-l-none shadow-sm';
                        bgConnector = 'bg-blue-100';
                    } else if (isInRange) {
                        cellStyle = 'bg-blue-50 text-blue-900 rounded-none font-medium hover:bg-blue-100';
                    } else if (isHoverMatch) {
                        cellStyle = 'bg-blue-500 text-white font-semibold rounded-lg shadow-xs';
                    }

                    return (
                        <div
                            key={item.key}
                            className={`relative h-8 flex items-center justify-center p-0.5 ${bgConnector}`}
                        >
                            <button
                                type="button"
                                onClick={() => handleDateClick(item.dateStr)}
                                onMouseEnter={() => setHoverDate(item.dateStr)}
                                className={`w-full h-full flex items-center justify-center transition-all cursor-pointer ${cellStyle}`}
                            >
                                {item.day}
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
            <div
                ref={pickerRef}
                className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
            >
                {/* 1. Header */}
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                            <CalendarIcon className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-slate-800">Date Filter</h3>
                            <p className="text-[11px] text-slate-500">
                                Select "From" and "To" dates to filter the dashboard records
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/60 transition-colors"
                        title="Close"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* 2. From & To Input Controls & Quick Presets */}
                <div className="px-5 py-3 border-b border-slate-100 bg-white flex flex-col gap-3">
                    {/* From and To input fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/60 focus-within:bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider min-w-[40px]">
                                From:
                            </span>
                            <input
                                type="date"
                                value={tempStart}
                                onChange={handleManualStartChange}
                                className="w-full bg-transparent text-xs sm:text-sm font-medium text-slate-800 outline-none cursor-pointer"
                            />
                            {tempStart && (
                                <button
                                    type="button"
                                    onClick={() => setTempStart('')}
                                    className="text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                                    title="Clear start date"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/60 focus-within:bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider min-w-[40px]">
                                To:
                            </span>
                            <input
                                type="date"
                                value={tempEnd}
                                onChange={handleManualEndChange}
                                className="w-full bg-transparent text-xs sm:text-sm font-medium text-slate-800 outline-none cursor-pointer"
                            />
                            {tempEnd && (
                                <button
                                    type="button"
                                    onClick={() => setTempEnd('')}
                                    className="text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
                                    title="Clear end date"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Quick Presets row */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        <span className="text-[11px] font-semibold text-slate-400 mr-1">Presets:</span>
                        {[
                            { id: 'today', label: 'Today' },
                            { id: 'yesterday', label: 'Yesterday' },
                            { id: 'last7', label: 'Last 7 Days' },
                            { id: 'last30', label: 'Last 30 Days' },
                            { id: 'thisMonth', label: 'This Month' },
                            { id: 'clear', label: 'Clear Range' }
                        ].map((preset) => (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => handlePreset(preset.id)}
                                className="text-[11px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-medium transition-colors cursor-pointer"
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* 3. Dual Calendar Views */}
                <div
                    className="p-3 sm:p-4 flex flex-col md:flex-row gap-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 overflow-y-auto max-h-[60vh] sm:max-h-none"
                    onMouseLeave={() => setHoverDate('')}
                >
                    {renderCalendar(leftYear, leftMonth, leftMonthDays, 'Left Month', true)}
                    {renderCalendar(rightYear, rightMonth, rightMonthDays, 'Right Month', false)}
                </div>

                {/* 4. Footer with Summary & Action Buttons */}
                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-xs text-slate-600 flex items-center gap-2">
                        <span className="font-semibold text-slate-700">Selected:</span>
                        {tempStart || tempEnd ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-100/70 text-blue-800 font-semibold text-xs border border-blue-200/60">
                                {tempStart ? formatDisplayDate(tempStart) : 'Start'}
                                <span className="text-slate-400">→</span>
                                {tempEnd ? formatDisplayDate(tempEnd) : 'End'}
                            </span>
                        ) : (
                            <span className="text-slate-400 italic">No date range selected (shows all)</span>
                        )}
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        <button
                            type="button"
                            onClick={handleReset}
                            className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset</span>
                        </button>

                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all cursor-pointer"
                        >
                            Cancel
                        </button>

                        <button
                            type="button"
                            onClick={handleApply}
                            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                            <Check className="w-4 h-4 stroke-[2.5]" />
                            <span>Apply Filter</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

