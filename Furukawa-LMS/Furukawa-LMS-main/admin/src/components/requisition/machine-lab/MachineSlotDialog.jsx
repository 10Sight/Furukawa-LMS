import { useEffect, useRef } from 'react';
import QALabModal from '../QALabModal';
import MachineSlots from './MachineSlots';

/** Books time slots of a machine for the requisition whose sheet is open. `onBooked`: see MachineSlots. */
export default function MachineSlotDialog({ machine, unit, requisition, initialDate, onBooked, onClose }) {
    const contentRef = useRef(null);

    // Takes the focus out of the sheet, so typing does not change it
    useEffect(() => contentRef.current?.focus(), []);

    // On the window, because the focus is lost when a clicked button (e.g. cancel booking) disappears
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    return (
        // Clicks in a portal also reach its React parents, where the sheet cell would take the focus back
        <div onClick={(e) => e.stopPropagation()}>
            <QALabModal
                title={`Select time slot: ${machine.label}`}
                subtitle={`For requisition: ${requisition.name}`}
                size="xl"
                onClose={onClose}
            >
                <div ref={contentRef} tabIndex={-1} className="p-5 focus:outline-none">
                    <MachineSlots
                        machineId={machine.id}
                        unit={unit}
                        requisition={requisition}
                        initialDate={initialDate}
                        onBooked={onBooked}
                    />
                    <div className="mt-5 pt-4 border-t border-slate-100 flex justify-end">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                        >
                            Close without booking
                        </button>
                    </div>
                </div>
            </QALabModal>
        </div>
    );
}
