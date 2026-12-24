import { Pencil, Trash2 } from 'lucide-react';

/** Edit / delete icon buttons, layered above a card's full-size open button. */
export default function CardActions({ name, onEdit, onDelete }) {
    return (
        <div className="relative z-10 flex items-center gap-0.5 flex-shrink-0">
            <button
                type="button"
                onClick={onEdit}
                aria-label={`Edit ${name}`}
                title="Edit"
                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
            >
                <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
                type="button"
                onClick={onDelete}
                aria-label={`Delete ${name}`}
                title="Delete"
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
            >
                <Trash2 className="w-3.5 h-3.5" />
            </button>
        </div>
    );
}
