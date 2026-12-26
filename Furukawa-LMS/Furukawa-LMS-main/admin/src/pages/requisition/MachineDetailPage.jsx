import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import MachineFormModal from '../../components/requisition/machine-lab/MachineFormModal';
import MachineBookingLog from '../../components/requisition/machine-lab/MachineBookingLog';
import MachineSlots from '../../components/requisition/machine-lab/MachineSlots';
import { getFolderTheme } from '../../components/requisition/machine-lab/folderTheme';
import LoadStatus from '../../components/requisition/machine-lab/LoadStatus';
import { saveOrAlert, unitKey } from '../../components/requisition/machine-lab/machineLabUtils';
import { useMachineLab, useSaveMachineLab } from '../../components/requisition/machine-lab/useMachineLab';
import useSlotUser from '../../components/requisition/machine-lab/useSlotUser';
import { useDeleteLabMachineMutation } from '../../services/api/MachineLabApi';
import { useGetUnitOptionsQuery } from '../../services/api/UnitApi';

function formatDate(iso) {
    const date = iso ? new Date(iso) : null;
    if (!date || Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** QA Lab — details of one Machine Lab machine, opened from its card. */
export default function MachineDetailPage() {
    const { machineId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { data: unitOptions } = useGetUnitOptionsQuery();
    const { folders, machines, isLoading, error, retry } = useMachineLab();
    const { saveMachine, saveFolder } = useSaveMachineLab();
    const [deleteMachine] = useDeleteLabMachineMutation();
    const { canManage } = useSlotUser();
    const [editing, setEditing] = useState(false);

    const machine = machines.find((m) => m.id === machineId);

    const goBack = () => {
        // Going back in the history keeps the folder, search and unit the user came from
        if (location.state?.fromMachineLab) navigate(-1);
        else navigate(`${location.pathname.split('/machine/')[0]}?tab=machine-lab`, { replace: true });
    };

    const backButton = (
        <button
            type="button"
            onClick={goBack}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
        >
            <ArrowLeft className="w-4 h-4" />
            Back
        </button>
    );

    if (!machine) {
        return (
            <main className="p-2 sm:p-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 flex flex-col items-start gap-4">
                    {backButton}
                    {isLoading || error ? (
                        <LoadStatus error={error} onRetry={retry} />
                    ) : (
                        <div>
                            <h1 className="text-lg font-bold text-slate-900">Machine not found</h1>
                            <p className="mt-1 text-sm text-slate-600">It may have been deleted.</p>
                        </div>
                    )}
                </div>
            </main>
        );
    }

    const { Icon, badge } = getFolderTheme(machine.folderKey);
    const { folderName } = machine;
    const unitLabel =
        (unitOptions?.data || []).find((u) => unitKey(u.name) === unitKey(machine.unit))?.name || machine.unit;
    const details = [
        ['Machine Name', machine.name],
        ['Machine Code', machine.code],
        ['Folder', folderName],
        ['Unit', unitLabel],
        ['Added', formatDate(machine.createdAt)],
        ['Last Updated', formatDate(machine.updatedAt)],
    ];

    const handleSave = async (values) => {
        if (await saveMachine(values, machine.id)) setEditing(false);
    };

    const handleCreateFolder = async (values) => (await saveFolder(values))?.id || null;

    const handleDelete = async () => {
        if (!window.confirm(`Delete "${machine.name}" from Machine Lab?`)) return;
        if (await saveOrAlert(deleteMachine(machine.id))) goBack();
    };

    return (
        <main className="p-2 sm:p-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-6">
                <div className="flex flex-wrap items-center gap-2 pb-4 border-b border-slate-200">
                    <div className="mr-auto">{backButton}</div>
                    {canManage && (
                        <>
                            <button
                                type="button"
                                onClick={() => setEditing(true)}
                                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                                <Pencil className="w-4 h-4" />
                                Edit / Move
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                className="px-3.5 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                                <Trash2 className="w-4 h-4" />
                                Delete
                            </button>
                        </>
                    )}
                </div>

                <div className="flex items-center gap-4 py-6">
                    <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center flex-shrink-0 ${badge}`}>
                        <Icon className="w-7 h-7" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 break-words">{machine.name}</h1>
                        <p className="mt-0.5 text-sm text-slate-600">
                            {[machine.code, folderName, unitLabel].filter(Boolean).join(', ')}
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                    <section aria-labelledby="machine-details-title" className="lg:col-span-2 min-w-0">
                        <h2 id="machine-details-title" className="text-base font-bold text-slate-900">Machine details</h2>
                        <dl className="mt-3 grid grid-cols-2 gap-x-6 border-t border-slate-200">
                            {details.map(([label, value]) => (
                                <div key={label} className="py-4 border-b border-slate-100 min-w-0">
                                    <dt className="text-sm text-slate-600">{label}</dt>
                                    <dd className="mt-1 text-base font-semibold text-slate-900 break-words">{value || '-'}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                    <div className="lg:col-span-3 min-w-0">
                        <MachineBookingLog key={machine.id} machineId={machine.id} />
                    </div>
                </div>

                <section aria-labelledby="machine-slots-title" className="mt-8">
                    <h2 id="machine-slots-title" className="text-base font-bold text-slate-900">Time slots</h2>
                    <div className="mt-3 pt-5 border-t border-slate-200">
                        <MachineSlots key={machine.id} machineId={machine.id} unit={unitLabel} />
                    </div>
                </section>
            </div>

            {editing && (
                <MachineFormModal
                    machine={machine}
                    machines={machines}
                    folders={folders}
                    unit={machine.unit}
                    unitLabel={unitLabel}
                    onCreateFolder={handleCreateFolder}
                    onSubmit={handleSave}
                    onClose={() => setEditing(false)}
                />
            )}
        </main>
    );
}
