import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { lockPlanWithQuestions } from "@/features/work-day-plans/plan-lock-flow";
import { isStaffing } from "@/features/work-day-plans/plan-model";
import { planError, planRepository, type Result } from "@/features/work-day-plans/repository";
import type { PlanView } from "./contracts";

/** A raft whose work-day plan is to be locked: the plan and the name the questions use for it. */
export type RaftToLock = { workPlanId: string; label: string };

/** The rafts of a KHT whose work-day plan is still open for staffing (Chưa đủ người or Đủ người): the ones that "Chốt lịch" has still to lock. */
export function raftsToLock(plan: Pick<PlanView, "lines">): RaftToLock[] {
  return plan.lines.filter((line) => line.workPlan && isStaffing(line.workPlan.status)).map((line) => ({ workPlanId: line.workPlan!.id, label: `Bè ${line.raftCode}` }));
}

/** The one question before locking several rafts at once, so that confirming the KHT does not mean one click for each raft. */
export const lockRaftsQuestion = (count: number) => `Còn ${count} bè chưa chốt lịch — chốt lịch các bè rồi chốt kế hoạch? Lời mời đang chờ của các bè sẽ chuyển thành Không thành công.`;

export type LockRaftsResult = { status: "locked"; plans: WorkDayPlan[] } | { status: "stopped" } | { status: "failed"; message: string };

const unreachable: Result<never> = { status: "error", httpStatus: 0, uncertain: true };

/**
 * Locks the work-day plans of the rafts one after the other. A raft short of people asks its own "Chốt khi còn thiếu n người?" (once, with the raft named); a full raft asks nothing, since the caller
 * asked for all of them (unless `askEach`: one raft chosen on its own row). Says "stopped" when the person answers no (nothing after that raft is locked) and "failed" with the raft and the reason when a call fails. A plan already locked is skipped.
 */
export async function lockRafts(rafts: readonly RaftToLock[], confirm: (question: string) => Promise<boolean>, options: { askEach?: boolean } = {}): Promise<LockRaftsResult> {
  const plans: WorkDayPlan[] = [];
  for (const raft of rafts) {
    let read: Result<WorkDayPlan>;
    try { read = await planRepository.detail(raft.workPlanId); } catch { read = unreachable; }
    if (read.status !== "success") return { status: "failed", message: `${raft.label}: ${planError(read)}` };
    if (!isStaffing(read.data.status)) { plans.push(read.data); continue; }
    let problem: string | undefined;
    const locked = await lockPlanWithQuestions(read.data, {
      confirm,
      run: async (work) => { try { return await work(); } catch { return unreachable; } },
      setError: (message) => { problem = message; },
    }, { onlyIfShort: !options.askEach, label: raft.label });
    if (!locked) return problem ? { status: "failed", message: `${raft.label}: ${problem}` } : { status: "stopped" };
    plans.push(locked);
  }
  return { status: "locked", plans };
}
