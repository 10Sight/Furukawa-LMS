import { useState } from 'react';
import { ArrowLeft, FolderPlus, Plus, Search } from 'lucide-react';
import FolderCard from './machine-lab/FolderCard';
import FolderFormModal from './machine-lab/FolderFormModal';
import MachineCard from './machine-lab/MachineCard';
import MachineDetailModal from './machine-lab/MachineDetailModal';
import MachineFormModal from './machine-lab/MachineFormModal';
import {
    ALL_UNITS,
    loadMachineLab,
    removeFolder,
    removeMachine,
    saveFolder,
    saveMachine,
    unitKey,
} from './machine-lab/machineLabStore';

const MACHINE_GRID = 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3';

/**
 * QA Lab — Machine Lab. Shows machine folders first; opening a folder lists its machines.
 * Data is kept in this browser only (see machineLabStore.js).
 */
export default function MachineLabView({ units, selectedUnit, showToast }) {
    const [data, setData] = useState(loadMachineLab);
    const [activeFolderId, setActiveFolderId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [detailId, setDetailId] = useState(null);
    const [machineForm, setMachineForm] = useState(null); // { machine } when open
    const [folderForm, setFolderForm] = useState(null); // { folder } when open

    const { folders, machines } = data;
    const unitFilter = selectedUnit || ALL_UNITS;
    const isAllUnits = unitFilter === ALL_UNITS;
    const activeFolder = folders.find((f) => f.id === activeFolderId) || null;
    const detailMachine = machines.find((m) => m.id === detailId) || null;
    const query = searchQuery.trim().toLowerCase();

    const unitLabel = (unit) => units.find((u) => unitKey(u) === unitKey(unit)) || unit;
    const folderName = (id) => folders.find((f) => f.id === id)?.name || '';
    const matchesQuery = (m) =>
        m.name.toLowerCase().includes(query) || String(m.code || '').toLowerCase().includes(query);

    const unitMachines = isAllUnits
        ? machines
        : machines.filter((m) => unitKey(m.unit) === unitKey(unitFilter));
    const matchedMachines = query ? unitMachines.filter(matchesQuery) : unitMachines;
    const machinesIn = (list, folderId) => list.filter((m) => m.folderId === folderId);

    const visibleFolders = query
        ? folders.filter(
            (f) => f.name.toLowerCase().includes(query) || machinesIn(matchedMachines, f.id).length > 0
        )
        : folders;
    const folderMachines = activeFolder ? machinesIn(matchedMachines, activeFolder.id) : [];
    const unitSuffix = isAllUnits ? '' : ` for ${unitFilter}`;

    /** Runs a store change; tells the user when the browser could not save it. */
    const runSave = (action) => {
        try {
            return action();
        } catch (err) {
            console.warn('[MachineLab] Save failed:', err);
            showToast?.('Could not save. Browser storage is full or blocked.');
            return null;
        }
    };

    const openFolder = (id) => {
        setActiveFolderId(id);
        setSearchQuery('');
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
        const count = machinesIn(loadMachineLab().machines, folder.id).length;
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
        showToast?.(`Deleted folder "${folder.name}".`);
    };

    const renderMachine = (machine, showFolder) => (
        <MachineCard
            key={machine.id}
            machine={machine}
            unitLabel={unitLabel(machine.unit)}
            folderName={showFolder ? folderName(machine.folderId) : ''}
            onOpen={() => setDetailId(machine.id)}
            onEdit={() => setMachineForm({ machine })}
            onDelete={() => handleDeleteMachine(machine)}
        />
    );

    return (
        <div className="flex flex-col gap-3">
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
                            placeholder={activeFolder ? `Search in ${activeFolder.name}...` : 'Search folders, machine name or code...'}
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
                    {!activeFolder && (
                        <button
                            type="button"
                            onClick={() => setFolderForm({ folder: null })}
                            className="flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
                        >
                            <FolderPlus className="w-4 h-4 flex-shrink-0" />
                            <span>New Folder</span>
                        </button>
                    )}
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

            {activeFolder ? (
                <>
                    {/* Back button and folder switcher */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => openFolder(null)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            All Folders
                        </button>
                        {folders.map((f) => {
                            const isActive = f.id === activeFolder.id;
                            return (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => openFolder(f.id)}
                                    aria-current={isActive ? 'true' : undefined}
                                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                                        isActive
                                            ? 'bg-[#2563EB] border-blue-600 text-white'
                                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                    }`}
                                >
                                    {f.name} ({machinesIn(unitMachines, f.id).length})
                                </button>
                            );
                        })}
                    </div>

                    {folderMachines.length > 0 ? (
                        <div className={MACHINE_GRID}>{folderMachines.map((m) => renderMachine(m, false))}</div>
                    ) : (
                        <div className="border border-slate-200/80 rounded-2xl bg-slate-50/50 py-14 px-6 text-center text-sm text-slate-500">
                            <p>
                                {query
                                    ? `No machines in ${activeFolder.name} match "${searchQuery.trim()}"${unitSuffix}.`
                                    : `No machines in ${activeFolder.name}${unitSuffix} yet.`}
                            </p>
                            {!query && (
                                <button
                                    type="button"
                                    onClick={() => setMachineForm({ machine: null })}
                                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 text-xs font-semibold cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    Add to {activeFolder.name}
                                </button>
                            )}
                        </div>
                    )}
                </>
            ) : (
                <>
                    {visibleFolders.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            {visibleFolders.map((folder) => {
                                const inFolder = machinesIn(unitMachines, folder.id);
                                const unitCounts = isAllUnits
                                    ? units
                                        .map((u) => [u, inFolder.filter((m) => unitKey(m.unit) === unitKey(u)).length])
                                        .filter(([, count]) => count > 0)
                                    : [];
                                return (
                                    <FolderCard
                                        key={folder.id}
                                        folder={folder}
                                        machines={inFolder}
                                        unitCounts={unitCounts}
                                        matchCount={query ? machinesIn(matchedMachines, folder.id).length : 0}
                                        onOpen={() => openFolder(folder.id)}
                                        onEdit={() => setFolderForm({ folder })}
                                        onDelete={() => handleDeleteFolder(folder)}
                                    />
                                );
                            })}
                        </div>
                    ) : (
                        <div className="border border-slate-200/80 rounded-2xl bg-slate-50/50 py-14 px-6 text-center text-sm text-slate-500">
                            {`No folders or machines match "${searchQuery.trim()}"${unitSuffix}.`}
                        </div>
                    )}

                    {query && matchedMachines.length > 0 && (
                        <>
                            <h3 className="text-sm font-bold text-slate-800 pt-2">
                                Matching Machines ({matchedMachines.length})
                            </h3>
                            <div className={MACHINE_GRID}>{matchedMachines.map((m) => renderMachine(m, true))}</div>
                        </>
                    )}
                </>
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
                    units={units}
                    defaultFolderId={activeFolder?.id}
                    defaultUnit={isAllUnits ? units[0] : unitFilter}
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
                        if (persistFolder(values, folderForm.folder?.id)) setFolderForm(null);
                    }}
                    onClose={() => setFolderForm(null)}
                />
            )}
        </div>
    );
}
