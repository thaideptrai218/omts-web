import type { FunctionPermission } from "@/features/access/domain/function-permission";
import { attendanceSheetAllowed } from "@/features/attendance-sheet/permissions";
import { customerDebtAllowed } from "@/features/customer-debts-api/access";
import { operationAllowed } from "@/features/operations/permissions";
import { scheduleAllowed } from "@/features/work-schedule/schedule-model";
import { roleProfile } from "./role-profile";

export type MoneyBlock = "supplier-debts" | "customer-debts" | "customer-awaiting" | "cash-today" | "payroll-due";
type Who = Readonly<{ subjectType: string }>;

const held = (permissions: readonly FunctionPermission[], code: string) => permissions.some((item) => item.functionCode === code && item.action === "View");

/** What the Zone Manager's home may show and offer; each part follows the permission of the screen it leads to. */
export type FieldAccess = Readonly<{
  plans: boolean; createPlan: boolean; attendance: boolean; reviewRequests: boolean; lots: boolean; water: boolean; createWater: boolean; createLog: boolean; nursery: boolean; assignedPlans: boolean;
}>;

/** The parts of "Việc trong vùng hôm nay" the account may use. Nothing for an account that is not field staff (the Owner and the Accountant have their own homes). */
export function fieldAccess(identity: Who, permissions: readonly FunctionPermission[]): FieldAccess | undefined {
  if (roleProfile(identity, permissions) !== "field") return undefined;
  return {
    plans: scheduleAllowed(identity, permissions, "View"), createPlan: scheduleAllowed(identity, permissions, "Create"),
    attendance: attendanceSheetAllowed(identity, permissions, "View"), reviewRequests: attendanceSheetAllowed(identity, permissions, "Edit"),
    lots: operationAllowed("harvest", identity, permissions), water: operationAllowed("water", identity, permissions),
    createWater: operationAllowed("water", identity, permissions, "Create"), createLog: operationAllowed("cultivation-cycles", identity, permissions, "LogsCreate"),
    nursery: operationAllowed("cultivation-cycles", identity, permissions), assignedPlans: held(permissions, "HARVEST_PLANS") && held(permissions, "HARVESTS"),
  };
}

/**
 * Các khối "Việc tiền hôm nay" của Kế toán, mỗi khối chỉ hiện khi tài khoản được xem đủ dữ liệu của nó:
 * công nợ nhà cung cấp cần xem công nợ và danh sách nhà cung cấp, công nợ khách cần xem công nợ và danh sách khách,
 * sổ quỹ cần quyền xem sổ quỹ, bảng lương cần quyền xem bảng lương.
 */
export function moneyBlocks(identity: Who, permissions: readonly FunctionPermission[]): MoneyBlock[] {
  if (roleProfile(identity, permissions) !== "finance") return [];
  const blocks: [MoneyBlock, boolean][] = [
    ["supplier-debts", operationAllowed("supplier-payments", identity, permissions, "View") && held(permissions, "SUPPLIERS")],
    ["customer-debts", customerDebtAllowed(identity, permissions) && held(permissions, "CUSTOMERS")],
    ["customer-awaiting", operationAllowed("customer-payments", identity, permissions, "View")],
    ["cash-today", held(permissions, "CASH_BOOK")],
    ["payroll-due", operationAllowed("payroll", identity, permissions, "View")],
  ];
  return blocks.filter(([, show]) => show).map(([key]) => key);
}
