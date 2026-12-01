import { freshProgress, sendPlan, type PeopleDraft, type SendFailure, type SendProgress } from "@/features/work-day-plans/plan-draft";
import { planError, planRepository as workPlans, type Result } from "@/features/work-day-plans/repository";
import { hasCrewDraft } from "./plan-crew-model";

/** The people typed for one raft, and the work-day plan of the raft's line that takes them (the line of the saved harvest plan). */
export type CrewTarget = { key: string; label: string; workPlanId?: string; draft: PeopleDraft };

/** What has been sent to each raft already, by line key, so a retry sends only what is left. */
export type CrewProgress = Map<string, SendProgress>;

const unreachable: Result<never> = { status: "error", httpStatus: 0, uncertain: true };

/**
 * Sends the people of each raft to the work-day plan its line has (the same calls as the people step of a new work-day plan: the invitations, the confirmations on behalf, the outsider lines).
 * A raft that failed is reported with the rafts that went through; calling again with the same `progress` finishes only what is left. `askMove` answers the question of a person already working
 * elsewhere that day (true = move them here).
 */
export async function sendCrews(targets: readonly CrewTarget[], progress: CrewProgress, askMove: (question: string) => Promise<boolean>): Promise<SendFailure[]> {
  const failures: SendFailure[] = [];
  for (const target of targets) {
    if (!hasCrewDraft(target.draft)) continue;
    const head = `Bè ${target.label}`;
    if (!target.workPlanId) { failures.push({ key: `${target.key}:plan`, label: head, message: "Bè này chưa có kế hoạch ngày làm để nhận người." }); continue; }
    const state = progress.get(target.key) ?? freshProgress();
    progress.set(target.key, state);
    if (!state.plan) {
      const read = await workPlans.detail(target.workPlanId).catch(() => unreachable);
      if (read.status !== "success") { failures.push({ key: `${target.key}:plan`, label: `${head}: mở kế hoạch ngày làm`, message: planError(read) }); continue; }
      state.plan = read.data;
    }
    const plan = state.plan;
    const failed = await sendPlan(target.draft, {
      create: async () => ({ status: "success", data: plan }),
      invite: workPlans.invite, confirmEmployee: workPlans.confirmEmployee, addOutsider: workPlans.addOutsider, askMove,
    }, state);
    failures.push(...failed.map((failure) => ({ ...failure, key: `${target.key}:${failure.key}`, label: `${head}: ${failure.label}` })));
  }
  return failures;
}
