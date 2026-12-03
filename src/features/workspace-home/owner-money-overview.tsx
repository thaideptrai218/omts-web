"use client";
import Link from "next/link";
import styles from "@/features/api-workspace/owner-overview.module.css";
import { formatVndWithSymbol as vnd } from "@/shared/format/vnd";
import { FinanceKpiTiles } from "./finance-kpi-tiles";
import type { MoneyBlock } from "./home-blocks";
import { CASH_BOOK_HREF, CUSTOMER_LIST_HREF } from "./money-today-model";
import { useMoneyReads } from "./use-money-reads";

const OWNER_MONEY: readonly MoneyBlock[] = ["cash-today", "customer-debts", "supplier-debts", "payroll-due", "customer-awaiting"];

/**
 * Tiền của hợp tác xã trên Tổng quan của Chủ HTX: cùng bốn số và cùng nguồn với Tổng quan tài chính của Kế toán, kèm khoản khách đã chuyển
 * mà chưa xác nhận (chưa vào quỹ). Sổ quỹ và công nợ không chia vùng, nên mục này không đổi theo vùng đang chọn.
 */
export function OwnerMoneyOverview() {
  const reads = useMoneyReads(OWNER_MONEY);
  const awaiting = reads.awaiting?.data;
  return (
    <section className={styles.money} aria-labelledby="owner-money">
      <header className={styles.moneyHead}>
        <h2 id="owner-money">Quỹ và công nợ toàn hợp tác xã</h2>
        <Link href={CASH_BOOK_HREF}>Mở sổ quỹ</Link>
      </header>
      <FinanceKpiTiles reads={reads} />
      {!!awaiting?.count && (
        <p className={styles.note}>
          Khách đã chuyển <strong>{vnd(awaiting.amount)}</strong> ({awaiting.count} khoản) đang chờ xác nhận, chưa tính vào tồn quỹ. <Link href={CUSTOMER_LIST_HREF}>Xem khách hàng</Link>
        </p>
      )}
    </section>
  );
}
