import { useState } from 'react';
import { Building2, FolderPlus } from 'lucide-react';
import FolderFormModal from './FolderFormModal';
import QALabModal, { ModalFormActions, fieldInputClass, fieldLabelClass } from '../QALabModal';
import { getFolderTheme } from './folderTheme';
import { normalizeCode, suggestMachineCode, unitKey } from './machineLabUtils';

/**
 * Add a machine, or edit / move one when `machine` is given.
 * `unit` is set by the caller (the user's own unit), so it is shown but cannot be chosen here.
 * `onCreateFolder` saves a folder and resolves to its id (null if it could not be saved).
 */
export default function MachineFormModal({
    machine,
    machines,
    folders,
    unit,
    unitLabel,
    defaultFolderId,
    onCreateFolder,
    onSubmit,
    onClose,
}) {
    const [folderId, setFolderId] = useState(machine?.folderId || defaultFolderId || '');
    const [name, setName] = useState(machine?.name || '');
    // null = follow the code suggested for the chosen folder
    const [customCode, setCustomCode] = useState(machine ? machine.code : null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [folderModalOpen, setFolderModalOpen] = useState(false);

    const folder = folders.find((f) => f.id === folderId);
    const suggestedCode = folder ? suggestMachineCode(folder, machines) : '';
    const code = customCode ?? suggestedCode;

    const duplicate = normalizeCode(code)
        ? machines.find(
            (m) =>
                m.id !== machine?.id &&
                normalizeCode(m.code) === normalizeCode(code) &&
                unitKey(m.unit) === unitKey(unit)
        )
        : null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!folder) {
            setError('Please select a folder.');
            return;
        }
        if (!name.trim()) {
            setError('Please enter a machine name.');
            return;
        }
        if (duplicate) return; // already shown under the code
        setBusy(true);
        await onSubmit({ folderId, name: name.trim(), code: code.trim() || suggestedCode, unit });
        setBusy(false);
    };

    const handleCreateFolder = async (values) => {
        const createdId = await onCreateFolder(values);
        if (!createdId) return;
        setFolderId(createdId);
        setError('');
        setFolderModalOpen(false);
    };

    return (
        <>
            <QALabModal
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
                            placeholder={getFolderTheme(folder?.key).example}
                            className={fieldInputClass}
                        />
                    </div>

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

                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>
                            Unit: <strong className="font-semibold text-slate-800">{unitLabel}</strong>
                            {machine ? '' : ' (set automatically)'}
                        </span>
                    </p>

                    {duplicate && (
                        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                            {`"${duplicate.name}" already uses code ${duplicate.code} in this unit. Please enter another code.`}
                        </p>
                    )}
                    {error && <p className="text-xs text-red-600">{error}</p>}

                    <ModalFormActions submitLabel={machine ? 'Save Changes' : 'Add Machine'} busy={busy} onCancel={onClose} />
                </form>
            </QALabModal>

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
