"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { ErrorNotice } from "@/features/operations/ui";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { WorkDayPlan } from "./contracts";
import { PlanJobFields, PlanPlaceFields, usePlaceChoices } from "./plan-fields";
import { initialValues, planFormProblem, toBody, type PlanValues } from "./plan-form-model";
import { planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";
import type { PlanRights } from "./use-plan-rights";

/**
 * "Chỉnh sửa" of the "Thông tin" tab, in the row itself (no popup): the fields of the plan in their form sections, and in the footer `Bỏ qua` and `Lưu`. A Thu hoạch plan comes from its KHT line, so only
 * its end, person in charge, people needed and note change; its day, start and raft follow the KHT. `onSaved` takes the plan the API answers.
 */
export function PlanEditForm({ plan, rights, onSaved, onCancel }: { plan: WorkDayPlan; rights: PlanRights; onSaved(plan: WorkDayPlan): void; onCancel(): void }) {
  const { notify } = useToast(), action = usePlanAction();
  const [values, setValues] = useState<PlanValues>(() => initialValues(plan, {}, "")), [problem, setProblem] = useState<string>();
  const harvest = values.kind === "Harvest";
  const set = (patch: Partial<PlanValues>) => setValues((current) => ({ ...current, ...patch }));
  const choices = usePlaceChoices(values, rights, plan);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const issue = planFormProblem(values, false, choices.options.data, plan.kind === "Nursery" ? !plan.nurseryAction : !plan.sourceNurseryBatch, plan.raft?.id, choices.lots.data);
    setProblem(issue);
    if (issue) return;
    const body = toBody(values);
    const result = await action.run(() => planRepository.update(plan.id, body, plan.rowVersion));
    if (result?.status !== "success") return;
    notify({ tone: "success", title: `Đã lưu kế hoạch ${result.data.code}.` });
    onSaved(result.data);
  }

  return <form id="work-day-plan-form" onSubmit={(event) => void submit(event)} noValidate>
    <ErrorNotice error={problem ?? action.error} />
    <fieldset disabled={action.pending} className="min-w-0">
      <PlanJobFields values={values} set={set} kinds={[values.kind]} creating={false} fixed={harvest} jobTypes={choices.jobTypes} shifts={choices.shifts} settings={choices.settings} plan={plan} />
      <PlanPlaceFields values={values} set={set} plan={plan} fixed={harvest} choices={choices} />
    </fieldset>
    <footer className={listStyles.tabFooter}><div>
      <Button className="w-auto" type="button" variant="secondary" disabled={action.pending} onClick={onCancel}>Bỏ qua</Button>
      <Button className="w-auto" type="submit" isPending={action.pending}>Lưu</Button>
    </div></footer>
  </form>;
}
