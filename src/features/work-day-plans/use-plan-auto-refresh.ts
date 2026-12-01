"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { WorkDayPlan } from "./contracts";
import { isStaffing } from "./plan-model";
import { planRepository } from "./repository";

/** How often the plan is read again while it is still being staffed and the page is in view. */
export const STAFFING_POLL_MS = 30_000;
/** How often the clock of the "còn n phút" texts moves. */
const TICK_MS = 30_000;

/** The current time (ms), moved every half minute while the page is in view: the remaining minutes of an invitation. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => { if (document.visibilityState !== "hidden") setNow(Date.now()); }, TICK_MS);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/**
 * Keeps the people of a plan current without a click. While the plan is Chưa đủ người or Đủ người (invitations can still be answered or expire) and the page is in view, the plan is read again every
 * 30 seconds; it is also read when the window gets focus or the page comes back into view. A plan that is locked or closed no longer changes by itself, so it is not polled.
 * A read is dropped when it is stale: a write of the screen (`take`) finished while it was on its way, or `busy` says a write or a dialog with writes is open. Reads are aborted when the tab goes away,
 * and a failed read changes nothing. Every answer of a write of the screen must go through the returned `take`, which counts it and passes it on to `onPlan`.
 */
export function usePlanAutoRefresh(plan: Pick<WorkDayPlan, "id" | "status">, onPlan: (plan: WorkDayPlan) => void, busy: boolean) {
  const latest = useRef({ onPlan, busy }), writes = useRef(0);
  useEffect(() => { latest.current = { onPlan, busy }; });
  const polling = isStaffing(plan.status);

  useEffect(() => {
    const controller = new AbortController();
    let reading = false;
    async function reload() {
      if (reading || latest.current.busy || document.visibilityState === "hidden") return;
      reading = true;
      const seen = writes.current;
      let result: Awaited<ReturnType<typeof planRepository.detail>> | undefined;
      try { result = await planRepository.detail(plan.id, controller.signal); } catch { result = undefined; }
      reading = false;
      if (controller.signal.aborted || latest.current.busy || writes.current !== seen || result?.status !== "success") return;
      latest.current.onPlan(result.data);
    }
    const onFocus = () => { void reload(); };
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    const timer = polling ? window.setInterval(() => void reload(), STAFFING_POLL_MS) : undefined;
    return () => { controller.abort(); if (timer) window.clearInterval(timer); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisible); };
  }, [plan.id, polling]);

  return { take: useCallback((next: WorkDayPlan) => { writes.current += 1; latest.current.onPlan(next); }, []) };
}
