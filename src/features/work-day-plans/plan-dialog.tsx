"use client";
import { useCallback, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { StatusPill } from "@/components/ui/management-page";
import { ListStateMessage, Subtabs, managementStyles } from "@/components/ui/management-screen/management-table";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { viDate } from "@/features/purchase-documents/document-parts";
import type { WorkDayPlan } from "./contracts";
import { PlanCreateStepper, type InvitePerson } from "./plan-create-stepper";
import type { PlanDraftDefaults } from "./plan-form-model";
import { PlanInfoForm } from "./plan-info-form";
import { kindLabel, statusLabel, statusTone, staffingBadge } from "./plan-model";
import { PlanPeopleTab } from "./plan-people-tab";
import { PlanRecordTab } from "./plan-record-tab";
import { planError, planRepository } from "./repository";
import { usePlanRights } from "./use-plan-rights";
import s from "./work-day-plans.module.css";

type Tab = "info" | "people" | "record";

/**
 * The dialog of one plan of Kế hoạch ngày làm. A new plan (no `planId`) is made in `PlanCreateStepper`, four steps and nothing saved until the last; an existing plan has "Thông tin" (edit, cancel and
 * complete), "Người tham gia" with the badge of the plan ("Đủ người 5/5" or "Thiếu 2 người") and "Ghi nhận" with the record made from the plan, or the button that makes it. `onChanged` runs after
 * every write, so the screen behind refreshes. `thenInvite` are the people the new plan starts with on its invite list.
 */
export function WorkDayPlanDialog({ planId, defaults, startOn = "info", thenInvite, onClose, onChanged }: {
  planId?: string; defaults?: PlanDraftDefaults; startOn?: Tab; thenInvite?: readonly InvitePerson[]; onClose(): void; onChanged?(plan: WorkDayPlan, created: boolean): void;
}) {
  const rights = usePlanRights();
  const remote = useRemote(useCallback((signal: AbortSignal) => planId ? planRepository.detail(planId, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [planId]));
  const [latest, setLatest] = useState<WorkDayPlan>(), [tab, setTab] = useState<Tab>(startOn);
  const plan = latest ?? remote.data;
  const take = (next: WorkDayPlan) => { setLatest(next); onChanged?.(next, false); };
  const creating = !planId && !latest;
  const loading = !!planId && remote.loading, failed = !!planId && !remote.loading && !plan;
  const title = plan ? `Kế hoạch ${plan.code}` : "Thêm kế hoạch ngày làm";

  return <Dialog open size="xl" title={title} dismissible={!creating} onOpenChange={(open) => { if (!open) onClose(); }}>
    <div className={`${managementStyles.theme} ${s.dialog}`}>
      {plan && <header className={s.head}>
        <StatusPill tone="primary">{kindLabel[plan.kind]}</StatusPill>
        <StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill>
        <StatusPill tone={plan.staffing.full ? "success" : "warning"}>{staffingBadge(plan.staffing)}</StatusPill>
        <span className={s.muted}>Ngày {viDate(plan.workDate)}</span>
        {plan.cancelReason && <span className={s.danger}>Lý do hủy: {plan.cancelReason}</span>}
      </header>}
      {creating ? <PlanCreateStepper defaults={defaults} thenInvite={thenInvite} rights={rights} onClose={onClose} onCreated={(next) => onChanged?.(next, true)} onOpenPlan={(next) => { setLatest(next); setTab("people"); }} />
        : loading ? <Skeleton />
          : failed || !plan ? <ListStateMessage error={remote.error ?? planError({ status: "error", httpStatus: 404, uncertain: false })} onRetry={remote.reload} retryLabel="Tải lại kế hoạch" />
            : <>
              <Subtabs<Tab> label="Nội dung kế hoạch" tabs={[{ key: "info", label: "Thông tin" }, { key: "people", label: "Người tham gia" }, { key: "record", label: "Ghi nhận" }]} value={tab} onChange={setTab} />
              {tab === "people"
                ? <PlanPeopleTab plan={plan} rights={rights} onPlan={take} />
                : tab === "record" ? <PlanRecordTab plan={plan} onPlan={take} />
                  : <PlanInfoForm key={plan.rowVersion} plan={plan} rights={rights} onClose={onClose} onChanged={take} />}
            </>}
    </div>
  </Dialog>;
}
