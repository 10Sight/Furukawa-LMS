import CardActions from './CardActions';
import { getFolderTheme } from './folderTheme';
import { unitKey } from './machineLabUtils';

/**
 * `folderName` is only passed where machines from several folders are listed together.
 * Without `canManage` the machine can only be opened.
 */
export default function MachineCard({ machine, unitLabel, folderName, canManage, onOpen, onEdit, onDelete }) {
    const { Icon, badge } = getFolderTheme(machine.folderKey);

    return (
        <div className="relative rounded-2xl border border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm transition-all p-4 flex flex-col justify-between gap-3">
            <button
                type="button"
                onClick={onOpen}
                aria-label={`View ${machine.name}`}
                className="absolute inset-0 rounded-2xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
            <div className="flex items-start justify-between gap-2">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${badge}`}>
                    <Icon className="w-5 h-5" />
                </div>
                <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                        unitKey(machine.unit) === 'bawal'
                            ? 'bg-sky-50 text-sky-700 border-sky-200/80'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                    }`}
                >
                    {unitLabel}
                </span>
            </div>
            <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider truncate">
                        {machine.code}
                    </p>
                    <h4 className="text-sm font-bold text-slate-900 mt-0.5 truncate" title={machine.name}>
                        {machine.name}
                    </h4>
                    {folderName && <p className="text-xs text-slate-500 mt-0.5 truncate">in {folderName}</p>}
                </div>
                {canManage && <CardActions name={machine.name} onEdit={onEdit} onDelete={onDelete} />}
            </div>
        </div>
    );
}
