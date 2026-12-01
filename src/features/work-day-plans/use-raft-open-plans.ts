"use client";
import { useCallback } from "react";
import { businessToday, useRemote } from "@/features/operations/ui";
import { shiftDay } from "@/features/work-schedule/schedule-model";
import type { PlanKind, WorkDayPlan } from "./contracts";
import { statusLabel } from "./plan-model";
import { planRepository } from "./repository";

const OPEN = new Set(["Staffing", "Ready", "Locked", "InProgress"]);
/** The plans are read from a week back (a plan still running) to 54 days ahead: one read of at most 62 days. */
const BACK_DAYS = 7, AHEAD_DAYS = 54;

/** The open plan (Chưa đủ người, Đủ người or Đang làm) of a kind on a raft, the earliest one when there are several; a care day or a plan of another raft is not it. */
export function openPlanOf(plans: readonly WorkDayPlan[], raftId: string, kind: Extract<PlanKind, "Seeding" | "Harvest">): WorkDayPlan | undefined {
  return plans.filter((plan) => plan.kind === kind && plan.raft?.id === raftId && OPEN.has(plan.status))
    .sort((a, b) => a.workDate.localeCompare(b.workDate) || a.code.localeCompare(b.code))[0];
}

/** "KNL000020 · Đủ người": what the link chip of a raft's open plan says. */
export const planChipText = (plan: Pick<WorkDayPlan, "code" | "status">) => `${plan.code} · ${statusLabel[plan.status]}`;

/**
 * The open Thả giống and Thu hoạch plans of one raft, for the link chip beside "Lên kế hoạch…". `enabled` is false for an account that may not read plans; a read that fails shows
 * no chip (the chip is a courtesy, the planning button still works).
 */
export function useRaftOpenPlans(raftId: string, zoneId: string, enabled: boolean) {
  const remote = useRemote(useCallback(async (signal: AbortSignal) => {
    if (!enabled) return { status: "success" as const, data: [] as WorkDayPlan[] };
    const today = businessToday();
    const result = await planRepository.list({ from: shiftDay(today, -BACK_DAYS), to: shiftDay(today, AHEAD_DAYS), zoneIds: [zoneId] }, signal);
    return result.status === "success" ? result : { status: "success" as const, data: [] as WorkDayPlan[] };
  }, [enabled, zoneId]));
  const plans = remote.data ?? [];
  return { seeding: openPlanOf(plans, raftId, "Seeding"), harvest: openPlanOf(plans, raftId, "Harvest"), refresh: remote.refresh };
}
