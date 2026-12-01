"use client";
import { useEffect, useRef, useState } from "react";
import { readInbox } from "@/features/inbox-api/repository";
import type { WorkDayPlan } from "./contracts";
import { planRepository } from "./repository";

/** How often the inbox is looked at for a new staffing notice while the page is in view. */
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
 * Keeps the people of a plan current without a click: the plan is read again when the window gets focus or the page comes back into view, and when a new WORK_DAY_PLAN_STAFFING notice about this plan
 * reaches the inbox (the notice is how the API tells the person in charge that someone answered, that an invitation expired or that the team is short). `busy` holds the reads back while a write of the
 * screen is running, so an answer is never replaced by an older read. A failed read changes nothing.
 */
export function usePlanAutoRefresh(plan: Pick<WorkDayPlan, "id" | "code">, onPlan: (plan: WorkDayPlan) => void, busy: boolean) {
  const seen = useRef<Set<string> | undefined>(undefined), latest = useRef({ plan, onPlan, busy });
  useEffect(() => { latest.current = { plan, onPlan, busy }; });

  useEffect(() => {
    let alive = true, reading = false;
    async function reload() {
      if (reading || latest.current.busy || document.visibilityState === "hidden") return;
      reading = true;
      let result: Awaited<ReturnType<typeof planRepository.detail>> | undefined;
      try { result = await planRepository.detail(latest.current.plan.id); } catch { result = undefined; }
      reading = false;
      // Members can change without the plan's own version moving, so the answer is always taken (unless a write started meanwhile).
      if (alive && !latest.current.busy && result?.status === "success") latest.current.onPlan(result.data);
    }
    async function checkInbox() {
      if (document.visibilityState === "hidden") return;
      let read: Awaited<ReturnType<typeof readInbox>> | undefined;
      try { read = await readInbox(1, AbortSignal.timeout(15_000)); } catch { read = undefined; }
      if (!alive || read?.status !== "success") return;
      const mine = read.data.items.filter((item) => item.type === "WORK_DAY_PLAN_STAFFING" && item.relatedRecordCode === latest.current.plan.code).map((item) => item.id);
      const known = seen.current;
      seen.current = new Set(mine);
      if (known && mine.some((id) => !known.has(id))) await reload();
    }
    const onFocus = () => { void reload(); };
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("omts-inbox-changed", onFocus);
    void checkInbox();
    const timer = window.setInterval(() => void checkInbox(), STAFFING_POLL_MS);
    return () => { alive = false; window.clearInterval(timer); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("omts-inbox-changed", onFocus); };
  }, [plan.id]);
}
