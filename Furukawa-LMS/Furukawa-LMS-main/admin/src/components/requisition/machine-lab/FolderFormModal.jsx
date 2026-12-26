import { useState } from 'react';
import QALabModal, { ModalFormActions, fieldInputClass, fieldLabelClass } from '../QALabModal';
import { normalizeCode, suggestCodePrefix } from './machineLabUtils';

/** Create a folder, or edit one when `folder` is given. `onSubmit` may return a promise. */
export default function FolderFormModal({ folder, folders, onSubmit, onClose }) {
    const [name, setName] = useState(folder?.name || '');
    // null = follow the prefix suggested from the folder name
    const [customPrefix, setCustomPrefix] = useState(folder?.codePrefix ?? null);
    const [description, setDescription] = useState(folder?.description || '');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const prefix = customPrefix ?? suggestCodePrefix(name);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) {
            setError('Please enter a folder name.');
            return;
        }
        const taken = folders.some(
            (f) => f.id !== folder?.id && f.name.trim().toLowerCase() === trimmed.toLowerCase()
        );
        if (taken) {
            setError(`A folder named "${trimmed}" already exists.`);
            return;
        }
        setBusy(true);
        await onSubmit({
            name: trimmed,
            codePrefix: normalizeCode(prefix) || suggestCodePrefix(trimmed) || 'MC',
            description: description.trim(),
        });
        setBusy(false);
    };

    return (
        <QALabModal
            title={folder ? 'Edit Folder' : 'New Folder'}
            subtitle="Folders group machines in QA Machine Lab"
            onClose={onClose}
        >
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
                <div>
                    <label htmlFor="ml-folder-name" className={fieldLabelClass}>Folder Name *</label>
                    <input
                        id="ml-folder-name"
                        type="text"
                        autoFocus
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value);
                            setError('');
                        }}
                        placeholder="e.g. Electrical Testers"
                        className={fieldInputClass}
                    />
                    {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
                </div>
                <div>
                    <label htmlFor="ml-folder-prefix" className={fieldLabelClass}>Code Prefix</label>
                    <input
                        id="ml-folder-prefix"
                        type="text"
                        maxLength={4}
                        value={prefix}
                        onChange={(e) => setCustomPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                        placeholder="ET"
                        className={fieldInputClass}
                    />
                    <p className="text-xs text-slate-500 mt-1">
                        New machine codes will look like {prefix || 'ET'}-01.
                    </p>
                </div>
                <div>
                    <label htmlFor="ml-folder-description" className={fieldLabelClass}>Description</label>
                    <input
                        id="ml-folder-description"
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Optional short note"
                        className={fieldInputClass}
                    />
                </div>
                <ModalFormActions submitLabel={folder ? 'Save Changes' : 'Create Folder'} busy={busy} onCancel={onClose} />
            </form>
        </QALabModal>
    );
}
