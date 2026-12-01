import type { DeadlineMinutes, WorkDayPlan } from "./contracts";
import type { PickedPerson } from "./invite-scope";
import { moveQuestion, planError, type Result } from "./repository";
import { peopleRatio } from "./plan-model";

/** An outsider line before its plan exists. */
export type OutsiderLine = { people: number; ratePerSession: number; payeeName: string | null; note: string | null };
export type DraftOutsider = OutsiderLine & { key: string };
/** A person to invite; with `behalf` ("Đã đồng ý") the invitation is answered at once for them (by phone or Zalo); the reason is the one of the whole draft. */
export type DraftPerson = PickedPerson & { behalf: boolean };
/** The invitations of a draft: who, the time to answer, and the ONE reason kept for every person confirmed on their behalf. */
export type InviteDraft = { invites: ReadonlyMap<string, DraftPerson>; deadline: DeadlineMinutes; reason: string };
export type PeopleDraft = InviteDraft & { outsiders: readonly DraftOutsider[] };

export const emptyInvites: InviteDraft = { invites: new Map(), deadline: 30, reason: "" };
export const emptyPeople: PeopleDraft = { ...emptyInvites, outsiders: [] };
export const anyBehalf = (draft: Pick<InviteDraft, "invites">) => [...draft.invites.values()].some((person) => person.behalf);

/** The people of the plan as it will stand once it is made: whoever is confirmed on their behalf and the outsiders count; an invited person counts only after answering yes. */
export function draftStaffing(required: number, draft: PeopleDraft) {
  const confirmed = [...draft.invites.values()].filter((person) => person.behalf).length, outsiders = draft.outsiders.reduce((sum, line) => sum + line.people, 0);
  const present = confirmed + outsiders;
  return { required, confirmed, outsiders, present, missing: Math.max(0, required - present), invited: draft.invites.size - confirmed, full: present >= required };
}
export const draftRatio = (required: number, draft: PeopleDraft) => peopleRatio(draftStaffing(required, draft));

/** What is wrong with the invitations before they are sent: confirming anyone on their behalf needs the shared reason (at most 500 characters). */
export function peopleProblem(draft: InviteDraft): string | undefined {
  if (!anyBehalf(draft)) return undefined;
  if (!draft.reason.trim()) return "Nhập lý do xác nhận thay (dùng chung cho những người đã đồng ý).";
  return draft.reason.trim().length > 500 ? "Lý do xác nhận thay tối đa 500 ký tự." : undefined;
}

/** What has been sent already, so a retry sends only what is left. */
export type SendProgress = { plan?: WorkDayPlan; invited: boolean; confirmed: Set<string>; outsiders: Set<string> };
export const freshProgress = (): SendProgress => ({ invited: false, confirmed: new Set(), outsiders: new Set() });
export type SendFailure = { key: string; label: string; message: string };

type Calls = {
  create(): Promise<Result<WorkDayPlan>>;
  invite(planId: string, employeeIds: readonly string[], deadline: DeadlineMinutes): Promise<Result<WorkDayPlan>>;
  /** Confirms an employee on their behalf, whether or not they are on the plan yet: nothing is sent to them. */
  confirmEmployee(planId: string, employeeId: string, reason: string, moveExisting: boolean): Promise<Result<WorkDayPlan>>;
  addOutsider(planId: string, line: OutsiderLine): Promise<Result<WorkDayPlan>>;
  /** The question of a person already working elsewhere that day; true = move them here. */
  askMove(question: string): Promise<boolean>;
};

const unreachable: Result<never> = { status: "error", httpStatus: 0, uncertain: true };
const attempt = async <T,>(call: () => Promise<Result<T>>): Promise<Result<T>> => { try { return await call(); } catch { return unreachable; } };

/**
 * Makes the plan and then sends its people in order: the invitations (one call, with the deadline, for the people whose switch is off), the confirmations on behalf (no invitation or message goes to them),
 * the outsider lines. Each call answers the whole plan, kept in `progress.plan`. A failed call is reported and the rest still goes, since none depends on another; `progress` remembers what went through,
 * so calling again after a failure finishes only what is left and never makes a second plan. No plan is made when the first call fails (`progress.plan` stays empty).
 */
export async function sendPlan(draft: PeopleDraft, calls: Calls, progress: SendProgress): Promise<SendFailure[]> {
  const failures: SendFailure[] = [];
  if (!progress.plan) {
    const made = await attempt(calls.create);
    if (made.status !== "success") return [{ key: "create", label: "Tạo kế hoạch", message: planError(made) }];
    progress.plan = made.data;
  }
  const planId = progress.plan.id, reason = draft.reason.trim();
  const take = (result: Result<WorkDayPlan>) => { if (result.status === "success") progress.plan = result.data; };

  const invited = [...draft.invites.values()].filter((person) => !person.behalf);
  if (invited.length && !progress.invited) {
    const result = await attempt(() => calls.invite(planId, invited.map((person) => person.id), draft.deadline));
    take(result);
    if (result.status === "success") progress.invited = true; else failures.push({ key: "invite", label: `Mời ${invited.length} nhân viên`, message: planError(result) });
  }
  for (const person of draft.invites.values()) {
    if (!person.behalf || progress.confirmed.has(person.id)) continue;
    const label = `Xác nhận thay ${person.name}`;
    let result = await attempt(() => calls.confirmEmployee(planId, person.id, reason, false));
    const question = result.status === "success" ? undefined : moveQuestion(result);
    if (question) {
      if (!await calls.askMove(question)) { failures.push({ key: `confirm:${person.id}`, label, message: "Chưa xác nhận thay vì người này đang làm ở bè khác trong ngày." }); continue; }
      result = await attempt(() => calls.confirmEmployee(planId, person.id, reason, true));
    }
    take(result);
    if (result.status === "success") progress.confirmed.add(person.id); else failures.push({ key: `confirm:${person.id}`, label, message: planError(result) });
  }
  for (const line of draft.outsiders) {
    if (progress.outsiders.has(line.key)) continue;
    // Only the line itself goes to the API (the key of the draft is the screen's).
    const result = await attempt(() => calls.addOutsider(planId, { people: line.people, ratePerSession: line.ratePerSession, payeeName: line.payeeName, note: line.note }));
    take(result);
    if (result.status === "success") progress.outsiders.add(line.key); else failures.push({ key: `outsider:${line.key}`, label: `Thuê ngoài ${line.people} người`, message: planError(result) });
  }
  return failures;
}
