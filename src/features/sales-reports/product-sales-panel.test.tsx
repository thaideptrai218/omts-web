// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { SalesReport } from "./contracts";
import type { ProductSalesRow } from "./product-sales-rows";
import { ProductSalesPanel } from "./product-sales-panel";

const figures = { invoiceCount: 2, invoicedKg: 100, revenue: 1_000_000, priceCuts: 0, salesReturns: 0, netRevenue: 900_000, soldKg: 100, netMoneyReceived: null, receivable: null, owedBack: null, netDebt: null };
const report: SalesReport = { computedAt: "2026-12-09T10:00:00+07:00", from: "2026-12-01", to: "2026-12-09", groupBy: "product", filters: { zones: [], customers: [], products: [] }, groups: [], totals: figures, message: null, messageCode: null };
const row = (key: string, label: string, netRevenue: number, adjustment: boolean): ProductSalesRow => ({ key, label, code: null, soldKg: 0, revenue: netRevenue, priceCuts: 0, salesReturns: 0, netRevenue, adjustment });

beforeAll(() => { vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(cleanup);

it("tells under the chart that the total of the period also holds what is not tied to a product", () => {
  render(<ProductSalesPanel report={report} rows={[row("p1", "Hàu sữa", 1_000_000, false), row("discounts", "Chiết khấu hóa đơn", -100_000, true)]} merge={false} view="chart" onView={() => undefined} search="" />);
  expect(screen.getByText(/Biểu đồ chỉ gồm hàng hóa/).textContent).toMatch(/−100\.000|-100\.000/);
});

it("says nothing when no adjustment exists", () => {
  render(<ProductSalesPanel report={report} rows={[row("p1", "Hàu sữa", 900_000, false)]} merge={false} view="chart" onView={() => undefined} search="" />);
  expect(screen.queryByText(/Biểu đồ chỉ gồm/)).toBeNull();
});
