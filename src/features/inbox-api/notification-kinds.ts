import type { InterfaceIconName } from "@/components/ui/interface-icon";
import { formatVietnameseDateTime } from "@/shared/format/date-time";

export type NotificationCategory = "sales" | "purchasing" | "farming" | "water" | "hr" | "system";

/** The label, icon and colour tone each category is drawn with; the tone is the name of a class in `inbox.module.css`. */
export const categoryInfo: Readonly<Record<NotificationCategory, { label: string; icon: InterfaceIconName }>> = {
  sales: { label: "Bán hàng", icon: "receipt" }, purchasing: { label: "Mua hàng", icon: "supplier" }, farming: { label: "Nuôi trồng", icon: "raft" },
  water: { label: "Chất lượng nước", icon: "water" }, hr: { label: "Nhân sự", icon: "employee" }, system: { label: "Hệ thống", icon: "bell" },
};

const typesOf: Readonly<Record<Exclude<NotificationCategory, "system">, readonly string[]>> = {
  sales: ["NEW_ORDER", "SALE_COMPLETED", "PENDING_SALE_STOPPED", "CUSTOMER_PAYMENT_TRANSACTION", "CUSTOMER_MONEY_OWED_BACK", "SALES_RETURN_RECORDED", "QUALITY_CLAIM_NEW", "QUALITY_CLAIM_RESPONSE",
    "PURCHASE_REQUEST_NEW", "PURCHASE_REQUEST_CANCELLED", "PURCHASE_REQUEST_RESPONSE", "PURCHASE_REQUEST_RESPONDED", "PURCHASE_REQUEST_PROPOSAL", "PURCHASE_REQUEST_PROPOSAL_ANSWERED",
    "PURCHASE_REQUEST_COUNTERED", "TRACE_QR_SENT", "PROVENANCE_WITHDRAWN", "SALES_INVOICE_MESSAGE", "SALES_INVOICE_CANCELLED_MESSAGE"],
  purchasing: ["PURCHASE_RECEIPT_COMPLETED", "PURCHASE_RECEIPT_CANCELLED_ADVANCE", "SUPPLIER_TRANSACTION", "SUPPLIER_SMS_BUDGET"],
  farming: ["CYCLE_SEEDING_COMPLETED", "HARVEST_LOT_RECORDED", "LANE_DAMAGED", "LANE_OUT_OF_SERVICE", "LANE_PROGRESS_CHANGED", "NURSERY_RECORDED", "HARVEST_LOT_AUTO_CLOSE_WARNING", "CYCLE_CLOSE_REMINDER",
    "CYCLE_CLOSED", "CULTIVATION_LOG_RECORDED", "HARVEST_PLAN_ASSIGNED", "HARVEST_PLAN_LANES_SKIPPED", "HARVEST_PLAN_HANDED_OVER"],
  water: ["WATER_ALERT", "WATER_ALERT_WITHDRAWN", "WATER_MEASUREMENT_OVERDUE"],
  hr: ["WORK_ASSIGNMENT", "WORK_PLAN_STAFF_RESPONDED", "WORK_DAY_PLAN_INVITED", "WORK_DAY_PLAN_UNSUCCESSFUL", "WORK_DAY_PLAN_CHANGED", "WORK_DAY_PLAN_ORDER", "WORK_DAY_PLAN_STAFFING", "PURCHASE_SHIFT_INVITED", "PURCHASE_SHIFT_ASSIGNED", "PURCHASE_SHIFT_RESPONDED", "PURCHASE_SHIFT_CLOSED",
    "PURCHASE_SHIFT_CONFIRMED", "EMPLOYEE_LEAVE_REQUESTED", "EMPLOYEE_LEAVE_REVIEWED", "EMPLOYEE_REQUEST_NEW", "STAFF_ACCOUNT_LOCK_REMINDER", "EMPLOYEE_LOGIN_CODE", "EMPLOYEE_ACCOUNT_CREATED_VIA_ZALO"],
};
const categoryByType = new Map<string, NotificationCategory>(Object.entries(typesOf).flatMap(([category, types]) => types.map((type) => [type, category as NotificationCategory] as const)));

/** The notification types this client sorts into a category; licence and certification reminders and trader account requests belong to `system`. */
export const categorizedTypes: readonly string[] = [...categoryByType.keys()];
export const categoryOf = (type: string): NotificationCategory => categoryByType.get(type) ?? "system";

const vietnamDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" });
/** `YYYY-MM-DD` of an instant in Vietnam time. */
export const dayKey = (value: string | number | Date) => vietnamDay.format(new Date(value));
const shiftDay = (key: string, days: number) => { const [y, m, d] = key.split("-").map(Number); return dayKey(Date.UTC(y, m - 1, d + days, 12)); };

/** "Hôm nay", "Hôm qua", else dd/mm/yyyy, for the heading of one day of notifications. */
export function dayLabel(key: string, now: number | Date = Date.now()) {
  const today = dayKey(now);
  return key === today ? "Hôm nay" : key === shiftDay(today, -1) ? "Hôm qua" : key.split("-").reverse().join("/");
}

/** "Vừa xong", "5 phút trước", "3 giờ trước", "2 ngày trước"; older than a week gives the date. */
export function relativeTime(value: string, now: number | Date = Date.now()) {
  const seconds = Math.floor((new Date(now).getTime() - new Date(value).getTime()) / 1000);
  if (!Number.isFinite(seconds) || seconds < 60) return "Vừa xong";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} phút trước`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} giờ trước`;
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)} ngày trước`;
  return dayKey(value).split("-").reverse().join("/");
}
export const exactTime = formatVietnameseDateTime;

/** Rows in the order given, split into one group per Vietnam day. */
export function groupByDay<T extends { createdAt: string }>(items: readonly T[], now: number | Date = Date.now()) {
  const groups: { key: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const key = dayKey(item.createdAt), last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, label: dayLabel(key, now), items: [item] });
  }
  return groups;
}
