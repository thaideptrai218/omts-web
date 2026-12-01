import { requestsHref } from "@/features/purchase-requests/request-links";
import { claimsHref } from "@/features/quality-claims/claim-links";
import { lineCanHarvest } from "@/features/harvest-plans/plan-logic";
import type { z } from "zod";
import type { planView } from "@/features/harvest-plans/contracts";
import type { NurseryRow } from "@/features/nursery-api/contracts";
import { isOutside, type WaterRow } from "@/features/operations/water-history-model";

type Plan = z.infer<typeof planView>;
const NURSING = 4001;

/** Kế hoạch thu hoạch quản lý vùng cần xử lý: còn dòng bè để thu. */
export function plansToHandle(plans: readonly Plan[]) {
  return plans.filter((plan) => plan.lines.some(lineCanHarvest)).sort((a, b) => a.plannedAt.localeCompare(b.plannedAt));
}

/** Việc kế tiếp của quản lý vùng trên một kế hoạch: "Cần thu" khi có bè ghi nhận được, ngược lại "Đã chốt". Theo `allowedActions` của API. */
export function planHomeStep(plan: Pick<Plan, "allowedActions">): string {
  return plan.allowedActions.includes("Harvest") ? "Cần thu" : "Đã chốt";
}

/** Đợt ươm đang chạy, lâu ngày nhất lên đầu (gần xong nhất theo ngày ươm). */
export function nursingBatches(rows: readonly NurseryRow[]) {
  return rows.filter((row) => row.statusId === NURSING).sort((a, b) => b.daysNursing - a.daysNursing);
}

/** Số đo nước vượt ngưỡng trong các dòng đã đọc. */
export const outsideWaterCount = (rows: readonly WaterRow[]) => rows.filter(isOutside).length;

/** Tổng nợ nhà cung cấp: số nhà cung cấp còn nợ và tổng còn phải trả. */
export function debtSummary(debts: readonly { outstanding: number }[]) {
  const owing = debts.filter((row) => row.outstanding > 0);
  return { suppliers: owing.length, outstanding: owing.reduce((sum, row) => sum + row.outstanding, 0) };
}

/** Việc chờ Chủ duyệt, theo loại việc của backend (PendingTaskKinds) và màn xử lý; loại không biết bị bỏ qua. */
const APPROVALS: Readonly<Record<string, { title: string; href: string }>> = {
  PurchaseRequest: { title: "Yêu cầu mua chờ phản hồi", href: requestsHref() },
  QualityClaim: { title: "Khiếu nại chất lượng chờ xử lý", href: claimsHref() },
  EmployeeRequest: { title: "Nghỉ phép và sửa chấm công chờ duyệt", href: "/operations/workforce" },
  Payroll: { title: "Bảng lương chờ xử lý", href: "/operations/payroll" },
};
export const approvalKinds = Object.keys(APPROVALS);

export function approvalItems(groups: readonly { kind: string; count: number }[]) {
  return groups.flatMap((group) => APPROVALS[group.kind] && group.count > 0 ? [{ kind: group.kind, count: group.count, ...APPROVALS[group.kind] }] : []);
}
