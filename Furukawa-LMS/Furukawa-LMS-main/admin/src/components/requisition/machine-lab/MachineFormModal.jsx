import { useState } from 'react';
import { FolderPlus } from 'lucide-react';
import FolderFormModal from './FolderFormModal';
import MachineLabModal, { ModalFormActions, fieldInputClass, fieldLabelClass } from './MachineLabModal';
import { getFolderTheme } from './folderTheme';
import { normalizeCode, suggestMachineCode, unitKey } from './machineLabStore';

/**
 * Add a machine, or edit / move one when `machine` is given.
 * `onCreateFolder` saves a folder and returns its id (null if it could not be saved).
 */
export default function MachineFormModal({
    machine,
    machines,
    folders,
    units,
    defaultFolderId,
    defaultUnit,
    onCreateFolder,
    onSubmit,
    onClose,
}) {
    const [folderId, setFolderId] = useState(machine?.folderId || defaultFolderId || '');
    const [name, setName] = useState(machine?.name || '');
    // null = follow the code suggested for the chosen folder
    const [customCode, setCustomCode] = useState(machine ? machine.code : null);
    const [unit, setUnit] = useState(() => {
        const wanted = machine?.unit || defaultUnit;
        return units.find((u) => unitKey(u) === unitKey(wanted)) || wanted;
    });
    const [error, setError] = useState('');
    const [folderModalOpen, setFolderModalOpen] = useState(false);

    const folder = folders.find((f) => f.id === folderId);
    const suggestedCode = folder ? suggestMachineCode(folder, machines) : '';
    const code = customCode ?? suggestedCode;
    const unitOptions = units.includes(unit) ? units : [...units, unit];

    const duplicate = normalizeCode(code)
        ? machines.find(
            (m) =>
                m.id !== machine?.id &&
                normalizeCode(m.code) === normalizeCode(code) &&
                unitKey(m.unit) === unitKey(unit)
        )
        : null;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!folder) {
            setError('Please select a folder.');
            return;
        }
        if (!name.trim()) {
            setError('Please enter a machine name.');
            return;
        }
        onSubmit({ folderId, name: name.trim(), code: code.trim() || suggestedCode, unit });
    };

    const handleCreateFolder = (values) => {
        const createdId = onCreateFolder(values);
        if (!createdId) return;
        setFolderId(createdId);
        setError('');
        setFolderModalOpen(false);
    };

    return (
        <>
            <MachineLabModal
                title={machine ? 'Edit / Move Machine' : 'Add Machine'}
                subtitle={machine ? 'Change the folder to move this machine' : 'Add a machine to a QA Machine Lab folder'}
                onClose={onClose}
            >
                <form onSubmit={handleSubmit} className="p-5 space-y-4">
                    <div>
                        <label htmlFor="ml-machine-folder" className={fieldLabelClass}>Folder *</label>
                        <select
                            id="ml-machine-folder"
                            value={folderId}
                            onChange={(e) => {
                                setFolderId(e.target.value);
                                setError('');
                            }}
                            className={`${fieldInputClass} cursor-pointer`}
                        >
                            <option value="" disabled>Select a folder</option>
                            {folders.map((f) => (
                                <option key={f.id} value={f.id}>{f.name}</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            onClick={() => setFolderModalOpen(true)}
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                        >
                            <FolderPlus className="w-3.5 h-3.5" />
                            Create new folder
                        </button>
                    </div>

                    <div>
                        <label htmlFor="ml-machine-name" className={fieldLabelClass}>Machine Name *</label>
                        <input
                            id="ml-machine-name"
                            type="text"
                            autoFocus
                            value={name}
                            onChange={(e) => {
                                setName(e.target.value);
                                setError('');
                            }}
                            placeholder={getFolderTheme(folderId).example}
                            className={fieldInputClass}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                            <label htmlFor="ml-machine-code" className={fieldLabelClass}>Machine Code</label>
                            <input
                                id="ml-machine-code"
                                type="text"
                                value={code}
                                onChange={(e) => setCustomCode(e.target.value)}
                                placeholder={suggestedCode || 'Select a folder first'}
                                className={fieldInputClass}
                            />
                        </div>
                        <div>
                            <label htmlFor="ml-machine-unit" className={fieldLabelClass}>Unit *</label>
                            <select
                                id="ml-machine-unit"
                                value={unit}
                                onChange={(e) => setUnit(e.target.value)}
                                className={`${fieldInputClass} cursor-pointer`}
                            >
                                {unitOptions.map((u) => (
                                    <option key={u} value={u}>{u}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {duplicate && (
                        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                            {`"${duplicate.name}" already uses code ${duplicate.code} in this unit. You can still save.`}
                        </p>
                    )}
                    {error && <p className="text-xs text-red-600">{error}</p>}

                    <ModalFormActions submitLabel={machine ? 'Save Changes' : 'Add Machine'} onCancel={onClose} />
                </form>
            </MachineLabModal>

            {folderModalOpen && (
                <FolderFormModal
                    folders={folders}
                    onSubmit={handleCreateFolder}
                    onClose={() => setFolderModalOpen(false)}
                />
            )}
        </>
    );
}
