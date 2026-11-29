// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
const api = vi.hoisted(() => ({ readInbox: vi.fn(), markInboxRead: vi.fn(), openInboxRecord: vi.fn(), push: vi.fn() }));
vi.mock("./repository", () => api);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: api.push }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("./record-dialog", () => ({ NotificationRecordDialog: ({ opened, onClose }: { opened: { recordType: string }; onClose(): void }) => <div role="dialog" aria-label={opened.recordType}><button onClick={onClose}>Đóng hộp</button></div> }));
import { InboxDetailScreen, InboxListScreen } from "./inbox-screens";

const now = Date.now(), ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const base = { type: "CUSTOMER_PAYMENT_TRANSACTION", relatedRecordType: "CustomerPayment", relatedRecordCode: "PT000005", isMandatory: false, canOpenRecord: false,
  references: [{ kind: "customerPayment", code: "PT000005", action: "Mở phiếu thu" }] };
const payment = { ...base, id: "00000000-0000-4000-8000-000000000001", title: "Khách đã thanh toán", body: "Lan đã ghi nhận phiếu thu PT000005, 1.000.000 ₫ của khách Bình.", createdAt: ago(5), readAt: null };
const receipt = { id: "00000000-0000-4000-8000-000000000002", type: "PURCHASE_RECEIPT_COMPLETED", title: "Phiếu nhập đã hoàn thành", body: "Lan đã hoàn thành phiếu PN01.", relatedRecordType: "PurchaseReceipt", relatedRecordCode: "PN01",
  createdAt: ago(60 * 30), readAt: ago(60 * 29), isMandatory: false, canOpenRecord: true, references: [{ kind: "purchaseReceipt", code: "PN01" }] };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("groups by day, marks unread rows and expands in context without navigating or silently marking read", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [payment, receipt], total: 21, unreadCount: 1 } });
  api.markInboxRead.mockResolvedValue({ status: "success", data: { saved: true } });
  render(<InboxListScreen initialPage={2} />);
  fireEvent.click(await screen.findByRole("button", { name: /Lan đã ghi nhận phiếu thu PT000005/ }));
  expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Hôm nay")]));
  expect(screen.getAllByRole("img", { name: "Chưa đọc" })).toHaveLength(1);
  expect(screen.queryByText(/Hồ sơ liên quan/)).toBeNull();
  const detail = document.getElementById(`notification-${payment.id}`)!;
  expect(within(detail).getByRole("link", { name: "Mở phiếu thu" }).getAttribute("href")).toBe("/operations/cash-book?code=PT000005");
  expect(within(detail).getAllByRole("link", { name: /PT000005/ }).every((link) => link.getAttribute("href") === "/operations/cash-book?code=PT000005")).toBe(true);
  expect(api.markInboxRead).not.toHaveBeenCalled(); expect(api.push).not.toHaveBeenCalled();
  fireEvent.click(within(detail).getByRole("button", { name: /Đánh dấu đã đọc/ }));
  await waitFor(() => expect(api.readInbox).toHaveBeenCalledTimes(2));
  expect(api.markInboxRead).toHaveBeenCalledWith({ action: "read", id: payment.id });
  expect(api.readInbox.mock.calls.at(-1)?.[0]).toBe(2);
});

it("asks the backend to open a dialog record and keeps the list on return", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [receipt], total: 1, unreadCount: 0 } });
  api.openInboxRecord.mockResolvedValue({ status: "success", data: { notificationId: receipt.id, recordType: "PurchaseReceipt", recordId: "r", recordCode: "PN01", zoneId: null } });
  render(<InboxListScreen />);
  fireEvent.click(await screen.findByRole("button", { name: /Lan đã hoàn thành phiếu PN01/ }));
  fireEvent.click(screen.getByRole("button", { name: "Mở phiếu nhập" }));
  await screen.findByRole("dialog", { name: "PurchaseReceipt" }); expect(api.openInboxRecord).toHaveBeenCalledWith(receipt.id); expect(api.markInboxRead).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Đóng hộp" })); expect(screen.queryByRole("dialog")).toBeNull();
});

it("goes to the purchase request by id after the backend checked access", async () => {
  const request = { ...receipt, id: "00000000-0000-4000-8000-000000000003", type: "PURCHASE_REQUEST_NEW", relatedRecordType: "PurchaseRequest", relatedRecordCode: null, title: "Yêu cầu mua hàng mới", body: "Bình muốn mua.", references: [] };
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [request], total: 1, unreadCount: 0 } });
  api.openInboxRecord.mockResolvedValue({ status: "success", data: { notificationId: request.id, recordType: "PurchaseRequest", recordId: "11111111-1111-4111-8111-111111111111", recordCode: null, zoneId: null } });
  render(<InboxListScreen />);
  fireEvent.click(await screen.findByRole("button", { name: /Bình muốn mua/ })); fireEvent.click(screen.getByRole("button", { name: "Trả lời yêu cầu mua" }));
  await waitFor(() => expect(api.push).toHaveBeenCalledWith("/sales/orders?requests=open&request=11111111-1111-4111-8111-111111111111"));
});

it("keeps the list and the unread state after a refused open", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [receipt], total: 1, unreadCount: 1 } }); api.openInboxRecord.mockResolvedValue({ status: "error", httpStatus: 403, uncertain: false });
  render(<InboxListScreen />);
  fireEvent.click(await screen.findByRole("button", { name: /Lan đã hoàn thành phiếu PN01/ })); fireEvent.click(screen.getByRole("button", { name: "Mở phiếu nhập" }));
  await screen.findByRole("alert"); expect(api.markInboxRead).not.toHaveBeenCalled(); expect(api.push).not.toHaveBeenCalled();
});

it("shows an empty state, and a different one when only the unread are asked for", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [], total: 0, unreadCount: 0 } });
  render(<InboxListScreen />);
  await screen.findByText("Chưa có thông báo");
  fireEvent.click(screen.getByRole("button", { name: "Chưa đọc" }));
  await screen.findByText("Bạn đã đọc hết thông báo"); expect(api.readInbox.mock.calls.at(-1)?.[2]).toBe(true);
});

it("marks everything read from the toolbar", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [payment], total: 1, unreadCount: 1 } }); api.markInboxRead.mockResolvedValue({ status: "success", data: { saved: true } });
  render(<InboxListScreen initialPage={3} />);
  fireEvent.click(await screen.findByRole("button", { name: "Đánh dấu tất cả đã đọc" }));
  await screen.findByText("Đã đánh dấu tất cả thông báo là đã đọc."); expect(api.markInboxRead).toHaveBeenCalledWith({ action: "read-all" });
});

it("keeps an ambiguous write blocked after reload without replay", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [payment], total: 1, unreadCount: 1 } }); api.markInboxRead.mockResolvedValue({ status: "error", httpStatus: 503, uncertain: true });
  render(<InboxListScreen />);
  fireEvent.click(await screen.findByRole("button", { name: "Đánh dấu tất cả đã đọc" })); await screen.findByText(/Chưa xác định được kết quả/);
  fireEvent.click(screen.getByRole("button", { name: /Tải lại/ })); await vi.waitFor(() => expect(api.readInbox).toHaveBeenCalledTimes(2)); expect(api.markInboxRead).toHaveBeenCalledTimes(1);
  expect((await screen.findByRole("button", { name: "Đánh dấu tất cả đã đọc" }) as HTMLButtonElement).disabled).toBe(true);
});

it("shows one notification as a card with its category, times and action", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [payment], total: 1, unreadCount: 1 } });
  render(<InboxDetailScreen id={payment.id} page={1} />);
  expect(await screen.findByRole("heading", { name: "Khách đã thanh toán" })).toBeTruthy();
  expect(screen.getByText("Bán hàng")).toBeTruthy(); expect(screen.getByText("5 phút trước")).toBeTruthy(); expect(screen.getByText(/Chưa đọc/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Mở phiếu thu" }).getAttribute("href")).toBe("/operations/cash-book?code=PT000005");
  expect(screen.getByRole("link", { name: /Phiếu thu PT000005/ })).toBeTruthy();
});
