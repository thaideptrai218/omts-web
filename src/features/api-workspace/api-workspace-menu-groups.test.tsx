// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { ApiWorkspaceShell } from "./api-workspace-shell";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/auth/api/api-auth-client", () => ({ logoutWithApi: vi.fn() }));
vi.mock("@/features/inbox-api/inbox-bell", () => ({ InboxBell: () => null }));
afterEach(cleanup);

const full = ["View", "Create", "Edit", "Delete", "Export"];
const zones = { kind: "zones", zoneIds: ["z1"] } as const, all = { kind: "all-zones" } as const;
const grant = (functionCode: string, actions: string[], scope: typeof zones | typeof all) => actions.map((action) => ({ functionCode, action, scope, dataScope: "AssignedZone" as const }));

// The fixed roles of the backend (FixedRoles.cs): the Zone Manager works the field, the Accountant works the money and only reads the farm.
const zoneManager = [
  ...["CULTIVATION_CYCLES", "CULTIVATION_LOGS", "WATER_MEASUREMENTS", "HARVESTS", "HARVEST_LOTS", "LOT_TRACING", "PROVENANCE", "WORK_ASSIGNMENTS", "ATTENDANCE", "INPUT_ISSUES", "PRODUCT_DISPOSALS"].flatMap((code) => grant(code, full, zones)),
  ...grant("PURCHASE_RECEIPTS", full, all), ...grant("SUPPLIERS", ["View"], all), ...grant("HARVEST_PLANS", ["View"], zones),
];
const accountant = [
  ...["CUSTOMER_PAYMENTS", "SUPPLIER_PAYMENTS", "PAY_RULES", "SALES_REPORTS", "CASH_BOOK", "PURCHASE_RECEIPTS", "SUPPLIERS", "INPUT_ISSUES", "INPUT_DISPOSALS"].flatMap((code) => grant(code, full, all)),
  ...grant("PAYROLL", ["View", "Create", "Edit", "Export"], all), ...grant("CUSTOMERS", ["View", "Create", "Edit", "Export"], all),
  ...["CULTIVATION_CYCLES", "CULTIVATION_LOGS", "WATER_MEASUREMENTS", "HARVESTS", "HARVEST_LOTS", "LOT_TRACING"].flatMap((code) => grant(code, ["View"], all)),
  ...grant("SALES_ORDERS", ["View", "Export"], all), ...grant("SALES_INVOICES", ["View", "Export"], all), ...grant("PRODUCT_DISPOSALS", ["View", "Export"], all),
];

type Column = { column: string; links: string[] };
/** The top bar as the account sees it: each dropdown with its entries; a titled group lists its columns, a plain group its links. */
function menu(subjectType: "CooperativeOwner" | "Staff", grants: ReturnType<typeof grant> = []) {
  const context = {
    identity: { accountId: "529ec3ce-af8f-42f7-a08f-4bab36ba7e62", username: "fixture", subjectType },
    permissions: { access: { permissions: [] }, functionPermissions: grants },
  } as unknown as ComponentProps<typeof ApiWorkspaceShell>["context"];
  const view = render(<ApiWorkspaceShell context={context}><h1>Nội dung</h1></ApiWorkspaceShell>);
  const nav = within(view.container).getByRole("navigation", { name: "Chức năng" });
  const labels = (scope: ParentNode) => [...scope.querySelectorAll("a")].map((link) => link.textContent!);
  const groups = [...nav.querySelectorAll("details")].map((group) => {
    const columns = [...group.querySelectorAll("section")];
    return { name: group.querySelector("summary")!.textContent!.trim(), columns: columns.map((column): Column => ({ column: column.querySelector("h3")!.textContent!, links: labels(column) })), links: labels(group) };
  });
  return { names: groups.map((group) => group.name), group: (name: string) => groups.find((group) => group.name === name)! };
}

it("lists the Owner every group in the chosen order, with the cash book before the reports", () => {
  const { names, group } = menu("CooperativeOwner");
  expect(names).toEqual(["Kế hoạch", "Nuôi trồng", "Hàng hóa", "Giao dịch", "Đối tác", "Nhân viên", "Sổ quỹ", "Báo cáo"]);
  expect(group("Kế hoạch").links).toEqual(["Lịch làm việc vùng", "Kế hoạch thu hoạch", "Chấm công hôm nay"]);
  expect(group("Nuôi trồng").links).toEqual(["Vùng nuôi", "Bè nuôi", "Ươm giống", "Thả giống", "Lô thu hoạch", "Chất lượng nước", "Nhật ký"]);
  expect(group("Hàng hóa").links).toEqual(["Sản phẩm", "Xuất hủy hàu", "Giống", "Lô giống", "Vật tư", "Xuất dùng", "Xuất hủy"]);
  expect(group("Giao dịch").columns).toEqual([
    { column: "Bán hàng", links: ["Đặt hàng", "Hóa đơn bán"] },
    { column: "Mua hàng", links: ["Nhập giống", "Nhập vật tư", "Trả giống nhập", "Trả vật tư nhập"] },
  ]);
  // Thanh toán của khách is made from the customer record, so it has no entry anywhere in the bar.
  expect(group("Đối tác").links).toEqual(["Khách hàng", "Nhà cung cấp"]);
  expect(group("Nhân viên").columns).toEqual([
    { column: "Nhân viên", links: ["Danh sách nhân viên", "Chấm công", "Phân công"] },
    { column: "Tiền lương", links: ["Bảng lương", "Loại công việc và đơn giá"] },
  ]);
  expect(group("Sổ quỹ").links).toEqual(["Sổ quỹ"]);
  expect(group("Báo cáo").columns).toEqual([
    { column: "Tổng hợp", links: ["Cuối ngày", "Tài chính"] },
    { column: "Bán hàng", links: ["Bán hàng", "Hàng hóa", "Xu hướng giá", "Vấn đề sau bán"] },
    { column: "Đối tác", links: ["Khách hàng", "Nhà cung cấp"] },
    { column: "Nuôi trồng và nhân công", links: ["Truy xuất lô hàng", "Sản lượng nuôi", "Chi phí nhân công"] },
  ]);
  expect(document.querySelector('a[href="/operations/customer-payments"]')).toBeNull();
});

it("opens the Zone Manager with the field groups and gives no selling, customer, payroll or cash entry", () => {
  const { names, group } = menu("Staff", zoneManager);
  expect(names).toEqual(["Nuôi trồng", "Kế hoạch", "Nhân viên", "Hàng hóa", "Giao dịch", "Đối tác", "Báo cáo"]);
  expect(group("Kế hoạch").links).toEqual(["Lịch làm việc vùng", "Kế hoạch thu hoạch", "Chấm công hôm nay"]);
  expect(group("Nuôi trồng").links).toEqual(["Vùng nuôi", "Bè nuôi", "Ươm giống", "Thả giống", "Lô thu hoạch", "Chất lượng nước", "Nhật ký"]);
  expect(group("Hàng hóa").links).toEqual(["Sản phẩm", "Xuất hủy hàu", "Giống", "Lô giống", "Vật tư", "Xuất dùng"]);
  expect(group("Giao dịch").columns).toEqual([{ column: "Mua hàng", links: ["Nhập giống", "Nhập vật tư", "Trả giống nhập", "Trả vật tư nhập"] }]);
  expect(group("Đối tác").links).toEqual(["Nhà cung cấp"]);
  expect(group("Nhân viên").links).toEqual(["Chấm công", "Phân công", "Công việc và nghỉ phép"]);
  expect(group("Báo cáo").links).toEqual(["Truy xuất lô hàng", "Sản lượng nuôi"]);
});

it("opens the Accountant with the cash book first, hides the farm entries and keeps the money ones", () => {
  const { names, group } = menu("Staff", accountant);
  expect(names).toEqual(["Sổ quỹ", "Giao dịch", "Đối tác", "Báo cáo", "Kế hoạch", "Hàng hóa", "Nhân viên"]);
  // The accounting-only menu has no Nuôi trồng, no harvest plan, no Lô giống, no tracing and no yield.
  expect(group("Kế hoạch").links).toEqual(["Lịch làm việc vùng"]);
  expect(group("Hàng hóa").links).toEqual(["Sản phẩm", "Xuất hủy hàu", "Giống", "Vật tư", "Xuất dùng", "Xuất hủy"]);
  expect(group("Giao dịch").columns).toEqual([
    { column: "Bán hàng", links: ["Đặt hàng", "Hóa đơn bán"] },
    { column: "Mua hàng", links: ["Nhập giống", "Nhập vật tư", "Trả giống nhập", "Trả vật tư nhập"] },
  ]);
  expect(group("Đối tác").links).toEqual(["Khách hàng", "Nhà cung cấp"]);
  expect(group("Nhân viên").columns).toEqual([
    { column: "Nhân viên", links: ["Công việc và nghỉ phép"] },
    { column: "Tiền lương", links: ["Bảng lương", "Loại công việc và đơn giá"] },
  ]);
  expect(group("Báo cáo").links).toEqual(["Cuối ngày", "Tài chính", "Bán hàng", "Hàng hóa", "Xu hướng giá", "Vấn đề sau bán", "Khách hàng", "Nhà cung cấp", "Chi phí nhân công"]);
  // The Accountant holds the water View grant (a view of the farm records) yet gets no water entry, nor any other farming one.
  expect(accountant.some((item) => item.functionCode === "WATER_MEASUREMENTS" && item.action === "View")).toBe(true);
  expect(names).not.toContain("Nuôi trồng");
  for (const href of ["/operations/water", "/farming/harvest-lots", "/farming/nursery", "/farming/seeding", "/farming/logs"]) expect(document.querySelector(`a[href="${href}"]`)).toBeNull();
  expect(screen.queryByRole("link", { name: "Chất lượng nước" })).toBeNull();
});
