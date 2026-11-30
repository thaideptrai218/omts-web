// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { FunctionPermission } from "@/features/access/domain/function-permission";

const state = vi.hoisted(() => ({
  identity: { subjectType: "Staff" }, grants: [] as unknown[],
  operation: vi.fn(), suppliers: vi.fn(), customers: vi.fn(), cash: vi.fn(), payroll: vi.fn(), hires: vi.fn(),
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: state.identity, permissions: { functionPermissions: state.grants } }) }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: (area: string) => ({ read: (action: string) => state.operation(area, action) }) }));
vi.mock("@/features/suppliers-api/repository", () => ({ supplierRepository: { list: state.suppliers } }));
vi.mock("@/features/customers/repository", () => ({ customerRepository: { list: state.customers } }));
vi.mock("@/features/cash-book/repository", () => ({ listBook: state.cash }));
vi.mock("@/features/payroll/repository", () => ({ payrollRepository: { list: state.payroll } }));
vi.mock("@/features/work-day-plans/repository", () => ({ planRepository: { outsiderHires: state.hires } }));
import { FinanceHome } from "./finance-home";
import { RoleToday } from "./role-today";

const grant = (functionCode: string, actions: string[]): FunctionPermission[] => actions.map((action) => ({ functionCode, action: action as FunctionPermission["action"], scope: { kind: "all-zones" }, dataScope: "AssignedZone" }));
const full = ["View", "Create", "Edit", "Delete"];
const accountant = [
  ...["CUSTOMER_PAYMENTS", "SUPPLIER_PAYMENTS", "CASH_BOOK", "SALES_REPORTS"].flatMap((code) => grant(code, full)),
  ...["SUPPLIERS", "CUSTOMERS", "CUSTOMER_DEBTS"].flatMap((code) => grant(code, ["View", "Create", "Edit"])),
  ...grant("PAYROLL", ["View", "Create", "Edit", "Export"]),
  // The Accountant may read the farm records but never works them: no farming block may come out of these.
  ...["CULTIVATION_CYCLES", "WATER_MEASUREMENTS", "HARVESTS", "HARVEST_LOTS"].flatMap((code) => grant(code, ["View"])),
];
const success = <T,>(data: T) => ({ status: "success" as const, data });
const customer = (id: string, code: string | null, name: string) => ({ id, code, name, phoneNumber: null });
const payment = (id: string, amount: number, who: ReturnType<typeof customer>) => ({ id, amount, customer: who });

beforeEach(() => {
  state.identity = { subjectType: "Staff" }; state.grants = accountant;
  state.operation.mockImplementation(async (area: string, action: string) => area === "supplier-payments" && action === "debts"
    ? success({ page: { items: [], page: 1, pageSize: 10, total: 2 }, totalOwed: 7_500_000, totalAdvance: 0 })
    : success({ page: { items: [payment("p1", 1_000_000, customer("c1", "KH000001", "Thương lái An")), payment("p2", 2_000_000, customer("c1", "KH000001", "Thương lái An"))], page: 1, pageSize: 20, total: 2 }, totalAmount: 3_000_000, message: null, messageCode: null }));
  state.suppliers.mockResolvedValue(success({ items: [{ code: "NCC000002", name: "Giống Bắc", currentDebt: 5_000_000 }, { code: "NCC000007", name: "Vật tư Nam", currentDebt: 2_500_000 }], page: 1, pageSize: 10, total: 2 }));
  state.customers.mockResolvedValue(success({ items: [{ code: "KH000009", name: "Thương lái Bình", currentDebt: 4_000_000 }], page: 1, pageSize: 10, total: 1, summary: { debt: 4_000_000 } }));
  state.cash.mockResolvedValue(success({ items: [], page: 1, pageSize: 10, total: 0, summary: { opening: 1, totalIn: 5_000_000, totalOut: 2_000_000, closing: 40_000_000 } }));
  state.payroll.mockResolvedValue(success({ items: [{ id: "s1", code: "BL000001", name: "Lương tháng 11", outstanding: 9_000_000 }], total: 1, page: 1, pageSize: 100, summary: { total: 9, paid: 0, outstanding: 9_000_000 } }));
  state.hires.mockResolvedValue(success([{ amount: 600_000 }]));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const tileGroup = () => screen.getByRole("group", { name: "Số liệu chính" });
const flat = (text: string | null | undefined) => (text ?? "").replace(/\s/g, " ");

describe("the Accountant's finance overview", () => {
  it("opens with the title, today's date and the cash book shortcuts, only the first one primary", () => {
    render(<FinanceHome />);
    expect(screen.getByRole("heading", { level: 1, name: "Tổng quan tài chính" })).toBeTruthy();
    expect(screen.getByText(/^\d{2}\/\d{2}\/\d{4}$/)).toBeTruthy();
    const actions = within(screen.getByRole("navigation", { name: "Thao tác nhanh" })).getAllByRole("link");
    expect(actions.map((link) => link.textContent)).toEqual(["Lập phiếu thu", "Lập phiếu chi", "Sổ quỹ"]);
    expect(actions.every((link) => link.getAttribute("href") === "/operations/cash-book")).toBe(true);
    expect(actions[0].className).toContain("bg-primary");
    expect(actions.slice(1).some((link) => link.className.includes("bg-primary"))).toBe(false);
  });

  it("shows four figures, each one link to its screen", async () => {
    render(<FinanceHome />);
    await waitFor(() => expect(within(tileGroup()).getAllByRole("link")).toHaveLength(4));
    const links = within(tileGroup()).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/operations/cash-book", "/workspace/customers", "/workspace/suppliers", "/operations/payroll"]);
    const text = links.map((link) => flat(link.textContent));
    expect(text[0]).toContain("Tồn quỹ"); expect(text[0]).toContain("40.000.000"); expect(text[0]).toContain("Thu 5.000.000 ₫ · Chi 2.000.000 ₫ hôm nay");
    expect(text[1]).toContain("Phải thu khách"); expect(text[1]).toContain("4.000.000"); expect(text[1]).toContain("1 khách còn nợ");
    expect(text[2]).toContain("Phải trả NCC"); expect(text[2]).toContain("7.500.000"); expect(text[2]).toContain("2 nhà cung cấp");
    expect(text[3]).toContain("Lương chờ chi"); expect(text[3]).toContain("9.600.000"); expect(text[3]).toContain("1 bảng lương · 1 thuê ngoài");
  });

  it("lists what needs doing: payments to confirm per customer and payroll to pay", async () => {
    render(<FinanceHome />);
    const todo = screen.getByRole("region", { name: "Cần xử lý" });
    const confirm = await within(todo).findByRole("link", { name: "Xác nhận: Thương lái An" });
    expect(confirm.getAttribute("href")).toBe("/workspace/customers?code=KH000001");
    expect(within(todo).getByText("KH000001 · 2 khoản")).toBeTruthy();
    expect((await within(todo).findByRole("link", { name: "Chi lương: Lương tháng 11" })).getAttribute("href")).toBe("/operations/payroll?recordId=s1&search=BL000001");
    expect(within(todo).getByRole("link", { name: "Xem: 1 khoản thuê ngoài chưa trả" }).getAttribute("href")).toBe("/work/schedule");
    expect(within(todo).getByText("4 mục")).toBeTruthy();
    expect(within(todo).queryByText("Không có việc cần xử lý")).toBeNull();
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links.some((href) => href?.includes("customer-payments") || href?.includes("supplier-payments"))).toBe(false);
  });

  it("says plainly when nothing needs doing", async () => {
    state.operation.mockImplementation(async (area: string) => area === "supplier-payments"
      ? success({ page: { items: [], page: 1, pageSize: 10, total: 0 }, totalOwed: 0, totalAdvance: 0 })
      : success({ page: { items: [], page: 1, pageSize: 20, total: 0 }, totalAmount: 0, message: null, messageCode: null }));
    state.payroll.mockResolvedValue(success({ items: [], total: 0, page: 1, pageSize: 100, summary: { total: 0, paid: 0, outstanding: 0 } }));
    state.hires.mockResolvedValue(success([]));
    render(<FinanceHome />);
    expect(await screen.findByText("Không có việc cần xử lý")).toBeTruthy();
  });

  it("ranks the customers who owe most and the suppliers to pay, with a link to each list", async () => {
    render(<FinanceHome />);
    const customers = await screen.findByRole("table", { name: "Khách nợ nhiều nhất" });
    expect(within(customers).getByRole("link", { name: /Thương lái Bình/ }).getAttribute("href")).toBe("/workspace/customers?code=KH000009");
    const suppliers = await screen.findByRole("table", { name: "Nhà cung cấp cần trả" });
    expect(within(suppliers).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/workspace/suppliers?code=NCC000002", "/workspace/suppliers?code=NCC000007"]);
    expect(flat(within(suppliers).getAllByRole("row")[1].textContent)).toContain("5.000.000 ₫");
    expect(screen.getAllByRole("link", { name: /Xem tất cả/ }).map((link) => link.getAttribute("href"))).toEqual(["/workspace/customers", "/workspace/suppliers"]);
  });

  it("has no water block, field block or list of functions", async () => {
    render(<FinanceHome />);
    await screen.findByRole("table", { name: "Nhà cung cấp cần trả" });
    expect(screen.queryByText(/chất lượng nước/i)).toBeNull();
    expect(screen.queryByText(/Chưa vào làm hôm nay|Kế hoạch thu hoạch|Lô thu hoạch|Đợt ươm|Việc hôm nay trong vùng/)).toBeNull();
    expect(screen.queryByText(/Danh mục quản lý|Công việc/)).toBeNull();
  });

  it("reads and shows only what the account may open", async () => {
    state.grants = accountant.filter((item) => !["CASH_BOOK", "PAYROLL", "SUPPLIERS"].includes(item.functionCode));
    render(<FinanceHome />);
    await screen.findByRole("table", { name: "Khách nợ nhiều nhất" });
    expect(within(tileGroup()).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/workspace/customers"]);
    expect(screen.queryByRole("navigation", { name: "Thao tác nhanh" })).toBeNull();
    expect(screen.queryByText("Lương chờ chi")).toBeNull();
    expect(screen.queryByRole("table", { name: "Nhà cung cấp cần trả" })).toBeNull();
    expect(state.cash).not.toHaveBeenCalled();
    expect(state.payroll).not.toHaveBeenCalled();
    expect(state.hires).not.toHaveBeenCalled();
    expect(state.suppliers).not.toHaveBeenCalled();
  });

  it("offers a retry in the figure whose read failed and keeps the others", async () => {
    state.cash.mockResolvedValue({ status: "error", httpStatus: 503, uncertain: false });
    render(<FinanceHome />);
    const retry = await screen.findByRole("button", { name: "Thử lại" });
    expect(screen.getByText("Chưa tải được số liệu.")).toBeTruthy();
    await waitFor(() => expect(within(tileGroup()).getAllByRole("link")).toHaveLength(3));
    state.cash.mockResolvedValue(success({ items: [], page: 1, pageSize: 10, total: 0, summary: { opening: 1, totalIn: 0, totalOut: 0, closing: 1_000 } }));
    fireEvent.click(retry);
    await waitFor(() => expect(within(tileGroup()).getAllByRole("link")).toHaveLength(4));
  });
});

describe("the field block of the home screen", () => {
  it("is empty for the Accountant and for the Owner", () => {
    expect(render(<RoleToday />).container.firstChild).toBeNull();
    cleanup();
    state.identity = { subjectType: "CooperativeOwner" }; state.grants = [];
    expect(render(<RoleToday />).container.firstChild).toBeNull();
    expect(state.operation).not.toHaveBeenCalled();
  });
});
