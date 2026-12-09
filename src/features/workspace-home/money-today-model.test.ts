import { describe, expect, it } from "vitest";
import { awaitingSummary, customerDebtSummary, payrollDue, supplierDebtSummary } from "./money-today-model";

describe("supplier debts", () => {
  it("keeps the total, the number of suppliers and the biggest debts, each opening its supplier by code", () => {
    const debt = supplierDebtSummary(7_500_000, { total: 2, items: [{ code: "NCC000002", name: "Giống Bắc", currentDebt: 5_000_000 }, { code: "NCC000007", name: "Vật tư Nam", currentDebt: 2_500_000 }] });
    expect(debt.total).toBe(7_500_000);
    expect(debt.count).toBe(2);
    expect(debt.top.map((row) => row.href)).toEqual(["/workspace/suppliers?code=NCC000002", "/workspace/suppliers?code=NCC000007"]);
  });
  it("names at most five suppliers and nothing when nobody is owed", () => {
    const many = Array.from({ length: 8 }, (_, index) => ({ code: `NCC00000${index}`, name: `NCC ${index}`, currentDebt: 1 }));
    expect(supplierDebtSummary(8, { total: 8, items: many }).top).toHaveLength(5);
    expect(supplierDebtSummary(0, { total: 0, items: [] })).toEqual({ total: 0, count: 0, top: [] });
  });
});

describe("customer debts", () => {
  it("takes what customers owe from the filtered list and opens each customer by code", () => {
    const debt = customerDebtSummary({ total: 1, summary: { debt: 3_000_000 }, items: [{ code: "KH000012", name: "Thương lái An", currentDebt: 3_000_000 }] });
    expect(debt).toMatchObject({ total: 3_000_000, count: 1 });
    expect(debt.top.map((row) => row.href)).toEqual(["/workspace/customers?code=KH000012"]);
  });
  it("is empty without a debt", () => {
    expect(customerDebtSummary({ total: 0, summary: { debt: 0 }, items: [] }).count).toBe(0);
    expect(customerDebtSummary({ total: 0, summary: null, items: [] }).top).toEqual([]);
  });
});

describe("payments awaiting confirmation", () => {
  const payment = (id: string, amount: number, customer: { id: string; name: string; code?: string | null } | null) => ({ id, amount, customer });
  it("groups the payments by customer, biggest first, and links each customer by code, never to the removed payments screen", () => {
    const summary = awaitingSummary({ total: 3, totalAmount: 6_000_000, items: [
      payment("p1", 1_000_000, { id: "c1", name: "An", code: "KH000001" }), payment("p2", 2_000_000, { id: "c1", name: "An", code: "KH000001" }), payment("p3", 4_000_000, { id: "c2", name: "Bình", code: "KH000002" }),
    ] });
    expect(summary.groups.map((group) => group.href)).toEqual(["/operations/customer-payments?tab=awaiting", "/operations/customer-payments?tab=awaiting"]);
    expect(summary.groups[1]).toMatchObject({ count: 2, amount: 3_000_000 });
    expect(summary).toMatchObject({ count: 3, amount: 6_000_000, unlinked: 0 });
  });
  it("counts a payment without a customer apart, and a customer without a code is not linked by name", () => {
    const summary = awaitingSummary({ total: 2, totalAmount: 2, items: [payment("p1", 1, null), payment("p2", 1, { id: "c1", name: "An", code: null })] });
    expect(summary.unlinked).toBe(2);
    expect(summary.groups).toEqual([]);
  });
  it("is empty when none waits", () => { expect(awaitingSummary({ total: 0, totalAmount: 0, items: [] })).toMatchObject({ count: 0, groups: [], unlinked: 0 }); });
});

describe("payroll due", () => {
  const sheet = (id: string, outstanding: number) => ({ id, code: `BL${id}`, name: `Tháng ${id}`, outstanding });
  it("keeps the finalized sheets that still owe wages and the unpaid outsider hires", () => {
    const due = payrollDue([sheet("1", 4_000_000), sheet("2", 0)], [{ amount: 300_000 }, { amount: 200_000 }]);
    expect(due.sheets.map((row) => row.href)).toEqual(["/operations/payroll?recordId=1&search=BL1"]);
    expect(due).toMatchObject({ sheetsOwed: 4_000_000, hireCount: 2, hiresOwed: 500_000, total: 4_500_000 });
  });
  it("is empty when every sheet is paid and no hire waits", () => { expect(payrollDue([sheet("1", 0)], [])).toMatchObject({ sheets: [], hireCount: 0, total: 0 }); });
});
