import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { invoiceHref } from "@/features/customers/customer-links";
import { planHref } from "@/features/harvest-plans/plan-labels";
import { lotsHref } from "@/features/harvest-lots/lot-labels";
import { receiptHref } from "@/features/input-items/stock-kind";
import { orderHref } from "@/features/sales-orders/order-labels";
import { requestsHref } from "@/features/purchase-requests/request-links";
import { claimsHref } from "@/features/quality-claims/claim-links";
import { salesReturnHref } from "@/features/sales-returns/return-labels";
import type { z } from "zod";
import type { notificationSchema } from "./contracts";
import { recordKindOf, usableRecordCode, type RecordKind, type RecordReference } from "./record-kinds";

type Row = z.infer<typeof notificationSchema>;
const encode = encodeURIComponent;

/**
 * Per kind of record: what it is called, the button that opens it, and where its screen is. Screens read the record code from `?code=`;
 * the few that search by `?search=` (zones, rafts, cycles) or have no deep link yet are noted on the line.
 */
const kinds: Readonly<Record<RecordKind, { noun: string; open: string; href?: (code: string) => string }>> = {
  salesInvoice: { noun: "Hóa đơn", open: "Mở hóa đơn", href: invoiceHref },
  salesOrder: { noun: "Đơn hàng", open: "Mở đơn hàng", href: orderHref },
  salesReturn: { noun: "Phiếu trả hàng bán", open: "Mở phiếu trả hàng", href: salesReturnHref },
  customerPayment: { noun: "Phiếu thu", open: "Mở phiếu thu", href: (code) => `/operations/cash-book?code=${encode(code)}` },
  supplierPayment: { noun: "Phiếu thanh toán", open: "Mở phiếu thanh toán", href: (code) => `/operations/cash-book?code=${encode(code)}` },
  purchaseReceipt: { noun: "Phiếu nhập", open: "Mở phiếu nhập", href: (code) => receiptHref(code) },
  harvestPlan: { noun: "Kế hoạch thu hoạch", open: "Mở kế hoạch thu hoạch", href: planHref },
  harvestLot: { noun: "Lô thu hoạch", open: "Mở lô thu hoạch", href: lotsHref },
  raft: { noun: "Bè", open: "Mở bè nuôi", href: (code) => farmingReferenceHref("raft", { search: code }) },
  zone: { noun: "Vùng", open: "Mở vùng nuôi", href: (code) => farmingReferenceHref("zone", { search: code }) },
  nurseryBatch: { noun: "Đợt ươm", open: "Mở đợt ươm giống", href: (code) => farmingReferenceHref("nursery", { code }) },
  cultivationCycle: { noun: "Chu kỳ nuôi", open: "Mở chu kỳ nuôi", href: (code) => farmingReferenceHref("cycle", { search: code }) },
  cultivationLog: { noun: "Nhật ký nuôi", open: "Mở nhật ký chăm sóc", href: (code) => farmingReferenceHref("cycle", { search: code, tab: "logs" }) },
  qualityClaim: { noun: "Khiếu nại", open: "Mở khiếu nại chất lượng", href: (code) => claimsHref(code || undefined) },
  purchaseRequest: { noun: "Yêu cầu mua", open: "Mở yêu cầu mua", href: (code) => requestsHref(code || undefined) },
  workDayPlan: { noun: "Kế hoạch ngày làm", open: "Mở kế hoạch ngày làm", href: (code) => `/work/schedule?code=${encode(code)}` },
  employeeRequest: { noun: "Yêu cầu nhân viên", open: "Mở yêu cầu của nhân viên", href: () => "/operations/workforce" },
  waterMeasurement: { noun: "Phép đo nước", open: "Xem phép đo nước", href: () => "/operations/water" },
  zoneLicense: { noun: "Giấy phép", open: "Xem giấy phép vùng", href: () => farmingReferenceHref("zone", { tab: "licenses" }) },
  certification: { noun: "Chứng nhận", open: "Xem chứng nhận HTX", href: () => "/cooperative/certifications" },
  account: { noun: "Tài khoản", open: "Mở tài khoản" },
  traderRequest: { noun: "Yêu cầu thương lái", open: "Xem yêu cầu thương lái", href: () => "/trader-requests" },
  employee: { noun: "Nhân viên", open: "Mở hồ sơ nhân viên", href: (code) => farmingReferenceHref("employee", { code }) },
};

/** Where a code of this kind opens, or undefined when the screen needs more than the code (an account is opened by its id). */
export const recordHref = (kind: RecordKind, code: string | undefined) => kinds[kind].href?.(code ?? "");
export const recordNoun = (kind: RecordKind) => kinds[kind].noun;

/** Kinds the backend `open` call is made for, so the reader's access is checked again and a quick-view dialog or deep link by id can open. */
const dialogKinds: ReadonlySet<RecordKind> = new Set(["purchaseReceipt", "supplierPayment", "harvestLot", "certification", "waterMeasurement", "zone", "zoneLicense", "account", "purchaseRequest"]);
/** Notices whose button says more than the kind does. */
const labelByType: Readonly<Record<string, string>> = { WATER_MEASUREMENT_OVERDUE: "Ghi nhận đo nước", WATER_ALERT: "Xem phép đo nước", WATER_ALERT_WITHDRAWN: "Xem phép đo nước", STAFF_ACCOUNT_LOCK_REMINDER: "Mở tài khoản", PURCHASE_REQUEST_NEW: "Trả lời yêu cầu mua", PURCHASE_REQUEST_COUNTERED: "Trả lời yêu cầu mua" };

/** Kinds whose screen opens without a code: they have no list to search or only one screen for every record. */
const withoutCode: ReadonlySet<RecordKind> = new Set(["employeeRequest", "waterMeasurement", "zoneLicense", "certification", "traderRequest", "purchaseRequest"]);

export type NotificationAction = { mode: "open"; label: string } | { mode: "link"; label: string; href: string };
export type NotificationRecordLink = { kind: RecordKind; code: string; href: string; noun: string };

/**
 * What the primary button of a notification does. Dialog kinds ask the backend to open the record (access is checked again, and the id comes
 * back); the others go straight to the list screen with the record code. A record without a usable screen has no button.
 */
export function notificationAction(row: Pick<Row, "type" | "relatedRecordType" | "relatedRecordCode" | "canOpenRecord" | "references">): NotificationAction | undefined {
  const kind = recordKindOf(row.type, row.relatedRecordType);
  if (!kind) return undefined;
  const code = usableRecordCode(row.relatedRecordCode), spoken = row.references?.find((reference) => reference.kind === kind && reference.code === code)?.action;
  const label = spoken ?? labelByType[row.type] ?? kinds[kind].open;
  if (row.canOpenRecord && dialogKinds.has(kind)) return { mode: "open", label };
  const href = code || withoutCode.has(kind) ? recordHref(kind, code) : undefined;
  return href ? { mode: "link", label, href } : undefined;
}

/** Every record code the notification names, once each: the record it opens first, then the codes in its text. Only codes with a screen are returned. */
export function notificationRecordLinks(row: Pick<Row, "type" | "relatedRecordType" | "relatedRecordCode" | "references">): NotificationRecordLink[] {
  const found = new Map<string, NotificationRecordLink>(), kind = recordKindOf(row.type, row.relatedRecordType), code = usableRecordCode(row.relatedRecordCode);
  const add = (candidate: RecordReference | undefined) => {
    if (!candidate || found.has(candidate.code)) return;
    const href = recordHref(candidate.kind, candidate.code);
    if (href) found.set(candidate.code, { kind: candidate.kind, code: candidate.code, href, noun: kinds[candidate.kind].noun });
  };
  if (kind && code && kind !== "account" && kind !== "traderRequest") add({ kind, code });
  for (const reference of row.references ?? []) add(reference);
  return [...found.values()];
}
