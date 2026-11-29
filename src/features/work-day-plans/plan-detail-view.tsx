"use client";
import { useCallback, useState } from "react";
import { ListStateMessage, Subtabs } from "@/components/ui/management-screen/management-table";
import { Skeleton, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "./contracts";
import { PlanInfoForm } from "./plan-info-form";
import { PlanPeopleTab } from "./plan-people-tab";
import { PlanRecordTab } from "./plan-record-tab";
import { planError, planRepository } from "./repository";
import { usePlanRights, type PlanRights } from "./use-plan-rights";

export type PlanTab = "info" | "people" | "record";
const tabs = [{ key: "info", label: "Thông tin" }, { key: "people", label: "Người tham gia" }, { key: "record", label: "Ghi nhận" }] as const;

/** The plan read with its people, kept up to date with every answer of a write (`take`); `onChanged` tells the screen behind. */
export function usePlanDetail(planId: string | undefined, onChanged?: (plan: WorkDayPlan) => void) {
  const remote = useRemote(useCallback((signal: AbortSignal) => planId ? planRepository.detail(planId, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [planId]));
  const [latest, setLatest] = useState<WorkDayPlan>();
  const plan = latest ?? remote.data;
  const take = (next: WorkDayPlan) => { setLatest(next); onChanged?.(next); };
  return { plan, setLatest, take, loading: !!planId && remote.loading, failed: !!planId && !remote.loading && !plan, error: remote.error, reload: remote.reload };
}

/** The three tabs of an existing plan, in the dialog and in the opened row of the list. */
export function PlanTabs({ plan, rights, tab, onTab, onPlan, onClose }: { plan: WorkDayPlan; rights: PlanRights; tab: PlanTab; onTab(tab: PlanTab): void; onPlan(plan: WorkDayPlan): void; onClose(): void }) {
  return <>
    <Subtabs<PlanTab> label="Nội dung kế hoạch" tabs={tabs} value={tab} onChange={onTab} />
    {tab === "people" ? <PlanPeopleTab plan={plan} rights={rights} onPlan={onPlan} />
      : tab === "record" ? <PlanRecordTab plan={plan} onPlan={onPlan} />
        : <PlanInfoForm key={plan.rowVersion} plan={plan} rights={rights} onClose={onClose} onChanged={onPlan} />}
  </>;
}

/** The detail of a plan inside an opened row: the plan is read when the row opens, and `onChanged` tells the list after every write. */
export function PlanRowDetail({ planId, startOn = "info", onChanged, onClose }: { planId: string; startOn?: PlanTab; onChanged(plan: WorkDayPlan): void; onClose(): void }) {
  const rights = usePlanRights(), [tab, setTab] = useState<PlanTab>(startOn);
  const detail = usePlanDetail(planId, onChanged);
  if (detail.loading) return <Skeleton />;
  if (detail.failed || !detail.plan) return <ListStateMessage error={detail.error ?? planError({ status: "error", httpStatus: 404, uncertain: false })} onRetry={detail.reload} retryLabel="Tải lại kế hoạch" />;
  return <PlanTabs plan={detail.plan} rights={rights} tab={tab} onTab={setTab} onPlan={detail.take} onClose={onClose} />;
}
