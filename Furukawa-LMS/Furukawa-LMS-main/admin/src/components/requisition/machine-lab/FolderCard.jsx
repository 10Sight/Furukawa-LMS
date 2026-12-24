import { ArrowRight } from 'lucide-react';
import CardActions from './CardActions';
import { getFolderTheme } from './folderTheme';

/** `machines` are the folder's machines in the selected unit; `unitCounts` is [label, count][]. */
export default function FolderCard({ folder, machines, unitCounts, matchCount, onOpen, onEdit, onDelete }) {
    const { Icon, badge } = getFolderTheme(folder.id);
    const preview = machines.slice(0, 3).map((m) => m.name).join(', ');

    return (
        <div className="relative rounded-2xl border border-slate-200 bg-white hover:border-blue-300 hover:shadow-sm transition-all p-4 flex flex-col gap-3">
            <button
                type="button"
                onClick={onOpen}
                aria-label={`Open folder ${folder.name}`}
                className="absolute inset-0 rounded-2xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
            <div className="flex items-start justify-between gap-2">
                <div className={`w-11 h-11 rounded-xl border flex items-center justify-center flex-shrink-0 ${badge}`}>
                    <Icon className="w-5 h-5" />
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap">
                    {machines.length} {machines.length === 1 ? 'Machine' : 'Machines'}
                </span>
            </div>

            <div className="flex-1 min-w-0">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 break-words">{folder.name}</h4>
                {folder.description && (
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{folder.description}</p>
                )}
                <p className="text-xs text-slate-600 mt-2 truncate">
                    {preview || <span className="text-slate-400">No machines added yet</span>}
                </p>
                {unitCounts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                        {unitCounts.map(([label, count]) => (
                            <span
                                key={label}
                                className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-600"
                            >
                                {label}: {count}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            <div className="flex items-center justify-between gap-2 min-h-7 pt-2 border-t border-slate-100">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                    {matchCount > 0 ? `${matchCount} ${matchCount === 1 ? 'match' : 'matches'}` : 'Open Folder'}
                    <ArrowRight className="w-3.5 h-3.5" />
                </span>
                {!folder.isDefault && <CardActions name={folder.name} onEdit={onEdit} onDelete={onDelete} />}
            </div>
        </div>
    );
}
