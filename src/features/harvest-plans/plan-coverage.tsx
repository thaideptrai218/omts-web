"use client";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import styles from "./plans.module.css";
import { coverageQuantity, coverageQuantityWithEquivalent, type CoverageRow } from "./plan-logic";

/** "Đủ", "Thiếu 40 Lồng" or "Dư 10 Lồng" in the Thiếu column; "—" when the cages cannot be turned into the unit of the orders. */
function gapText(row: CoverageRow) {
  if (row.state === "unknown" || row.gap == null) return "—";
  return row.state === "enough" ? "Đủ" : `${row.state === "short" ? "Thiếu" : "Dư"} ${coverageQuantity(Math.abs(row.gap), row.unit)}`;
}

/**
 * What the linked orders still need of each product against the cages the rafts of the plan expect of it, one row each and live as the rafts change: Cần, Dự kiến and Thiếu (or Dư) in the unit of the
 * orders (kg when the orders mix units).
 */
export function PlanCoverage({ rows, loading, error, onRetry }: { rows: readonly CoverageRow[]; loading: boolean; error?: string; onRetry(): void }) {
  if (loading) return <p className={purchaseStyles.sub}>Đang tải hàng của đơn…</p>;
  if (error) return <p className={purchaseStyles.sub} role="alert">Không tải được hàng của đơn. <button type="button" className={styles.retry} onClick={onRetry}>Tải lại</button></p>;
  if (!rows.length) return <p className={purchaseStyles.sub}>Các đơn liên kết không còn hàng phải giao.</p>;
  return <div className={purchaseStyles.innerScroll}><table className={purchaseStyles.inner} aria-label="Sản lượng so với đơn đặt hàng">
    <thead><tr><th>Sản phẩm</th><th className={purchaseStyles.num}>Cần</th><th className={purchaseStyles.num}>Dự kiến</th><th className={purchaseStyles.num}>Thiếu</th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.productId}>
      <td>{row.productName}</td>
      <td className={purchaseStyles.num}>{coverageQuantityWithEquivalent(row, row.need)}</td>
      <td className={purchaseStyles.num}>{row.planned == null ? "—" : coverageQuantityWithEquivalent(row, row.planned)}</td>
      <td className={purchaseStyles.num}><span className={styles.coverageState} data-state={row.state}>{gapText(row)}</span></td>
    </tr>)}</tbody>
  </table>{rows.some((row) => row.state === "unknown") && <p className={purchaseStyles.sub}>Chưa biết một lồng nặng bao nhiêu kg nên chưa quy đổi lồng ra đơn vị của đơn.</p>}</div>;
}
