"use client";
import { useCallback, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { StatusPill } from "@/components/ui/management-page";
import { ListStateMessage, Subtabs, managementStyles } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { viDate } from "@/features/purchase-documents/document-parts";
import type { WorkDayPlan } from "./contracts";
import { PlanInfoForm, type PlanDraftDefaults } from "./plan-info-form";
import { kindLabel, statusLabel, statusTone, staffingBadge } from "./plan-model";
import { PlanPeopleTab } from "./plan-people-tab";
import { PlanRecordTab } from "./plan-record-tab";
import { planError, planRepository } from "./repository";
import { usePlanRights } from "./use-plan-rights";
import s from "./work-day-plans.module.css";

type Tab = "info" | "people" | "record";

/**
 * The dialog of one plan of Kế hoạch ngày làm: create (no `planId`), edit, cancel and complete under "Thông tin", and the people under "Người tham gia" with the badge of the plan
 * ("Đủ người 5/5" or "Thiếu 2 người"); "Ghi nhận" holds the record made from the plan, or the button that makes it. `onChanged` runs after every write, so the screen behind refreshes; a created plan stays open on its people.
 */
export function WorkDayPlanDialog({ planId, defaults, startOn = "info", thenInvite, onClose, onChanged }: {
  planId?: string; defaults?: PlanDraftDefaults; startOn?: Tab; /** Employees to invite (30 minutes to answer) into the plan the moment it is created. */ thenInvite?: readonly string[]; onClose(): void; onChanged?(plan: WorkDayPlan, created: boolean): void;
}) {
  const rights = usePlanRights(), { notify } = useToast();
  const remote = useRemote(useCallback((signal: AbortSignal) => planId ? planRepository.detail(planId, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [planId]));
  const [latest, setLatest] = useState<WorkDayPlan>(), [tab, setTab] = useState<Tab>(startOn);
  const plan = latest ?? remote.data;
  const take = (next: WorkDayPlan, created = false) => { setLatest(next); onChanged?.(next, created); };
  async function made(next: WorkDayPlan) {
    take(next, true); setTab("people");
    if (!thenInvite?.length) return;
    const result = await planRepository.invite(next.id, thenInvite, 30).catch(() => undefined);
    if (result?.status === "success") { take(result.data); notify({ tone: "success", title: `Đã mời ${thenInvite.length} nhân viên vào ${next.code}.` }); }
    else notify({ tone: "warning", title: `Đã tạo ${next.code} nhưng chưa mời được.`, description: result ? planError(result) : "Chưa kết nối được dịch vụ." });
  }
  const loading = !!planId && remote.loading, failed = !!planId && !remote.loading && !plan;
  const title = plan ? `Kế hoạch ${plan.code}` : "Thêm kế hoạch ngày làm";

  return <Dialog open size="xl" title={title} onOpenChange={(open) => { if (!open) onClose(); }}>
    <div className={`${managementStyles.theme} ${s.dialog}`}>
      {plan && <header className={s.head}>
        <StatusPill tone="primary">{kindLabel[plan.kind]}</StatusPill>
        <StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill>
        <StatusPill tone={plan.staffing.full ? "success" : "warning"}>{staffingBadge(plan.staffing)}</StatusPill>
        <span className={s.muted}>Ngày {viDate(plan.workDate)}</span>
        {plan.cancelReason && <span className={s.danger}>Lý do hủy: {plan.cancelReason}</span>}
      </header>}
      {loading ? <Skeleton />
        : failed ? <ListStateMessage error={remote.error ?? planError({ status: "error", httpStatus: 404, uncertain: false })} onRetry={remote.reload} retryLabel="Tải lại kế hoạch" />
          : <>
            {plan && <Subtabs<Tab> label="Nội dung kế hoạch" tabs={[{ key: "info", label: "Thông tin" }, { key: "people", label: "Người tham gia" }, { key: "record", label: "Ghi nhận" }]} value={tab} onChange={setTab} />}
            {tab === "people" && plan
              ? <PlanPeopleTab plan={plan} rights={rights} onPlan={(next) => take(next)} />
              : tab === "record" && plan ? <PlanRecordTab plan={plan} onPlan={(next) => take(next)} />
              : <PlanInfoForm key={plan?.rowVersion ?? "new"} plan={plan} defaults={defaults} rights={rights} onClose={onClose}
                onSaved={(next, created) => { if (created) void made(next); else take(next); }} onChanged={(next) => { take(next); }} />}
          </>}
    </div>
  </Dialog>;
}
