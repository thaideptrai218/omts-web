// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => { const replace = vi.fn(); return { read: vi.fn(), replace, router: { replace, push: vi.fn() }, subjectType: "Trader" }; });
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router, useSearchParams: () => new URLSearchParams() }));
vi.mock("./repository", () => ({ createOperationsRepository: () => ({ read: mocks.read }) }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subjectType }, permissions: { functionPermissions: [] } }) }));
import { PurchaseRequestDetailPage, PurchaseRequestsScreen } from "./new-module-screens";

const id = "529ec3ce-af8f-42f7-a08f-4bab36ba7e62";
beforeEach(() => { vi.resetAllMocks(); mocks.subjectType = "Trader"; window.history.replaceState(null, "", "/operations/purchase-requests"); });
afterEach(cleanup);

describe("old purchase request addresses", () => {
  it("send the Owner from the old list to the Đặt hàng screen with the request dialog open", async () => {
    mocks.subjectType = "CooperativeOwner";
    render(<PurchaseRequestsScreen />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/sales/orders?requests=open"));
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("carry the code of a notification link into the dialog", async () => {
    mocks.subjectType = "CooperativeOwner";
    window.history.replaceState(null, "", "/operations/purchase-requests?code=YC000012");
    render(<PurchaseRequestsScreen />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/sales/orders?requests=open&request=YC000012"));
  });
  it("send the Owner from one request by id to the dialog on that request", async () => {
    mocks.subjectType = "CooperativeOwner";
    render(<PurchaseRequestDetailPage id={id} />);
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith(`/sales/orders?requests=open&request=${id}`));
  });
  it("keep the trader's own list of purchases on the same address", async () => {
    mocks.read.mockResolvedValue({ status: "success", data: { requests: [], page: 1, pageSize: 20, total: 0, message: null, messageCode: null } });
    render(<PurchaseRequestsScreen />);
    await waitFor(() => expect(mocks.read.mock.calls.some((args) => args[0] === "mine")).toBe(true));
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
