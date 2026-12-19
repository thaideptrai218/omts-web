"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useZoneActionBlocked } from "@/features/farming-management/read-only-zones";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { planChipText, useRaftOpenPlans } from "@/features/work-day-plans/use-raft-open-plans";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import type { PlanDraftDefaults } from "@/features/work-day-plans/plan-form-model";

const planChip = "inline-flex min-h-[30px] items-center rounded-full border border-primary px-3 py-1 text-[13px] font-medium text-primary underline-offset-2 hover:bg-surface-subtle hover:underline";

/** The plan dialog of a Thả giống plan; `onChanged` runs once when it closes after a write, so the list behind refreshes once and not under the open dialog. */
function SeedingPlanDialog({ planId, defaults, onClose, onChanged }: { planId?: string; defaults: PlanDraftDefaults; onClose(): void; onChanged(): void }) {
  const wrote = useRef(false);
  return <WorkDayPlanDialog key={planId ?? "new"} planId={planId} defaults={defaults} onChanged={() => { wrote.current = true; }} onClose={() => { if (wrote.current) onChanged(); onClose(); }} />;
}

/** Whether the account may plan a Thả giống in the zone: it may create plans there and the zone is not read-only. */
function useCanPlanSeeding(zoneId: string) {
  const rights = usePlanRights(), blocked = useZoneActionBlocked(zoneId);
  return { rights, canCreate: !!zoneId && !blocked("Create") && rights.can("Create", zoneId) };
}

/** Toolbar button of the Thả giống screen: opens the new-plan dialog on a Thả giống plan of the zone chosen in the filter column. */
export function SeedingPlanToolbarButton({ zoneId, onChanged }: { zoneId: string; onChanged(): void }) {
  const { canCreate } = useCanPlanSeeding(zoneId), [open, setOpen] = useState(false);
  if (!canCreate) return null;
  return <>
    <Button key="plan-seeding" type="button" className="w-auto" onClick={() => setOpen(true)}>+ Lập kế hoạch thả giống</Button>
    {open && <SeedingPlanDialog defaults={{ kind: "Seeding", zoneId }} onChanged={onChanged} onClose={() => setOpen(false)} />}
  </>;
}

/**
 * "Lập kế hoạch thả giống" in the heading of an opened raft, with the zone and the raft filled in. A raft that already has an open Thả giống plan shows that plan as a chip instead, which opens it.
 * A raft without an open cycle gets it too: its first seeding opens the cycle. `raftInUse` false (Ngừng sử dụng) hides the button; the chip of an existing plan stays.
 */
export function RaftSeedingPlanAction({ raftId, zoneId, raftInUse = true, onChanged }: { raftId: string; zoneId: string; raftInUse?: boolean; onChanged?(): void }) {
  const { rights, canCreate } = useCanPlanSeeding(zoneId), plans = useRaftOpenPlans(raftId, zoneId, rights.can("View", zoneId));
  const [planning, setPlanning] = useState<{ planId?: string }>();
  const open = plans.seeding;
  if (!open && !(canCreate && raftInUse)) return null;
  return <>
    {open ? <button key="open-seeding-plan" type="button" className={planChip} onClick={() => setPlanning({ planId: open.id })}>{planChipText(open)}</button>
      : <Button key="plan-raft-seeding" type="button" variant="secondary" className="w-auto" onClick={() => setPlanning({})}>Lập kế hoạch thả giống</Button>}
    {planning && <SeedingPlanDialog planId={planning.planId} defaults={{ kind: "Seeding", zoneId, raftId }} onClose={() => { setPlanning(undefined); plans.refresh(); }} onChanged={() => onChanged?.()} />}
  </>;
}
