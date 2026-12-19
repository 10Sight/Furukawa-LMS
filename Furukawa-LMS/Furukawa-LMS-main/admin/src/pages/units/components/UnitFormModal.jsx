import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/common/ui/dialog.jsx";
import { Button } from "@/components/common/ui/button.jsx";
import { Input } from "@/components/forms/primitives/input.jsx";
import { Label } from "@/components/forms/primitives/label.jsx";
import { Textarea } from "@/components/forms/primitives/textarea.jsx";
import { IconLoader } from "@tabler/icons-react";
import { toast } from "sonner";
import { useCreateUnitMutation, useUpdateUnitMutation } from "@/services/api/UnitApi.js";

const emptyForm = { code: "", name: "", shortName: "", location: "", legacyUserUnit: "", description: "" };
const CODE_PATTERN = /^[A-Z0-9_]{2,50}$/;

/** Create / edit a unit. `unit` = null to create. */
const UnitFormModal = ({ open, onOpenChange, unit }) => {
    const [form, setForm] = useState(emptyForm);
    const [errors, setErrors] = useState({});
    const [createUnit, { isLoading: isCreating }] = useCreateUnitMutation();
    const [updateUnit, { isLoading: isUpdating }] = useUpdateUnitMutation();
    const isEdit = !!unit;
    const saving = isCreating || isUpdating;

    useEffect(() => {
        if (!open) return;
        setErrors({});
        setForm(unit ? {
            code: unit.code || "",
            name: unit.name || "",
            shortName: unit.shortName || "",
            location: unit.location || "",
            legacyUserUnit: unit.legacyUserUnit || "",
            description: unit.description || "",
        } : emptyForm);
    }, [open, unit]);

    const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

    const validate = () => {
        const errs = {};
        if (!isEdit && !CODE_PATTERN.test(form.code.trim().toUpperCase())) {
            errs.code = "2-50 characters: capital letters, digits or _ (e.g. GUJRAT)";
        }
        if (!form.name.trim()) errs.name = "Name is required";
        return errs;
    };

    const handleSave = async () => {
        const errs = validate();
        if (Object.keys(errs).length > 0) { setErrors(errs); return; }
        const payload = {
            name: form.name.trim(),
            shortName: form.shortName.trim(),
            location: form.location.trim(),
            legacyUserUnit: form.legacyUserUnit.trim(),
            description: form.description.trim(),
        };
        try {
            if (isEdit) {
                await updateUnit({ id: unit.id, ...payload }).unwrap();
                toast.success("Unit updated");
            } else {
                await createUnit({ ...payload, code: form.code.trim().toUpperCase() }).unwrap();
                toast.success("Unit created");
            }
            onOpenChange(false);
        } catch (err) {
            toast.error(err?.data?.message || err?.message || "Could not save the unit");
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>{isEdit ? `Edit ${unit.name}` : "New Unit"}</DialogTitle>
                </DialogHeader>
                <div className="grid grid-cols-2 gap-4 py-2">
                    <div className="space-y-1">
                        <Label htmlFor="unit-code">Code <span className="text-red-500">*</span></Label>
                        <Input
                            id="unit-code"
                            value={form.code}
                            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                            placeholder="GUJRAT"
                            disabled={isEdit}
                        />
                        {isEdit
                            ? <p className="text-xs text-gray-400">The code can't be changed.</p>
                            : errors.code && <p className="text-xs text-red-500">{errors.code}</p>}
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="unit-name">Name <span className="text-red-500">*</span></Label>
                        <Input id="unit-name" value={form.name} onChange={set("name")} placeholder="Gujrat" />
                        {errors.name && <p className="text-xs text-red-500">{errors.name}</p>}
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="unit-short">Short name</Label>
                        <Input id="unit-short" value={form.shortName} onChange={set("shortName")} placeholder="GJ" maxLength={20} />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="unit-location">Location</Label>
                        <Input id="unit-location" value={form.location} onChange={set("location")} placeholder="City / address" />
                    </div>
                    <div className="space-y-1 col-span-2">
                        <Label htmlFor="unit-legacy">Old unit value (optional)</Label>
                        <Input id="unit-legacy" value={form.legacyUserUnit} onChange={set("legacyUserUnit")} placeholder="UNIT_2" />
                        <p className="text-xs text-gray-400">Users whose old "unit" field has this value are linked to this unit.</p>
                    </div>
                    <div className="space-y-1 col-span-2">
                        <Label htmlFor="unit-desc">Description</Label>
                        <Textarea id="unit-desc" value={form.description} onChange={set("description")} rows={2} />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={handleSave} disabled={saving}>
                        {saving && <IconLoader size={14} className="animate-spin mr-1" />}
                        {isEdit ? "Save" : "Create"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default UnitFormModal;
