// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { InvoiceInfoTab } from "./invoice-info-tab";
import { invoiceDetail } from "./invoice-list-contracts";
import { detail } from "./invoice-list-test-fixtures";

afterEach(cleanup);
const line = detail().lines[0];
const show = (over: Record<string, unknown>) => render(<InvoiceInfoTab invoice={invoiceDetail.parse(detail({ qrUrl: null, ...over }))} />);

it("shows the VAT of each line and of the document apart from the goods and the total", () => {
  // 10.200.000 at 8% = 816.000 and 5.600.000 at 10% = 560.000: VAT 1.376.000 on top of 15.800.000 goods.
  show({
    subtotal: 15_800_000, vatTotal: 1_376_000, total: 17_176_000,
    lines: [{ ...line, vatRateId: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b21", vatRateName: "8%", vatPercent: 8, vatAmount: 816_000 }, { ...line, id: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b30", amount: 5_600_000, vatRateName: "10%", vatPercent: 10, vatAmount: 560_000 }],
  });
  const lines = within(screen.getByRole("table", { name: "Dòng hàng của hóa đơn" }));
  expect(lines.getByText("8%")).toBeTruthy();
  expect(lines.getByText("816.000")).toBeTruthy();
  expect(lines.getByText("10%")).toBeTruthy();
  const row = (label: RegExp | string) => screen.getAllByText(label).at(-1)!.parentElement!.textContent;
  expect(row(/^Tổng tiền hàng/)).toContain("15.800.000");
  expect(row("Thuế GTGT")).toBe("Thuế GTGT1.376.000");
  expect(row("Khách cần trả")).toBe("Khách cần trả17.176.000");
});

it("shows an invoice made before output VAT as KCT with its total unchanged", () => {
  show({});
  const lines = within(screen.getByRole("table", { name: "Dòng hàng của hóa đơn" }));
  expect(lines.getByText("KCT")).toBeTruthy();
  expect(screen.getAllByText("Thuế GTGT").at(-1)!.parentElement!.textContent).toBe("Thuế GTGTKCT");
  expect(screen.getByText("Khách cần trả").parentElement!.textContent).toBe("Khách cần trả15.800.000");
});
