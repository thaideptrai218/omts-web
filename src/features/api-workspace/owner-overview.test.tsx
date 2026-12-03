// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const state = vi.hoisted(() => ({ identity: { subjectType: "CooperativeOwner" }, grants: [] as unknown[] }));
vi.mock("./api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: state.identity, permissions: { functionPermissions: state.grants } }) }));
const remote = { data: undefined, loading: false, error: undefined, reload: () => undefined };
const report = { report: undefined, loading: false, error: undefined, reload: () => undefined };
vi.mock("./use-overview-data", () => ({ useOverviewData: () => ({ dashboard: remote, byDay: report, byZone: report, byProduct: report, byCustomer: report, activity: remote, today: "2026-11-30", from: "2026-11-01", multiZone: false, zoneLabel: "Toàn hợp tác xã" }) }));
vi.mock("@/features/water-overview/dashboard-water-overview", () => ({ DashboardWaterOverview: () => <div data-testid="water-overview" /> }));
for (const [path, name] of [["./overview-today-tiles", "OverviewTodayTiles"], ["./overview-revenue-chart", "OverviewRevenueChart"], ["./overview-top-lists", "OverviewTopLists"], ["./overview-notifications", "OverviewNotifications"], ["./overview-recent-activity", "OverviewRecentActivity"], ["@/features/workspace-home/owner-pending-approvals", "OwnerPendingApprovals"], ["@/features/workspace-home/owner-money-overview", "OwnerMoneyOverview"]] as const)
  vi.doMock(path, () => ({ [name]: () => <div data-testid={name} /> }));
afterEach(() => { cleanup(); vi.resetModules(); });

async function overview() {
  const { OwnerOverview } = await import("./owner-overview");
  return render(<OwnerOverview />);
}

describe("overview water card", () => {
  it("is shown to the Owner, with the rest of the overview", async () => {
    state.identity = { subjectType: "CooperativeOwner" }; state.grants = [];
    await overview();
    expect(screen.getByTestId("water-overview")).toBeTruthy();
    expect(screen.getByTestId("OwnerMoneyOverview")).toBeTruthy();
    expect(screen.getByTestId("OverviewRevenueChart")).toBeTruthy();
  });

  it("is never shown to an accounting account, which keeps revenue, top lists and notices", async () => {
    state.identity = { subjectType: "Staff" };
    state.grants = ["CUSTOMER_PAYMENTS", "SUPPLIER_PAYMENTS"].map((functionCode) => ({ functionCode, action: "Create", scope: { kind: "all-zones" }, dataScope: "AssignedZone" }));
    await overview();
    expect(screen.queryByTestId("water-overview")).toBeNull();
    expect(screen.queryByTestId("OwnerMoneyOverview")).toBeNull();
    expect(screen.getByTestId("OverviewRevenueChart")).toBeTruthy();
    expect(screen.getByTestId("OverviewTopLists")).toBeTruthy();
    expect(screen.getByTestId("OverviewNotifications")).toBeTruthy();
  });
});
