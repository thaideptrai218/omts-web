"use client";
import { useCallback } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { PlanLockedProvider, usePlanLocked } from "@/features/work-day-plans/plan-locked-context";
import { planRepository } from "@/features/work-day-plans/repository";
import { HarvestLaneForm, type HarvestLineTarget } from "./records-harvest-lane-form";
import { harvestList } from "./records-contracts";
import { harvestRepo } from "./records-shared";

/**
 * The harvest form of a plan line, opened on the line's work-day plan: the plan is read with its people first (they are the crew of the lot, shown read-only and its id is sent with the lot) and the raft with
 * its lanes (the lane board and the kg per cage). A line whose plan or raft cannot be read stops here with the reason instead of recording a lot the API would refuse.
 */
export function HarvestWithPlan({ workPlanId, zoneId, raftId, plan, onClose, onSaved }: { workPlanId: string; zoneId: string; raftId: string; plan: HarvestLineTarget; onClose(): void; onSaved(): void }) {
  const work = useRemote(useCallback((signal: AbortSignal) => planRepository.detail(workPlanId, signal), [workPlanId]));
  const screen = useRemote(useCallback((signal: AbortSignal) => harvestRepo.read("list", { id: raftId, zoneId }, harvestList, signal), [raftId, zoneId]));
  // "Chốt lịch ngay" inside the form locks the plan: the copy read here is read again, and the screen that opened the form is told too.
  const outer = usePlanLocked();
  const close = (open: boolean) => { if (!open) onClose(); };
  if (work.loading || screen.loading) return <Dialog open title="Thu hoạch" onOpenChange={close}><Skeleton /></Dialog>;
  if (work.error || !work.data) return <Dialog open title="Thu hoạch" onOpenChange={close}><ListStateMessage error={work.error ?? "Không tải được kế hoạch ngày làm."} onRetry={work.reload} retryLabel="Tải lại" /></Dialog>;
  if (screen.error || !screen.data) return <Dialog open title="Thu hoạch" onOpenChange={close}><ListStateMessage error={screen.error ?? "Không tải được các làn của bè."} onRetry={screen.reload} retryLabel="Tải lại" /></Dialog>;
  return <PlanLockedProvider planId={workPlanId} onLocked={(locked) => { outer?.(locked); work.refresh(); }}>
    <HarvestLaneForm zoneId={zoneId} raftId={raftId} data={screen.data} target={plan} workPlan={work.data} onClose={onClose} onSaved={onSaved} />
  </PlanLockedProvider>;
}
