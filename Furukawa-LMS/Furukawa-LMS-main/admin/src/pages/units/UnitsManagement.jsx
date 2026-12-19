import React, { useDeferredValue, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    IconBuildingFactory2, IconPlus, IconPencil, IconTrash, IconLoader, IconSearch,
    IconPlayerPause, IconPlayerPlay, IconUsers, IconSitemap, IconShieldCheck, IconAlertTriangle,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/tables/primitives/table.jsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/common/ui/dialog.jsx";
import { Button } from "@/components/common/ui/button.jsx";
import { Badge } from "@/components/common/ui/badge.jsx";
import { Input } from "@/components/forms/primitives/input.jsx";
import { useGetUnitsQuery, useSetUnitStatusMutation, useDeleteUnitMutation } from "@/services/api/UnitApi.js";
import UnitFormModal from "./components/UnitFormModal.jsx";

const StatCard = ({ icon, label, value, tone }) => (
    <div className="rounded-lg border bg-white p-4 shadow-sm flex items-center gap-3">
        <div className={`rounded-md p-2 ${tone}`}>{icon}</div>
        <div>
            <p className="text-xs text-gray-500">{label}</p>
            <p className="text-xl font-semibold text-gray-900">{value}</p>
        </div>
    </div>
);

/** SuperAdmin only (route guard + API). Lists every unit with counts and actions. */
const UnitsManagement = () => {
    const navigate = useNavigate();
    const { data, isLoading, isError, error } = useGetUnitsQuery();
    const [setUnitStatus, { isLoading: isToggling }] = useSetUnitStatusMutation();
    const [deleteUnit, { isLoading: isDeleting }] = useDeleteUnitMutation();

    const [formOpen, setFormOpen] = useState(false);
    const [editTarget, setEditTarget] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [search, setSearch] = useState("");
    // Keeps typing responsive: filtering runs at lower priority than the input update.
    const deferredSearch = useDeferredValue(search);

    const units = useMemo(() => data?.data?.units || [], [data]);
    const summary = data?.data?.summary;

    const visibleUnits = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        if (!q) return units;
        return units.filter((u) => [u.name, u.code, u.shortName, u.location].some((v) => v && v.toLowerCase().includes(q)));
    }, [units, deferredSearch]);

    const openCreate = () => { setEditTarget(null); setFormOpen(true); };
    const openEdit = (e, unit) => { e.stopPropagation(); setEditTarget(unit); setFormOpen(true); };

    const toggleActive = async (e, unit) => {
        e.stopPropagation();
        try {
            await setUnitStatus({ id: unit.id, isActive: !unit.isActive }).unwrap();
            toast.success(unit.isActive ? `${unit.name} deactivated` : `${unit.name} activated`);
        } catch (err) {
            toast.error(err?.data?.message || "Could not change the status");
        }
    };

    const confirmDelete = async () => {
        try {
            await deleteUnit(deleteTarget.id).unwrap();
            toast.success(`${deleteTarget.name} deleted`);
            setDeleteTarget(null);
        } catch (err) {
            toast.error(err?.data?.message || "Could not delete the unit");
        }
    };

    if (isError) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-6">
                <IconAlertTriangle className="w-12 h-12 text-red-500 mb-3" />
                <p className="text-gray-700">{error?.data?.message || error?.message || "Could not load units."}</p>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                    <IconBuildingFactory2 size={28} className="text-blue-600" />
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Units</h1>
                        <p className="text-sm text-gray-500">Plants and their departments, users and admins</p>
                    </div>
                </div>
                <Button onClick={openCreate} className="flex items-center gap-2">
                    <IconPlus size={16} /> New Unit
                </Button>
            </div>

            {summary && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard icon={<IconBuildingFactory2 size={20} />} label="Units (active / total)" value={`${summary.activeUnits} / ${summary.totalUnits}`} tone="bg-blue-50 text-blue-600" />
                    <StatCard icon={<IconSitemap size={20} />} label="Departments" value={summary.totalDepartments} tone="bg-violet-50 text-violet-600" />
                    <StatCard icon={<IconUsers size={20} />} label="Active users" value={summary.totalUsers} tone="bg-emerald-50 text-emerald-600" />
                    <StatCard icon={<IconShieldCheck size={20} />} label="Unit admins" value={summary.totalAdmins} tone="bg-amber-50 text-amber-600" />
                </div>
            )}
            {summary?.usersWithoutUnit > 0 && (
                <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800">
                    {summary.usersWithoutUnit} user(s) have no unit. They will be linked to the default unit on the next server start.
                </div>
            )}

            <div className="relative max-w-sm">
                <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search units" className="pl-9" />
            </div>

            <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
                {isLoading ? (
                    <div className="flex items-center justify-center py-16 text-gray-400">
                        <IconLoader size={24} className="animate-spin mr-2" /> Loading...
                    </div>
                ) : visibleUnits.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-2">
                        <IconBuildingFactory2 size={40} strokeWidth={1.2} />
                        <p className="text-sm">{units.length === 0 ? 'No units yet. Click "New Unit" to add one.' : "No unit matches the search."}</p>
                    </div>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-gray-50">
                                <TableHead>Code</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Location</TableHead>
                                <TableHead className="text-center">Departments</TableHead>
                                <TableHead className="text-center">Users</TableHead>
                                <TableHead className="text-center">Admins</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {visibleUnits.map((u) => {
                                const canDelete = !u.isDefault && u.userCount === 0 && u.departmentCount === 0;
                                return (
                                    <TableRow key={u.id} className="cursor-pointer hover:bg-blue-50 transition-colors" onClick={() => navigate(`/admin/units/${u.id}`)}>
                                        <TableCell className="font-mono text-sm text-gray-700">{u.code}</TableCell>
                                        <TableCell className="font-medium text-gray-900">
                                            {u.name}
                                            {u.shortName && <span className="ml-2 text-xs text-gray-400">{u.shortName}</span>}
                                            {u.isDefault && <Badge variant="outline" className="ml-2 border-blue-300 text-blue-700 bg-blue-50">Default</Badge>}
                                        </TableCell>
                                        <TableCell className="text-gray-600">{u.location || "—"}</TableCell>
                                        <TableCell className="text-center">{u.departmentCount}</TableCell>
                                        <TableCell className="text-center">{u.userCount}</TableCell>
                                        <TableCell className="text-center">{u.adminCount}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={u.isActive ? "border-green-300 text-green-700 bg-green-50" : "border-gray-300 text-gray-500 bg-gray-50"}>
                                                {u.isActive ? "Active" : "Inactive"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <button onClick={(e) => openEdit(e, u)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600" title="Edit">
                                                    <IconPencil size={16} />
                                                </button>
                                                <button
                                                    onClick={(e) => toggleActive(e, u)}
                                                    disabled={isToggling || (u.isDefault && u.isActive)}
                                                    className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-amber-600 disabled:opacity-30 disabled:cursor-not-allowed"
                                                    title={u.isDefault && u.isActive ? "The default unit can't be deactivated" : u.isActive ? "Deactivate" : "Activate"}
                                                >
                                                    {u.isActive ? <IconPlayerPause size={16} /> : <IconPlayerPlay size={16} />}
                                                </button>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); setDeleteTarget(u); }}
                                                    disabled={!canDelete}
                                                    className="p-1.5 rounded hover:bg-red-50 text-gray-500 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                                                    title={canDelete ? "Delete" : u.isDefault ? "The default unit can't be deleted" : "Move its users and departments out first"}
                                                >
                                                    <IconTrash size={16} />
                                                </button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                )}
            </div>

            <UnitFormModal open={formOpen} onOpenChange={setFormOpen} unit={editTarget} />

            <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <DialogContent className="max-w-sm">
                    <DialogHeader><DialogTitle>Delete unit</DialogTitle></DialogHeader>
                    <p className="text-sm text-gray-600 py-2">
                        Delete <strong>{deleteTarget?.name}</strong>? It has no users or departments. This can't be undone from the app.
                    </p>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
                        <Button variant="destructive" onClick={confirmDelete} disabled={isDeleting}>
                            {isDeleting && <IconLoader size={14} className="animate-spin mr-1" />} Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default UnitsManagement;
