import { cardsOn, isLeave } from "@/features/attendance-sheet/model";
import type { AttendanceSheet } from "@/features/attendance-sheet/contracts";
import type { LotRow } from "@/features/harvest-lots/contracts";
import { businessTime } from "@/features/operations/ui";
import type { WaterRow } from "@/features/operations/water-history-model";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { allowsManualComplete, isClosed, sortPlans } from "@/features/work-day-plans/plan-model";
import { outsideWaterCount } from "./home-selection";

/** How many days back the home looks for plans that are still open (the plan list reads at most 62 days at once). */
export const LOOKBACK_DAYS = 30;

export type PlanBuckets = Readonly<{
  /** Today's plans that are not cancelled, earliest first. */
  today: readonly WorkDayPlan[];
  /** Plans of an earlier day that were never completed or cancelled, oldest first. */
  overdue: readonly WorkDayPlan[];
  /** Today's plans still short of people. */
  short: readonly WorkDayPlan[];
}>;

export function planBuckets(plans: readonly WorkDayPlan[], today: string): PlanBuckets {
  const day = sortPlans(plans.filter((plan) => plan.workDate === today && plan.status !== "Cancelled"));
  const overdue = plans.filter((plan) => plan.workDate < today && !isClosed(plan.status)).sort((a, b) => a.workDate.localeCompare(b.workDate) || a.code.localeCompare(b.code));
  return { today: day, overdue, short: day.filter((plan) => plan.status === "Staffing") };
}

export type PlanFigures = Readonly<{ total: number; working: number; staffing: number; overdue: number }>;
export const planFigures = (buckets: PlanBuckets): PlanFigures => ({
  total: buckets.today.length, working: buckets.today.filter((plan) => plan.status === "InProgress").length, staffing: buckets.short.length, overdue: buckets.overdue.length,
});

/** Finish by hand: only a plan that has no record to save (a nursery care day, a Việc khác) and that the API lets this account complete. */
export const canCompleteByHand = (plan: WorkDayPlan) => !isClosed(plan.status) && plan.allowed.canComplete && allowsManualComplete(plan);
/** A Thu hoạch plan is cancelled through its KHT, so it has no cancel here (as in the plan screen). */
export const canCancelPlan = (plan: WorkDayPlan) => !isClosed(plan.status) && plan.allowed.canCancel && plan.kind !== "Harvest";
/** A running plan that completes when its record is saved: the way to finish it is to record. */
export const needsRecord = (plan: WorkDayPlan) => (plan.status === "Ready" || plan.status === "InProgress") && !allowsManualComplete(plan);
/** Whether the account may invite or hire for the plan. */
export const canStaffPlan = (plan: WorkDayPlan) => !isClosed(plan.status) && plan.allowed.canStaff;

export type AttendanceFigures = Readonly<{ invited: number; checkedIn: number; awaitingRequests: number }>;
/** The people on a plan today and how many of them have checked in, from the same attendance sheet as the screen Chấm công (a person on two plans counts once, a person on leave not at all). */
export function attendanceFigures(sheet: AttendanceSheet, today: string): AttendanceFigures {
  let invited = 0, checkedIn = 0;
  for (const employee of sheet.employees) {
    const cards = cardsOn(employee, today).filter((card) => card.planId && !isLeave(card.status));
    if (!cards.length) continue;
    invited++;
    if (cards.some((card) => card.checkInAt)) checkedIn++;
  }
  return { invited, checkedIn, awaitingRequests: sheet.awaitingRequests };
}

export type LotFigures = Readonly<{ waiting: readonly LotRow[]; waitingTotal: number; openTotal: number }>;

export type WaterZone = Readonly<{ zoneId: string; rows: readonly WaterRow[] }>;
export type WaterFigures = Readonly<{ outside: number; unmeasured: readonly string[] }>;
/** Measurements out of threshold over yesterday and today, and the zones with no measurement dated today (named by `codeOf`). */
export function waterFigures(zones: readonly WaterZone[], today: string, codeOf: (zoneId: string) => string): WaterFigures {
  return {
    outside: outsideWaterCount(zones.flatMap((zone) => zone.rows)),
    unmeasured: zones.filter((zone) => !zone.rows.some((row) => businessTime(row.measuredAt).slice(0, 10) === today)).map((zone) => codeOf(zone.zoneId)),
  };
}
