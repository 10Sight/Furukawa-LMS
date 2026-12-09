import React, { useEffect, useState } from "react";
import { Loader2, Repeat } from "lucide-react";
import { toast } from "sonner";
import { fetchCarryForwardPlan } from "@/services/api/costSavingApi.js";
import YearlyCostSavingDetailTable from "./new-projects/YearlyCostSavingDetailTable.jsx";

export default function CarryForwardPage({ selectedUnit }) {
  const [carryPlan, setCarryPlan] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchCarryForwardPlan(selectedUnit)
      .then((plan) => {
        if (active) setCarryPlan(plan);
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to load Carry Forward sheet");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedUnit]);

  if (loading || !carryPlan) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm flex items-center justify-center gap-2 text-slate-500 text-sm font-semibold">
        <Loader2 size={18} className="animate-spin text-amber-600" />
        <span>Loading Carry Forward ({new Date().getFullYear()}) — {selectedUnit} Unit...</span>
      </div>
    );
  }

  return (
    <YearlyCostSavingDetailTable
      selectedPlan={{
        ...carryPlan,
        projectName: "Carry Forward",
        year: String(carryPlan.year || new Date().getFullYear()),
      }}
      selectedUnit={selectedUnit}
      allowAddProject={false}
    />
  );
}
