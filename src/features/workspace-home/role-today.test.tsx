// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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


describe("the Accountant's money blocks", () => {
  it("shows the five blocks, each pointing to where the work is done now", async () => {
    render(<RoleToday />);
    const titles = ["Công nợ NCC phải trả", "Công nợ khách phải thu", "Khoản của khách chờ xác nhận", "Sổ quỹ hôm nay", "Bảng lương chờ chi"];
    for (const title of titles) expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Việc tiền hôm nay" })).toBeTruthy();

    await waitFor(() => expect(screen.getByText(/NCC000007/)).toBeTruthy());
    const links = screen.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining([
      "/workspace/suppliers", "/workspace/suppliers?code=NCC000002", "/workspace/suppliers?code=NCC000007",
      "/workspace/customers", "/workspace/customers?code=KH000009", "/workspace/customers?code=KH000001",
      "/operations/cash-book", "/operations/payroll", "/operations/payroll?recordId=s1&search=BL000001", "/work/schedule",
    ]));
    expect(links.some((href) => href?.includes("customer-payments") || href?.includes("supplier-payments"))).toBe(false);
    expect(screen.getByText(/Còn phải trả 7\.500\.000/)).toBeTruthy();
    expect(screen.getByText(/Còn phải thu 4\.000\.000/)).toBeTruthy();
    expect(screen.getByText(/Tồn quỹ 40\.000\.000/)).toBeTruthy();
    expect(screen.getByText(/1 khoản thuê ngoài chưa trả/)).toBeTruthy();
  });

  it("has no water block or any other field block", async () => {
    render(<RoleToday />);
    await screen.findByText("Bảng lương chờ chi");
    expect(screen.queryByText(/chất lượng nước/i)).toBeNull();
    expect(screen.queryByText(/Chưa vào làm hôm nay|Kế hoạch thu hoạch|Lô thu hoạch|Đợt ươm/)).toBeNull();
    expect(screen.queryByText(/Việc hôm nay trong vùng/)).toBeNull();
  });

  it("reads and shows only the blocks the account may open", async () => {
    state.grants = accountant.filter((item) => !["CASH_BOOK", "PAYROLL", "SUPPLIERS"].includes(item.functionCode));
    render(<RoleToday />);
    await screen.findByText("Công nợ khách phải thu");
    expect(screen.queryByText("Sổ quỹ hôm nay")).toBeNull();
    expect(screen.queryByText("Bảng lương chờ chi")).toBeNull();
    expect(screen.queryByText("Công nợ NCC phải trả")).toBeNull();
    expect(state.cash).not.toHaveBeenCalled();
    expect(state.payroll).not.toHaveBeenCalled();
    expect(state.hires).not.toHaveBeenCalled();
    expect(state.suppliers).not.toHaveBeenCalled();
  });

  it("offers a retry in the block whose read failed and keeps the others", async () => {
    state.cash.mockResolvedValue({ status: "error", httpStatus: 503, uncertain: false });
    render(<RoleToday />);
    expect(await screen.findByText("Công nợ khách phải thu")).toBeTruthy();
    expect(await screen.findByRole("button", { name: /Thử lại/ })).toBeTruthy();
    expect(await screen.findByText(/Còn phải thu 4\.000\.000/)).toBeTruthy();
  });

  it("gives the Owner none of these blocks", () => {
    state.identity = { subjectType: "CooperativeOwner" }; state.grants = [];
    const { container } = render(<RoleToday />);
    expect(container.firstChild).toBeNull();
    expect(state.operation).not.toHaveBeenCalled();
  });
});

