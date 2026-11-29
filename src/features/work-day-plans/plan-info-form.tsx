"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice } from "@/features/operations/ui";
import { planHref } from "@/features/harvest-plans/plan-labels";
import type { WorkDayPlan } from "./contracts";
import { PlanJobFields, PlanPlaceFields, usePlaceChoices } from "./plan-fields";
import { initialValues, planFormProblem, toBody, type PlanValues } from "./plan-form-model";
import { planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";
import type { PlanRights } from "./use-plan-rights";

/**
 * The "Thông tin" of an existing plan (a Thu hoạch plan comes from its KHT line, so only its end, person in charge, people needed and note change). The footer has the actions of the plan:
 * cancel, complete, close and save. A new plan is made in `PlanCreateStepper`.
 */
export function PlanInfoForm({ plan, rights, onChanged, onClose }: { plan: WorkDayPlan; rights: PlanRights; onChanged(plan: WorkDayPlan): void; onClose(): void }) {
  const { notify } = useToast(), confirmation = useActionDialog(), action = usePlanAction();
  const [values, setValues] = useState<PlanValues>(() => initialValues(plan, {}, "")), [problem, setProblem] = useState<string>();
  const harvest = values.kind === "Harvest", locked = !plan.allowed.canEdit;
  const set = (patch: Partial<PlanValues>) => setValues((current) => ({ ...current, ...patch }));
  const choices = usePlaceChoices(values, rights, plan);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const issue = planFormProblem(values, false, choices.options.data, !plan.sourceNurseryBatch, plan.raft?.id);
    setProblem(issue);
    if (issue) return;
    const body = toBody(values);
    const result = await action.run(() => planRepository.update(plan.id, body, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã lưu kế hoạch ${result.data.code}.` });
    onChanged(result.data);
  }
  async function cancelPlan() {
    const reason = await confirmation.prompt(`Hủy kế hoạch ${plan.code}? Nhập lý do hủy. Nhân viên chưa điểm danh sẽ được gỡ khỏi kế hoạch.`);
    if (!reason) return;
    const result = await action.run(() => planRepository.cancel(plan.id, reason, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã hủy kế hoạch ${plan.code}.` });
    onChanged(result.data);
  }
  async function complete() {
    if (!await confirmation.confirm(`Hoàn thành kế hoạch ${plan.code}? Sau đó không mời hay đổi người được nữa.`)) return;
    const result = await action.run(() => planRepository.complete(plan.id, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã hoàn thành kế hoạch ${plan.code}.` });
    onChanged(result.data);
  }

  const busy = action.pending;
  return <form id="work-day-plan-form" onSubmit={(event) => void submit(event)} noValidate>{confirmation.dialog}
    <ErrorNotice error={problem ?? action.error} />
    {harvest && plan.harvestPlan && <p className="mb-3 text-sm text-text-muted">Kế hoạch thu hoạch này đi theo dòng {plan.harvestPlan.lineNumber} của <Link className="text-primary underline" href={planHref(plan.harvestPlan.harvestPlanCode)}>{plan.harvestPlan.harvestPlanCode}</Link>: ngày, giờ bắt đầu và bè đổi trong kế hoạch thu hoạch, không đổi ở đây. Muốn hủy thì hủy hoặc bỏ dòng đó trong kế hoạch thu hoạch.</p>}
    {locked && <p className="mb-3 text-sm text-text-muted" role="status">Bạn chỉ xem được kế hoạch này.{plan.status === "Completed" || plan.status === "Cancelled" ? "" : harvest ? " Kế hoạch thu hoạch do Chủ hợp tác xã chỉnh." : ""}</p>}
    <fieldset disabled={busy || locked} className="min-w-0">
      <PlanJobFields values={values} set={set} kinds={[values.kind]} creating={false} fixed={harvest} />
      <PlanPlaceFields values={values} set={set} plan={plan} fixed={harvest} choices={choices} />
    </fieldset>
    <footer className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-3">
        {plan.allowed.canCancel && plan.kind !== "Harvest" && <Button className="w-auto" type="button" variant="ghost" disabled={busy} onClick={() => void cancelPlan()}><InterfaceIcon name="trash" className="size-4" />Hủy kế hoạch</Button>}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button className="w-auto" type="button" variant="secondary" disabled={busy} onClick={onClose}>Đóng</Button>
        {plan.allowed.canComplete && <Button className="w-auto" type="button" variant="secondary" disabled={busy} onClick={() => void complete()}><InterfaceIcon name="check" className="size-4" />Hoàn thành</Button>}
        {!locked && <Button className="w-auto" type="submit" isPending={busy}>Lưu</Button>}
      </div>
    </footer>
  </form>;
}
