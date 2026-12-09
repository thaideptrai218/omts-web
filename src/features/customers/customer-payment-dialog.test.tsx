// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ paymentForm: vi.fn(), pay: vi.fn() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), customerRepository: { paymentForm: state.paymentForm, pay: state.pay } }));
vi.mock("@/features/cash-book/repository", () => ({ listCollectors: vi.fn(async () => ({ status: "success", data: [] })), listBanks: vi.fn(async () => ({ status: "success", data: [] })) }));
vi.mock("@/features/api-workspace/document-stamp", async (original) => ({ ...(await original<typeof import("@/features/api-workspace/document-stamp")>()), useStampActor: () => ({ mayChoose: false, name: "Kế toán", accountId: "00000000-0000-4000-8000-000000000009" }) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { CustomerPaymentDialog } from "./customer-payment-dialogs";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  state.paymentForm.mockResolvedValue({ status: "success", data: { customer: { id: id(1), name: "Thương lái An", phoneNumber: null, code: "KH000001" }, debt: 1_000_000, owedBack: 0,
    unpaidInvoices: [{ id: id(2), code: "HD000001", invoiceDate: "2026-12-01", total: 1_000_000, covered: 0, unpaid: 1_000_000, ageDays: 8 }], cashCollectors: [], bankAccounts: [] } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("takes the over-debt error line away as soon as the amount is changed", async () => {
  state.pay.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-DEBT-04", uncertain: false });
  const user = userEvent.setup();
  render(<ToastProvider><CustomerPaymentDialog customerId={id(1)} mode="payment" onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);
  const amount = await screen.findByRole("textbox", { name: "Số tiền thu" });
  await user.type(amount, "2000000");
  await user.click(screen.getByRole("button", { name: "Tạo phiếu thu" }));
  const question = await screen.findAllByRole("dialog");
  await user.click(within(question.at(-1)!).getByRole("button", { name: "Quay lại" }));
  await screen.findByRole("alert");

  await user.clear(amount);
  await user.type(amount, "1000000");
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});
