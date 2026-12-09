// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { InvoicePaymentsTab } from "./invoice-payments-sending-tabs";
import { invoiceDetail } from "./invoice-list-contracts";
import { detail, ids } from "./invoice-list-test-fixtures";

afterEach(cleanup);

const covering = { id: "00000000-0000-4000-8000-000000000018", code: "PT000018", kind: "Payment", method: "Cash", amount: 574_500, paymentDate: "2026-12-09", statusId: 3601, status: "Completed", collectedBy: null };

it("lists the receipts of the customer that were set against the invoice, with the part that covers it", () => {
  render(<InvoicePaymentsTab invoice={invoiceDetail.parse(detail({ payments: [], allocatedPayments: [covering] }))} />);
  expect(screen.queryByText("Hóa đơn này chưa có khoản thanh toán nào.")).toBeNull();
  const row = screen.getByText("PT000018").closest("tr")!;
  expect(row.textContent).toContain("574.500");
});

it("still says so when nothing covers the invoice", () => {
  render(<InvoicePaymentsTab invoice={invoiceDetail.parse(detail({ payments: [] }))} />);
  expect(screen.getByText("Hóa đơn này chưa có khoản thanh toán nào.")).toBeTruthy();
  expect(ids.invoice).toBeTruthy();
});
