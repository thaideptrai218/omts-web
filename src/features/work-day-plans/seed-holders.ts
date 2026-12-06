import { useCallback } from "react";
import { businessToday, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "./contracts";
import { isClosed } from "./plan-model";
import { planRepository, type Result } from "./repository";

/** Open plans that hold seed: a Thả giống plan holds pieces of a nursery batch, an Ươm giống plan pieces of a seed lot. The options of the form only carry the total held. */
export type SeedSourceKind = "batch" | "lot";
export type SeedHolder = { id: string; code: string; workDate: string; quantity: number };
export type SeedHolders = ReadonlyMap<string, readonly SeedHolder[]>;

const shift = (day: string, days: number) => { const date = new Date(`${day}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10); };

/** The holders by batch id or seed lot id among some plans; `exceptPlanId` (the plan being edited) is left out. */
export function holdersOf(plans: readonly WorkDayPlan[], kind: SeedSourceKind, exceptPlanId?: string): SeedHolders {
  const found = new Map<string, SeedHolder[]>();
  for (const plan of plans) {
    const source = kind === "batch" ? plan.kind === "Seeding" ? plan.sourceNurseryBatch : undefined : plan.kind === "Nursery" ? plan.sourceSeedLot : undefined;
    if (!source || isClosed(plan.status) || plan.id === exceptPlanId) continue;
    found.set(source.id, [...found.get(source.id) ?? [], { id: plan.id, code: plan.code, workDate: plan.workDate, quantity: plan.expectedQuantity ?? 0 }]);
  }
  return found;
}

/** The API reads at most 62 days at once: the 62 days up to today and the 62 after it. An open plan outside them is not named. */
async function readPlans(signal: AbortSignal): Promise<Result<WorkDayPlan[]>> {
  const today = businessToday();
  const reads = await Promise.all([{ from: shift(today, -61), to: today }, { from: shift(today, 1), to: shift(today, 62) }].map((window) => planRepository.list(window, signal)));
  const plans: WorkDayPlan[] = [];
  for (const read of reads) {
    if (read.status !== "success") return read;
    plans.push(...read.data);
  }
  return { status: "success", data: plans };
}

/** Who holds the seed, read only when `enabled`. A failed read names nobody. */
export function useSeedHolders(kind: SeedSourceKind, enabled: boolean, exceptPlanId?: string) {
  const read = useRemote(useCallback(async (signal: AbortSignal): Promise<Result<WorkDayPlan[]>> => {
    if (!enabled) return { status: "success", data: [] };
    try { return await readPlans(signal); } catch { return { status: "error", httpStatus: 0, uncertain: false }; }
  }, [enabled]));
  return { holders: holdersOf(read.data ?? [], kind, exceptPlanId), loading: read.loading, reload: read.reload };
}
