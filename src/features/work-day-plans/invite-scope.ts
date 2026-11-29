import type { PlanAvailability } from "./contracts";

/** Someone who can be invited: an employee still working, with what the picker shows and filters by. */
export type PickedPerson = Readonly<{ id: string; code: string; name: string; phone: string; kind?: "Staff" | "SeasonalWorker"; zones?: readonly { id: string; code: string; name: string }[] }>;

/** Who the table of the picker lists: everyone, one kind of employee, the staff of one zone, or only what the search finds (hand-picking). */
export const inviteScopes = ["All", "Staff", "SeasonalWorker", "Zone", "Custom"] as const;
export type InviteScope = (typeof inviteScopes)[number];
export const inviteScopeLabel: Record<InviteScope, string> = { All: "Tất cả", Staff: "Nội bộ", SeasonalWorker: "Thời vụ", Zone: "Theo vùng", Custom: "Tùy chọn" };
export const employeeKindLabel = (kind: PickedPerson["kind"]) => kind === "Staff" ? "Nội bộ" : kind === "SeasonalWorker" ? "Thời vụ" : "—";

/** Lower case without diacritics, so "nguyen" finds "Nguyễn". */
const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Whether a person is listed under a scope. "Theo vùng" lists the staff who work in `zoneId` (seasonal workers have no working zone and are found under "Thời vụ"). */
export function inScope(person: PickedPerson, scope: InviteScope, zoneId: string): boolean {
  if (scope === "Staff" || scope === "SeasonalWorker") return person.kind === scope;
  if (scope === "Zone") return !!zoneId && !!person.zones?.some((zone) => zone.id === zoneId);
  return true;
}

/** Name, phone or code contains the search words (empty search matches everyone). */
export function matchesSearch(person: PickedPerson, search: string): boolean {
  const term = fold(search.trim());
  return !term || [person.name, person.phone, person.code].some((text) => fold(text).includes(term));
}

/**
 * The rows of the picker: the roster narrowed by the scope and the search, without the people already on the plan. "Tùy chọn" lists nobody until something is searched, since it is
 * the way to hand-pick one person; the other scopes list their whole group.
 */
export function listedPeople(roster: readonly PickedPerson[], scope: InviteScope, zoneId: string, search: string, skip: ReadonlySet<string>): PickedPerson[] {
  if (scope === "Custom" && !search.trim()) return [];
  return roster.filter((person) => !skip.has(person.id) && inScope(person, scope, zoneId) && matchesSearch(person, search));
}

export type DayState = Readonly<{ label: string; tone: "free" | "warn" }>;
/**
 * What the day already holds for a person, from the availability read: "Đã chấm công", "Nghỉ phép", "Đã có KNL000012" (another plan; the place when the plan code is unknown), else "Rảnh".
 * Never a block: the API decides. Work on `planId` (the plan being staffed) is no warning.
 */
export function dayState(entry: PlanAvailability | undefined, planId: string | undefined, codeOf: ReadonlyMap<string, string>): DayState {
  if (!entry) return { label: "Rảnh", tone: "free" };
  if (entry.checkedIn) return { label: "Đã chấm công", tone: "warn" };
  if (entry.onLeave) return { label: "Nghỉ phép", tone: "warn" };
  if (entry.place && entry.planId !== planId) {
    const code = entry.planId ? codeOf.get(entry.planId) : undefined;
    return { label: code ? `Đã có ${code}` : `Đã có việc: ${entry.place}`, tone: "warn" };
  }
  return { label: "Rảnh", tone: "free" };
}
