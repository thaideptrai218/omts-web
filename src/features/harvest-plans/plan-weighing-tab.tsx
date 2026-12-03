"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { customerHref, invoiceHref } from "@/features/customers/customer-links";
import { orderSheetStageText, type OrderSheet } from "@/features/harvest-lots/order-sheet-contracts";
import { operationAllowed } from "@/features/operations/permissions";
import { fmt } from "@/features/purchase-documents/document-parts";
import docStyles from "@/features/purchase-documents/purchases.module.css";
import { orderHref, processOrderHref } from "@/features/sales-orders/order-labels";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import type { OrderOverview, PlanView } from "./contracts";
import styles from "./plans.module.css";

/** "3 phiếu" and, under it, where they stand: one line per stage ("2 Thương lái đã đồng ý", "Đã lập hóa đơn"); nothing is invented for an order with no sheet yet. */
function sheetsSummary(sheets: readonly OrderSheet[]) {
  if (!sheets.length) return { count: "Chưa có phiếu cân", stages: [] as string[] };
  const byStage = new Map<string, number>();
  for (const sheet of sheets) { const text = orderSheetStageText(sheet); byStage.set(text, (byStage.get(text) ?? 0) + 1); }
  return { count: `${fmt(sheets.length)} phiếu`, stages: [...byStage].map(([text, n]) => (n > 1 ? `${fmt(n)} ${text.charAt(0).toLowerCase()}${text.slice(1)}` : text)) };
}

/**
 * The "Cân và giao hàng" subtab of a plan: one row per order the plan serves (and per order outside it that has a sheet on a lot of the plan) with the kg it asked, the kg its sheets weighed, where
 * the sheets stand and the invoices made. A row is chosen to make its invoice: "Lập hóa đơn" in the footer opens the invoice editor for that order, which takes the sheets that are ready.
 */
export function PlanWeighingTab({ plan }: { plan: PlanView }) {
  const router = useRouter(), { identity, permissions } = useApiWorkspace();
  const rows = plan.orderOverview, mayInvoice = operationAllowed("sales-invoices", identity, permissions.functionPermissions, "Create");
  const [chosen, setChosen] = useState<string>();
  const selected = rows.find((row) => row.orderId === chosen);
  const ready = (row: OrderOverview | undefined) => !!row && row.canInvoice;
  return <div className={listStyles.tabBody}>
    {!rows.length ? <p className={styles.crewEmpty}>Kế hoạch chưa có đơn đặt hàng nào.</p>
      : <div className={docStyles.innerScroll}><table className={docStyles.inner} aria-label="Cân và giao hàng của kế hoạch">
        <thead><tr>{mayInvoice && <th className={styles.pickCol} />}<th>Khách</th><th>Đơn</th><th className={docStyles.num}>Đặt (kg)</th><th className={docStyles.num}>Đã cân (kg)</th><th>Phiếu cân</th><th>Hóa đơn</th></tr></thead>
        <tbody>{rows.map((row) => {
          const picked = row.orderId === chosen, summary = sheetsSummary(row.sheets);
          return <tr key={row.orderId} className={`${styles.pickRow} ${picked ? styles.pickedRow : ""}`.trim()} aria-selected={mayInvoice ? picked : undefined} onClick={mayInvoice ? () => setChosen(row.orderId) : undefined}>
            {mayInvoice && <td><input type="radio" className="omts-check" name="plan-order" aria-label={`Chọn đơn ${row.orderCode}`} checked={picked} onChange={() => setChosen(row.orderId)} onClick={(event) => event.stopPropagation()} /></td>}
            <td>{row.customer ? <><strong>{row.customer.name}</strong><span className={docStyles.sub}><Link className={docStyles.link} href={customerHref(row.customer.code)} onClick={(event) => event.stopPropagation()}>{row.customer.code}</Link></span></> : <strong>Khách lẻ</strong>}</td>
            <td><Link className={docStyles.link} href={orderHref(row.orderCode)} onClick={(event) => event.stopPropagation()}>{row.orderCode}</Link>{!row.inPlan && <span className={docStyles.sub}>Ngoài kế hoạch</span>}</td>
            <td className={docStyles.num}>{fmt(row.orderedKg)}</td>
            <td className={docStyles.num}>{fmt(row.weighedKg)}</td>
            <td>{summary.count}{summary.stages.map((text) => <span key={text} className={docStyles.sub}>{text}</span>)}</td>
            <td>{row.invoiceCodes.length ? <span className={docStyles.codeList}>{row.invoiceCodes.map((code) => <Link key={code} className={docStyles.link} href={invoiceHref(code)} onClick={(event) => event.stopPropagation()}>{code}</Link>)}</span> : "—"}</td>
          </tr>;
        })}</tbody></table></div>}
    {mayInvoice && rows.length > 0 && <footer className={listStyles.tabFooter}>
      <div />
      <div><Button className="w-auto" disabled={!ready(selected) || !processOrderHref(selected?.orderId ?? "")} title={!selected ? "Chọn một đơn" : ready(selected) ? undefined : "Đơn này chưa có phiếu cân sẵn sàng để lập hóa đơn"}
        onClick={() => { const href = selected && processOrderHref(selected.orderId); if (href) router.push(href); }}><InterfaceIcon name="receipt" className="size-4" />Lập hóa đơn</Button></div>
    </footer>}
  </div>;
}
