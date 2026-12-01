import type { WorkDayPlan } from "./contracts";
import { planError, planRepository, shortQuestion, type Result } from "./repository";

/** What the lock flow needs from its screen: the yes/no question, the one-write-at-a-time runner and the place to show a failure (see `usePlanAction`, `useActionDialog`). */
export type LockDeps = {
  confirm(question: string): Promise<boolean>;
  run(work: () => Promise<Result<WorkDayPlan>>, quiet?: boolean): Promise<Result<WorkDayPlan> | undefined>;
  setError(message: string | undefined): void;
};

/**
 * "Chốt lịch" with its questions: a plain question for a full plan, "Chốt khi còn thiếu n người?" for a short one (then `confirmShort` is sent), and the same question again when the plan turned
 * short meanwhile (409 CONFIRM_SHORT). Answers the locked plan, or undefined when the person said no or the call failed (the failure is in `setError`).
 */
export async function lockPlanWithQuestions(plan: Pick<WorkDayPlan, "id" | "code" | "rowVersion" | "staffing">, deps: LockDeps): Promise<WorkDayPlan | undefined> {
  const missing = plan.staffing.missing;
  const effect = "Lời mời đang chờ sẽ chuyển thành Không thành công và không mời thêm được; điểm danh và ghi nhận được mở.";
  if (!await deps.confirm(missing > 0 ? `Chốt khi còn thiếu ${missing} người? ${effect}` : `Chốt lịch ${plan.code}? ${effect}`)) return undefined;
  let result = await deps.run(() => planRepository.lock(plan.id, missing > 0, plan.rowVersion), true);
  if (result && result.status !== "success") {
    const question = shortQuestion(result);
    if (!question) { deps.setError(planError(result)); return undefined; }
    if (!await deps.confirm(question)) return undefined;
    result = await deps.run(() => planRepository.lock(plan.id, true, plan.rowVersion));
  }
  return result?.status === "success" ? result.data : undefined;
}
