import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import AutoResizeCell from './AutoResizeCell';
import MachineSlotSummary from './MachineSlotSummary';
import MachineSlotDialog from './machine-lab/MachineSlotDialog';
import { buildMachineOptions, saveOrAlert, searchMachineOptions } from './machine-lab/machineLabUtils';
import { LIVE } from './machine-lab/useMachineBookings';
import { useMachineLab } from './machine-lab/useMachineLab';
import useSlotUser from './machine-lab/useSlotUser';
import {
    useAddRowMachineMutation,
    useCancelMachineBookingsMutation,
    useGetRequisitionBookingsQuery,
} from '../../services/api/MachineLabApi';

const MAX_RESULTS = 20;
const LIST_WIDTH = 320;
const LIST_MAX_HEIGHT = 280;
const GAP = 4;

/** Places the list under the cell, or above it when there is more room there. */
function placeList(anchor) {
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, LIST_WIDTH), window.innerWidth - 2 * GAP);
    const left = Math.max(GAP, Math.min(rect.left, window.innerWidth - width - GAP));
    const below = window.innerHeight - rect.bottom - 2 * GAP;
    const above = rect.top - 2 * GAP;
    if (below < LIST_MAX_HEIGHT && above > below) {
        return { left, width, bottom: window.innerHeight - rect.top + GAP, maxHeight: Math.min(LIST_MAX_HEIGHT, above) };
    }
    return { left, width, top: rect.bottom + GAP, maxHeight: Math.min(LIST_MAX_HEIGHT, below) };
}

/**
 * Machine Name cell of a checksheet: searches the Machine Lab machines of the form's unit.
 * Several machines can be chosen; they are saved as text, one per line.
 * Choosing a machine opens its time slots, which are booked for `requisition` ({ id, name, type }).
 * A booked machine is saved in row `rowNumber` of the sheet at once; other changes are saved with Submit.
 * A name that is not in Machine Lab can still be typed.
 */
export default function MachineSearchCell({ value, unit, requisition, rowNumber, disabled, ariaLabel, onChange }) {
    const anchorRef = useRef(null);
    const listRef = useRef(null);
    const listId = useId();
    const [open, setOpen] = useState(false);
    const [editedLine, setEditedLine] = useState(null); // line being typed in, which is the search text
    const [onNewLine, setOnNewLine] = useState(false); // empty last line for the next machine, never saved
    const [activeIndex, setActiveIndex] = useState(-1);
    const [position, setPosition] = useState(null);
    const [slotTarget, setSlotTarget] = useState(null); // { machine, initialDate } while its time slots are open
    const { folders, machines, isLoading } = useMachineLab();
    const { data: bookings } = useGetRequisitionBookingsQuery(
        { requisitionId: String(requisition.id), requisitionType: requisition.type },
        LIVE
    );
    const [cancelBookings] = useCancelMachineBookingsMutation();
    const [addRowMachine] = useAddRowMachineMutation();
    const { canCancel, isOwn } = useSlotUser();

    const text = onNewLine ? `${value}\n` : value;
    const lines = text.split('\n');
    const query = editedLine === null ? '' : (lines[editedLine] || '').trim();
    const chosen = new Set(lines.map((line) => line.trim()).filter(Boolean));
    const options = useMemo(() => buildMachineOptions({ folders, machines }, unit), [folders, machines, unit]);
    const { matches, total } = useMemo(
        () => searchMachineOptions(options, query, MAX_RESULTS),
        [options, query]
    );
    const getBookings = (machineId) => (bookings || []).filter((entry) => String(entry.machineId) === machineId);

    // Machines of the cell that are in Machine Lab, with their bookings for this requisition
    const savedNames = new Set(value.split('\n').map((line) => line.trim()));
    const machinesInCell = options
        .filter((option) => savedNames.has(option.label))
        .map((option) => ({ option, entries: getBookings(option.id) }));

    const openSlots = (machine, entries = []) => {
        closeList();
        setSlotTarget({ machine, initialDate: entries.find((entry) => entry.status === 'Scheduled')?.date });
    };

    /** A machine taken out of the sheet may still hold slots; the user decides whether to free them. */
    const offerToFreeSlots = (option) => {
        const entries = getBookings(option.id).filter(canCancel);
        const slotCount = entries.reduce((sum, { hours }) => sum + hours.length, 0);
        if (slotCount === 0) return;
        const question = `${option.label} is still booked for this requisition (${slotCount === 1 ? '1 slot' : `${slotCount} slots`}). Cancel the booking too?`;
        if (!window.confirm(question)) return;
        saveOrAlert(
            cancelBookings({
                machineId: option.id,
                requisitionId: String(requisition.id),
                requisitionType: requisition.type,
                onlyMine: entries.every(isOwn),
            })
        );
    };

    /** Closes the dialog and keeps the machine in the sheet, so that it is not lost without Submit. */
    const handleBooked = async (machine, complete) => {
        if (complete) setSlotTarget(null);
        try {
            await addRowMachine({
                requisitionId: requisition.id,
                requisitionType: requisition.type,
                sNo: rowNumber,
                machineName: machine.label,
            }).unwrap();
        } catch (err) {
            window.alert(`The time slot is booked, but ${machine.label} is not saved in the sheet yet (${err?.message}). Please submit the sheet.`);
        }
    };

    const openList = () => {
        if (open || disabled) return;
        setOpen(true);
        setEditedLine(null);
        setActiveIndex(-1);
        setOnNewLine(Boolean(value)); // typing adds a machine instead of changing the chosen ones
    };
    const handleMouseDown = (e) => {
        if (open || disabled || e.button !== 0) return;
        // The browser would put the caret inside a chosen name; it belongs on the new line
        e.preventDefault();
        e.currentTarget.focus({ preventScroll: true });
        openList();
    };
    const closeList = () => {
        setOpen(false);
        setOnNewLine(false);
    };

    /** Adds the machine in place of the typed search text, or takes it out when already chosen. */
    const toggle = (option) => {
        const names = lines.map((line) => line.trim());
        const wasChosen = names.includes(option.label);
        if (editedLine !== null && query) names[editedLine] = wasChosen ? '' : option.label;
        else if (!wasChosen) names.push(option.label);
        const next = names.filter((name) => name && !(wasChosen && name === option.label));
        onChange(next.join('\n'));
        setOnNewLine(next.length > 0);
        setEditedLine(null);
        if (query) setActiveIndex(-1);
        if (wasChosen) offerToFreeSlots(option);
        else openSlots(option);
    };

    const updatePosition = useCallback(() => {
        if (anchorRef.current) setPosition(placeList(anchorRef.current));
    }, []);

    useLayoutEffect(() => {
        if (!open) return;
        const field = anchorRef.current.querySelector('textarea');
        field.setSelectionRange(field.value.length, field.value.length);
    }, [open]);

    // Typing can make the cell taller, so the position also depends on the value
    useLayoutEffect(() => {
        if (!open) return undefined;
        updatePosition();
        window.addEventListener('scroll', updatePosition, true);
        window.addEventListener('resize', updatePosition);
        return () => {
            window.removeEventListener('scroll', updatePosition, true);
            window.removeEventListener('resize', updatePosition);
        };
    }, [open, text, updatePosition]);

    useLayoutEffect(() => {
        listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
    }, [activeIndex]);

    const handleChange = (e) => {
        const { value: raw, selectionStart } = e.target;
        const lineIndex = raw.slice(0, selectionStart).split('\n').length - 1;
        const saved = raw.replace(/\n$/, '');
        openList();
        setEditedLine(lineIndex);
        setActiveIndex(raw.split('\n')[lineIndex].trim() ? 0 : -1);
        setOnNewLine(raw !== saved);
        if (saved !== value) onChange(saved);
    };

    const handleKeyDown = (e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!open) {
                if (e.key === 'ArrowDown' && !value) openList();
                return;
            }
            if (matches.length === 0) return;
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setActiveIndex((prev) => (prev < 0 && step < 0 ? matches.length - 1 : (prev + step + matches.length) % matches.length));
        } else if (e.key === 'Enter' && !e.shiftKey && open && (matches[activeIndex] || !query)) {
            e.preventDefault();
            if (matches[activeIndex]) toggle(matches[activeIndex]);
            else closeList();
        } else if (e.key === 'Escape' && open) {
            e.stopPropagation();
            closeList();
        }
    };

    return (
        <div ref={anchorRef}>
            <AutoResizeCell
                value={text}
                disabled={disabled}
                placeholder="Search machine..."
                onChange={handleChange}
                textAlign="center"
                ariaLabel={ariaLabel}
                inputProps={{
                    role: 'combobox',
                    'aria-autocomplete': 'list',
                    'aria-expanded': open,
                    'aria-controls': open ? listId : undefined,
                    'aria-activedescendant': open && matches[activeIndex] ? `${listId}-${activeIndex}` : undefined,
                    onFocus: openList,
                    onMouseDown: handleMouseDown,
                    onBlur: closeList,
                    onKeyDownCapture: handleKeyDown,
                }}
            />
            {machinesInCell.length > 0 && (
                <MachineSlotSummary machines={machinesInCell} disabled={disabled} onSelect={openSlots} />
            )}
            {slotTarget && (
                <MachineSlotDialog
                    machine={slotTarget.machine}
                    unit={unit}
                    requisition={requisition}
                    initialDate={slotTarget.initialDate}
                    onBooked={({ complete }) => handleBooked(slotTarget.machine, complete)}
                    onClose={() => setSlotTarget(null)}
                />
            )}
            {open && position && createPortal(
                <div
                    // Keeps the cell focused while the list is clicked or scrolled
                    onMouseDown={(e) => e.preventDefault()}
                    style={position}
                    className="fixed z-[9990] flex flex-col bg-white rounded-lg border border-slate-300 shadow-xl text-sm text-left print:hidden"
                >
                    {matches.length === 0 ? (
                        <p className="px-4 py-3 text-slate-600">
                            {isLoading
                                ? 'Loading machines...'
                                : options.length === 0
                                ? `No machines in Machine Lab for ${unit} yet. You can type the name.`
                                : `No machine found in Machine Lab for ${unit}. Your text will be kept.`}
                        </p>
                    ) : (
                        <ul ref={listRef} id={listId} role="listbox" aria-label="Machines" aria-multiselectable="true" className="overflow-y-auto py-1">
                            {matches.map((option, index) => {
                                const isChosen = chosen.has(option.label);
                                return (
                                    <li
                                        key={option.id}
                                        id={`${listId}-${index}`}
                                        role="option"
                                        aria-selected={isChosen}
                                        data-active={index === activeIndex}
                                        onMouseEnter={() => setActiveIndex(index)}
                                        onClick={() => toggle(option)}
                                        className={`flex items-center gap-3 px-3 py-2 cursor-pointer ${index === activeIndex ? 'bg-blue-50' : ''}`}
                                    >
                                        <span
                                            className={`w-4 h-4 flex-shrink-0 rounded border flex items-center justify-center ${
                                                isChosen ? 'bg-[#2563EB] border-blue-600 text-white' : 'bg-white border-slate-400'
                                            }`}
                                        >
                                            {isChosen && <Check className="w-3 h-3 stroke-[3]" />}
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block font-semibold text-slate-900 break-words">{option.name}</span>
                                            <span className="block text-xs text-slate-600">
                                                {[option.code, option.folderName].filter(Boolean).join(', ')}
                                            </span>
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {matches.length > 0 && (
                        <div className="flex items-center justify-between gap-3 px-3 py-2 border-t border-slate-200 text-xs text-slate-600">
                            <span>
                                {total > matches.length
                                    ? `Showing ${matches.length} of ${total}. Type to search.`
                                    : 'Select a machine to see its time slots'}
                            </span>
                            <button
                                type="button"
                                tabIndex={-1}
                                onClick={closeList}
                                className="px-3 py-1 rounded-md bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                            >
                                Done
                            </button>
                        </div>
                    )}
                </div>,
                document.body
            )}
        </div>
    );
}
