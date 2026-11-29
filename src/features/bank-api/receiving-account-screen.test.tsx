// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ subject: "CooperativeOwner", read: vi.fn(), save: vi.fn(), accounts: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: state.subject }, permissions: { functionPermissions: [] } }) }));
vi.mock("./repository", () => ({ readReceivingAccount: state.read, saveReceivingAccount: state.save }));
vi.mock("@/features/cash-book/repository", () => ({ listAccounts: state.accounts }));
import { ReceivingAccountScreen } from "./screen";
import { ToastProvider } from "@/components/ui/toast-provider";

const ok = <T,>(data: T) => ({ status: "success" as const, data });
const fail = (httpStatus: number, code?: string, extra: object = {}) => ({ status: "error" as const, httpStatus, code, uncertain: false, ...extra });
const cash = (id: string, patch: object = {}) => ({ id, kind: "Bank", bankBin: "970436", providerName: "Vietcombank", accountNumber: `ACC${id}`, holderName: "HTX HAU VAN DON", note: null, isActive: true, isReceivingAccount: false, rowVersion: `v${id}`, ...patch });
const current = { cashAccountId: "a1", bankBin: "970436", bankName: "Vietcombank", accountNumber: "ACCa1", accountHolderName: "HTX HAU VAN DON", acceptedAt: "2026-11-29T17:59:28+00:00" };
const view = () => render(<ToastProvider><ReceivingAccountScreen /></ToastProvider>);

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  state.subject = "CooperativeOwner";
  state.read.mockResolvedValue(ok({ account: current, rowVersion: "cv1" }));
  state.accounts.mockResolvedValue(ok([cash("a1", { isReceivingAccount: true }), cash("a2", { providerName: "Techcombank" }), cash("e1", { kind: "EWallet", bankBin: null, providerName: "MoMo" }), cash("n1", { bankBin: null }), cash("x1", { isActive: false })]));
  state.save.mockResolvedValue(ok({ account: { ...current, cashAccountId: "a2" }, rowVersion: "cv2" }));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows the current account and offers only the active bank accounts of the cash book that name a bank", async () => {
  view();
  expect(await screen.findByText(/Vietcombank · ACCa1/)).toBeTruthy();
  const picker = (await screen.findAllByRole("combobox", { name: /Tài khoản nhận tiền/ }))[0] as HTMLSelectElement;
  expect([...picker.options].map((option) => option.textContent)).toEqual(["Chọn tài khoản ngân hàng", "Vietcombank · ACCa1 · HTX HAU VAN DON", "Techcombank · ACCa2 · HTX HAU VAN DON"]);
  expect(state.accounts).toHaveBeenCalledWith("Bank", false, expect.anything());
});

it("points to the cash book settings when there is no bank account to choose", async () => {
  state.read.mockResolvedValue(ok({ account: null, rowVersion: "cv1" }));
  state.accounts.mockResolvedValue(ok([]));
  view();
  expect(await screen.findByText("Chưa có tài khoản ngân hàng trong Sổ quỹ")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Thêm tài khoản ngân hàng ở Sổ quỹ/ }).getAttribute("href")).toBe("/settings?section=cash-book");
});

it("asks MSG-DEBT-01 before using another account and sends the confirmation with the same row version", async () => {
  const user = userEvent.setup();
  state.save.mockResolvedValueOnce(fail(409, "MSG-DEBT-01", { oldCodesCount: 2 }));
  view();
  const picker = (await screen.findAllByRole("combobox", { name: /Tài khoản nhận tiền/ }))[0];
  await user.selectOptions(picker, "a2");
  await user.click(screen.getByRole("button", { name: "Kiểm tra và dùng tài khoản" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("2 hóa đơn chưa thanh toán");
  expect(dialog.textContent).toContain("Dùng tài khoản ACCa2 tại Techcombank (HTX HAU VAN DON)");
  await user.click([...dialog.querySelectorAll("button")].find((button) => /Xác nhận|Đồng ý|Tiếp tục/.test(button.textContent ?? ""))!);
  await waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
  expect(state.save).toHaveBeenNthCalledWith(1, { cashAccountId: "a2", confirmAccount: false, rowVersion: "cv1" });
  expect(state.save).toHaveBeenNthCalledWith(2, { cashAccountId: "a2", confirmAccount: true, rowVersion: "cv1" });
});

it("does not save when the question is declined", async () => {
  const user = userEvent.setup();
  state.save.mockResolvedValueOnce(fail(409, "MSG-DEBT-01"));
  view();
  await user.selectOptions((await screen.findAllByRole("combobox", { name: /Tài khoản nhận tiền/ }))[0], "a2");
  await user.click(screen.getByRole("button", { name: "Kiểm tra và dùng tài khoản" }));
  const dialog = await screen.findByRole("dialog");
  await user.click([...dialog.querySelectorAll("button")].find((button) => /Bỏ qua|Hủy|Không/.test(button.textContent ?? ""))!);
  expect(state.save).toHaveBeenCalledTimes(1);
});

it("tells when the payment notification service does not accept the account", async () => {
  const user = userEvent.setup();
  state.save.mockResolvedValueOnce(fail(409, "MSG-DEBT-02"));
  view();
  await user.selectOptions((await screen.findAllByRole("combobox", { name: /Tài khoản nhận tiền/ }))[0], "a2");
  await user.click(screen.getByRole("button", { name: "Kiểm tra và dùng tài khoản" }));
  expect((await screen.findByRole("alert")).textContent).toContain("chưa chấp nhận tài khoản ACCa2 tại Techcombank");
});

it("is for the Cooperative Owner only", async () => {
  state.subject = "Employee";
  view();
  expect((await screen.findByRole("alert")).textContent).toMatch(/không có quyền/);
  expect(state.read).not.toHaveBeenCalled();
});
