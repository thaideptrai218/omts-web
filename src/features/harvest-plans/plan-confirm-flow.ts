import type { Failure, Result } from "./repository";
import { planRepository } from "./repository";

type Short = { raftCode?: string | null; planCode?: string | null; code?: string | null; required?: number | null; present?: number | null; missing?: number | null };

/** One line for a raft short of people, as "Bè B02 còn thiếu 1 người (4/5)". */
const shortLine = (plan: Short) => {
  const required = plan.required ?? 0, present = plan.present ?? 0, missing = plan.missing ?? Math.max(0, required - present);
  return `${plan.raftCode ? `Bè ${plan.raftCode}` : plan.planCode ?? plan.code ?? "Kế hoạch"} còn thiếu ${missing} người (${present}/${required})`;
};

/** The question of "Chốt kế hoạch" when some rafts are short of people (409 CONFIRM_SHORT): who is short, and what confirming does to the invitations and the zone managers. */
export const confirmShortQuestion = (plans: readonly Short[]) =>
  `${plans.map(shortLine).join("; ")}. Chốt kế hoạch và chốt đội các bè này? Lời mời đang chờ của các bè sẽ chuyển thành Không thành công; quản lý vùng nhận lệnh làm việc.`;

/** What the person should know though the confirm went through (the rafts locked while short of people), from the answer. */
export const confirmWarnings = (data: unknown): string[] => data && typeof data === "object" && "warnings" in data && Array.isArray(data.warnings) ? data.warnings.filter((item): item is string => typeof item === "string") : [];

/** The refusal of "Chốt kế hoạch" that asks for the question above: 409 CONFIRM_SHORT with the short rafts. */
export const shortRafts = (failure: Failure) => failure.httpStatus === 409 && failure.problem?.reasonCode === "CONFIRM_SHORT" && failure.problem.plans?.length ? failure.problem.plans : undefined;

/**
 * "Chốt kế hoạch" in one call: the API confirms the KHT and locks every open raft work-day plan together. When a raft is short of people it refuses with the list (nothing is saved); the person is
 * asked once, with that list, and the call is sent again with `confirmShort`. Answers "declined" when the person says no.
 */
export async function confirmHarvestPlan(id: string, rowVersion: string | undefined, ask: (question: string) => Promise<boolean>): Promise<Result<unknown> | "declined"> {
  const first = await planRepository.confirm(id, rowVersion);
  if (first.status === "success") return first;
  const short = shortRafts(first);
  if (!short) return first;
  if (!await ask(confirmShortQuestion(short))) return "declined";
  return planRepository.confirm(id, rowVersion, true);
}
