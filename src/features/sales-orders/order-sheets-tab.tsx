"use client";
import Link from "next/link";
import { invoiceHref } from "@/features/customers/customer-links";
import { lotWeighHref, lotsHref } from "@/features/harvest-lots/lot-labels";
import { orderSheetStageText, type OrderSheet } from "@/features/harvest-lots/order-sheet-contracts";
import { fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import styles from "@/features/purchase-documents/purchases.module.css";

/**
 * The "Phiếu cân" subtab of an order: the weighing sheets made for it, one row each: the sheet (opens the "Cân" tab of its lot), the lot, when it was weighed, the cages, the kg, where it stands
 * (waiting for the trader, ready, invoiced) and the invoice that stands on it. Read only: the sheets are made and weighed on the harvest lot.
 */
export function OrderSheetsTab({ sheets }: { sheets: readonly OrderSheet[] }) {
  return <div className={styles.innerScroll}>
    <table className={styles.inner} aria-label="Phiếu cân của đơn đặt hàng"><thead><tr><th>Mã phiếu</th><th>Lô</th><th>Thời gian cân</th><th className={styles.num}>Số lồng</th><th className={styles.num}>Kg</th><th>Trạng thái</th><th>Mã hóa đơn</th></tr></thead>
      <tbody>{sheets.map((sheet) => <tr key={sheet.sheetId}>
        <td><Link className={styles.link} href={lotWeighHref(sheet.lotCode)}>{sheet.sheetCode}</Link></td>
        <td><Link className={styles.link} href={lotsHref(sheet.lotCode)}>{sheet.lotCode}</Link></td>
        <td>{sheet.weighedAt ? viDateTime(sheet.weighedAt) : "—"}</td>
        <td className={styles.num}>{fmt(sheet.cageCount)}</td>
        <td className={styles.num}>{sheet.weighedKg == null ? "—" : fmt(sheet.weighedKg)}</td>
        <td>{orderSheetStageText(sheet)}</td>
        <td>{sheet.invoiceCode ? <Link className={styles.link} href={invoiceHref(sheet.invoiceCode)}>{sheet.invoiceCode}</Link> : "—"}</td>
      </tr>)}
      {!sheets.length && <tr><td colSpan={7} className={styles.empty}>Chưa có phiếu cân nào cho đơn này.</td></tr>}</tbody></table></div>;
}
