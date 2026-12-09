// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const state = vi.hoisted(() => ({ createPayment: vi.fn(), debt: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner", username: "owner", accountId: "a" }, permissions: { functionPermissions: [] } }) }));
vi.mock("@/features/cash-book/repository", () => ({ listAccounts: async () => ({ status: "success", data: [] }) }));
vi.mock("./repository", () => ({ createPayment: state.createPayment, getSupplierDebt: state.debt, listPayers: async () => ({ status: "success", data: [] }), cancelPayment: vi.fn(), editPayment: vi.fn(), getPayment: vi.fn() }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { PaymentCreateDialog } from "./payment-dialogs";

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });
beforeEach(() => {
  state.debt.mockResolvedValue({ status: "success", data: { supplier: { id: "s1", code: "NCC000001", name: "Trại giống", phoneNumber: "0900000000", statusId: 101 }, debtToday: 1_000_000, unpaidReceipts: [] } });
  state.createPayment.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-PURCHASE-05", uncertain: false });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("closing the prepayment question with Quay lại keeps the form as typed and shows no error", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PaymentCreateDialog supplierId="s1" onClose={() => {}} onSaved={() => {}} /></ToastProvider>);
  await user.type(await screen.findByLabelText("Số tiền chi"), "2000000");
  await user.click(screen.getByRole("button", { name: "Tạo phiếu chi" }));
  await user.click(await screen.findByRole("button", { name: "Quay lại" }));
  await waitFor(() => expect(screen.queryByText(/Ghi phần vượt/)).toBeNull());
  expect(state.createPayment).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alert")).toBeNull();
  expect((screen.getByLabelText("Số tiền chi") as HTMLInputElement).value).toContain("2");
});
