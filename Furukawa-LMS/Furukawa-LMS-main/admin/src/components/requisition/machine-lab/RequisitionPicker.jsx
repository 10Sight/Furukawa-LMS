import { useEffect, useMemo, useState } from 'react';
import requisitionApi from '../../../utils/requisition/requisitionApi';
import { loadStoredTopics } from '../../../utils/requisition/topicStore';
import { fieldInputClass } from '../QALabModal';
import { unitKey } from './machineLabUtils';

const MAX_RESULTS = 20;
const SOURCES = [
    { type: 'General Test Requisition', load: (params) => requisitionApi.getGeneralTests(params) },
    { type: 'Event Test Requisition', load: (params) => requisitionApi.getEventTests(params) },
];

/** General and Event Test requisitions of a unit. A list the server cannot give is read from this browser. */
async function loadRequisitions(unit) {
    const results = await Promise.allSettled(SOURCES.map((source) => source.load({ plant: unit })));
    const stored = loadStoredTopics().filter((topic) => unitKey(topic.unit) === unitKey(unit));
    return results.flatMap((result, index) => {
        const { type } = SOURCES[index];
        const items = result.status === 'fulfilled'
            ? result.value?.data || []
            : stored.filter((topic) => topic.requisitionType === type);
        return items.map((item) => {
            const name = item.topic || item.requisitionName || item.requisition_name || 'Requisition';
            const details = [type.replace(' Requisition', ''), item.date, item.createdByName].filter(Boolean).join(', ');
            return { id: item.id, name, type, details, searchText: `${name}\n${details}`.toLowerCase() };
        });
    });
}

/**
 * Text box that finds a requisition. `value` is { text, requisition }; `requisition` is null while the
 * text is only typed, which is allowed for work that has no requisition.
 */
export default function RequisitionPicker({ id, unit, value, onChange }) {
    const [requisitions, setRequisitions] = useState(null); // null while loading
    const [open, setOpen] = useState(false);

    useEffect(() => {
        let isMounted = true;
        loadRequisitions(unit).then((items) => {
            if (isMounted) setRequisitions(items);
        });
        return () => {
            isMounted = false;
        };
    }, [unit]);

    const matches = useMemo(() => {
        const text = value.requisition ? '' : value.text.trim().toLowerCase();
        return (requisitions || []).filter((item) => !text || item.searchText.includes(text)).slice(0, MAX_RESULTS);
    }, [requisitions, value]);

    return (
        <div onFocus={() => setOpen(true)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
            <input
                id={id}
                type="text"
                autoComplete="off"
                maxLength={150}
                value={value.text}
                onChange={(e) => {
                    setOpen(true);
                    onChange({ text: e.target.value, requisition: null });
                }}
                placeholder="Search requisition..."
                className={fieldInputClass}
            />
            {open && (
                <ul className="mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 text-sm">
                    {matches.map((item) => (
                        <li key={`${item.type}-${item.id}`}>
                            <button
                                type="button"
                                onClick={() => {
                                    onChange({ text: item.name, requisition: { id: item.id, name: item.name, type: item.type } });
                                    setOpen(false);
                                }}
                                className="w-full px-3 py-2 text-left hover:bg-blue-50 cursor-pointer"
                            >
                                <span className="block font-semibold text-slate-900 break-words">{item.name}</span>
                                <span className="block text-xs text-slate-600">{item.details}</span>
                            </button>
                        </li>
                    ))}
                    {matches.length === 0 && (
                        <li className="px-3 py-2.5 text-slate-600">
                            {requisitions === null ? 'Loading requisitions...' : 'No requisition found. Your text will be used.'}
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
