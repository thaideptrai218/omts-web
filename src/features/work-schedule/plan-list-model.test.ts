import { describe, expect, it } from "vitest";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { defaultListSort, effectiveRange, filterPlans, periodWindows, raftChoices, rowAction, sortList } from "./plan-list-model";

const allowed = { canEdit: true, canCancel: true, canComplete: false, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false };
const plan = (patch: object): WorkDayPlan => ({
  id: "x", code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: "2026-11-30", startsAt: null, zone: { id: "z", code: "KV01", name: "Khu 1" }, raft: { id: "r1", code: "B01" }, nurseryBatch: null,
  harvestPlan: null, responsible: { id: "a", name: "Trần Quản Lý" }, requiredPeople: 2, staffing: { required: 2, confirmed: 0, outsiders: 0, present: 0, missing: 2, invited: 0, full: false }, allowed, rowVersion: "v", ...patch,
}) as unknown as WorkDayPlan;
const codes = (plans: readonly WorkDayPlan[]) => plans.map((item) => item.code);

describe("row action by status", () => {
  it("offers Mời thêm while short of people", () => expect(rowAction(plan({ status: "Staffing" }))).toEqual({ label: "Mời thêm", startOn: "people" }));
  it("offers the record of the kind once Ready or InProgress", () => {
    expect(rowAction(plan({ status: "Ready", kind: "Harvest" }))?.label).toBe("Ghi nhận thu hoạch");
    expect(rowAction(plan({ status: "InProgress", kind: "Seeding" }))).toEqual({ label: "Ghi nhận thả giống", startOn: "record" });
    expect(rowAction(plan({ status: "Ready", kind: "Nursery" }))?.label).toBe("Bắt đầu mẻ ươm");
    expect(rowAction(plan({ status: "Ready", kind: "Nursery", nurseryBatch: { id: "b", code: "NU000001" } }))?.label).toBe("Hoàn thành");
  });
  it("offers Xem ghi nhận when completed, and nothing when cancelled or when the caller cannot staff", () => {
    expect(rowAction(plan({ status: "Completed" }))).toEqual({ label: "Xem ghi nhận", startOn: "record" });
    expect(rowAction(plan({ status: "Cancelled" }))).toBeUndefined();
    expect(rowAction(plan({ status: "Staffing", allowed: { ...allowed, canStaff: false } }))).toBeUndefined();
    expect(rowAction(plan({ status: "Completed", allowed: { ...allowed, canStaff: false } }))?.label).toBe("Xem ghi nhận");
  });
});

describe("filters, search and sort of the list", () => {
  const plans = [
    plan({ id: "1", code: "KNL000001", kind: "Seeding", status: "Staffing" }),
    plan({ id: "2", code: "KNL000010", kind: "Harvest", status: "Ready", raft: { id: "r2", code: "B02" }, responsible: { id: "b", name: "Lê Hải" } }),
    plan({ id: "3", code: "KNL000002", kind: "Nursery", status: "Cancelled", raft: null, nurseryBatch: { id: "n", code: "NU000003" } }),
  ];
  const none = { kinds: [], statuses: [], raftId: "", search: "" };
  it("narrows by kind, status and raft; empty means all", () => {
    expect(codes(filterPlans(plans, none))).toHaveLength(3);
    expect(codes(filterPlans(plans, { ...none, kinds: ["Harvest", "Nursery"] }))).toEqual(["KNL000010", "KNL000002"]);
    expect(codes(filterPlans(plans, { ...none, statuses: ["Staffing", "Ready"] }))).toEqual(["KNL000001", "KNL000010"]);
    expect(codes(filterPlans(plans, { ...none, raftId: "r2" }))).toEqual(["KNL000010"]);
  });
  it("searches the code, the raft or batch and the person in charge without accents", () => {
    expect(codes(filterPlans(plans, { ...none, search: "knl000010" }))).toEqual(["KNL000010"]);
    expect(codes(filterPlans(plans, { ...none, search: "b02" }))).toEqual(["KNL000010"]);
    expect(codes(filterPlans(plans, { ...none, search: "nu000003" }))).toEqual(["KNL000002"]);
    expect(codes(filterPlans(plans, { ...none, search: "le hai" }))).toEqual(["KNL000010"]);
  });
  it("sorts by code newest first by default and the rafts for the filter by code", () => {
    expect(codes(sortList(plans, defaultListSort))).toEqual(["KNL000010", "KNL000002", "KNL000001"]);
    expect(codes(sortList(plans, { key: "status", direction: "asc" }))).toEqual(["KNL000001", "KNL000010", "KNL000002"]);
    expect(raftChoices(plans)).toEqual([{ id: "r1", code: "B01" }, { id: "r2", code: "B02" }]);
  });
});

describe("period of the list", () => {
  it("cuts a long period into reads of at most 62 days that join without a gap", () => {
    const windows = periodWindows("2026-01-01", "2026-06-30");
    expect(windows[0]).toEqual({ from: "2026-01-01", to: "2026-03-03" });
    expect(windows[1].from).toBe("2026-03-04");
    expect(windows.at(-1)?.to).toBe("2026-06-30");
    expect(periodWindows("2026-11-01", "2026-11-30")).toEqual([{ from: "2026-11-01", to: "2026-11-30" }]);
  });
  it("reads a year of days up to two months ahead for Toàn thời gian, and keeps a longer range to its last year", () => {
    const all = effectiveRange({ from: "", to: "" }, "2026-11-29");
    expect(all.to).toBe("2027-01-30");
    expect(all.clamped).toBe(false);
    expect(periodWindows(all.from, all.to)).toHaveLength(6);
    const long = effectiveRange({ from: "2020-01-01", to: "2026-12-31" }, "2026-11-29");
    expect(long).toMatchObject({ to: "2026-12-31", clamped: true });
    expect(long.from).toBe("2025-12-31");
  });
});
