import React, { useEffect } from "react";
import { useSelector } from "react-redux";
import { IconBuildingFactory2, IconChevronDown, IconCheck } from "@tabler/icons-react";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/common/ui/dropdown-menu.jsx";
import { useGetUnitOptionsQuery } from "@/services/api/UnitApi.js";
import { isSuperAdminUser } from "@/constants/navigation/pageRegistry.js";
import { useActiveUnitId, setActiveUnitId } from "@/utils/activeUnit.js";

const pillClass = "inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 max-w-[11rem]";

/**
 * Header unit indicator.
 *   - SuperAdmin: a switcher (All units / one unit). The choice is sent as X-Active-Unit-Id on
 *     every request; the page reloads so every screen and cache picks it up at once.
 *   - Everyone else: a read-only badge with their own unit. No switching.
 */
const UnitBadgeOrSwitcher = ({ className = "" }) => {
    const user = useSelector((state) => state.auth.user);
    const isSuperAdmin = isSuperAdminUser(user);
    const activeUnitId = useActiveUnitId();
    // The profile already carries unitName; only ask the server when it doesn't (or for the switcher list).
    const { data, error } = useGetUnitOptionsQuery(undefined, { skip: !user || (!isSuperAdmin && !!user?.unitName) });
    const options = data?.data || [];

    // The selected unit was deleted: the server answers 404 to every request carrying it.
    // Drop the selection and reload instead of leaving the SuperAdmin on broken pages.
    useEffect(() => {
        if (isSuperAdmin && activeUnitId !== null && error?.status === 404) {
            setActiveUnitId(null);
            window.location.reload();
        }
    }, [isSuperAdmin, activeUnitId, error]);

    if (!user) return null;

    if (!isSuperAdmin) {
        const name = user.unitName || options[0]?.name;
        if (!name) return null;
        return (
            <span className={`${pillClass} ${className}`} title={`Your unit: ${name}`}>
                <IconBuildingFactory2 size={14} className="shrink-0" />
                <span className="truncate">{name}</span>
            </span>
        );
    }

    const active = options.find((u) => u.id === activeUnitId);
    const choose = (unitId) => {
        if ((unitId ?? null) === (activeUnitId ?? null)) return;
        setActiveUnitId(unitId);
        window.location.reload();
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button type="button" className={`${pillClass} hover:bg-blue-100 transition-colors ${className}`} title="Choose which unit to view">
                    <IconBuildingFactory2 size={14} className="shrink-0" />
                    <span className="truncate">{active ? active.name : "All units"}</span>
                    <IconChevronDown size={12} className="shrink-0" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="text-xs text-gray-500">View data of</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => choose(null)} className="flex items-center justify-between">
                    All units {activeUnitId === null && <IconCheck size={14} />}
                </DropdownMenuItem>
                {options.map((u) => (
                    <DropdownMenuItem key={u.id} onClick={() => choose(u.id)} className="flex items-center justify-between">
                        {u.name} {activeUnitId === u.id && <IconCheck size={14} />}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

export default UnitBadgeOrSwitcher;
