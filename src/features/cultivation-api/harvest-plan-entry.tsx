"use client";
import { useCallback, type ComponentProps } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { planRepository } from "@/features/work-day-plans/repository";
import { HarvestForm } from "./records-harvest-form";

/**
 * The harvest form of a plan line, opened on the line's work-day plan: the plan is read with its people first (they are the crew of the lot, shown read-only) and its id is sent with the lot.
 * A line whose plan cannot be read stops here with the reason instead of recording a lot with a crew the API would ignore.
 */
export function HarvestWithPlan({ workPlanId, ...form }: Omit<ComponentProps<typeof HarvestForm>, "workPlan"> & { workPlanId: string }) {
  const remote = useRemote(useCallback((signal: AbortSignal) => planRepository.detail(workPlanId, signal), [workPlanId]));
  if (remote.loading) return <Dialog open title="Thu hoạch" onOpenChange={(open) => { if (!open) form.onClose(); }}><Skeleton /></Dialog>;
  if (remote.error || !remote.data) return <Dialog open title="Thu hoạch" onOpenChange={(open) => { if (!open) form.onClose(); }}><ListStateMessage error={remote.error ?? "Không tải được kế hoạch ngày làm."} onRetry={remote.reload} retryLabel="Tải lại" /></Dialog>;
  return <HarvestForm {...form} workPlan={remote.data} />;
}
