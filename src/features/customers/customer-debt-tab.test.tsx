// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ debt: vi.fn(), detail: vi.fn(), confirmPayment: vi.fn(), paymentForm: vi.fn(), payBack: vi.fn() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), customerRepository: {
  detail: state.detail, debt: state.debt, confirmPayment: state.confirmPayment, paymentForm: state.paymentForm, payBack: state.payBack, invoices: vi.fn(), requests: vi.fn(),
} }));
vi.mock("@/features/cash-book/repository", () => ({ listCollectors: vi.fn(async () => ({ status: "success", data: [] })), listBanks: vi.fn(async () => ({ status: "success", data: [] })) }));
vi.mock("@/features/api-workspace/document-stamp", async (original) => ({ ...(await original<typeof import("@/features/api-workspace/document-stamp")>()), useStampActor: () => ({ mayChoose: false, name: "Kế toán", accountId: "00000000-0000-4000-8000-000000000009" }) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { CustomerDetailPanel } from "./customer-detail";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const access = { edit: false, remove: false, history: false, requests: false, debt: true, pay: true, adjust: false, confirm: true, exportDebt: false };
const entry = (n: number, over: object = {}) => ({ date: "2026-12-09", kind: "Payment", id: id(n), code: `PT0000${n}`, amount: 1_000_000, debtChange: -1_000_000, invoiceCode: null, method: "Cash", awaitingConfirmation: false, cancelled: false,
  pending: false, debtAfter: 0, at: "2026-12-09T15:25:00+07:00", note: null, ...over });
const tab = (debt: number, items: object[]) => ({ status: "success", data: { customer: { id: id(1), name: "Thương lái An", phoneNumber: null, code: "KH000001" }, debt, debtAgeDays: null, unpaidInvoices: [],
  entries: { items, page: 1, pageSize: 10, total: items.length }, openingDebt: 0, awaitingConfirmationCount: 0, pendingTransferCount: 0 } });

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  state.detail.mockResolvedValue({ status: "success", data: { id: id(1), code: "KH000001", name: "Thương lái An", phoneNumber: "0900000000", statusId: 101, status: "In Use", customerType: "Individual", rowVersion: "v", createdAt: "2026-11-09T00:00:00Z", createdBy: "Chủ", isUsed: true, traderAccount: null, phoneLocked: false, mergedIntoCustomerId: null } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function openDebtTab() {
  const user = userEvent.setup();
  render(<ToastProvider><CustomerDetailPanel id={id(1)} access={access} onChanged={vi.fn()} onRemoved={vi.fn()} /></ToastProvider>);
  await user.click(await screen.findByRole("tab", { name: "Nợ cần thu" }));
  return user;
}

it("shows the state of each row in Trạng thái and its note in Ghi chú, and no running debt for a cancelled row", async () => {
  state.debt.mockResolvedValue(tab(0, [
    entry(1, { note: "thu nợ tiền mặt HD000006" }),
    entry(2, { awaitingConfirmation: true }),
    entry(3, { cancelled: true, debtChange: 0, debtAfter: 7_000_000, cancelReason: "Nhầm khách" }),
    entry(4, { kind: "Return", code: "TL000003", invoiceCode: "HD000006", at: "2026-12-09T15:26:00+07:00", amount: 4_950_000, debtAfter: -2_500_000 }),
  ]));
  await openDebtTab();
  const rowOf = async (code: string) => (await screen.findByText(code)).closest("tr")!;
  const done = await rowOf("PT00001");
  expect(within(done).getByText("Hoàn thành")).toBeTruthy();
  expect(within(done).getByText("thu nợ tiền mặt HD000006")).toBeTruthy();
  expect(within(await rowOf("PT00002")).getByText("Chờ xác nhận")).toBeTruthy();
  const cancelled = await rowOf("PT00003");
  expect(within(cancelled).getByText("Đã hủy")).toBeTruthy();
  expect(cancelled.textContent).not.toContain("7.000.000");
  // A return shows its own code and the time it was recorded, not the code of its invoice.
  const returned = await rowOf("TL000003");
  expect(returned.textContent).toContain("15:26");
});

it("asks before confirming a receipt from the debt tab", async () => {
  state.debt.mockResolvedValue(tab(1_000_000, [entry(2, { awaitingConfirmation: true })]));
  state.confirmPayment.mockResolvedValue({ status: "success", data: {} });
  const user = await openDebtTab();
  await user.click(await screen.findByRole("button", { name: "Xác nhận" }));
  expect(state.confirmPayment).not.toHaveBeenCalled();
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.confirmPayment).toHaveBeenCalledWith(id(2)));
});

it("offers Trả lại tiền only while the cooperative owes the customer, and sends a cash refund with no collector", async () => {
  state.debt.mockResolvedValue(tab(0, []));
  state.paymentForm.mockResolvedValue({ status: "success", data: { customer: { id: id(1), name: "Thương lái An", phoneNumber: null, code: "KH000001" }, debt: -150_000, owedBack: 150_000, unpaidInvoices: [], cashCollectors: [], bankAccounts: [] } });
  state.payBack.mockResolvedValue({ status: "success", data: { payment: { code: "PT000022" } } });
  let user = await openDebtTab();
  await screen.findByText("Chưa có giao dịch nào.");
  expect(screen.queryByRole("button", { name: "Trả lại tiền" })).toBeNull();
  cleanup();

  state.debt.mockResolvedValue(tab(-150_000, []));
  user = await openDebtTab();
  await user.click(await screen.findByRole("button", { name: "Trả lại tiền" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Trả lại tiền" }));
  await waitFor(() => expect(state.payBack).toHaveBeenCalled());
  expect(state.payBack.mock.calls[0][0]).toMatchObject({ customerId: id(1), amount: 150_000, method: "Cash", collectedByAccountId: null });
});
