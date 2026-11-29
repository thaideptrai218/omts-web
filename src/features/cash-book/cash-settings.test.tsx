// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn(), remove: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("./repository", async (original) => ({
  ...(await original<typeof import("./repository")>()),
  listAccounts: state.list, saveAccount: state.save, removeAccount: state.remove, listTypes: vi.fn(async () => ({ status: "success", data: [] })),
  listBanks: vi.fn(async () => ({ status: "success", data: [{ bin: "970436", shortName: "Vietcombank", name: "Ngân hàng TMCP Ngoại thương" }] })),
}));
import { CashBookSettings } from "./cash-settings";
import { ToastProvider } from "@/components/ui/toast-provider";

const account = (id: string, patch: object = {}) => ({ id, kind: "Bank", bankBin: "970436", providerName: "Vietcombank", accountNumber: `DEMO${id}`, holderName: "HTX HAU VAN DON", note: null, isActive: true, isReceivingAccount: false, rowVersion: `v${id}`, ...patch });
const view = () => render(<ToastProvider><CashBookSettings /></ToastProvider>);

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  state.list.mockResolvedValue({ status: "success", data: [account("1", { isReceivingAccount: true }), account("2")] });
  state.save.mockResolvedValue({ status: "success", data: account("2") });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("marks the receiving account with a Nhận VietQR badge and gives it no Xóa action", async () => {
  view();
  await screen.findByText("DEMO1");
  expect(screen.getAllByText("Nhận VietQR")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Xóa DEMO1" })).toBeNull();
  expect(screen.getByRole("button", { name: "Xóa DEMO2" })).toBeTruthy();
});

it("locks bank, number and holder of the receiving account and explains why", async () => {
  const user = userEvent.setup();
  view();
  await user.click(await screen.findByRole("button", { name: "Sửa DEMO1" }));
  const dialog = await screen.findByRole("dialog");
  expect((within(dialog).getByDisplayValue("DEMO1") as HTMLInputElement).readOnly).toBe(true);
  expect((within(dialog).getByDisplayValue("HTX HAU VAN DON") as HTMLInputElement).readOnly).toBe(true);
  expect(within(dialog).getByText(/không thể đổi ngân hàng, số tài khoản hoặc tên chủ tài khoản/)).toBeTruthy();
  expect(within(dialog).queryByRole("checkbox")).toBeNull();
});

it("takes a bank account number of letters and digits, at most 19, and drops signs and spaces", async () => {
  const user = userEvent.setup();
  view();
  await user.click(await screen.findByRole("button", { name: "Sửa DEMO2" }));
  const dialog = await screen.findByRole("dialog");
  const number = within(dialog).getByDisplayValue("DEMO2");
  await user.clear(number);
  await user.type(number, "ab 12-cd345678901234567890");
  expect((number as HTMLInputElement).value).toBe("ab12cd3456789012345");
  await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(state.save).toHaveBeenCalled());
  expect(state.save.mock.calls[0][0]).toMatchObject({ accountNumber: "ab12cd3456789012345" });
});

it("shows the refusal of MSG-CASH-03 in the form", async () => {
  const user = userEvent.setup();
  state.save.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-CASH-03", uncertain: false });
  view();
  await user.click(await screen.findByRole("button", { name: "Sửa DEMO2" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
  expect((await within(dialog).findByRole("alert")).textContent).toContain("Hãy chọn tài khoản khác ở mục Ngân hàng nhận tiền, rồi sửa tài khoản này.");
});

it("shows the refusal of MSG-CASH-01 when the receiving account is deleted", async () => {
  const user = userEvent.setup();
  state.remove.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-CASH-01", uncertain: false });
  view();
  await user.click(await screen.findByRole("button", { name: "Xóa DEMO2" }));
  await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
  expect((await screen.findByRole("alert")).textContent).toContain("chọn tài khoản khác ở mục Ngân hàng nhận tiền trước");
});
