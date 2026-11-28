"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { planRepository } from "@/features/work-day-plans/repository";
import { shiftDay } from "./schedule-model";

/** The plans of the week from `monday` in the zones of the header (none = every zone the caller sees). `refresh` rereads them without a loading state. */
export function useWeekPlans(monday: string, zoneIds: readonly string[]) {
  const key = zoneIds.join(",");
  return useRemote(useCallback((signal: AbortSignal) => planRepository.list({ from: monday, to: shiftDay(monday, 6), zoneIds: key ? key.split(",") : undefined }, signal), [monday, key]));
}

const POOL = 4;
/**
 * The list of plans carries no members, so "Theo nhân viên" reads the plans one by one, a few at a time, and only the ones it has not read at their current `rowVersion`.
 * `plans` is the list with the members filled in where they were read; `failed` counts the plans that could not be read.
 */
export function usePlanMembers(list: readonly WorkDayPlan[] | undefined, enabled: boolean) {
  const [details, setDetails] = useState<ReadonlyMap<string, WorkDayPlan>>(new Map()), [progress, setProgress] = useState({ loading: false, failed: 0 });
  const known = useRef(details);
  useEffect(() => { known.current = details; }, [details]);
  useEffect(() => {
    if (!enabled || !list) return;
    const controller = new AbortController();
    const todo = list.filter((plan) => plan.status !== "Cancelled" && known.current.get(plan.id)?.rowVersion !== plan.rowVersion);
    void (async () => {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      if (!todo.length) { setProgress((current) => current.loading ? { ...current, loading: false } : current); return; }
      setProgress({ loading: true, failed: 0 });
      let failed = 0;
      const worker = async () => {
        for (let plan = todo.shift(); plan; plan = todo.shift()) {
          const result = await planRepository.detail(plan.id, controller.signal).catch(() => undefined);
          if (controller.signal.aborted) return;
          if (result?.status === "success") { const read = result.data; setDetails((current) => new Map(current).set(read.id, read)); } else failed++;
        }
      };
      await Promise.all(Array.from({ length: Math.min(POOL, todo.length) }, worker));
      if (!controller.signal.aborted) setProgress({ loading: false, failed });
    })();
    return () => controller.abort();
  }, [list, enabled]);
  // The members read for the plan as it is now; a plan changed since (another row version) shows without members until it is read again.
  const plans = (list ?? []).map((plan) => { const read = details.get(plan.id); return read && read.rowVersion === plan.rowVersion ? read : plan; });
  return { plans, ...progress };
}
