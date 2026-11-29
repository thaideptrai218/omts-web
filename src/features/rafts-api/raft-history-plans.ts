import { planRepository as harvestPlanRepository } from "@/features/harvest-plans/repository";
import type { LotRow } from "@/features/harvest-lots/contracts";
import { planRepository } from "@/features/work-day-plans/repository";
import type { SeedingRecord } from "./raft-history-model";

/** The work-day plan (KNL) a record was made from: its id opens the plan, its code is what the table shows. */
export type PlanRef = { id: string; code: string };
/** Record id -> plan; a record without a plan, or one whose plan could not be read, is absent. */
export type PlanMap = ReadonlyMap<string, PlanRef>;

const WINDOW_DAYS = 62;
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/** The days cut into runs of at most 62 days: one list read of the plans covers one run. */
export function dayWindows(days: readonly string[]): { from: string; to: string }[] {
  const sorted = [...new Set(days)].sort(), runs: { from: string; to: string }[] = [];
  for (const day of sorted) {
    const last = runs[runs.length - 1];
    if (last && dayNumber(day) - dayNumber(last.from) < WINDOW_DAYS) last.to = day; else runs.push({ from: day, to: day });
  }
  return runs;
}

/**
 * The plan of each seeding session on the page. A session does not carry its plan, and the plan list has no raft filter and no record, so the plans of the raft on the days of the sessions
 * are listed (Thả giống, per run of 62 days) and each finished one of the same day is read, to match the session it produced by id. A read that fails leaves its sessions without a plan.
 */
export async function seedingPlans(zoneId: string, raftId: string, records: readonly Pick<SeedingRecord, "id" | "seedingDate">[], signal: AbortSignal): Promise<PlanMap> {
  const found = new Map<string, PlanRef>();
  if (!records.length) return found;
  const lists = await Promise.all(dayWindows(records.map(record => record.seedingDate)).map(window => planRepository.list({ ...window, zoneIds: [zoneId], kind: "Seeding" }, signal).catch(() => undefined)));
  const days = new Set(records.map(record => record.seedingDate)), needed = new Set<string>();
  for (const list of lists) if (list?.status === "success") for (const plan of list.data) {
    if (plan.raft?.id === raftId && days.has(plan.workDate) && (plan.status === "Completed" || plan.status === "InProgress")) needed.add(plan.id);
  }
  const details = await Promise.all([...needed].map(id => planRepository.detail(id, signal).catch(() => undefined)));
  for (const detail of details) if (detail?.status === "success" && detail.data.record?.kind === "SeedingRecord") found.set(detail.data.record.id, { id: detail.data.id, code: detail.data.code });
  return found;
}

/**
 * The plan of each harvest lot on the page: the lot names its KHT, and the line of that KHT that produced the lot names the work-day plan of the raft.
 * Each KHT is read once; one that cannot be read leaves its lots without a plan.
 */
export async function harvestPlans(lots: readonly Pick<LotRow, "id" | "harvestPlan">[], signal: AbortSignal): Promise<PlanMap> {
  const found = new Map<string, PlanRef>(), ids = [...new Set(lots.flatMap(lot => lot.harvestPlan ? [lot.harvestPlan.id] : []))];
  const views = await Promise.all(ids.map(id => harvestPlanRepository.detail(id, signal).catch(() => undefined)));
  for (const view of views) if (view?.status === "success") for (const line of view.data.lines) if (line.lot && line.workPlan) found.set(line.lot.id, { id: line.workPlan.id, code: line.workPlan.code });
  return found;
}
