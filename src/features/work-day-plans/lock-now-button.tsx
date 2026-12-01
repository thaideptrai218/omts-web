"use client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice } from "@/features/operations/ui";
import type { WorkDayPlan } from "./contracts";
import { askToLockText } from "./plan-model";
import { lockPlanWithQuestions } from "./plan-lock-flow";
import { usePlanLocked } from "./plan-locked-context";
import { planError, planRepository } from "./repository";
import { usePlanAction } from "./use-plan-action";

type Named = { planId: string; planCode: string };
type Refusal = { problem?: { reasonCode?: string; planId?: string; planCode?: string }; hrProblem?: { reasonCode?: string; planId?: string; planCode?: string } };

/** The plan a refused check-in names (409 PLAN_NOT_LOCKED with `planId` and `planCode`), whichever way the failure travelled; undefined for any other failure. */
export function notLockedPlanOf(failure: object | undefined): Named | undefined {
  const refusal = failure as Refusal | undefined;
  for (const problem of [refusal?.hrProblem, refusal?.problem]) if (problem?.reasonCode === "PLAN_NOT_LOCKED" && problem.planId && problem.planCode) return { planId: problem.planId, planCode: problem.planCode };
  return undefined;
}

/**
 * "Chốt lịch ngay" for a refused call whose failure names an unlocked plan; nothing for any other failure. `onLocked` clears the failure so the person can send the call again. Only the person in charge and the Owner may
 * lock: when the form's `plan` says the caller may not (`allowed.canLock` false) the button is replaced by whom to ask.
 */
export function LockNowForFailure({ failure, plan, onLocked }: { failure: object | undefined; plan?: Pick<WorkDayPlan, "id" | "allowed" | "responsible">; onLocked(plan: WorkDayPlan): void }) {
  const named = notLockedPlanOf(failure);
  if (!named) return null;
  // The form's plan speaks only for the plan the refusal names; for any other plan the API decides.
  if (plan?.id === named.planId && plan.allowed?.canLock === false) return <p className="text-sm" role="status" data-testid="ask-to-lock">{askToLockText(plan)}</p>;
  return <LockNowButton {...named} onLocked={onLocked} />;
}

/**
 * "Chốt lịch ngay" beside the sentence "Kế hoạch KNL… chưa chốt lịch": reads the plan, asks the same questions as the Chốt lịch button of the plan (including "Chốt khi còn thiếu n người?") and locks it,
 * then tells the screen (`onLocked`) so the person can try the check-in again.
 */
export function LockNowButton({ planId, planCode, onLocked }: Named & { onLocked?(plan: WorkDayPlan): void }) {
  const { notify } = useToast(), confirmation = useActionDialog(), action = usePlanAction(), tellPlan = usePlanLocked();
  async function lockNow() {
    const read = await action.run(() => planRepository.detail(planId), true);
    if (!read) return;
    if (read.status !== "success") { action.setError(planError(read)); return; }
    const locked = await lockPlanWithQuestions(read.data, { confirm: confirmation.confirm, run: action.run, setError: action.setError });
    if (!locked) return;
    notify({ tone: "success", title: `Đã chốt lịch ${planCode}. Hãy thử lại.` });
    tellPlan?.(locked);
    onLocked?.(locked);
  }
  return <span className="inline-flex flex-col items-start gap-1">{confirmation.dialog}
    <Button type="button" className="w-auto" variant="secondary" isPending={action.pending} onClick={() => void lockNow()}>Chốt lịch ngay</Button>
    <ErrorNotice error={action.error} />
  </span>;
}
