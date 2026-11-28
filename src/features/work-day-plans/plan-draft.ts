import type { DeadlineMinutes, WorkDayPlan } from "./contracts";
import type { PickedPerson } from "./employee-invite-picker";
import { moveQuestion, planError, type Result } from "./repository";
import { peopleRatio } from "./plan-model";

/** An outsider line before its plan exists. */
export type OutsiderLine = { people: number; ratePerSession: number; payeeName: string | null; note: string | null };
export type DraftOutsider = OutsiderLine & { key: string };
/** A person to invite; with `behalf` the invitation is answered at once for them (by phone or Zalo), with the reason kept on the plan. */
export type DraftPerson = PickedPerson & { behalf: boolean; reason: string };
export type PeopleDraft = { invites: ReadonlyMap<string, DraftPerson>; deadline: DeadlineMinutes; outsiders: readonly DraftOutsider[] };

export const emptyPeople: PeopleDraft = { invites: new Map(), deadline: 30, outsiders: [] };

/** The people of the plan as it will stand once it is made: whoever is confirmed on their behalf and the outsiders count; an invited person counts only after answering yes. */
export function draftStaffing(required: number, draft: PeopleDraft) {
  const confirmed = [...draft.invites.values()].filter((person) => person.behalf).length, outsiders = draft.outsiders.reduce((sum, line) => sum + line.people, 0);
  const present = confirmed + outsiders;
  return { required, confirmed, outsiders, present, missing: Math.max(0, required - present), invited: draft.invites.size - confirmed, full: present >= required };
}
export const draftRatio = (required: number, draft: PeopleDraft) => peopleRatio(draftStaffing(required, draft));

/** What is wrong with the people before the plan is made: a person confirmed on their behalf needs the reason. */
export function peopleProblem(draft: PeopleDraft): string | undefined {
  const missing = [...draft.invites.values()].filter((person) => person.behalf && !person.reason.trim());
  if (missing.length) return `Nhập lý do xác nhận thay cho ${missing.map((person) => person.name).join(", ")}.`;
  const long = [...draft.invites.values()].find((person) => person.reason.trim().length > 500);
  return long ? `Lý do xác nhận thay cho ${long.name} tối đa 500 ký tự.` : undefined;
}

/** What has been sent already, so a retry sends only what is left. */
export type SendProgress = { plan?: WorkDayPlan; invited: boolean; confirmed: Set<string>; outsiders: Set<string> };
export const freshProgress = (): SendProgress => ({ invited: false, confirmed: new Set(), outsiders: new Set() });
export type SendFailure = { key: string; label: string; message: string };

type Calls = {
  create(): Promise<Result<WorkDayPlan>>;
  invite(planId: string, employeeIds: readonly string[], deadline: DeadlineMinutes): Promise<Result<WorkDayPlan>>;
  confirm(planId: string, memberId: string, reason: string, moveExisting: boolean): Promise<Result<WorkDayPlan>>;
  addOutsider(planId: string, line: OutsiderLine): Promise<Result<WorkDayPlan>>;
  /** The question of a person already working elsewhere that day; true = move them here. */
  askMove(question: string): Promise<boolean>;
};

const unreachable: Result<never> = { status: "error", httpStatus: 0, uncertain: true };
const attempt = async <T,>(call: () => Promise<Result<T>>): Promise<Result<T>> => { try { return await call(); } catch { return unreachable; } };

/**
 * Makes the plan and then sends its people in order: the invitations (one call, with the deadline), the confirmations on behalf, the outsider lines. Each call answers the whole plan, kept in
 * `progress.plan`. A failed call is reported and the rest still goes where it does not depend on it; `progress` remembers what went through, so calling again after a failure finishes only
 * what is left and never makes a second plan. No plan is made when the first call fails (`progress.plan` stays empty).
 */
export async function sendPlan(draft: PeopleDraft, calls: Calls, progress: SendProgress): Promise<SendFailure[]> {
  const failures: SendFailure[] = [];
  if (!progress.plan) {
    const made = await attempt(calls.create);
    if (made.status !== "success") return [{ key: "create", label: "Tạo kế hoạch", message: planError(made) }];
    progress.plan = made.data;
  }
  const planId = progress.plan.id;
  const take = (result: Result<WorkDayPlan>) => { if (result.status === "success") progress.plan = result.data; };

  if (draft.invites.size && !progress.invited) {
    const result = await attempt(() => calls.invite(planId, [...draft.invites.keys()], draft.deadline));
    take(result);
    if (result.status === "success") progress.invited = true; else failures.push({ key: "invite", label: `Mời ${draft.invites.size} nhân viên`, message: planError(result) });
  }
  for (const person of draft.invites.values()) {
    if (!person.behalf || progress.confirmed.has(person.id)) continue;
    const member = progress.plan.members?.find((item) => item.employeeId === person.id);
    const label = `Xác nhận thay ${person.name}`;
    if (!member) { if (progress.invited) failures.push({ key: `confirm:${person.id}`, label, message: "Không thấy người này trong danh sách mời của kế hoạch." }); continue; }
    let result = await attempt(() => calls.confirm(planId, member.id, person.reason.trim(), false));
    const question = result.status === "success" ? undefined : moveQuestion(result);
    if (question) {
      if (!await calls.askMove(question)) { failures.push({ key: `confirm:${person.id}`, label, message: "Chưa xác nhận thay vì người này đang làm ở bè khác trong ngày." }); continue; }
      result = await attempt(() => calls.confirm(planId, member.id, person.reason.trim(), true));
    }
    take(result);
    if (result.status === "success") progress.confirmed.add(person.id); else failures.push({ key: `confirm:${person.id}`, label, message: planError(result) });
  }
  for (const line of draft.outsiders) {
    if (progress.outsiders.has(line.key)) continue;
    const result = await attempt(() => calls.addOutsider(planId, line));
    take(result);
    if (result.status === "success") progress.outsiders.add(line.key); else failures.push({ key: `outsider:${line.key}`, label: `Thuê ngoài ${line.people} người`, message: planError(result) });
  }
  return failures;
}
