// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { ApiWorkspaceHome, ApiWorkspaceShell } from "./api-workspace-shell";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/auth/api/api-auth-client", () => ({ logoutWithApi: vi.fn() }));
vi.mock("@/features/inbox-api/inbox-bell", () => ({ InboxBell: () => null }));
vi.mock("@/features/water-overview/dashboard-water-overview", () => ({ DashboardWaterOverview: () => <div data-testid="water-overview" /> }));
vi.mock("@/features/workspace-home/field-home", () => ({ FieldHome: () => <div data-testid="field-home" /> }));
vi.mock("@/features/workspace-home/finance-home", () => ({ FinanceHome: () => <div data-testid="finance-home" /> }));
vi.mock("./owner-overview", () => ({ OwnerOverview: () => <div data-testid="owner-overview" /> }));
afterEach(cleanup);

const full = ["View", "Create", "Edit", "Delete", "Export"];
const all = { kind: "all-zones" } as const, zones = { kind: "zones", zoneIds: ["z1"] } as const;
const grant = (functionCode: string, actions: string[], scope: typeof all | typeof zones) => actions.map((action) => ({ functionCode, action, scope, dataScope: "AssignedZone" as const }));
// The Accountant of the backend's fixed roles: it reads the farm records (water included) but never works them.
const accountant = [
  ...["CUSTOMER_PAYMENTS", "SUPPLIER_PAYMENTS", "CASH_BOOK", "SALES_REPORTS", "SUPPLIERS"].flatMap((code) => grant(code, full, all)),
  ...grant("PAYROLL", ["View", "Create", "Edit", "Export"], all),
  ...["CULTIVATION_CYCLES", "WATER_MEASUREMENTS", "HARVESTS", "HARVEST_LOTS", "LOT_TRACING"].flatMap((code) => grant(code, ["View"], all)),
];
const zoneManager = ["CULTIVATION_CYCLES", "WATER_MEASUREMENTS", "HARVESTS", "HARVEST_LOTS"].flatMap((code) => grant(code, full, zones));

function home(subjectType: string, grants: ReturnType<typeof grant>) {
  const context = { identity: { accountId: "529ec3ce-af8f-42f7-a08f-4bab36ba7e62", username: "fixture", subjectType }, permissions: { access: { permissions: [] }, functionPermissions: grants } } as unknown as ComponentProps<typeof ApiWorkspaceShell>["context"];
  return render(<ApiWorkspaceShell context={context}><ApiWorkspaceHome /></ApiWorkspaceShell>);
}
const hrefs = () => [...document.querySelectorAll("main a, section a")].map((link) => link.getAttribute("href"));

describe("home screen by role", () => {
  it("gives the Accountant the finance overview, without the lists of functions and without farming content, though it may read the farm records", () => {
    home("Staff", accountant);
    expect(screen.getByTestId("finance-home")).toBeTruthy();
    expect(screen.queryByTestId("field-home")).toBeNull();
    expect(screen.queryByTestId("water-overview")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Danh mục quản lý" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Công việc" })).toBeNull();
    expect(screen.queryByText("Tổng quan hoạt động")).toBeNull();
    const links = hrefs();
    for (const farming of ["/operations/water", "/operations/material-usages", "/operations/harvest-yield", "/operations/lot-tracing", "/workspace/zones", "/workspace/rafts"]) expect(links).not.toContain(farming);
  });

  it("gives the Zone Manager the field home, without the water overview or the lists of functions", () => {
    home("Staff", zoneManager);
    expect(screen.getByTestId("field-home")).toBeTruthy();
    expect(screen.queryByTestId("finance-home")).toBeNull();
    expect(screen.queryByTestId("water-overview")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Danh mục quản lý" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Công việc" })).toBeNull();
    expect(screen.queryByText("Tổng quan hoạt động")).toBeNull();
  });

  it("opens the Owner on the overview, not on the staff home", () => {
    home("CooperativeOwner", []);
    expect(screen.getByTestId("owner-overview")).toBeTruthy();
    expect(screen.queryByTestId("field-home")).toBeNull();
    expect(screen.queryByTestId("finance-home")).toBeNull();
  });
});
