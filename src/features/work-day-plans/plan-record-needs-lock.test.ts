import { describe, expect, it } from "vitest";
import { planNotLockedText } from "@/shared/messages/plan-gate-text";
import { projectFarmingProblem } from "@/features/cultivation-api/farming-problem";
import { farmingErrorText } from "@/features/cultivation-api/farming-error-text";
import { notLockedPlanOf } from "./lock-now-button";
import { askToLockText, notYetDay, recordNeedsLock } from "./plan-model";

const planId = "50000000-0000-4000-8000-000000000001";

describe("recording from a plan that is not locked", () => {
  it("waits for Chốt lịch only while the plan is being staffed and its day is today; a later day has not come", () => {
    expect(recordNeedsLock({ status: "Ready", workDate: "2026-12-02" }, "2026-12-02")).toBe(true);
    expect(recordNeedsLock({ status: "Staffing", workDate: "2026-12-03" }, "2026-12-02")).toBe(false);
    expect(notYetDay({ status: "Staffing", workDate: "2026-12-03" }, "2026-12-02")).toBe(true);
    expect(notYetDay({ status: "Locked", workDate: "2026-12-03" }, "2026-12-02")).toBe(true);
    expect(notYetDay({ status: "Cancelled", workDate: "2026-12-03" }, "2026-12-02")).toBe(false);
    expect(notYetDay({ status: "Ready", workDate: "2026-12-02" }, "2026-12-02")).toBe(false);
    expect(askToLockText({ responsible: { id: "a", name: "Trần Quản Lý" } })).toBe("Nhờ người phụ trách Trần Quản Lý chốt lịch.");
    expect(recordNeedsLock({ status: "Ready", workDate: "2026-12-01" }, "2026-12-02")).toBe(false);
    for (const status of ["Locked", "InProgress", "Completed", "Cancelled"] as const) expect(recordNeedsLock({ status, workDate: "2026-12-05" }, "2026-12-02")).toBe(false);
  });

  it("keeps the plan of a refused record in the farming problem, so the lock can be offered", () => {
    const problem = projectFarmingProblem({ reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000007", extra: "dropped" });
    expect(problem).toEqual({ reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000007" });
    expect(projectFarmingProblem({ reasonCode: "PLAN_NOT_LOCKED", planId: "not-a-guid", planCode: "KNL000007" })).toEqual({ reasonCode: "PLAN_NOT_LOCKED", planCode: "KNL000007" });
    expect(notLockedPlanOf({ problem })).toEqual({ planId, planCode: "KNL000007" });
  });

  it("words the refusal with the plan code on the record forms", () => {
    const failed = { httpStatus: 409, code: "MSG-GEN-09", problem: { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000007" } };
    expect(farmingErrorText(failed)).toBe(planNotLockedText("KNL000007"));
    expect(planNotLockedText("KNL000007")).toBe("Kế hoạch KNL000007 chưa chốt lịch. Hãy chốt lịch trước.");
    expect(farmingErrorText({ ...failed, problem: { reasonCode: "PLAN_NOT_LOCKED" } })).toContain("chưa chốt lịch");
  });
});
