import { businessTime, toApiTime } from "@/features/operations/ui";
import type { MemberState, NurseryAction, PlanKind, PlanStatus, WorkDayPlan } from "./contracts";

export const kindLabel: Record<PlanKind, string> = { Harvest: "Thu hoạch", Nursery: "Ươm giống", Seeding: "Thả giống", Other: "Việc khác" };
/** The kind of a plan as cards and lists name it: a Việc khác plan is named by its job type. */
export const planKindLabel = (plan: Pick<WorkDayPlan, "kind" | "jobType">) => plan.kind === "Other" ? plan.jobType?.name ?? kindLabel.Other : kindLabel[plan.kind];
export const statusLabel: Record<PlanStatus, string> = { Staffing: "Chưa đủ người", Ready: "Đủ người", InProgress: "Đang làm", Completed: "Hoàn thành", Cancelled: "Đã hủy" };
export const memberLabel: Record<MemberState, string> = {
  Invited: "Đã mời", Accepted: "Đã nhận", ConfirmedOnBehalf: "Xác nhận thay", Declined: "Từ chối", Expired: "Hết hạn", Unsuccessful: "Không thành công",
};
type Tone = "success" | "danger" | "neutral" | "info" | "primary" | "warning";
export const statusTone: Record<PlanStatus, Tone> = { Staffing: "warning", Ready: "success", InProgress: "primary", Completed: "neutral", Cancelled: "danger" };
export const memberTone: Record<MemberState, Tone> = { Invited: "info", Accepted: "success", ConfirmedOnBehalf: "success", Declined: "danger", Expired: "neutral", Unsuccessful: "warning" };

/** A member who counts toward the people needed (the same two states the API counts). */
export const isConfirmed = (state: MemberState) => state === "Accepted" || state === "ConfirmedOnBehalf";
/** A member who can still be confirmed on their behalf: they have not answered yes. */
export const canConfirmOnBehalf = (state: MemberState) => !isConfirmed(state);
/**
 * What an Ươm giống plan does. An older plan has no action: one that already names its batch is a care day, one without is a start.
 */
export const nurseryActionOf = (plan: Pick<WorkDayPlan, "kind" | "nurseryAction" | "nurseryBatch">): NurseryAction | undefined =>
  plan.kind !== "Nursery" ? undefined : plan.nurseryAction ?? (plan.nurseryBatch ? "Care" : "Start");

/**
 * Whether the plan may be finished with the manual "Hoàn thành": a nursery Care day and any Việc khác (neither has a record). Every other plan completes when its record is saved (the API answers
 * 409 PLAN_RECORD_REQUIRED to the button). The API says so in `allowManualComplete`; until a plan carries it the answer is decided from the kind and the action.
 */
export const allowsManualComplete = (plan: Pick<WorkDayPlan, "kind" | "nurseryAction" | "nurseryBatch" | "allowManualComplete">): boolean =>
  plan.allowManualComplete ?? (plan.kind === "Other" || nurseryActionOf(plan) === "Care");

/** A plan nobody can change any more. */
export const isClosed = (status: PlanStatus) => status === "Completed" || status === "Cancelled";

type Counts = Pick<WorkDayPlan["staffing"], "present" | "required" | "missing" | "full">;
/** "n/m" of a card and the KHT list. */
export const peopleRatio = (staffing: Pick<Counts, "present" | "required">) => `${staffing.present}/${staffing.required}`;
/** The badge of the plan header: "Đủ người 5/5" or "Thiếu 2 người". */
export const staffingBadge = (staffing: Counts) => staffing.full ? `Đủ người ${peopleRatio(staffing)}` : `Thiếu ${staffing.missing} người`;

/** Where the plan works: its raft, or the zone for Ươm giống and a Việc khác without a raft. */
export const planPlace = (plan: Pick<WorkDayPlan, "raft" | "zone" | "nurseryBatch">) =>
  plan.raft ? plan.raft.code : `Vùng ${plan.zone.code}${plan.nurseryBatch ? ` · ${plan.nurseryBatch.code}` : ""}`;

const clock = (value: string) => businessTime(value).slice(11, 16);
/** "07:00" or "07:00 – 11:00" (the expected end is optional). */
export function planTimeText(plan: Pick<WorkDayPlan, "startsAt" | "expectedEndAt">) {
  if (!plan.startsAt) return plan.expectedEndAt ? `đến ${clock(plan.expectedEndAt)}` : "Cả ngày";
  return plan.expectedEndAt ? `${clock(plan.startsAt)} – ${clock(plan.expectedEndAt)}` : clock(plan.startsAt);
}

/** An instant of the API as the "yyyy-MM-ddTHH:mm" local value of the date pickers (empty when there is none). */
export const toLocalValue = (value: string | null | undefined) => value ? businessTime(value) : "";
/** A picker value as the instant the API takes (null when empty). */
export const fromLocalValue = (value: string) => value ? toApiTime(value) : null;
/** The same clock time on another day: moving the day of a plan keeps its start and end hours. */
/** A clock time (HH:mm) on the plan day as a picker value; an empty time clears it. */
export const atTime = (day: string, time: string) => time && day ? `${day}T${time}` : "";
export const onDay = (local: string, day: string) => local && day ? `${day}${local.slice(10)}` : local;
/** The day after a "yyyy-MM-dd" day. */
export function nextDay(day: string) { const date = new Date(`${day}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + 1); return date.toISOString().slice(0, 10); }
/** The start and end of a work shift on the plan day as picker values; the end is on the next day when the shift runs overnight. Both stay editable. */
export function shiftTimes(shift: { start: string; end: string; endsNextDay: boolean }, day: string) {
  return { startsAt: atTime(day, shift.start.slice(0, 5)), expectedEndAt: atTime(shift.endsNextDay ? nextDay(day) : day, shift.end.slice(0, 5)) };
}
/** The plan moved to another day keeps its hours, and the end keeps its distance in days from the start (an overnight end stays on the next day). */
export function moveToDay(values: { startsAt: string; expectedEndAt: string }, day: string) {
  const offset = values.startsAt && values.expectedEndAt && values.expectedEndAt.slice(0, 10) > values.startsAt.slice(0, 10) ? 1 : 0;
  return { startsAt: onDay(values.startsAt, day), expectedEndAt: onDay(values.expectedEndAt, offset ? nextDay(day) : day) };
}

/** Plans of a day, in the order a card list shows them: earliest start first, then by code. */
export function sortPlans(plans: readonly WorkDayPlan[]) {
  return [...plans].sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? "") || a.code.localeCompare(b.code));
}

/** Plans of the period grouped by their work date. */
export function groupByDay(plans: readonly WorkDayPlan[]) {
  const days = new Map<string, WorkDayPlan[]>();
  for (const plan of plans) days.set(plan.workDate, [...(days.get(plan.workDate) ?? []), plan]);
  for (const [day, list] of days) days.set(day, sortPlans(list));
  return days;
}

/** The one short sentence under the title of an opened plan: what its status means and what to do next. */
export function statusSentence(plan: Pick<WorkDayPlan, "status" | "staffing" | "kind" | "cancelReason">): string {
  switch (plan.status) {
    case "Staffing": return `Còn thiếu ${plan.staffing.missing} người. Mời thêm nhân viên hoặc thêm người ngoài ở tab Người tham gia.`;
    case "Ready": return plan.kind === "Nursery" || plan.kind === "Other" ? "Đủ người, sẵn sàng làm việc." : "Đủ người, sẵn sàng làm việc và ghi nhận.";
    case "InProgress": return plan.kind === "Other" ? "Đang làm việc. Bấm Hoàn thành khi xong việc." : "Đang làm việc. Ghi nhận khi xong việc.";
    case "Completed": return "Kế hoạch đã hoàn thành.";
    case "Cancelled": return plan.cancelReason ? `Kế hoạch đã hủy: ${plan.cancelReason}.` : "Kế hoạch đã hủy.";
  }
}
