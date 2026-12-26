import { Building2, Check, ChevronDown, Layers } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/common/ui/dropdown-menu.jsx';

const ALL_UNITS = 'All Units';

/** Unit picker for the QA-LAB pages, styled to sit next to PillTabs. A single unit has nothing to choose. */
export default function UnitSelect({ units, value, onChange }) {
    const options = units.length > 1 ? [...units, ALL_UNITS] : units;
    const shell =
        'inline-flex items-center gap-2 h-10 pl-1.5 pr-3.5 rounded-xl border border-slate-200/90 bg-slate-100 text-xs sm:text-sm font-semibold text-slate-900';
    const face = (
        <>
            <span className="w-7 h-7 rounded-lg bg-white shadow-sm text-blue-600 flex items-center justify-center flex-shrink-0">
                <Building2 className="w-4 h-4" />
            </span>
            <span className="truncate max-w-40">{value || 'Select Unit'}</span>
        </>
    );

    if (options.length === 1 && options[0] === value) {
        return <span className={shell} title={`Your unit: ${value}`}>{face}</span>;
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    id="select-plant-dropdown-btn"
                    aria-label={`Unit: ${value || 'none selected'}`}
                    className={`group ${shell} hover:border-blue-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
                >
                    {face}
                    <ChevronDown className="w-4 h-4 text-slate-400 transition-transform duration-150 group-data-[state=open]:rotate-180" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={6} className="w-56 p-1.5 rounded-xl border-slate-200 bg-white shadow-lg">
                {options.map((unit) => {
                    const isSelected = unit === value;
                    const Icon = unit === ALL_UNITS ? Layers : Building2;
                    return (
                        <DropdownMenuItem
                            key={unit}
                            onSelect={() => onChange(unit)}
                            className={`gap-2.5 px-3 py-2 rounded-lg text-sm font-medium cursor-pointer focus:bg-slate-100 ${
                                isSelected ? 'bg-blue-50 text-blue-700 focus:bg-blue-50 focus:text-blue-700' : 'text-slate-700'
                            }`}
                        >
                            <Icon className={`w-4 h-4 ${isSelected ? 'text-blue-600' : 'text-slate-400'}`} />
                            <span className="flex-1 truncate">{unit}</span>
                            {isSelected && <Check className="w-4 h-4 text-blue-600" />}
                        </DropdownMenuItem>
                    );
                })}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
