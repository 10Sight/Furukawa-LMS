import { useMemo, useState } from 'react';
import { FolderPlus, LayoutGrid, Plus, Search } from 'lucide-react';
import PillTabs from './PillTabs';
import CardActions from './machine-lab/CardActions';
import FolderFormModal from './machine-lab/FolderFormModal';
import MachineCard from './machine-lab/MachineCard';
import MachineDetailModal from './machine-lab/MachineDetailModal';
import MachineFormModal from './machine-lab/MachineFormModal';
import { getFolderTheme } from './machine-lab/folderTheme';
import {
    ALL_UNITS,
    indexMachines,
    loadMachineLab,
    removeFolder,
    removeMachine,
    saveFolder,
    saveMachine,
    unitKey,
} from './machine-lab/machineLabStore';

const ALL_TAB = 'all';
const MACHINE_GRID = 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3';

/**
 * QA Lab — Machine Lab. One sub tab for all machines, then one per folder.
 * New machines are saved under `machineUnit`, the unit of the logged-in user.
 * Data is kept in this browser only (see machineLabStore.js).
 */
export default function MachineLabView({ units, selectedUnit, machineUnit, showToast }) {
    const [data, setData] = useState(loadMachineLab);
    const [activeTabId, setActiveTabId] = useState(ALL_TAB);
    const [searchQuery, setSearchQuery] = useState('');
    const [detailId, setDetailId] = useState(null);
    const [machineForm, setMachineForm] = useState(null); // { machine } when open
    const [folderForm, setFolderForm] = useState(null); // { folder } when open

    const { folders, machines } = data;
    const unitFilter = selectedUnit || ALL_UNITS;
    const query = searchQuery.trim();

    const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
    const matches = useMemo(
        () => indexMachines(machines, { unit: unitFilter, search: searchQuery }),
        [machines, unitFilter, searchQuery]
    );

    const activeFolder = folderById.get(activeTabId) || null;
    const visibleMachines = activeFolder ? matches.byFolder.get(activeFolder.id) || [] : matches.all;
    const detailMachine = machines.find((m) => m.id === detailId) || null;

    const tabs = [
        { id: ALL_TAB, label: 'All', Icon: LayoutGrid, count: matches.all.length },
        ...folders.map((f) => ({
            id: f.id,
            label: f.name,
            Icon: getFolderTheme(f.id).Icon,
            count: matches.byFolder.get(f.id)?.length || 0,
        })),
    ];

    const unitLabel = (unit) => units.find((u) => unitKey(u) === unitKey(unit)) || unit;
    const folderName = (id) => folderById.get(id)?.name || '';
    const place = `${activeFolder ? ` in ${activeFolder.name}` : ''}${unitFilter === ALL_UNITS ? '' : ` for ${unitFilter}`}`;

    /** Runs a store change; tells the user when the browser could not save it. */
    const runSave = (action) => {
        try {
            return action();
        } catch (err) {
            console.warn('[MachineLab] Save failed:', err);
            // An alert, because a toast would be hidden behind the open dialog
            window.alert('Could not save. Browser storage is full or blocked.');
            return null;
        }
    };

    const handleSaveMachine = (values) => {
        const editing = machineForm.machine;
        const next = runSave(() => saveMachine(values, editing?.id));
        if (!next) return;
        setData(next);
        setMachineForm(null);
        const target = next.folders.find((f) => f.id === values.folderId)?.name;
        if (!editing) showToast?.(`Added "${values.name}" to ${target}.`);
        else if (editing.folderId !== values.folderId) showToast?.(`Moved "${values.name}" to ${target}.`);
        else showToast?.(`Updated "${values.name}".`);
    };

    const handleDeleteMachine = (machine) => {
        if (!window.confirm(`Delete "${machine.name}" from Machine Lab?`)) return;
        const next = runSave(() => removeMachine(machine.id));
        if (!next) return;
        setData(next);
        setDetailId(null);
        showToast?.(`Deleted "${machine.name}".`);
    };

    /** Returns the saved folder's id, or null when saving failed. */
    const persistFolder = (values, id) => {
        const result = runSave(() => saveFolder(values, id));
        if (!result) return null;
        setData(result.data);
        showToast?.(id ? `Updated folder "${values.name}".` : `Created folder "${values.name}".`);
        return result.folderId;
    };

    const handleDeleteFolder = (folder) => {
        // Checked across all units, on the latest saved data
        const count = loadMachineLab().machines.filter((m) => m.folderId === folder.id).length;
        if (count > 0) {
            showToast?.(
                `"${folder.name}" still has ${count} ${count === 1 ? 'machine' : 'machines'} across all units. Move or delete them first.`
            );
            return;
        }
        if (!window.confirm(`Delete folder "${folder.name}"?`)) return;
        const next = runSave(() => removeFolder(folder.id));
        if (!next) return;
        setData(next);
        setActiveTabId(ALL_TAB);
        showToast?.(`Deleted folder "${folder.name}".`);
    };

    const renderMachine = (machine) => (
        <MachineCard
            key={machine.id}
            machine={machine}
            unitLabel={unitLabel(machine.unit)}
            folderName={activeFolder ? '' : folderName(machine.folderId)}
            onOpen={() => setDetailId(machine.id)}
            onEdit={() => setMachineForm({ machine })}
            onDelete={() => handleDeleteMachine(machine)}
        />
    );

    return (
        <div className="flex flex-col gap-3">
            {/* Sub tabs: All, then every folder. Custom folders can be edited or deleted while open */}
            <div className="flex items-center gap-2 min-w-0">
                <PillTabs
                    size="sm"
                    tabs={tabs}
                    activeId={activeFolder?.id || ALL_TAB}
                    ariaLabel="Machine Lab Folders"
                    onSelect={(tab) => setActiveTabId(tab.id)}
                />
                {activeFolder && !activeFolder.isDefault && (
                    <CardActions
                        name={`folder ${activeFolder.name}`}
                        onEdit={() => setFolderForm({ folder: activeFolder })}
                        onDelete={() => handleDeleteFolder(activeFolder)}
                    />
                )}
            </div>

            {/* Search and add actions */}
            <div className="flex pt-1 pb-2.5 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2 w-full">
                    <div className="relative w-full sm:flex-1 sm:max-w-xl sm:mr-auto">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            aria-label="Search Machine Lab"
                            placeholder={activeFolder ? `Search in ${activeFolder.name}...` : 'Search machine name or code...'}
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
                        onClick={() => setFolderForm({ folder: null })}
                        className="flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
                    >
                        <FolderPlus className="w-4 h-4 flex-shrink-0" />
                        <span>New Folder</span>
                    </button>
                    <button
                        type="button"
                        id="machine-lab-add-btn"
                        onClick={() => setMachineForm({ machine: null })}
                        className="flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-sm shadow-blue-500/25 cursor-pointer whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4 stroke-[2.5] flex-shrink-0" />
                        <span>Add Machine</span>
                    </button>
                </div>
            </div>

            {visibleMachines.length > 0 ? (
                <div className={MACHINE_GRID}>{visibleMachines.map(renderMachine)}</div>
            ) : (
                <div className="border border-slate-200/80 rounded-2xl bg-slate-50/50 py-14 px-6 text-center text-sm text-slate-500">
                    <p>{query ? `No machines${place} match "${query}".` : `No machines${place} yet.`}</p>
                    {!query && (
                        <button
                            type="button"
                            onClick={() => setMachineForm({ machine: null })}
                            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 text-xs font-semibold cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                            {activeFolder ? `Add to ${activeFolder.name}` : 'Add Machine'}
                        </button>
                    )}
                </div>
            )}

            {detailMachine && (
                <MachineDetailModal
                    machine={detailMachine}
                    folderName={folderName(detailMachine.folderId)}
                    unitLabel={unitLabel(detailMachine.unit)}
                    onEdit={() => {
                        setDetailId(null);
                        setMachineForm({ machine: detailMachine });
                    }}
                    onDelete={() => handleDeleteMachine(detailMachine)}
                    onClose={() => setDetailId(null)}
                />
            )}

            {machineForm && (
                <MachineFormModal
                    machine={machineForm.machine}
                    machines={machines}
                    folders={folders}
                    unit={machineForm.machine?.unit || machineUnit}
                    unitLabel={unitLabel(machineForm.machine?.unit || machineUnit)}
                    defaultFolderId={activeFolder?.id}
                    onCreateFolder={persistFolder}
                    onSubmit={handleSaveMachine}
                    onClose={() => setMachineForm(null)}
                />
            )}

            {folderForm && (
                <FolderFormModal
                    folder={folderForm.folder}
                    folders={folders}
                    onSubmit={(values) => {
                        const savedId = persistFolder(values, folderForm.folder?.id);
                        if (!savedId) return;
                        setFolderForm(null);
                        setActiveTabId(savedId);
                    }}
                    onClose={() => setFolderForm(null)}
                />
            )}
        </div>
    );
}
