// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ read: vi.fn(), list: vi.fn(), replace: vi.fn(), push: vi.fn(), params: new URLSearchParams(), subjectType: "CooperativeOwner", functions: [] as unknown[] }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, replace: mocks.replace }), useSearchParams: () => mocks.params }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subjectType, accountId: "529ec3ce-af8f-42f7-a08f-4bab36ba7e99", username: "owner" }, permissions: { functionPermissions: mocks.functions } }) }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read: mocks.read }) }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), orderRepository: { list: mocks.list, exportList: vi.fn() } }));
vi.mock("@/features/purchase-documents/repository", async (original) => ({ ...(await original<typeof import("@/features/purchase-documents/repository")>()), listReceivers: async () => ({ status: "success", data: [] }) }));
vi.mock("@/features/purchase-requests/requests-dialog", () => ({
  PurchaseRequestsDialog: ({ reference, onClose, onChanged }: { reference?: string; onClose(): void; onChanged(): void }) =>
    <div role="dialog" aria-label="Yêu cầu mua chờ duyệt"><span>tham chiếu: {reference ?? "không"}</span><button onClick={onChanged}>đã đổi</button><button onClick={onClose}>Xong</button></div>,
}));
import { OrdersScreen } from "./orders-screen";

const empty = { status: "success", data: { items: [], page: 1, pageSize: 10, total: 0, summary: { total: 0, invoiced: 0, customerPaid: 0 } } };
let waiting: Record<string, number>;
beforeEach(() => {
  vi.resetAllMocks(); mocks.params = new URLSearchParams(); mocks.subjectType = "CooperativeOwner"; mocks.functions = [];
  waiting = { "3201": 2, "3205": 1 };
  mocks.list.mockResolvedValue(empty);
  mocks.read.mockImplementation(async (action: string, query: Record<string, string>) => action === "list" ? { status: "success", data: { items: [], page: 1, pageSize: 1, total: waiting[query.status] ?? 0 } } : { status: "error", httpStatus: 403, uncertain: false });
});
afterEach(cleanup);

describe("the Yêu cầu mua button of the Đặt hàng screen", () => {
  it("shows the requests waiting for the cooperative (3201 and the older 3205) as a red badge next to Xuất file", async () => {
    render(<OrdersScreen />);
    const button = await screen.findByRole("button", { name: /Yêu cầu mua/ });
    expect(await screen.findByRole("status", { name: "3 yêu cầu mua chờ phản hồi" })).toBeTruthy();
    expect(button.textContent).toContain("3");
    expect(mocks.read.mock.calls.map((call) => call[1].status).sort()).toEqual(["3201", "3205"]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("shows no badge when nothing waits", async () => {
    waiting = {};
    render(<OrdersScreen />);
    await screen.findByRole("button", { name: /Yêu cầu mua/ });
    await waitFor(() => expect(mocks.read).toHaveBeenCalled());
    expect(screen.queryByRole("status", { name: /yêu cầu mua chờ phản hồi/ })).toBeNull();
  });
  it("opens the dialog, and reads the badge and the orders again after a change", async () => {
    const user = userEvent.setup();
    render(<OrdersScreen />);
    await user.click(await screen.findByRole("button", { name: /Yêu cầu mua/ }));
    expect(screen.getByRole("dialog", { name: "Yêu cầu mua chờ duyệt" })).toBeTruthy();
    const lists = mocks.list.mock.calls.length, reads = mocks.read.mock.calls.length;
    waiting = { "3201": 1 };
    await user.click(screen.getByRole("button", { name: "đã đổi" }));
    await waitFor(() => expect(mocks.list.mock.calls.length).toBeGreaterThan(lists));
    expect(await screen.findByRole("status", { name: "1 yêu cầu mua chờ phản hồi" })).toBeTruthy();
    expect(mocks.read.mock.calls.length).toBeGreaterThan(reads);
    await user.click(screen.getByRole("button", { name: "Xong" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
  it("opens on its own when a link says so, on the request it names, and leaves the address clean when closed", async () => {
    mocks.params = new URLSearchParams("requests=open&request=YC000012");
    const user = userEvent.setup();
    render(<OrdersScreen />);
    expect(await screen.findByRole("dialog", { name: "Yêu cầu mua chờ duyệt" })).toBeTruthy();
    expect(screen.getByText("tham chiếu: YC000012")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Xong" }));
    expect(mocks.replace).toHaveBeenCalledWith("/sales/orders");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("is not offered to an account that may not see purchase requests", async () => {
    mocks.subjectType = "Staff";
    mocks.functions = [{ functionCode: "SALES_ORDERS", action: "View", dataScope: "AssignedZone", scope: { kind: "all-zones", zoneIds: [] } }];
    render(<OrdersScreen />);
    await screen.findByRole("heading", { name: "Đặt hàng" });
    expect(screen.queryByRole("button", { name: /Yêu cầu mua/ })).toBeNull();
    expect(mocks.read).not.toHaveBeenCalled();
  });
});
