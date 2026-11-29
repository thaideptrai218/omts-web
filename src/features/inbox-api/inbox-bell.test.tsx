// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
const api = vi.hoisted(() => ({ readInbox: vi.fn(), markInboxRead: vi.fn() }));
vi.mock("./repository", () => api);
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a> }));
import { InboxBell } from "./inbox-bell";

const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
const row = (n: number, over: Record<string, unknown> = {}) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, type: "SALE_COMPLETED", title: `Có hóa đơn bán mới ${n}`, body: `Lan đã bán hàng ${n}.`, relatedRecordType: null, relatedRecordCode: null,
  createdAt: at(n), readAt: null, isMandatory: false, ...over });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows the unread count on the bell and the latest notices with icon, relative time and an unread dot", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [row(1), row(2, { type: "WATER_ALERT", title: "Cảnh báo chất lượng nước", readAt: at(1) })], total: 2, unreadCount: 12 } });
  render(<InboxBell />);
  await waitFor(() => expect(screen.getByLabelText("12 thông báo chưa đọc").textContent).toBe("9+"));
  fireEvent.click(screen.getByRole("button", { name: "Thông báo" }));
  const region = await screen.findByRole("region", { name: "Thông báo gần đây" });
  expect(within(region).getByRole("link", { name: /Có hóa đơn bán mới 1/ }).getAttribute("href")).toBe(`/notifications/${row(1).id}?page=1`);
  expect(within(region).getByText("1 giờ trước")).toBeTruthy();
  expect(within(region).getAllByRole("img", { name: "Chưa đọc" })).toHaveLength(1);
  expect(within(region).getByRole("link", { name: "Xem tất cả thông báo" }).getAttribute("href")).toBe("/notifications");
});

it("marks everything read from the popover", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [row(1)], total: 1, unreadCount: 1 } }); api.markInboxRead.mockResolvedValue({ status: "success", data: { saved: true } });
  render(<InboxBell />);
  fireEvent.click(await screen.findByRole("button", { name: "Thông báo" }));
  await screen.findByText("Có hóa đơn bán mới 1");
  fireEvent.click(screen.getByRole("button", { name: "Đánh dấu tất cả đã đọc" }));
  await waitFor(() => expect(api.markInboxRead).toHaveBeenCalledWith({ action: "read-all" }));
});

it("says so when there are no notices", async () => {
  api.readInbox.mockResolvedValue({ status: "success", data: { items: [], total: 0, unreadCount: 0 } });
  render(<InboxBell />);
  fireEvent.click(await screen.findByRole("button", { name: "Thông báo" }));
  await screen.findByText("Chưa có thông báo");
});
