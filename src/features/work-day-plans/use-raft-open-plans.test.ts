import { describe, expect, it } from "vitest";
import type { WorkDayPlan } from "./contracts";
import { openPlanOf, planChipText } from "./use-raft-open-plans";

const plan = (patch: object) => ({ id: "p", code: "KNL000001", kind: "Seeding", status: "Ready", workDate: "2026-11-30", raft: { id: "r1", code: "B01" }, nurseryBatch: null, ...patch }) as unknown as WorkDayPlan;

describe("the open plan of a raft", () => {
  it("is the earliest plan of the kind that is Chưa đủ người, Đủ người or Đang làm", () => {
    const plans = [plan({ id: "a", code: "KNL000009", workDate: "2026-12-02" }), plan({ id: "b", code: "KNL000004", workDate: "2026-12-01", status: "Staffing" }), plan({ id: "c", workDate: "2026-11-29", status: "Completed" })];
    expect(openPlanOf(plans, "r1", "Seeding")?.id).toBe("b");
    expect(openPlanOf([plan({ status: "InProgress" })], "r1", "Seeding")?.status).toBe("InProgress");
  });
  it("ignores a cancelled or completed plan, another raft and the other kind", () => {
    const plans = [plan({ status: "Cancelled" }), plan({ status: "Completed" }), plan({ raft: { id: "r2", code: "B02" } }), plan({ kind: "Harvest" })];
    expect(openPlanOf(plans, "r1", "Seeding")).toBeUndefined();
    expect(openPlanOf(plans, "r1", "Harvest")?.kind).toBe("Harvest");
    expect(openPlanOf([], "r1", "Seeding")).toBeUndefined();
  });
  it("is worded as the code and the status of the plan", () => {
    expect(planChipText(plan({ code: "KNL000020", status: "Ready" }))).toBe("KNL000020 · Đủ người");
    expect(planChipText(plan({ code: "KNL000021", status: "Staffing" }))).toBe("KNL000021 · Chưa đủ người");
  });
});
