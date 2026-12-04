import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Building2,
    Check,
    ChevronDown,
    Cpu,
    Plus,
    Search,
    X,
} from 'lucide-react';

const UNIT_OPTIONS = ['Bawal', 'Gujarat', 'All Units'];
const CUSTOM_MACHINES_STORAGE_KEY = 'qa_lab_custom_machines_v1';

const MACHINE_LAB_CARDS = Array.from({ length: 20 }, (_, idx) => {
    const num = idx + 1;
    const unit = num <= 10 ? 'Bawal' : 'Gujarat';
    return {
        id: `machine-${num}`,
        number: num,
        code: `MC-${String(num).padStart(2, '0')}`,
        name: `Machine ${num}`,
        unit,
    };
});

function loadCustomMachines() {
    try {
        const raw = localStorage.getItem(CUSTOM_MACHINES_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveCustomMachines(list) {
    try {
        localStorage.setItem(CUSTOM_MACHINES_STORAGE_KEY, JSON.stringify(list));
    } catch {
        // Ignore storage quota errors
    }
}

/**
 * QA Lab — Machine Lab page with topbar Select Unit dropdown + filter buttons,
 * 20 machine cards + Add Machine option, and interactive machine name detail display on click.
 */
export default function MachineLabView({
    showToast,
}) {
    const [unitFilter, setUnitFilter] = useState('All Units');
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedMachine, setSelectedMachine] = useState(null);
    const [customMachines, setCustomMachines] = useState(loadCustomMachines);
    const [addModalOpen, setAddModalOpen] = useState(false);
    const [newMachineName, setNewMachineName] = useState('');
    const [newMachineCode, setNewMachineCode] = useState('');
    const [newMachineUnit, setNewMachineUnit] = useState('Bawal');
    const dropdownRef = useRef(null);

    const allMachines = useMemo(
        () => [...MACHINE_LAB_CARDS, ...customMachines],
        [customMachines]
    );

    useEffect(() => {
        if (!dropdownOpen) return undefined;
        const handleOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [dropdownOpen]);

    const handleUnitChange = (unit) => {
        setUnitFilter(unit);
        setDropdownOpen(false);
        showToast?.(unit === 'All Units' ? 'Machine Lab: All Units' : `Machine Lab Unit: ${unit}`);
    };

    const filteredMachines = useMemo(() => {
        return allMachines.filter((m) => {
            if (unitFilter !== 'All Units' && m.unit !== unitFilter) {
                return false;
            }
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                return (
                    m.name.toLowerCase().includes(q) ||
                    m.code.toLowerCase().includes(q) ||
                    m.unit.toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [allMachines, unitFilter, searchQuery]);

    const handleOpenAddModal = () => {
        setNewMachineName('');
        setNewMachineCode(`MC-${String(allMachines.length + 1).padStart(2, '0')}`);
        setNewMachineUnit(unitFilter === 'Gujarat' ? 'Gujarat' : 'Bawal');
        setAddModalOpen(true);
    };

    const handleCreateMachine = (e) => {
        e.preventDefault();
        const trimmedName = newMachineName.trim();
        if (!trimmedName) {
            showToast?.('Please enter a Machine Name.');
            return;
        }
        const trimmedCode =
            newMachineCode.trim() || `MC-${String(allMachines.length + 1).padStart(2, '0')}`;
        const nextMachine = {
            id: `machine-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            number: allMachines.length + 1,
            code: trimmedCode,
            name: trimmedName,
            unit: newMachineUnit === 'Gujarat' ? 'Gujarat' : 'Bawal',
        };
        const updated = [...customMachines, nextMachine];
        setCustomMachines(updated);
        saveCustomMachines(updated);
        setAddModalOpen(false);
        showToast?.(`Added machine "${nextMachine.name}" (${nextMachine.unit})`);
    };

    const handleSelectMachine = (machine) => {
        setSelectedMachine(machine);
        showToast?.(`Selected: ${machine.name} (${machine.unit})`);
    };

    return (
        <div className="flex flex-col gap-3">
            {/* Machine Lab Topbar: Select Unit Dropdown + Filter Buttons + Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1 pb-2.5 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                    {/* Select Unit Dropdown */}
                    <div ref={dropdownRef} className="relative">
                        <button
                            type="button"
                            id="machine-lab-unit-dropdown-btn"
                            onClick={() => setDropdownOpen((prev) => !prev)}
                            className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium transition-all shadow-2xs cursor-pointer"
                            title="Select Unit"
                        >
                            <Building2 className="w-4 h-4 text-slate-500 flex-shrink-0" />
                            <span>
                                Unit: <strong className="text-slate-900 font-semibold">{unitFilter}</strong>
                            </span>
                            <ChevronDown
                                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${dropdownOpen ? 'rotate-180' : ''}`}
                            />
                        </button>

                        {dropdownOpen && (
                            <div className="absolute left-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-100 py-1.5 z-40 text-xs sm:text-sm font-medium">
                                <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                                    Select Unit
                                </div>
                                {UNIT_OPTIONS.map((unit) => {
                                    const isSelected = unitFilter === unit;
                                    return (
                                        <button
                                            key={unit}
                                            type="button"
                                            onClick={() => handleUnitChange(unit)}
                                            className={`w-full text-left px-3.5 py-2 flex items-center justify-between transition-colors cursor-pointer ${
                                                isSelected
                                                    ? 'bg-blue-50/80 text-blue-700 font-semibold'
                                                    : 'text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            <span>{unit}</span>
                                            {isSelected && <Check className="w-4 h-4 text-blue-600 stroke-[2.5]" />}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Quick Unit Filter Buttons */}
                    <div
                        role="group"
                        aria-label="Machine Lab Unit Filter"
                        className="bg-slate-100/90 border border-slate-200/90 rounded-xl p-1 inline-flex items-center gap-1 flex-wrap"
                    >
                        {UNIT_OPTIONS.map((unit) => {
                            const isActive = unitFilter === unit;
                            return (
                                <button
                                    key={`filter-${unit}`}
                                    type="button"
                                    id={`machine-lab-filter-${unit.toLowerCase().replace(/\s+/g, '-')}`}
                                    onClick={() => handleUnitChange(unit)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                        isActive
                                            ? 'bg-[#2563EB] text-white shadow-xs'
                                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                                    }`}
                                >
                                    {unit}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Search Machine + Add Machine Button */}
                <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                    <div className="relative flex-1 sm:flex-initial w-full sm:w-64">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search machine name or code..."
                            className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-xs sm:text-sm text-slate-800 transition-all placeholder:text-slate-400"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs px-1 cursor-pointer"
                                title="Clear search"
                            >
                                ✕
                            </button>
                        )}
                    </div>

                    <button
                        type="button"
                        id="machine-lab-add-btn"
                        onClick={handleOpenAddModal}
                        className="flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-blue-500/25 cursor-pointer whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4 stroke-[2.5] flex-shrink-0" />
                        <span>Add Machine</span>
                    </button>
                </div>
            </div>

            {/* Selected Machine Banner */}
            {selectedMachine && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
                            <Cpu className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                                Selected Machine
                            </p>
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                                {selectedMachine.name}
                            </h3>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-blue-800">
                            {selectedMachine.code}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                            {selectedMachine.unit}
                        </span>
                        <button
                            type="button"
                            onClick={() => setSelectedMachine(null)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer"
                            title="Clear selection"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* 20 Machine Cards Grid */}
            {filteredMachines.length === 0 ? (
                <div className="border border-slate-200/80 rounded-2xl bg-slate-50/50 py-14 px-6 text-center text-sm text-slate-500">
                    No machines found matching your filter.
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                    {filteredMachines.map((machine) => {
                        const isSelected = selectedMachine?.id === machine.id;
                        return (
                            <button
                                key={machine.id}
                                type="button"
                                onClick={() => handleSelectMachine(machine)}
                                className={`text-left rounded-2xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                                    isSelected
                                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/25 shadow-sm'
                                        : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div
                                        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                            isSelected
                                                ? 'bg-blue-600 text-white'
                                                : 'bg-slate-100 text-slate-600'
                                        }`}
                                    >
                                        <Cpu className="w-5 h-5" />
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                            machine.unit === 'Bawal'
                                                ? 'bg-sky-50 text-sky-700 border-sky-200/80'
                                                : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                                        }`}
                                    >
                                        {machine.unit}
                                    </span>
                                </div>

                                <div>
                                    <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                                        {machine.code}
                                    </p>
                                    <h4 className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                                        {machine.name}
                                    </h4>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="px-1 pt-1 text-xs text-slate-500">
                Showing <strong className="text-slate-800">{filteredMachines.length}</strong> of{' '}
                <strong className="text-slate-800">{allMachines.length}</strong> machines
                {unitFilter !== 'All Units' ? ` (${unitFilter})` : ''}
            </div>

            {/* Machine Name Detail Modal on Card Click */}
            {selectedMachine && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
                    onClick={() => setSelectedMachine(null)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
                                    <Cpu className="w-5 h-5" />
                                </div>
                                <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                        Machine Lab
                                    </p>
                                    <h3 className="text-base font-bold text-slate-900">
                                        {selectedMachine.name}
                                    </h3>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedMachine(null)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-5 space-y-3 text-sm">
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">Machine Name</span>
                                <span className="font-bold text-slate-900">{selectedMachine.name}</span>
                            </div>
                            <div className="flex items-center justify-between py-2 border-b border-slate-100">
                                <span className="text-slate-500 font-medium">Machine Code</span>
                                <span className="font-semibold text-slate-800">{selectedMachine.code}</span>
                            </div>
                            <div className="flex items-center justify-between py-2">
                                <span className="text-slate-500 font-medium">Unit</span>
                                <span className="font-semibold text-slate-800">{selectedMachine.unit}</span>
                            </div>
                        </div>

                        <div className="px-5 py-3 border-t border-slate-100 flex justify-end bg-slate-50/50">
                            <button
                                type="button"
                                onClick={() => setSelectedMachine(null)}
                                className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Machine Modal */}
            {addModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
                    onClick={() => setAddModalOpen(false)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900">Add Machine</h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Add a new machine card to QA Machine Lab
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAddModalOpen(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateMachine} className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                    Machine Name *
                                </label>
                                <input
                                    type="text"
                                    required
                                    autoFocus
                                    value={newMachineName}
                                    onChange={(e) => setNewMachineName(e.target.value)}
                                    placeholder="e.g. Tensile Tester 1"
                                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                        Machine Code
                                    </label>
                                    <input
                                        type="text"
                                        value={newMachineCode}
                                        onChange={(e) => setNewMachineCode(e.target.value)}
                                        placeholder="MC-21"
                                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                                        Unit *
                                    </label>
                                    <select
                                        value={newMachineUnit}
                                        onChange={(e) => setNewMachineUnit(e.target.value)}
                                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="Bawal">Bawal</option>
                                        <option value="Gujarat">Gujarat</option>
                                    </select>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setAddModalOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-500/25 cursor-pointer"
                                >
                                    Add Machine
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
