"use client";
import { useEffect } from "react";
import { Dialog } from "@/components/ui/dialog";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { Skeleton } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { InviteDialog } from "@/features/work-day-plans/invite-dialog";
import { OutsiderFormDialog } from "@/features/work-day-plans/outsider-dialogs";
import { usePlanDetail } from "@/features/work-day-plans/plan-detail-view";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";

/** What the home opens: a new plan, a plan (on its first tab or on its record), or one of the two staffing dialogs of a plan. */
export type PlanTarget =
  | Readonly<{ mode: "create" }>
  | Readonly<{ mode: "open" | "record" | "invite" | "outsider"; planId: string }>;

type Props = Readonly<{ target: PlanTarget; today: string; onChanged(): void; onClose(): void }>;

/** "Mời thêm" and "Thuê ngoài" need the people of the plan, which the list does not carry, so the plan is read first and the existing dialog opens on it. */
function StaffingDialog({ planId, mode, onChanged, onClose }: Readonly<{ planId: string; mode: "invite" | "outsider"; onChanged(plan: WorkDayPlan): void; onClose(): void }>) {
  const { notify } = useToast();
  const detail = usePlanDetail(planId, onChanged);
  const { failed, error } = detail;
  useEffect(() => {
    if (!failed) return;
    notify({ tone: "danger", title: "Chưa mở được kế hoạch.", description: error });
    onClose();
  }, [failed, error, notify, onClose]);
  if (!detail.plan) return <Dialog open size="md" title="Đang tải kế hoạch" onOpenChange={(open) => { if (!open) onClose(); }}><div className={managementStyles.theme}><Skeleton /></div></Dialog>;
  return mode === "invite"
    ? <InviteDialog plan={detail.plan} onPlan={detail.take} onClose={onClose} />
    : <OutsiderFormDialog plan={detail.plan} onClose={onClose} onSaved={(next) => { detail.take(next); onClose(); }} />;
}

/** The dialog of the plan the Zone Manager picked on the home; every write tells the home (`onChanged`) so its figures and lists read again. */
export function FieldPlanDialogs({ target, today, onChanged, onClose }: Props) {
  if (target.mode === "create") return <WorkDayPlanDialog defaults={{ date: today }} onChanged={onChanged} onClose={onClose} />;
  if (target.mode === "invite" || target.mode === "outsider") return <StaffingDialog key={`${target.mode}:${target.planId}`} planId={target.planId} mode={target.mode} onChanged={onChanged} onClose={onClose} />;
  return <WorkDayPlanDialog key={target.planId} planId={target.planId} startOn={target.mode === "record" ? "record" : "info"} onChanged={onChanged} onClose={onClose} />;
}
