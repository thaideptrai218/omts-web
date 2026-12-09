// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { EndOfDayReportScreen } from "./end-of-day-report-screen";

const workspace = vi.hoisted(() => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => workspace }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: vi.fn() }) }));
vi.mock("@/features/zones-api/in-use-zones", async () => (await import("@/test/header-zone-rows")).inUseZonesMock);
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(searchText.value), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const searchText = vi.hoisted(() => ({ value: "" }));
const CUSTOMER = "11111111-1111-4111-8111-111111111111";
const empty = { zones: [], customers: [], products: [], categories: [], people: [], receivedBy: [], createdBy: [], types: [], paymentMethods: [], channels: [], paymentTerms: [], funds: [], sources: [], partyKinds: [] };
const group = (kind: string) => ({ kind, count: 0, quantityKg: 0, revenue: 0, discount: 0, otherCharges: 0, paid: 0, debt: 0, rows: [] });
const report = { computedAt: "2026-11-19T10:00:00+07:00", concern: "sales", from: "2026-11-19T00:00", to: "2026-11-19T23:59", filters: empty, money: null, goods: null, summary: null, message: null, messageCode: null,
  sales: { groups: ["Order", "Invoice", "Return", "Payment"].map(group), totals: { quantityKg: 0, revenue: 0, discount: 0, otherCharges: 0, paid: 0, debt: 0, netRevenue: 0 } } };

const fetchSpy = vi.fn();
const respond = (data: unknown) => Promise.resolve(new Response(JSON.stringify({ status: "success", data }), { status: 200, headers: { "Content-Type": "application/json" } }));
beforeAll(() => { vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
beforeEach(() => {
  vi.stubGlobal("fetch", fetchSpy);
  fetchSpy.mockImplementation((url: string) => String(url).includes("/api/operations/end-of-day-report") ? respond(report)
    : respond({ items: [{ id: CUSTOMER, code: "KH000020", name: "Thương lái g3" }], page: 1, pageSize: 100, total: 1 }));
});
afterEach(() => { cleanup(); fetchSpy.mockReset(); vi.unstubAllGlobals(); });

const reportUrls = () => fetchSpy.mock.calls.map(([url]) => String(url)).filter((url) => url.includes("/api/operations/end-of-day-report") && url.includes("action=report"));

it("asks the report only for the customer chosen once Xem báo cáo is pressed", async () => {
  searchText.value = "concern=sales&day=2026-11-19&mode=day";
  render(<EndOfDayReportScreen />);
  await waitFor(() => expect(reportUrls().length).toBeGreaterThan(0));
  expect(reportUrls().every((url) => !url.includes("customerIds"))).toBe(true);
  const select = await screen.findByLabelText("Thêm khách hàng vào bộ lọc");
  await waitFor(() => expect(screen.getByRole("option", { name: "Thương lái g3" })).toBeTruthy());
  fireEvent.change(select, { target: { value: CUSTOMER } });
  fireEvent.click(screen.getByRole("button", { name: "Xem báo cáo" }));
  await waitFor(() => expect(reportUrls().at(-1)).toContain(`customerIds=${CUSTOMER}`));
});

it("keeps the customer filter when the concern was switched from the default summary first", async () => {
  searchText.value = "day=2026-11-19&mode=day";
  render(<EndOfDayReportScreen />);
  fireEvent.click(await screen.findByRole("button", { name: "Bán hàng" }));
  const select = await screen.findByLabelText("Thêm khách hàng vào bộ lọc");
  await waitFor(() => expect(screen.getByRole("option", { name: "Thương lái g3" })).toBeTruthy());
  fireEvent.change(select, { target: { value: CUSTOMER } });
  fireEvent.click(screen.getByRole("button", { name: "Xem báo cáo" }));
  await waitFor(() => expect(reportUrls().at(-1)).toMatch(new RegExp(`concern=sales.*customerIds=${CUSTOMER}`)));
});
