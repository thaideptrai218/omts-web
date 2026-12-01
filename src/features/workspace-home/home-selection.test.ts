import { describe, expect, it } from "vitest";
import type { NurseryRow } from "@/features/nursery-api/contracts";
import { approvalItems, debtSummary, nursingBatches, planHomeStep, plansToHandle } from "./home-selection";

describe("home selection", () => {
  it("lists nursing batches only, longest first", () => {
    const row = (id: string, statusId: number, daysNursing: number) => ({ id, statusId, daysNursing }) as NurseryRow;
    expect(nursingBatches([row("a", 4001, 3), row("b", 4002, 40), row("c", 4001, 9)]).map((item) => item.id)).toEqual(["c", "a"]);
  });
  it("sums only suppliers that still owe", () => {
    expect(debtSummary([{ outstanding: 100 }, { outstanding: 0 }, { outstanding: 50 }])).toEqual({ suppliers: 2, outstanding: 150 });
  });
  it("keeps known approval kinds with a count and drops the rest", () => {
    const items = approvalItems([{ kind: "PurchaseRequest", count: 2 }, { kind: "QualityClaim", count: 0 }, { kind: "Other", count: 5 }, { kind: "EmployeeRequest", count: 1 }]);
    expect(items.map((item) => [item.kind, item.href])).toEqual([["PurchaseRequest", "/sales/orders?requests=open"], ["EmployeeRequest", "/operations/workforce"]]);
  });
});

describe("plans the zone manager has to handle", () => {
  const plan = (code: string, plannedAt: string, allowedActions: string[], canHarvest = false) => ({ code, plannedAt, allowedActions, lines: [{ canHarvest, lot: null }] }) as never;
  it("keeps only the plans with a lane to harvest, oldest first, and names the next step of each", () => {
    const rows = [plan("C", "2026-11-20", ["Harvest"], true), plan("A", "2026-11-18", ["Harvest"], true), plan("B", "2026-11-19", [], true), plan("D", "2026-11-17", [])];
    const kept = plansToHandle(rows);
    expect(kept.map((row) => (row as { code: string }).code)).toEqual(["A", "B", "C"]);
    expect(kept.map(planHomeStep)).toEqual(["Cần thu", "Đã chốt", "Cần thu"]);
  });
  it("drops a plan whose lines cannot be harvested", () => {
    expect(plansToHandle([plan("E", "2026-11-21", ["Harvest"], false)])).toEqual([]);
  });
});
