"use client";
import Link from "next/link";
import { StatusPill } from "@/components/ui/management-page";
import { StampPerson, StampTime } from "@/features/api-workspace/document-stamp";
import { customerHref } from "@/features/customers/customer-links";
import { fmt, vnLocal } from "@/features/purchase-documents/document-parts";
import styles from "@/features/purchase-documents/purchases.module.css";
import { useOrderAccess } from "@/features/sales-orders/order-access";
import { orderHref } from "@/features/sales-orders/order-labels";
import type { CageSheet } from "./cage-contracts";

const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${fmt(Math.abs(value))}`;
/** The kg difference with its share of the order in percent, e.g. "+99.834 · +60.505%". */
export const differenceText = (difference: number, orderKg: number) => orderKg > 0 ? `${signed(difference)} · ${signed(Math.round((difference / orderKg) * 100))}%` : signed(difference);

/**
 * The head of a weighing sheet: its code, the order and the customer it is for (links that open them in their lists), the kg the order asks for against the kg weighed so far, and when and by whom it was completed
 * (plain text: the account that weighs is the person, the time is the system's). A sheet with no order says it is free stock. The kg the order asks for and the person of the last completion come from the sheet itself.
 */
export function SheetHeader({ sheet, liveKg }: { sheet: CageSheet; liveKg: number }) {
  const { view: viewOrders } = useOrderAccess(), { orderKg, weighedByName } = sheet;
  const difference = orderKg == null ? undefined : Math.round((liveKg - orderKg) * 1000) / 1000;
  return <section aria-label={`Phiếu cân ${sheet.sheetCode}`} className="grid gap-2">
    <header className={styles.head}><div>
      <h3>{sheet.sheetCode}</h3>
      {sheet.invoiced ? <StatusPill tone="info">Đã có hóa đơn</StatusPill> : sheet.completed ? sheet.needsCompleting ? <StatusPill tone="warning">Cần hoàn tất lại</StatusPill> : <StatusPill tone="success">Đã hoàn tất</StatusPill> : <StatusPill tone="neutral">Đang cân</StatusPill>}
      {sheet.closure ? <StatusPill tone="success">Đã chốt</StatusPill> : sheet.stage === "Agreed" && <StatusPill tone="success">Thương lái đã đồng ý</StatusPill>}
    </div></header>
    <div className={styles.headFacts}>
      <div><span>Đơn đặt hàng:</span>{sheet.orderCode ? viewOrders ? <Link className={styles.link} href={orderHref(sheet.orderCode)}>{sheet.orderCode}</Link> : <strong>{sheet.orderCode}</strong> : <strong>Chưa gắn đơn</strong>}</div>
      <div><span>Khách hàng:</span>{sheet.customerName || sheet.customerCode ? <span>{sheet.customerCode && <Link className={styles.link} href={customerHref(sheet.customerCode)}>{sheet.customerCode}</Link>}{sheet.customerCode && sheet.customerName ? " · " : ""}{sheet.customerName && <strong>{sheet.customerName}</strong>}</span> : <strong>—</strong>}</div>
      <div><span>Kg:</span><strong>{orderKg == null ? sheet.orderCode ? `Đã cân ${fmt(liveKg)}` : `${fmt(liveKg)}` : `Đơn ${fmt(orderKg)} · đã cân ${fmt(liveKg)}`}{difference ? <span className="ml-1 font-normal text-text-muted">({differenceText(difference, orderKg ?? 0)})</span> : null}</strong></div>
      {sheet.weighedAt && <div><span>Người cân:</span>{weighedByName ? <StampPerson mayChoose={false} label="Người cân" name={weighedByName} people={[]} value="" onChange={() => undefined} /> : <strong>—</strong>}</div>}
      {sheet.weighedAt && <div><span>Thời gian cân:</span><StampTime mayChoose={false} label="Thời gian cân" value={vnLocal(sheet.weighedAt)} onChange={() => undefined} /></div>}
    </div>
  </section>;
}
