import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    IconArrowLeft, IconBuildingFactory2, IconLoader, IconPencil, IconArrowsExchange, IconUserPlus,
    IconAlertTriangle, IconEye, IconSitemap, IconUsers, IconShieldCheck,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/common/ui/tabs.jsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/tables/primitives/table.jsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/common/ui/dialog.jsx";
import { Button } from "@/components/common/ui/button.jsx";
import { Badge } from "@/components/common/ui/badge.jsx";
import { Label } from "@/components/forms/primitives/label.jsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/forms/primitives/select.jsx";
import {
    useGetUnitQuery, useGetUnitOptionsQuery, usePreviewDepartmentMoveMutation, useMoveDepartmentMutation,
} from "@/services/api/UnitApi.js";
import { setActiveUnitId } from "@/utils/activeUnit.js";
import UnitFormModal from "./components/UnitFormModal.jsx";

const Info = ({ label, children }) => (
    <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-sm text-gray-900">{children || "—"}</p>
    </div>
);

/**
 * Two-step department move: preview (dry run) shows how many users move and who blocks the move,
 * then the SuperAdmin confirms. Nothing changes until "Move".
 */
const MoveDepartmentDialog = ({ department, currentUnitId, onClose }) => {
    const { data: optionsRes } = useGetUnitOptionsQuery();
    const targets = (optionsRes?.data || []).filter((u) => u.id !== currentUnitId);
    const [targetId, setTargetId] = useState("");
    const [preview, setPreview] = useState(null);
    const [previewMove, { isLoading: isPreviewing }] = usePreviewDepartmentMoveMutation();
    const [moveDepartment, { isLoading: isMoving }] = useMoveDepartmentMutation();

    const runPreview = async (value) => {
        setTargetId(value);
        setPreview(null);
        try {
            const res = await previewMove({ unitId: value, departmentId: department.id }).unwrap();
            setPreview(res.data);
        } catch (err) {
            toast.error(err?.data?.message || "Could not preview the move");
        }
    };

    const confirmMove = async () => {
        try {
            const res = await moveDepartment({ unitId: targetId, departmentId: department.id }).unwrap();
            toast.success(res?.message || "Department moved");
            onClose();
        } catch (err) {
            if (err?.data?.data?.conflicts) setPreview(err.data.data);
            toast.error(err?.data?.message || "Could not move the department");
        }
    };

    const blocked = (preview?.conflicts?.length || 0) > 0;

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogHeader><DialogTitle>Move "{department.name}" to another unit</DialogTitle></DialogHeader>
                <div className="space-y-4 py-2">
                    <div className="space-y-1">
                        <Label>Move to</Label>
                        <Select value={targetId} onValueChange={runPreview}>
                            <SelectTrigger><SelectValue placeholder="Select a unit" /></SelectTrigger>
                            <SelectContent>
                                {targets.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>

                    {isPreviewing && (
                        <p className="text-sm text-gray-500 flex items-center gap-2"><IconLoader size={14} className="animate-spin" /> Checking…</p>
                    )}

                    {preview && !blocked && (
                        <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
                            {preview.usersToMove} user(s) in this department will move to <strong>{preview.targetUnit?.name}</strong> with it.
                            Its sections, lines and machines move too.
                        </div>
                    )}

                    {blocked && (
                        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
                            <p className="flex items-center gap-2 font-medium">
                                <IconAlertTriangle size={16} /> {preview.conflicts.length} user(s) also belong to other departments of this unit.
                            </p>
                            <p>Remove those other departments from them first, or they would end up split between two units.</p>
                            <ul className="max-h-40 overflow-auto list-disc pl-5">
                                {preview.conflicts.map((c) => (
                                    <li key={c.id}>{c.fullName} ({c.empId || c.userName})</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={confirmMove} disabled={!preview || blocked || isMoving || isPreviewing}>
                        {isMoving && <IconLoader size={14} className="animate-spin mr-1" />} Move
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

/** SuperAdmin only. One unit: overview, its departments (with move) and its admins. */
const UnitDetail = () => {
    const { unitId } = useParams();
    const navigate = useNavigate();
    const { data, isLoading, isError, error } = useGetUnitQuery(unitId);
    const [editOpen, setEditOpen] = useState(false);
    const [moveTarget, setMoveTarget] = useState(null);

    const unit = data?.data?.unit;
    const departments = useMemo(() => data?.data?.departments || [], [data]);
    const admins = data?.data?.admins || [];
    const totalDeptUsers = useMemo(() => departments.reduce((sum, d) => sum + Number(d.userCount || 0), 0), [departments]);

    const viewAsUnit = () => {
        setActiveUnitId(unit.id);
        toast.success(`Now viewing ${unit.name}`);
        // Full reload so every page and cache picks up the new unit, not only RTK Query ones.
        window.location.assign("/admin");
    };

    if (isLoading) {
        return <div className="flex items-center justify-center py-24 text-gray-400"><IconLoader size={24} className="animate-spin mr-2" /> Loading...</div>;
    }
    if (isError || !unit) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-6">
                <IconAlertTriangle className="w-12 h-12 text-red-500 mb-3" />
                <p className="text-gray-700">{error?.data?.message || "Unit not found."}</p>
                <Button variant="outline" className="mt-4" onClick={() => navigate("/admin/units")}>Back to units</Button>
            </div>
        );
    }

    return (
        <div className="p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" onClick={() => navigate("/admin/units")} className="p-0 h-auto hover:bg-transparent">
                        <IconArrowLeft className="w-6 h-6 text-gray-600" />
                    </Button>
                    <IconBuildingFactory2 size={28} className="text-blue-600" />
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                            {unit.name}
                            <Badge variant="outline" className={unit.isActive ? "border-green-300 text-green-700 bg-green-50" : "border-gray-300 text-gray-500 bg-gray-50"}>
                                {unit.isActive ? "Active" : "Inactive"}
                            </Badge>
                            {unit.isDefault && <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50">Default</Badge>}
                        </h1>
                        <p className="text-sm text-gray-500 font-mono">{unit.code}</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={viewAsUnit} disabled={!unit.isActive} className="flex items-center gap-2">
                        <IconEye size={16} /> View the app as this unit
                    </Button>
                    <Button variant="outline" onClick={() => setEditOpen(true)} className="flex items-center gap-2">
                        <IconPencil size={16} /> Edit
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="departments">
                <TabsList>
                    <TabsTrigger value="departments"><IconSitemap size={14} className="mr-1" /> Departments ({departments.length})</TabsTrigger>
                    <TabsTrigger value="admins"><IconShieldCheck size={14} className="mr-1" /> Admins ({admins.length})</TabsTrigger>
                    <TabsTrigger value="overview"><IconUsers size={14} className="mr-1" /> Overview</TabsTrigger>
                </TabsList>

                <TabsContent value="departments">
                    <div className="rounded-lg border bg-white shadow-sm overflow-hidden mt-4">
                        {departments.length === 0 ? (
                            <p className="py-12 text-center text-sm text-gray-400">No departments in this unit yet. Its admin can create them, or move one here from another unit.</p>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-gray-50">
                                        <TableHead>Department</TableHead>
                                        <TableHead>Code</TableHead>
                                        <TableHead className="text-center">Active users</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {departments.map((d) => (
                                        <TableRow key={d.id}>
                                            <TableCell className="font-medium text-gray-900">{d.name}</TableCell>
                                            <TableCell className="text-gray-600">{d.uniCode || "—"}</TableCell>
                                            <TableCell className="text-center">{d.userCount}</TableCell>
                                            <TableCell className="text-right">
                                                <Button variant="ghost" size="sm" onClick={() => setMoveTarget(d)} className="text-gray-600 hover:text-blue-600">
                                                    <IconArrowsExchange size={16} className="mr-1" /> Move to another unit
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="admins">
                    <div className="flex justify-end mt-4 mb-2">
                        <Button onClick={() => navigate(`/superadmin/add-admin?unitId=${unit.id}`)} className="flex items-center gap-2" disabled={!unit.isActive}>
                            <IconUserPlus size={16} /> Create admin for {unit.name}
                        </Button>
                    </div>
                    <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
                        {admins.length === 0 ? (
                            <p className="py-12 text-center text-sm text-gray-400">This unit has no admin yet.</p>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow className="bg-gray-50">
                                        <TableHead>Name</TableHead>
                                        <TableHead>Username</TableHead>
                                        <TableHead>Email</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead>Last login</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {admins.map((a) => (
                                        <TableRow key={a.id}>
                                            <TableCell className="font-medium text-gray-900">{a.fullName}</TableCell>
                                            <TableCell className="text-gray-600">{a.userName}</TableCell>
                                            <TableCell className="text-gray-600">{a.email || "—"}</TableCell>
                                            <TableCell className="text-gray-600">{a.status}</TableCell>
                                            <TableCell className="text-gray-600">{a.lastLogin ? format(new Date(a.lastLogin), "dd MMM yyyy, HH:mm") : "—"}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="overview">
                    <div className="rounded-lg border bg-white shadow-sm p-6 mt-4 grid grid-cols-2 md:grid-cols-3 gap-6">
                        <Info label="Code">{unit.code}</Info>
                        <Info label="Short name">{unit.shortName}</Info>
                        <Info label="Location">{unit.location}</Info>
                        <Info label="Old unit value">{unit.legacyUserUnit}</Info>
                        <Info label="Departments">{unit.departmentCount}</Info>
                        <Info label="Active users">{unit.userCount}</Info>
                        <Info label="Admins">{unit.adminCount}</Info>
                        <Info label="Users in its departments">{totalDeptUsers}</Info>
                        <Info label="Created">{unit.createdAt ? format(new Date(unit.createdAt), "dd MMM yyyy") : null}</Info>
                        <div className="col-span-2 md:col-span-3"><Info label="Description">{unit.description}</Info></div>
                    </div>
                </TabsContent>
            </Tabs>

            <UnitFormModal open={editOpen} onOpenChange={setEditOpen} unit={unit} />
            {moveTarget && <MoveDepartmentDialog department={moveTarget} currentUnitId={unit.id} onClose={() => setMoveTarget(null)} />}
        </div>
    );
};

export default UnitDetail;
