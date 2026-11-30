import { describe, expect, it } from "vitest";
import { awaitingRows, cashTodayRows, customerDebtRows, payrollDueRows, supplierDebtRows } from "./money-today-model";

const nbsp = (text: string) => text.replace(/\s/g, " ");
const texts = (rows: readonly { title: string; detail?: string }[]) => rows.map((row) => nbsp(`${row.title}${row.detail ? ` | ${row.detail}` : ""}`));

describe("supplier debts", () => {
  it("shows the total, the number of suppliers and the biggest debts, each opening its supplier by code", () => {
    const rows = supplierDebtRows(7_500_000, { total: 2, items: [{ code: "NCC000002", name: "Giống Bắc", currentDebt: 5_000_000 }, { code: "NCC000007", name: "Vật tư Nam", currentDebt: 2_500_000 }] });
    expect(rows.map((row) => row.href)).toEqual(["/workspace/suppliers", "/workspace/suppliers?code=NCC000002", "/workspace/suppliers?code=NCC000007"]);
    expect(texts(rows)[0]).toContain("2 nhà cung cấp còn nợ");
    expect(texts(rows)[1]).toContain("NCC000002 · Giống Bắc");
  });
  it("names at most three suppliers and shows nothing when nobody is owed", () => {
    const many = Array.from({ length: 6 }, (_, index) => ({ code: `NCC00000${index}`, name: `NCC ${index}`, currentDebt: 1 }));
    expect(supplierDebtRows(6, { total: 6, items: many })).toHaveLength(4);
    expect(supplierDebtRows(0, { total: 0, items: [] })).toEqual([]);
  });
});

describe("customer debts", () => {
  it("shows what customers owe from the filtered list and opens each customer by code", () => {
    const rows = customerDebtRows({ total: 1, summary: { debt: 3_000_000 }, items: [{ code: "KH000012", name: "Thương lái An", currentDebt: 3_000_000 }] });
    expect(rows.map((row) => row.href)).toEqual(["/workspace/customers", "/workspace/customers?code=KH000012"]);
    expect(texts(rows)[0]).toContain("1 khách còn nợ");
  });
  it("shows nothing without a debt", () => {
    expect(customerDebtRows({ total: 0, summary: { debt: 0 }, items: [] })).toEqual([]);
    expect(customerDebtRows({ total: 0, summary: null, items: [] })).toEqual([]);
  });
});

describe("payments awaiting confirmation", () => {
  const payment = (id: string, amount: number, customer: { id: string; name: string; code?: string | null } | null) => ({ id, amount, customer });
  it("groups the payments by customer and links each customer by code, never to the removed payments screen", () => {
    const rows = awaitingRows({ total: 3, totalAmount: 6_000_000, items: [
      payment("p1", 1_000_000, { id: "c1", name: "An", code: "KH000001" }), payment("p2", 2_000_000, { id: "c1", name: "An", code: "KH000001" }), payment("p3", 3_000_000, { id: "c2", name: "Bình", code: "KH000002" }),
    ] });
    expect(rows.map((row) => row.href)).toEqual(["/workspace/customers", "/workspace/customers?code=KH000001", "/workspace/customers?code=KH000002"]);
    expect(texts(rows)[1]).toContain("2 khoản");
    expect(rows.some((row) => row.href.includes("customer-payments"))).toBe(false);
  });
  it("counts a payment without a customer apart, and a customer without a code is not linked by name", () => {
    const rows = awaitingRows({ total: 2, totalAmount: 2, items: [payment("p1", 1, null), payment("p2", 1, { id: "c1", name: "An", code: null })] });
    expect(texts(rows).filter((text) => text.includes("2 khoản chưa gắn với khách nào"))).toHaveLength(1);
    expect(rows.every((row) => !row.href.includes("An"))).toBe(true);
  });
  it("shows nothing when none waits", () => { expect(awaitingRows({ total: 0, totalAmount: 0, items: [] })).toEqual([]); });
});

it("cash today shows income, expense and the closing balance of the cash book", () => {
  const rows = cashTodayRows({ totalIn: 5_000_000, totalOut: 2_000_000, closing: 40_000_000 });
  expect(texts(rows).map((text) => text.split(" ")[0])).toEqual(["Thu", "Chi", "Tồn"]);
  expect(rows.every((row) => row.href === "/operations/cash-book")).toBe(true);
  expect(texts(rows)[2]).toContain("40.000.000");
});

describe("payroll due", () => {
  const sheet = (id: string, outstanding: number) => ({ id, code: `BL${id}`, name: `Tháng ${id}`, outstanding });
  it("lists the finalized sheets that still owe wages and the unpaid outsider hires", () => {
    const rows = payrollDueRows([sheet("1", 4_000_000), sheet("2", 0)], [{ amount: 300_000 }, { amount: 200_000 }]);
    expect(rows.map((row) => row.href)).toEqual(["/operations/payroll", "/operations/payroll?recordId=1&search=BL1", "/work/schedule"]);
    expect(texts(rows)[0]).toContain("1 bảng lương chờ chi");
    expect(texts(rows)[2]).toContain("2 khoản thuê ngoài chưa trả");
    expect(texts(rows)[2]).toContain("500.000");
  });
  it("shows nothing when every sheet is paid and no hire waits", () => { expect(payrollDueRows([sheet("1", 0)], [])).toEqual([]); });
});
