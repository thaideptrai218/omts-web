// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock("@/features/operations/repository", async (original) => ({ ...(await original<typeof import("@/features/operations/repository")>()), createOperationsRepository: () => ({ read: state.read, write: state.write }) }));
import { AwaitingPanel } from "./awaiting-panel";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const payment = (n: number, over: object = {}) => ({
  id: id(n), code: `PT00001${n}`, customer: { id: id(50), name: "Thương lái An", phoneNumber: null, code: "KH000001" }, kind: "Payment", amount: 1_000_000, paymentDate: "2026-12-09", method: "Cash", bankReference: null,
  invoice: { id: id(70), code: "HD000006" }, collectedBy: { id: id(80), name: "Quản lý vùng" }, recordedBy: null, note: null, statusId: 3602, status: "AwaitingConfirmation", confirmedBy: null, confirmedAt: null, cancelledBy: null, cancelledAt: null, cancelReason: null, rowVersion: "v", ...over,
});
const list = (items: object[]) => ({ status: "success", data: { page: { items, page: 1, pageSize: 20, total: items.length }, totalAmount: items.length * 1_000_000, message: null, messageCode: null } });

beforeEach(() => {
  // jsdom has no modal dialogs: an open dialog stands for one.
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows the invoice and the collector of each payment awaiting confirmation", async () => {
  state.read.mockResolvedValue(list([payment(3)]));
  render(<AwaitingPanel canEdit />);
  const row = (await screen.findByText("PT000013")).closest("tr")!;
  expect(within(row).getByText("HD000006")).toBeTruthy();
  expect(within(row).getByText("Quản lý vùng")).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "Hóa đơn" })).toBeTruthy();
  expect(screen.getByRole("columnheader", { name: "Người thu" })).toBeTruthy();
});

it("asks before confirming and confirms nothing when the answer is to go back", async () => {
  state.read.mockResolvedValue(list([payment(3), payment(4)]));
  state.write.mockResolvedValue({ status: "success", data: { confirmed: [payment(3), payment(4)], cancelled: [], message: "ok", messageCode: "MSG-DEBT-02" } });
  const user = userEvent.setup();
  render(<AwaitingPanel canEdit />);
  await user.click(await screen.findByRole("checkbox", { name: "Chọn PT000013" }));
  await user.click(screen.getByRole("checkbox", { name: "Chọn PT000014" }));
  await user.click(screen.getByRole("button", { name: /Xác nhận 2 khoản đã chọn/ }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText(/Xác nhận đã nhận 2 khoản đã chọn/)).toBeTruthy();
  expect(state.write).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "Quay lại" }));
  expect(state.write).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: /Xác nhận 2 khoản đã chọn/ }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.write).toHaveBeenCalledWith("confirm", { confirm: [id(3), id(4)], cancel: [] }, expect.anything()));
});
