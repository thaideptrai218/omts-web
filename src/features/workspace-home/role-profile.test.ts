import { describe, expect, it } from "vitest";
import type { FunctionPermission } from "@/features/access/domain/function-permission";
import { fieldAccess, moneyBlocks } from "./home-blocks";
import { cashBookFirst, orderGroups, roleProfile } from "./role-profile";

const grant = (functionCode: string, actions: string[], scope: FunctionPermission["scope"]): FunctionPermission[] =>
  actions.map((action) => ({ functionCode, action: action as FunctionPermission["action"], scope, dataScope: "AssignedZone" }));
const zones = { kind: "zones", zoneIds: ["z1"] } as const, all = { kind: "all-zones" } as const;
const full = ["View", "Create", "Edit", "Delete"];

// Bộ quyền của Quản lý vùng và Kế toán theo FixedRoles.cs (sau quyết định 20/11: Quản lý vùng không bán hàng).
const zoneManager: FunctionPermission[] = [
  ...["CULTIVATION_CYCLES", "CULTIVATION_LOGS", "WATER_MEASUREMENTS", "HARVESTS", "HARVEST_LOTS", "WORK_ASSIGNMENTS", "ATTENDANCE", "PURCHASE_RECEIPTS"].flatMap((code) => grant(code, full, zones)),
  ...grant("HARVEST_PLANS", ["View"], zones),
];
const accountant: FunctionPermission[] = [
  ...["CUSTOMER_PAYMENTS", "SUPPLIER_PAYMENTS", "CASH_BOOK", "SALES_REPORTS"].flatMap((code) => grant(code, full, all)),
  ...["SUPPLIERS", "CUSTOMERS", "CUSTOMER_DEBTS"].flatMap((code) => grant(code, ["View", "Create", "Edit"], all)),
  ...grant("PAYROLL", ["View", "Create", "Edit", "Export"], all),
];
const groups = ["Kế hoạch", "Nuôi trồng", "Hàng hóa", "Giao dịch", "Đối tác", "Nhân viên", "Báo cáo"].map((label) => ({ label }));
const labels = (profile: Parameters<typeof orderGroups>[1]) => orderGroups(groups, profile).map((group) => group.label);

describe("role profile from permission codes", () => {
  it("never reads the role name: owner by subject, staff by the codes held", () => {
    expect(roleProfile({ subjectType: "CooperativeOwner" }, [])).toBe("owner");
    expect(roleProfile({ subjectType: "Staff" }, zoneManager)).toBe("field");
    expect(roleProfile({ subjectType: "Staff" }, accountant)).toBe("finance");
    expect(roleProfile({ subjectType: "Staff" }, [])).toBe("general");
    expect(roleProfile({ subjectType: "Trader" }, zoneManager)).toBe("general");
  });
  it("orders menu groups per role and keeps the Owner order", () => {
    expect(labels("owner")).toEqual(groups.map((group) => group.label));
    expect(labels("field")).toEqual(["Nuôi trồng", "Kế hoạch", "Nhân viên", "Hàng hóa", "Giao dịch", "Đối tác", "Báo cáo"]);
    expect(labels("finance")).toEqual(["Giao dịch", "Đối tác", "Báo cáo", "Kế hoạch", "Nuôi trồng", "Hàng hóa", "Nhân viên"]);
    expect(cashBookFirst("finance")).toBe(true);
    expect(cashBookFirst("field")).toBe(false);
  });
});

describe("home blocks by permission", () => {
  it("gives the zone manager every part of the field home, and no money block", () => {
    expect(fieldAccess({ subjectType: "Staff" }, zoneManager)).toEqual({
      plans: true, createPlan: true, attendance: true, reviewRequests: true, lots: true, water: true, createWater: true, createLog: true, nursery: true, assignedPlans: true,
    });
    expect(moneyBlocks({ subjectType: "Staff" }, zoneManager)).toEqual([]);
  });
  it("hides a part of the field home whose screen the account cannot open", () => {
    const without = (...codes: string[]) => fieldAccess({ subjectType: "Staff" }, zoneManager.filter((item) => !codes.includes(item.functionCode)))!;
    expect(without("WATER_MEASUREMENTS")).toMatchObject({ water: false, createWater: false });
    expect(without("HARVEST_PLANS").assignedPlans).toBe(false);
    expect(without("WORK_ASSIGNMENTS")).toMatchObject({ plans: false, createPlan: false });
    expect(without("ATTENDANCE")).toMatchObject({ attendance: false, reviewRequests: false });
    expect(without("CULTIVATION_LOGS").createLog).toBe(false);
  });
  it("shows the accountant the five money blocks and no field block", () => {
    expect(moneyBlocks({ subjectType: "Staff" }, accountant)).toEqual(["supplier-debts", "customer-debts", "customer-awaiting", "cash-today", "payroll-due"]);
    expect(fieldAccess({ subjectType: "Staff" }, accountant)).toBeUndefined();
  });
  it("hides a money block whose data the account may not read", () => {
    const without = (...codes: string[]) => moneyBlocks({ subjectType: "Staff" }, accountant.filter((item) => !codes.includes(item.functionCode)));
    expect(without("SUPPLIERS")).not.toContain("supplier-debts");
    expect(without("CUSTOMERS")).not.toContain("customer-debts");
    expect(without("CUSTOMER_DEBTS")).not.toContain("customer-debts");
    expect(without("CASH_BOOK")).toEqual(["supplier-debts", "customer-debts", "customer-awaiting", "payroll-due"]);
    expect(without("PAYROLL")).not.toContain("payroll-due");
    expect(without("CUSTOMER_PAYMENTS")).not.toContain("customer-awaiting");
  });
  it("gives the owner neither role block (the owner has the approvals block of the overview)", () => {
    expect(fieldAccess({ subjectType: "CooperativeOwner" }, [])).toBeUndefined();
    expect(moneyBlocks({ subjectType: "CooperativeOwner" }, [])).toEqual([]);
  });
});
