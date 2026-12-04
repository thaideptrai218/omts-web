import type { FunctionPermission } from "@/features/access/domain/function-permission";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { isDateOnly } from "@/shared/format/date-only";

export type ScheduleAccess = (action: "View" | "Create" | "Edit" | "Delete", zoneId?: string) => boolean;
/** A row of "Theo nhân viên". `kind`: "Staff" (nội bộ) or "SeasonalWorker" (thời vụ) when known. */
export type SchedulePerson = { id: string; name: string; code?: string; kind?: string; zoneIds?: readonly string[] };
/** One cell of "Theo nhân viên": the person on a day. */
export type ScheduleCell = { person: SchedulePerson; day: string };

/** Function grants, including their zone scopes, are the only Staff authorization input. */
export function scheduleAllowed(identity: { subjectType: string }, grants: readonly FunctionPermission[], action: Parameters<ScheduleAccess>[0], zoneId?: string) {
  if (identity.subjectType === "CooperativeOwner") return true;
  // The Accountant reads the calendar (every zone, no writes) with PAYROLL View, to see the plans behind the people hired outside.
  if (action === "View" && identity.subjectType === "Staff" && grants.some((grant) => grant.functionCode === "PAYROLL" && grant.action === "View")) return true;
  return identity.subjectType === "Staff" && grants.some((grant) => grant.functionCode === "WORK_ASSIGNMENTS"
    && grant.action === action && grant.dataScope === "AssignedZone"
    && (grant.scope.kind === "all-zones" || (zoneId ? grant.scope.zoneIds.includes(zoneId) : grant.scope.zoneIds.length > 0)));
}

export function shiftDay(day: string, offset: number) {
  const value = new Date(`${day}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

export function weekStart(day: string) {
  if (!isDateOnly(day)) throw new Error("Ngày không hợp lệ");
  return shiftDay(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
}
export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, index) => shiftDay(monday, index));
export const weekdayLabels = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"] as const;

/** The members who hold a place on a plan: invited, or confirmed (an answer of "no", an expired or an unsuccessful invitation holds nothing). */
const holdsPlace = (state: string) => state === "Invited" || state === "Accepted" || state === "ConfirmedOnBehalf";

/** The plans (not cancelled) a person is on on a day, from the plans read with their members. */
export function personDayPlans(personId: string, day: string, plans: readonly WorkDayPlan[]) {
  return plans.filter((plan) => plan.workDate === day && plan.status !== "Cancelled" && plan.members?.some((member) => member.employeeId === personId && holdsPlace(member.state)));
}

/** The rows of "Theo nhân viên": the roster, and anyone who is on a plan of the week but not on the roster (left the zone, or the roster could not be read). */
export function schedulePeople(roster: readonly SchedulePerson[], plans: readonly WorkDayPlan[]) {
  const people = new Map(roster.map((person) => [person.id, person]));
  for (const plan of plans) for (const member of plan.members ?? []) {
    if (holdsPlace(member.state) && !people.has(member.employeeId)) people.set(member.employeeId, { id: member.employeeId, name: member.name, code: member.code ?? undefined });
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export type NameOrder = "asc" | "desc";
const kindRank = (kind?: string) => kind === "Staff" ? 0 : kind === "SeasonalWorker" ? 2 : 1;

/** The row order of "Theo nhân viên": nội bộ first and thời vụ last in both directions (a person of unknown kind sits between), then by name in Vietnamese order. */
export function orderPeople(people: readonly SchedulePerson[], order: NameOrder) {
  const sign = order === "asc" ? 1 : -1;
  return [...people].sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || sign * a.name.localeCompare(b.name, "vi"));
}

/** The roster narrowed to the zones of the header: staff work in zones, seasonal workers (no working zone) are placed by plan and always stay. Empty `zoneIds` = everyone. */
export function rosterInZones(roster: readonly SchedulePerson[], zoneIds: readonly string[]) {
  return zoneIds.length ? roster.filter((person) => person.kind === "SeasonalWorker" || !person.zoneIds || person.zoneIds.some((id) => zoneIds.includes(id))) : [...roster];
}

/** Screen-reader name of a cell, e.g. "Nguyễn Văn A, Thứ Ba 25/11/2026: KNL000012 · Thả giống" (an empty cell says "chưa có kế hoạch"). */
export const cellAccessibleName = (person: string, weekday: string, date: string, plans: readonly string[]) =>
  `${person}, ${weekday} ${date}: ${plans.length ? plans.join("; ") : "chưa có kế hoạch"}`;
