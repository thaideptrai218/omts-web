import { useEffect, useState } from "react";
import type { WorkDayPlan } from "./contracts";
import { isConfirmed, planTimeText } from "./plan-model";
import { planRepository } from "./repository";

/**
 * Who cannot be confirmed on a plan because they already work on another plan at that time. It follows the rule of the API: confirming (on behalf, or the person's own yes) is refused
 * (409 BUSY_ELSEWHERE) when the person is confirmed on another plan of the same day whose planned times overlap, whatever that plan's status (a cancelled plan lets its people go).
 * Inviting is never refused for it.
 */
export type PlanTimes = { date: string; startsAt?: string | null; endsAt?: string | null; /** The plan being staffed: never a clash with itself. */ planId?: string };
export type PlanClash = { planId: string; code: string; startsAt?: string | null; expectedEndAt?: string | null };
export type PlanClashes = ReadonlyMap<string, PlanClash>;
const noClashes: PlanClashes = new Map();

/** The overlap of the API: a plan with no start takes the whole day, one with no end runs to the end of its day; times that only touch are apart. Both plans are of the same day. */
export function timesOverlap(asked: Pick<PlanTimes, "startsAt" | "endsAt">, other: Pick<WorkDayPlan, "startsAt" | "expectedEndAt">): boolean {
  if (!asked.startsAt || !other.startsAt) return true;
  const end = (value: string | null | undefined) => value ? Date.parse(value) : Number.POSITIVE_INFINITY;
  return Date.parse(asked.startsAt) < end(other.expectedEndAt) && Date.parse(other.startsAt) < end(asked.endsAt);
}

/** "Đã có kế hoạch KNL000003 (07:00)". */
export const clashText = (clash: PlanClash) => `Đã có kế hoạch ${clash.code} (${planTimeText(clash)})`;

/**
 * The people (by employee id) confirmed on a plan that overlaps `times`. The list of plans carries no members, so each overlapping plan with someone confirmed is read.
 * A courtesy read: whatever cannot be read is left out and the API still decides.
 */
export async function loadPlanClashes({ date, startsAt, endsAt, planId }: PlanTimes, signal?: AbortSignal): Promise<PlanClashes> {
  const found = new Map<string, PlanClash>();
  try {
    const day = await planRepository.list({ from: date, to: date }, signal);
    if (day.status !== "success") return found;
    const meeting = day.data.filter((plan) => plan.id !== planId && plan.workDate === date && plan.status !== "Cancelled" && plan.status !== "Completed" && plan.staffing.confirmed > 0 && timesOverlap({ startsAt, endsAt }, plan));
    const reads = await Promise.all(meeting.map((plan) => planRepository.detail(plan.id, signal).catch(() => undefined)));
    for (const read of reads) {
      if (read?.status !== "success") continue;
      const { id, code, startsAt: from, expectedEndAt, members } = read.data;
      for (const member of members ?? []) if (isConfirmed(member.state) && !found.has(member.employeeId)) found.set(member.employeeId, { planId: id, code, startsAt: from, expectedEndAt });
    }
  } catch { /* the picker and the review simply show no clash */ }
  return found;
}

/** The clashes of `times` (undefined = do not read); read again when the day or the hours change, and empty until the read of the present times is in. */
export function usePlanClashes(times: PlanTimes | undefined): PlanClashes {
  const date = times?.date ?? "", startsAt = times?.startsAt ?? "", endsAt = times?.endsAt ?? "", planId = times?.planId ?? "";
  const key = `${date}|${startsAt}|${endsAt}|${planId}`;
  const [read, setRead] = useState<{ key: string; clashes: PlanClashes }>();
  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    void loadPlanClashes({ date, startsAt, endsAt, planId }, controller.signal).then((clashes) => { if (!controller.signal.aborted) setRead({ key, clashes }); });
    return () => controller.abort();
  }, [key, date, startsAt, endsAt, planId]);
  return date && read?.key === key ? read.clashes : noClashes;
}
