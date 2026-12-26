import { useState } from 'react';
import QALabModal, { ModalFormActions, fieldInputClass, fieldLabelClass } from './QALabModal';

/**
 * Create a requisition, or edit one when `item` is given. Department and section are not asked:
 * they come from the user who creates the requisition.
 */
export default function RequisitionFormModal({ item, subtitle, onSubmit, onClose }) {
    const [name, setName] = useState(item?.topic || item?.requisitionName || item?.requisition_name || '');
    const [description, setDescription] = useState(item?.description || '');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving) return;
        if (!name.trim()) {
            setError('Please enter Requisition Details.');
            return;
        }
        setSaving(true);
        try {
            await onSubmit({ name: name.trim(), description: description.trim() });
        } finally {
            setSaving(false);
        }
    };

    return (
        <QALabModal title={item ? 'Edit Requisition' : 'Add New Requisition'} subtitle={subtitle} onClose={onClose}>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
                <div>
                    <label htmlFor="requisition-details" className={fieldLabelClass}>Requisition Details *</label>
                    <input
                        id="requisition-details"
                        type="text"
                        autoFocus
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value);
                            setError('');
                        }}
                        placeholder="Enter Requisition Details"
                        className={fieldInputClass}
                    />
                    {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
                </div>
                <div>
                    <label htmlFor="requisition-description" className={fieldLabelClass}>Description (Optional)</label>
                    <textarea
                        id="requisition-description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        rows={4}
                        placeholder="Enter description or testing objectives..."
                        className={fieldInputClass}
                    />
                </div>
                <ModalFormActions
                    submitLabel={saving ? 'Saving...' : item ? 'Save Changes' : 'Create & Open Checksheet'}
                    busy={saving}
                    onCancel={onClose}
                />
            </form>
        </QALabModal>
    );
}
