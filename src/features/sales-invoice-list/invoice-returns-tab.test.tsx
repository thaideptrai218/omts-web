// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ids as claimIds, row } from "@/features/quality-claims/claim-test-fixtures";
import { detail } from "./invoice-list-test-fixtures";
import { invoiceDetail } from "./invoice-list-contracts";

const state = vi.hoisted(() => ({
  context: { identity: { subjectType: "CooperativeOwner", username: "owner" }, permissions: { functionPermissions: [] as { functionCode: string; action: string; dataScope?: string; scope?: unknown }[] } },
  read: vi.fn(), write: vi.fn(), notify: vi.fn(), returnDetail: vi.fn(), returnCancel: vi.fn(),
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => state.context }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: state.notify }) }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read: state.read, write: state.write }) }));
vi.mock("@/features/sales-returns/repository", () => ({ returnRepository: { detail: state.returnDetail, cancel: state.returnCancel } }));
import { InvoiceReturnsTab } from "./invoice-returns-tab";

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });

const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const invoice = (returns: unknown[] = []) => invoiceDetail.parse(detail({ id: claimIds.invoice, salesReturns: returns }));
const returns = [
  { id: guid(81), code: "TL000001", returnDate: "2026-11-17", value: 4_250_000, statusId: 4101, status: "Recorded", reason: "Hàu chết nhiều" },
  { id: guid(82), code: "TL000000", returnDate: "2026-11-10", value: 1_000_000, statusId: 4102, status: "Cancelled" },
];
const resolvedClaim = row({ id: guid(23), code: "KN000004", statusId: 3706, status: "Resolved", offer: "PriceCutWholeInvoice", offerAmount: 500_000 });
const openClaim = row({ id: guid(24), code: "KN000005", statusId: 3701, status: "Awaiting response" });
const otherInvoice = row({ id: guid(25), code: "KN000006", invoice: { id: guid(99), code: "HD000999" } });
const resolvedDetail = { id: guid(23), code: "KN000004", sentAt: "2026-11-08T03:15:00+00:00", statusId: 3706, status: "Resolved", description: "x", photos: [], offer: "PriceCutWholeInvoice", offerAmount: 500_000, response: null,
  customer: { id: claimIds.customer, name: "A", phoneNumber: null }, sendings: [], rowVersion: "AAA",
  invoice: { id: claimIds.invoice, code: "HD000123", invoiceDate: "2026-11-07", zoneId: claimIds.zone, zoneName: "V1", statusId: 3501, status: "Completed", subtotal: 1, discount: 0, otherCharges: 0, priceCutTotal: 0, total: 1, lines: [], priceCuts: [] },
  resolution: { kind: "PriceAdjustment", id: guid(70), code: "GG000003", amount: 500_000, debtPart: 200_000, refundPart: 300_000, voucherId: guid(71), voucherCode: "PT000321", recordedAt: "2026-11-30T09:12:00+07:00" } };
const adjustmentView = { id: guid(70), code: "GG000003", claimId: guid(23), claimCode: "KN000004", invoiceId: claimIds.invoice, invoiceCode: "HD000123", salesOrder: null, customer: { id: claimIds.customer, code: "KH1", name: "A" }, zoneCode: "KV01",
  adjustmentDate: "2026-11-30", reason: "x", amount: 500_000, debtPart: 200_000, refundPart: 300_000, voucherId: guid(71), voucherCode: "PT000321", invoiceTotal: 1, cancelled: false, cancelledAt: null, cancelReason: null, canCancel: true, rowVersion: "ADJ-RV" };
const byStatus: Record<string, unknown[]> = { "3701": [openClaim, otherInvoice], "3706": [resolvedClaim] };

beforeEach(() => {
  state.context.identity.subjectType = "CooperativeOwner"; state.context.permissions.functionPermissions = [];
  state.read.mockImplementation(async (action: string, query: Record<string, string>, schema: { parse(value: unknown): unknown }) => {
    if (action === "list") return { status: "success", data: schema.parse({ items: byStatus[query.statusId] ?? [], page: 1, pageSize: 100, total: 0, message: null, messageCode: null }) };
    if (action === "detail") return { status: "success", data: schema.parse(resolvedDetail) };
    if (action === "adjustment") return { status: "success", data: schema.parse(adjustmentView) };
    return { status: "error", httpStatus: 404, uncertain: false };
  });
  state.write.mockImplementation(async (_action: string, _body: unknown, schema: { parse(value: unknown): unknown }) => ({ status: "success", data: schema.parse({ ...adjustmentView, cancelled: true }) }));
  state.returnDetail.mockResolvedValue({ status: "success", data: { rowVersion: "RET-RV" } });
  state.returnCancel.mockResolvedValue({ status: "success", data: {} });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("the tab Trả hàng & khiếu nại of an invoice", () => {
  it("lists the returns (cancelled ones too), the price adjustment and the claims of this invoice only", async () => {
    render(<InvoiceReturnsTab invoice={invoice(returns)} onChanged={vi.fn()} />);
    const table = within(await screen.findByRole("table", { name: "Trả hàng và khiếu nại của hóa đơn" }));
    await waitFor(() => expect(table.getByText("GG000003")).toBeTruthy());
    const text = (code: string) => table.getByText(code).closest("tr")!.textContent;
    expect(text("TL000001")).toContain("Phiếu trả hàng"); expect(text("TL000001")).toContain("Đã ghi nhận"); expect(text("TL000001")).toContain("4.250.000"); expect(text("TL000001")).toContain("Hàu chết nhiều");
    expect(text("TL000000")).toContain("Đã hủy");
    expect(text("GG000003")).toContain("Phiếu giảm giá"); expect(text("GG000003")).toContain("Trừ công nợ 200.000 đ · trả lại khách 300.000 đ"); expect(text("GG000003")).toContain("PT000321");
    expect(table.getByRole("link", { name: "KN000005" }).getAttribute("href")).toBe("/operations/sales-invoice-list?claims=open&claim=KN000005");
    expect(table.queryByText("KN000006")).toBeNull();
    expect(text("KN000004")).toContain("Đã xử lý xong");
  });
  it("says so when the invoice has none", async () => {
    byStatus["3701"] = []; byStatus["3706"] = [];
    render(<InvoiceReturnsTab invoice={invoice()} onChanged={vi.fn()} />);
    expect(await screen.findByText("Hóa đơn chưa có phiếu trả hàng, phiếu giảm giá hay khiếu nại.")).toBeTruthy();
    byStatus["3701"] = [openClaim, otherInvoice]; byStatus["3706"] = [resolvedClaim];
  });
  it("lets the Owner cancel a return with a reason, reading its row version first, and refreshes the invoice", async () => {
    const onChanged = vi.fn();
    render(<InvoiceReturnsTab invoice={invoice(returns)} onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole("button", { name: "Hủy phiếu trả hàng TL000001" }));
    const prompt = within(await screen.findByRole("dialog", { name: /^Hủy phiếu trả hàng TL000001\?/ }));
    fireEvent.change(prompt.getByLabelText("Lý do"), { target: { value: "Nhập nhầm" } });
    fireEvent.click(prompt.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(state.returnCancel).toHaveBeenCalledWith(guid(81), { reason: "Nhập nhầm", rowVersion: "RET-RV" }));
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith({ tone: "success", title: "Đã hủy phiếu trả hàng TL000001." }));
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Hủy phiếu trả hàng TL000000" })).toBeNull();
  });
  it("lets the Owner cancel a price adjustment", async () => {
    render(<InvoiceReturnsTab invoice={invoice(returns)} onChanged={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Hủy phiếu giảm giá GG000003" }));
    const prompt = within(await screen.findByRole("dialog", { name: /^Hủy phiếu giảm giá GG000003\?/ }));
    fireEvent.change(prompt.getByLabelText("Lý do"), { target: { value: "Sai số tiền" } });
    fireEvent.click(prompt.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(state.write).toHaveBeenCalledWith("adjustment-cancel", { reason: "Sai số tiền", rowVersion: "ADJ-RV" }, expect.anything(), guid(70)));
  });
  it("shows a Zone Manager the returns without any cancel button, and reads no claim without the right to view them", async () => {
    state.context.identity.subjectType = "Staff"; state.context.permissions.functionPermissions = [{ functionCode: "SALES_INVOICES", action: "View", dataScope: "AssignedZone", scope: { kind: "all-zones" } }];
    render(<InvoiceReturnsTab invoice={invoice(returns)} onChanged={vi.fn()} />);
    expect(await screen.findByText("TL000001")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Hủy/ })).toBeNull();
    expect(state.read).not.toHaveBeenCalled();
  });
});
