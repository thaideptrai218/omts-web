import { describe, expect, it } from "vitest";
import type { WorkDayPlan } from "./contracts";
import { plansForRecord } from "./plan-chooser-dialog";
import { hrProblemMessage } from "@/shared/messages/hr-problem";
import { planGateText } from "@/shared/messages/plan-gate-text";
import { answerDeadline, canConfirmOnBehalf, canReinvite, groupByDay, isLockedIn, isStaffing, memberLabel, onDay, peopleRatio, planPlace, planTimeText, remainingText, shortWarning, staffingBadge, statusLabel, statusSentence, statusTone, toLocalValue } from "./plan-model";

const staffing = (present: number, required: number) => ({ required, confirmed: present, outsiders: 0, present, missing: Math.max(0, required - present), invited: 0, full: present >= required });
const plan = (patch: Partial<WorkDayPlan>) => ({ id: "p", code: "KNL000001", workDate: "2026-11-30", zone: { id: "z", code: "KV01", name: "Khu 1" }, raft: null, nurseryBatch: null, startsAt: null, expectedEndAt: null, ...patch }) as WorkDayPlan;

describe("work-day plan model", () => {
  it("words the header badge and the card ratio of people", () => {
    expect(staffingBadge(staffing(5, 5))).toBe("Đủ người 5/5");
    expect(staffingBadge(staffing(3, 5))).toBe("Thiếu 2 người");
    expect(peopleRatio(staffing(3, 5))).toBe("3/5");
  });

  it("says where and when a plan works", () => {
    expect(planPlace(plan({ raft: { id: "r", code: "B01" } }))).toBe("B01");
    expect(planPlace(plan({ nurseryBatch: { id: "n", code: "NU000003" } }))).toBe("Vùng KV01 · NU000003");
    expect(planTimeText(plan({}))).toBe("Cả ngày");
    expect(planTimeText(plan({ startsAt: "2026-11-30T07:00:00+07:00" }))).toBe("07:00");
    expect(planTimeText(plan({ startsAt: "2026-11-30T07:00:00+07:00", expectedEndAt: "2026-11-30T11:30:00+07:00" }))).toBe("07:00 – 11:30");
  });

  it("keeps the hours of a picker value when the day moves", () => {
    expect(toLocalValue("2026-11-30T07:00:00+07:00")).toBe("2026-11-30T07:00");
    expect(onDay("2026-11-30T07:00", "2026-12-02")).toBe("2026-12-02T07:00");
    expect(onDay("", "2026-12-02")).toBe("");
  });

  it("groups plans by day, earliest start first, and lets anyone who has not said yes be confirmed on their behalf", () => {
    const days = groupByDay([plan({ id: "b", code: "KNL2", startsAt: "2026-11-30T13:00:00+07:00" }), plan({ id: "a", code: "KNL1", startsAt: "2026-11-30T07:00:00+07:00" }), plan({ id: "c", workDate: "2026-12-01" })]);
    expect(days.get("2026-11-30")?.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect(days.get("2026-12-01")).toHaveLength(1);
    expect(["Invited", "Declined", "Expired", "Unsuccessful"].every((state) => canConfirmOnBehalf(state as never))).toBe(true);
    expect(canConfirmOnBehalf("Accepted")).toBe(false);
    expect(canConfirmOnBehalf("ConfirmedOnBehalf")).toBe(false);
  });
});

describe("plans a record can be made from", () => {
  const seed = (patch: Partial<WorkDayPlan>) => plan({ kind: "Seeding", status: "Ready", raft: { id: "r1", code: "B01" }, ...patch });
  it("keeps the open plans of the kind and the raft, never a care day or a finished plan", () => {
    const plans = [seed({ id: "a" }), seed({ id: "b", raft: { id: "r2", code: "B02" } }), seed({ id: "c", status: "Completed" }), seed({ id: "d", status: "Staffing" }), seed({ id: "e", kind: "Nursery" }),
      plan({ id: "f", kind: "Nursery", status: "InProgress", nurseryBatch: { id: "n", code: "NU000001" } }), plan({ id: "g", kind: "Nursery", status: "Ready" })];
    expect(plansForRecord(plans, "Seeding", "r1").map((item) => item.id)).toEqual(["a", "d"]);
    expect(plansForRecord(plans, "Nursery").map((item) => item.id)).toEqual(["e", "g"]);
  });
  it("words the four gate refusals and nothing else", () => {
    for (const code of ["PLAN_REQUIRED", "PLAN_MISMATCH", "PLAN_SHORT_OF_PEOPLE", "PLAN_CLOSED"]) expect(planGateText(code), code).toMatch(/kế hoạch ngày làm/i);
    // The workforce answers carry the reason in `hrProblem`: a refused check-in reads the same sentence.
    expect(hrProblemMessage("MSG-GEN-09", { reasonCode: "PLAN_REQUIRED" })).toBe(planGateText("PLAN_REQUIRED"));
    expect(planGateText("PLAN_FULL")).toBeUndefined();
    expect(planGateText(undefined)).toBeUndefined();
  });
});

describe("Chốt lịch in the model", () => {
  it("names the Locked status Đã chốt and puts it between Đủ người and Đang làm", () => {
    expect(statusLabel.Locked).toBe("Đã chốt");
    expect(statusTone).toEqual({ Staffing: "warning", Ready: "success", Locked: "blue", InProgress: "indigo", Completed: "green", Cancelled: "danger" });
    expect(isLockedIn("Locked") && isLockedIn("InProgress")).toBe(true);
    expect(isLockedIn("Ready") || isLockedIn("Staffing") || isLockedIn("Completed")).toBe(false);
    expect(isStaffing("Staffing") && isStaffing("Ready")).toBe(true);
    expect(isStaffing("Locked")).toBe(false);
    expect(statusSentence({ status: "Locked", staffing: staffing(3, 5), kind: "Seeding", cancelReason: null })).toContain("Mở lại lịch");
    expect(statusSentence({ status: "Ready", staffing: staffing(5, 5), kind: "Seeding", cancelReason: null })).toContain("Chốt lịch");
  });

  it("warns Thiếu n người only while the plan is open, and never blocks", () => {
    expect(shortWarning({ status: "Locked", staffing: { ...staffing(3, 5), warning: "Thiếu 2 người" } })).toBe("Thiếu 2 người");
    expect(shortWarning({ status: "Locked", staffing: staffing(3, 5) })).toBe("Thiếu 2 người");
    expect(shortWarning({ status: "Locked", staffing: staffing(5, 5) })).toBeUndefined();
    expect(shortWarning({ status: "Completed", staffing: staffing(1, 5) })).toBeUndefined();
  });

  it("offers Mời lại on the members whose invitation led nowhere", () => {
    expect(["Expired", "Declined", "Unsuccessful"].every((state) => canReinvite(state as never))).toBe(true);
    expect(["Invited", "Accepted", "ConfirmedOnBehalf"].some((state) => canReinvite(state as never))).toBe(false);
    expect(memberLabel.Unsuccessful).toBe("Không thành công");
  });

  it("words the minutes left of an invitation", () => {
    const now = Date.parse("2026-12-01T07:00:00+07:00");
    expect(remainingText("2026-12-01T07:12:00+07:00", now)).toBe("còn 12 phút");
    expect(remainingText("2026-12-01T08:05:00+07:00", now)).toBe("còn 1 giờ 5 phút");
    expect(remainingText("2026-12-01T08:00:00+07:00", now)).toBe("còn 1 giờ");
    expect(remainingText("2026-12-01T06:59:00+07:00", now)).toBe("đã quá hạn");
    expect(remainingText("2026-12-01T07:00:00+07:00", now)).toBe("đã quá hạn");
  });

  it("cuts the answer time to the start of a plan that has not started, and leaves a started plan alone", () => {
    const now = Date.parse("2026-12-01T07:00:00+07:00"), at = (value: string) => Date.parse(value);
    expect(answerDeadline({ startsAt: "2026-12-01T07:20:00+07:00" }, 30, now)).toEqual({ at: at("2026-12-01T07:20:00+07:00"), shortened: true });
    expect(answerDeadline({ startsAt: "2026-12-01T09:00:00+07:00" }, 30, now)).toEqual({ at: at("2026-12-01T07:30:00+07:00"), shortened: false });
    expect(answerDeadline({ startsAt: "2026-12-01T06:00:00+07:00" }, 30, now)).toEqual({ at: at("2026-12-01T07:30:00+07:00"), shortened: false });
    expect(answerDeadline({ startsAt: null }, 15, now)).toEqual({ at: at("2026-12-01T07:15:00+07:00"), shortened: false });
  });
});
