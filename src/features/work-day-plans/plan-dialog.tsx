"use client";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage, managementStyles } from "@/components/ui/management-screen/management-table";
import { Skeleton } from "@/features/operations/ui";
import { useState } from "react";
import type { WorkDayPlan } from "./contracts";
import { PlanCreateStepper, type InvitePerson } from "./plan-create-stepper";
import { PlanTabs, usePlanDetail, type PlanTab } from "./plan-detail-view";
import type { PlanDraftDefaults } from "./plan-form-model";
import { planError } from "./repository";
import { usePlanRights } from "./use-plan-rights";
import s from "./work-day-plans.module.css";

/**
 * The dialog of one plan of Kế hoạch ngày làm. A new plan (no `planId`) is made in `PlanCreateStepper`, four steps and nothing saved until the last; an existing plan has the three tabs of an opened row (Thông tin, Người tham gia, Ghi nhận), each with its own footer. `onChanged` runs after
 * every write, so the screen behind refreshes. `thenInvite` are the people the new plan starts with on its invite list.
 */
export function WorkDayPlanDialog({ planId, defaults, startOn = "info", thenInvite, onClose, onChanged }: {
  planId?: string; defaults?: PlanDraftDefaults; startOn?: PlanTab; thenInvite?: readonly InvitePerson[]; onClose(): void; onChanged?(plan: WorkDayPlan, created: boolean): void;
}) {
  const rights = usePlanRights();
  const detail = usePlanDetail(planId, (next) => onChanged?.(next, false));
  const [tab, setTab] = useState<PlanTab>(startOn);
  const { plan } = detail;
  const creating = !planId && !plan;
  const title = plan ? `Kế hoạch ${plan.code}` : "Thêm kế hoạch ngày làm";

  return <Dialog open size="xl" title={title} dismissible={!creating} onOpenChange={(open) => { if (!open) onClose(); }}>
    <div className={`${managementStyles.theme} ${s.dialog}`}>
      {creating ? <PlanCreateStepper defaults={defaults} thenInvite={thenInvite} rights={rights} onClose={onClose} onCreated={(next) => onChanged?.(next, true)} onOpenPlan={(next) => { detail.setLatest(next); setTab("people"); }} />
        : detail.loading ? <Skeleton />
          : detail.failed || !plan ? <ListStateMessage error={detail.error ?? planError({ status: "error", httpStatus: 404, uncertain: false })} onRetry={detail.reload} retryLabel="Tải lại kế hoạch" />
            : <PlanTabs plan={plan} rights={rights} tab={tab} onTab={setTab} onPlan={detail.take} showCode={false} />}
    </div>
  </Dialog>;
}
