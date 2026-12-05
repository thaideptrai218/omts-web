"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { resourceAllowed } from "@/features/api-workspace/resources";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { canViewPlans } from "@/features/harvest-plans/plan-access";
import { operationAllowed, type OperationArea } from "@/features/operations/permissions";
import { canViewOrders } from "@/features/sales-orders/order-access";

/** Mã bản ghi: là liên kết khi tài khoản được mở màn đích, còn không thì chỉ là chữ. */
export function RecordLink({ href, allowed, children, className }: { href: string; allowed: boolean; children: ReactNode; className?: string }) {
  return allowed ? <Link className={className} href={href}>{children}</Link> : <span className={className}>{children}</span>;
}

/** Quyền mở từng loại bản ghi mà truy xuất lô nhắc tới. Chỉ để ẩn liên kết cụt; backend vẫn tự kiểm tra quyền. */
export function useTraceAccess() {
  const { identity, permissions } = useApiWorkspace();
  const functions = permissions.functionPermissions;
  const holds = (functionCode: string) => identity.subjectType === "CooperativeOwner"
    || identity.subjectType === "Staff" && functions.some((p) => p.functionCode === functionCode && p.action === "View");
  const area = (key: OperationArea, zoneId?: string) => operationAllowed(key, identity, functions, "View", zoneId);
  return {
    zone: resourceAllowed("zones", identity, functions),
    raft: resourceAllowed("rafts", identity, functions),
    supplier: resourceAllowed("suppliers", identity, functions),
    item: resourceAllowed("input-items", identity, functions),
    receipt: holds("PURCHASE_RECEIPTS"),
    customer: holds("CUSTOMERS"),
    plan: canViewPlans(identity, functions),
    order: canViewOrders(identity, functions),
    seedLot: area("seed-lots"),
    claim: area("quality-claims") && area("sales-invoice-list"),
    cycle: (zoneId: string) => area("cultivation-cycles", zoneId),
    seeding: (zoneId: string) => area("seeding", zoneId),
    harvestLot: (zoneId: string) => area("harvest", zoneId),
    invoice: (zoneId?: string) => area("sales-invoice-list", zoneId),
  };
}

type Customer = { customerId?: string | null; customerName: string | null; customerPhone: string | null; walkIn: boolean; zoneCode: string };

/**
 * Khách của một hóa đơn. Có mã định danh khách thì mở đúng hồ sơ (tìm theo tên, mở dòng theo id); không có thì tìm theo số điện thoại hoặc tên.
 * Khách lẻ không có hồ sơ; tên bị ẩn khi người xem không có quyền xem hóa đơn của vùng hóa đơn.
 */
export function CustomerCell({ invoice, allowed, hiddenClass }: { invoice: Customer; allowed: boolean; hiddenClass: string }) {
  if (invoice.walkIn) return <>Khách lẻ</>;
  if (!invoice.customerName) return <span className={hiddenClass}>Ẩn (không có quyền xem hóa đơn vùng {invoice.zoneCode})</span>;
  const href = farmingReferenceHref("customer", { recordId: invoice.customerId, search: invoice.customerId ? invoice.customerName : invoice.customerPhone || invoice.customerName });
  return <RecordLink href={href} allowed={allowed}>{invoice.customerName}</RecordLink>;
}
