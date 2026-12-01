import type { PlanKind, PlanStatus, WorkDayPlan } from "@/features/work-day-plans/contracts";
import { planKindLabel, planPlace } from "@/features/work-day-plans/plan-model";
import { shiftDay } from "./schedule-model";

/** The most days one read of plans may cover (the API refuses a longer period). */
export const PERIOD_DAYS = 62;
/** The longest period the list reads at once, in days; a longer range shows its last year. */
export const MAX_LIST_DAYS = 366;
/** "Toàn thời gian" reads up to the day this far ahead of today, and a year of days back from it. */
const ALL_AHEAD_DAYS = 62;

export type ListFilters = { kinds: readonly PlanKind[]; statuses: readonly PlanStatus[]; raftId: string; search: string };
export const listStatuses: readonly PlanStatus[] = ["Staffing", "Ready", "Locked", "InProgress", "Completed", "Cancelled"];
/** A cancelled plan is out of the way until asked for. */
export const defaultStatuses: readonly PlanStatus[] = ["Staffing", "Ready", "Locked", "InProgress", "Completed"];

const dayDiff = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** The days to read for a time filter ("" = open end), kept to `MAX_LIST_DAYS`: `clamped` says the range was cut to its last days. */
export function effectiveRange(time: { from: string; to: string }, today: string) {
  const to = time.to || shiftDay(today, ALL_AHEAD_DAYS);
  let from = time.from || shiftDay(to, -(MAX_LIST_DAYS - 1));
  if (from > to) from = to;
  const clamped = dayDiff(from, to) + 1 > MAX_LIST_DAYS;
  if (clamped) from = shiftDay(to, -(MAX_LIST_DAYS - 1));
  return { from, to, clamped };
}

/** The reads that cover `from`..`to`, each at most `PERIOD_DAYS` days. */
export function periodWindows(from: string, to: string): { from: string; to: string }[] {
  const windows: { from: string; to: string }[] = [];
  for (let start = from; start <= to; start = shiftDay(start, PERIOD_DAYS)) windows.push({ from: start, to: shiftDay(start, PERIOD_DAYS - 1) < to ? shiftDay(start, PERIOD_DAYS - 1) : to });
  return windows;
}

const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

/** Kind, status, raft and search of the filter rail (an empty kind or status list means all of them). The search reads the plan code, the raft or batch and the person in charge. */
export function filterPlans(plans: readonly WorkDayPlan[], filters: ListFilters): WorkDayPlan[] {
  const term = fold(filters.search.trim());
  return plans.filter((plan) => (!filters.kinds.length || filters.kinds.includes(plan.kind)) && (!filters.statuses.length || filters.statuses.includes(plan.status))
    && (!filters.raftId || plan.raft?.id === filters.raftId)
    && (!term || [plan.code, plan.raft?.code, plan.nurseryBatch?.code, plan.harvestPlan?.harvestPlanCode, plan.responsible?.name].some((text) => !!text && fold(text).includes(term))));
}

/** The rafts the plans of the period stand on, for the "Bè" filter. */
export function raftChoices(plans: readonly WorkDayPlan[]) {
  const rafts = new Map<string, string>();
  for (const plan of plans) if (plan.raft) rafts.set(plan.raft.id, plan.raft.code);
  return [...rafts.entries()].map(([id, code]) => ({ id, code })).sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
}

export type ListSortKey = "code" | "time" | "kind" | "place" | "responsible" | "people" | "status";
export type ListSort = { key: ListSortKey; direction: "asc" | "desc" };
export const defaultListSort: ListSort = { key: "code", direction: "desc" };
const statusOrder: Record<PlanStatus, number> = { Staffing: 0, Ready: 1, Locked: 2, InProgress: 3, Completed: 4, Cancelled: 5 };
const text = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true });

const compare: Record<ListSortKey, (a: WorkDayPlan, b: WorkDayPlan) => number> = {
  code: (a, b) => text(a.code, b.code),
  time: (a, b) => text(a.startsAt ?? `${a.workDate}T00:00`, b.startsAt ?? `${b.workDate}T00:00`),
  kind: (a, b) => text(planKindLabel(a), planKindLabel(b)),
  place: (a, b) => text(planPlace(a), planPlace(b)),
  responsible: (a, b) => text(a.responsible?.name ?? "", b.responsible?.name ?? ""),
  people: (a, b) => a.staffing.present - b.staffing.present || a.staffing.required - b.staffing.required,
  status: (a, b) => statusOrder[a.status] - statusOrder[b.status],
};

/** The plans in the order of the chosen column; ties fall back to the code, newest first, so a page never shuffles. */
export function sortList(plans: readonly WorkDayPlan[], sort: ListSort): WorkDayPlan[] {
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...plans].sort((a, b) => sign * compare[sort.key](a, b) || -text(a.code, b.code));
}

/** "KV01 / B01", or "KV01 / NU000003" for a care day, or just the zone. */
export const listPlace = (plan: Pick<WorkDayPlan, "zone" | "raft" | "nurseryBatch">) => [plan.zone.code, plan.raft?.code ?? plan.nurseryBatch?.code].filter(Boolean).join(" / ");
