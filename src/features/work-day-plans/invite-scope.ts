import type { SortState } from "@/components/ui/management-screen/management-table";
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

/** What the headings of the people table sort by; `day` is "Tình trạng ngày đó". */
export type InviteSortKey = "code" | "name" | "kind" | "zone" | "phone" | "day";
export const defaultInviteSort: SortState = { key: "name", direction: "asc" };

const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
const isBlank = (value: string) => !value.trim() || value === "—";

/** The text a person is sorted by under a heading; `dayLabel` is what the day holds for them. */
export function personSortValue(person: PickedPerson, key: string, dayLabel: string): string {
  switch (key) {
    case "code": return person.code;
    case "kind": return person.kind ? employeeKindLabel(person.kind) : "";
    case "zone": return person.zones?.map((zone) => zone.code).join(", ") ?? "";
    case "phone": return person.phone;
    case "day": return dayLabel;
    default: return person.name;
  }
}

/**
 * The people ordered by one heading, in Vietnamese order with numbers read as numbers (NV2 before NV10). A blank value is last in both directions; equal values keep name then code order.
 * `valueOf` reads the text of a person under a heading, so a caller can fill what its entries lack.
 */
export function sortPeople<T extends PickedPerson>(people: readonly T[], sort: SortState, valueOf: (person: T, key: string) => string): T[] {
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...people].sort((a, b) => {
    const left = valueOf(a, sort.key), right = valueOf(b, sort.key), blankLeft = isBlank(left), blankRight = isBlank(right);
    if (blankLeft !== blankRight) return blankLeft ? 1 : -1;
    const primary = blankLeft ? 0 : sign * collator.compare(left, right);
    return primary || collator.compare(a.name, b.name) || collator.compare(a.code, b.code);
  });
}

export type InviteGroup<T> = Readonly<{ key: "Staff" | "SeasonalWorker" | "Other" | "All"; label: string; total: number; rows: T[] }>;
const groupLabel = { Staff: "Nội bộ", SeasonalWorker: "Thời vụ", Other: "Khác" } as const;

/**
 * The rows of the table as groups, at most `limit` rows drawn over all of them. Under "Tất cả" the people are grouped Nội bộ, Thời vụ, then Khác (nobody of a known kind), each keeping the order
 * it came in and a group nobody belongs to left out; `total` counts the whole group, also past the cut. Any other scope is one group without a heading.
 */
export function groupPeople<T extends PickedPerson>(people: readonly T[], scope: InviteScope, limit: number): InviteGroup<T>[] {
  const parts: { key: InviteGroup<T>["key"]; label: string; list: T[] }[] = scope === "All"
    ? (["Staff", "SeasonalWorker", "Other"] as const).map((key) => ({ key, label: groupLabel[key], list: people.filter((person) => (person.kind ?? "Other") === key) }))
    : [{ key: "All", label: "", list: [...people] }];
  let room = limit;
  return parts.filter((part) => part.list.length).map((part) => {
    const rows = part.list.slice(0, Math.max(room, 0));
    room -= rows.length;
    return { key: part.key, label: part.label, total: part.list.length, rows };
  });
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
