import { expect, it } from "vitest";
import type { SlipDay } from "./contracts";
import { dayStatusInfo, daysSummary, filterDays, hasWork, needsAttendanceFix } from "./payroll-slip-days-model";

const day = (status: string, over: Partial<SlipDay> = {}): SlipDay => ({ date: "2026-09-01", status, statusName: status, amount: 0, jobs: [], ...over });
const shiftJob = (shifts: number, amount: number) => ({ jobName: "Thu hoạch", kind: "Shift" as const, minutes: 480, hours: 8, shifts, rate: 300_000, amount, unrated: false });

it("gives each status its colour family like the attendance sheet legend", () => {
  const tones = Object.fromEntries(["Paid", "FixedSalary", "Incomplete", "NotCheckedIn", "BelowThreshold", "Unrated", "NoSetup", "LeaveExcused", "LeaveUnexcused", "NoSchedule"].map((status) => [status, dayStatusInfo(day(status)).tone]));
  expect(tones).toEqual({ Paid: "complete", FixedSalary: "complete", Incomplete: "missing", NotCheckedIn: "unchecked", BelowThreshold: "todo", Unrated: "todo", NoSetup: "todo", LeaveExcused: "leave", LeaveUnexcused: "leave", NoSchedule: "none" });
  expect(dayStatusInfo(day("Paid")).label).toBe("Đủ vào-ra");
  expect(dayStatusInfo(day("Incomplete")).label).toBe("Chấm công thiếu");
  expect(dayStatusInfo(day("NoSchedule")).label).toBe("Không có lịch");
});

it("shows a status it does not know by the API's own name", () => {
  expect(dayStatusInfo({ status: "Holiday", statusName: "Ngày lễ" })).toMatchObject({ label: "Ngày lễ", tone: "todo" });
});

it("only a missing check-in or no check-in can be fixed from the payslip", () => {
  expect(["Incomplete", "NotCheckedIn", "Paid", "Unrated", "LeaveExcused"].filter((status) => needsAttendanceFix(day(status)))).toEqual(["Incomplete", "NotCheckedIn"]);
});

const period = [
  day("Paid", { date: "2026-09-01", amount: 1_200_000, jobs: [shiftJob(4, 1_200_000)] }), day("Paid", { date: "2026-09-02", amount: 1_200_000, jobs: [shiftJob(4, 1_200_000)] }),
  day("BelowThreshold", { date: "2026-09-03", shifts: 0 }), day("LeaveExcused", { date: "2026-09-04" }), day("NoSchedule", { date: "2026-09-05" }), day("NotCheckedIn", { date: "2026-09-06" }),
];

it("filters the days to those with work and to those that add pay", () => {
  expect(filterDays(period, "all")).toHaveLength(6);
  // "Có việc" is every day that has something in it: work, a day short of check-ins, or a leave day (only a day without a schedule is left out).
  expect(filterDays(period, "work").map((item) => item.date)).toEqual(["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-06"]);
  expect(filterDays(period, "paid").map((item) => item.date)).toEqual(["2026-09-01", "2026-09-02"]);
  expect(hasWork(day("LeaveUnexcused"))).toBe(true);
  expect(hasWork(day("NoSchedule"))).toBe(false);
});

it("sums the shifts that are paid, the days of 0 công and the leave days, with the amount", () => {
  expect(daysSummary(period)).toEqual({ text: "8 công tính lương · 1 ngày 0 công · 1 ngày nghỉ", amount: 2_400_000 });
  expect(daysSummary([day("NoSchedule")]).text).toBe("Chưa có ngày tính lương");
});

it("adds hourly work as hours", () => {
  expect(daysSummary([day("Paid", { amount: 100_000, jobs: [{ jobName: "Vệ sinh", kind: "Hourly", minutes: 440, hours: 7.33, shifts: 0, rate: 15_000, amount: 100_000, unrated: false }] })]).text).toBe("7h20 tính lương");
});
