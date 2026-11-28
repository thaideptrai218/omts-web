// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { chooseHeaderZones } from "@/test/header-zones";
import { AfterSalesIssuesScreen } from "./after-sales-issues-screen";

const workspace = vi.hoisted(() => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => workspace }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: vi.fn() }) }));
vi.mock("@/features/zones-api/in-use-zones", async () => (await import("@/test/header-zone-rows")).inUseZonesMock);
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const figures = { claimsSent: 1, claimsAwaiting: 1, claimsRejected: 0, claimsAccepted: 0, returnsCount: 1, returnedKg: 5, discardedKg: 0, returnsValue: 200_000, priceCutsCount: 0, priceCutsAmount: 0, cancelledCount: 0, cancelledTotal: 0 };
const report = { computedAt: "2026-11-19T01:00:00+07:00", from: "2026-11-01", to: "2026-11-19", groupBy: "customer", filters: { zones: [], customers: [] },
  groups: [{ key: "walk-in", label: "Walk-in customers", ...figures }], totals: { key: "total", label: "Total", ...figures }, message: null, messageCode: null };
const items = { from: "2026-11-01", to: "2026-11-19", groupBy: "customer", groupKey: "walk-in", message: null, messageCode: null,
  items: [{ type: "claim", date: "2026-11-10", invoiceId: "33333333-3333-4333-8333-333333333333", invoiceCode: "HD000001", customer: null, noteOrReason: "Hàu chết", amount: null, status: "awaitingResponse" }] };

const fetchSpy = vi.fn();
const respond = (data: unknown) => Promise.resolve(new Response(JSON.stringify({ status: "success", data }), { status: 200, headers: { "Content-Type": "application/json" } }));
beforeAll(() => { vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
beforeEach(() => {
  chooseHeaderZones([]);
  vi.stubGlobal("fetch", fetchSpy);
  fetchSpy.mockImplementation((url: string) => {
    if (url.includes("/api/operations/after-sales-report")) return respond(url.includes("action=items") ? items : report);
    return respond({ items: [], page: 1, pageSize: 100, total: 0 });
  });
});
afterEach(() => { cleanup(); fetchSpy.mockReset(); vi.unstubAllGlobals(); });

it("loads the post-sale report and opens the issues of a group", async () => {
  render(<AfterSalesIssuesScreen />);
  expect(screen.getByRole("heading", { level: 1, name: "Vấn đề sau bán" })).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "Khách lẻ" }));
  expect(await screen.findByText("Khiếu nại (chờ phản hồi)")).toBeTruthy();
  expect(screen.getByText("HD000001")).toBeTruthy();
  await waitFor(() => expect(fetchSpy.mock.calls.map(([url]) => String(url)).some((url) => url.includes("action=items") && url.includes("groupKey=walk-in"))).toBe(true));
});
