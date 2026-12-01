import { draftStaffing, emptyPeople, peopleProblem, type PeopleDraft } from "@/features/work-day-plans/plan-draft";
import { isLockedIn } from "@/features/work-day-plans/plan-model";
import type { PlanLine } from "./contracts";
import { peopleCount, type FormLine } from "./plan-logic";

/** The work-day plan (Kế hoạch ngày làm) a saved line already has: the people needed and present, and who is in charge. */
export type LineWorkPlan = NonNullable<PlanLine["workPlan"]>;
/** What the Owner typed for the people of each raft, by the key of its form line; sent to the raft's work-day plan once the harvest plan is saved. */
export type CrewDrafts = ReadonlyMap<string, PeopleDraft>;

export const crewOf = (crews: CrewDrafts, key: string): PeopleDraft => crews.get(key) ?? emptyPeople;
/** Someone is to be invited, confirmed on their behalf or hired outside for this raft. */
export const hasCrewDraft = (draft: PeopleDraft) => draft.invites.size > 0 || draft.outsiders.length > 0;

/**
 * The people of a raft once what is typed is sent: those already on its work-day plan, plus the people confirmed on their behalf and the outsiders typed now (an invited person counts only after
 * answering yes). The line is "Đủ người" when they reach the people needed.
 */
export function lineStaffing(line: Pick<FormLine, "people">, existing: LineWorkPlan | undefined, draft: PeopleDraft) {
  const required = peopleCount(line.people) ?? 0, added = draftStaffing(required, draft), present = (existing?.present ?? 0) + added.present;
  return { required, present, missing: Math.max(0, required - present), invited: added.invited, full: required > 0 && present >= required };
}
export type LineStaffing = ReturnType<typeof lineStaffing>;

/** "Đủ người 3/3" or "Thiếu 2 người" of a raft. */
export const lineStaffingText = (staffing: Pick<LineStaffing, "full" | "present" | "required" | "missing">) => staffing.full ? `Đủ người ${staffing.present}/${staffing.required}` : `Thiếu ${staffing.missing} người`;

/** The rafts whose work-day plan is not locked yet ("Bè B01, B02 chưa chốt lịch"), or undefined when every raft is: the plan can be confirmed only then. A raft short of people is only a warning. */
export function notLockedText(entries: readonly { label: string; existing: LineWorkPlan | undefined }[]): string | undefined {
  const open = entries.filter((entry) => !entry.existing || !isLockedIn(entry.existing.status)).map((entry) => entry.label);
  return open.length ? `Bè ${open.join(", ")} chưa chốt lịch` : undefined;
}

/** The first thing wrong with the invitations of any raft (a person confirmed on their behalf needs the shared reason); undefined when fine. */
export function crewProblem(entries: readonly { line: FormLine; label: string }[], crews: CrewDrafts): string | undefined {
  for (const { line, label } of entries) {
    const problem = peopleProblem(crewOf(crews, line.key));
    if (problem) return `Bè ${label}: ${problem}`;
  }
  return undefined;
}
