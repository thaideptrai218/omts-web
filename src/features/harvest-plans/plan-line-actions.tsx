"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import type { PlanAction, PlanLine, PlanView } from "./contracts";
import type { PlanAccess } from "./plan-access";
import { lineCanHarvest } from "./plan-logic";

/**
 * The zone manager's button on a plan line (a raft): "Ghi nhận thu hoạch" opens the work-day plan of the line on its "Ghi nhận" tab, the one place a harvest is recorded (with the lanes and the crew of the plan).
 * It shows only while the API allows harvesting: the plan is Đã chốt or Đang thu, the line has no lot yet and its work-day plan is Đủ người or Đang làm.
 */
export function PlanLineActions({ plan, line, access, onChanged }: { plan: Pick<PlanView, "id" | "code" | "allowedActions"> & Partial<Pick<PlanView, "orders">>; line: PlanLine; access: Pick<PlanAccess, "harvest">; onChanged(): void }) {
  const [open, setOpen] = useState(false);
  const can = (action: PlanAction) => plan.allowedActions.includes(action);
  if (!access.harvest || !lineCanHarvest(line) || !can("Harvest") || !line.workPlan) return null;
  return <span className="inline-flex flex-wrap gap-2">
    <Button className="w-auto" onClick={() => setOpen(true)}>Ghi nhận thu hoạch</Button>
    {open && <WorkDayPlanDialog key={line.workPlan.id} planId={line.workPlan.id} startOn="record" onChanged={onChanged} onClose={() => { setOpen(false); onChanged(); }} />}
  </span>;
}
