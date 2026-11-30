"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import styles from "@/features/api-workspace/owner-overview.module.css";
import type { RemoteView } from "@/features/api-workspace/overview-card";
import { InterfaceIcon, type InterfaceIconName } from "@/components/ui/interface-icon";
import { formatVndWithSymbol as vnd } from "@/shared/format/vnd";
import { CASH_BOOK_HREF, CUSTOMER_LIST_HREF, PAYROLL_HREF, SUPPLIER_LIST_HREF } from "./money-today-model";
import type { MoneyReads } from "./use-money-reads";
import local from "./finance-home.module.css";

type Shown = Readonly<{ value: string; hint: string; negative?: boolean }>;
type TileProps<T> = Readonly<{ label: string; icon: InterfaceIconName; href: string; remote: RemoteView<T>; show(data: T): Shown }>;

/** Một ô chỉ số, cùng kiểu ô "Kết quả hôm nay" của Chủ: cả ô là link tới màn của số đó; đang tải có khung chờ, lỗi có nút Thử lại (khi đó ô không là link). */
function Tile<T>({ label, icon, href, remote, show }: TileProps<T>) {
  const iconSlot = <span className={local.tileIcon} aria-hidden="true"><InterfaceIcon name={icon} /></span>;
  const box = `${styles.tile} ${local.tileBox}`;
  if (remote.error) return (
    <div className={box}>
      {iconSlot}
      <dl><dt>{label}</dt><dd className={local.tileError} role="alert">Chưa tải được số liệu.</dd></dl>
      <button type="button" className={local.retry} onClick={remote.reload}>Thử lại</button>
    </div>
  );
  if (remote.data === undefined) return (
    <div className={box} role="status" aria-label={`Đang tải ${label.toLocaleLowerCase("vi")}`}>
      {iconSlot}<dl><dt>{label}</dt></dl><span className={local.tileSkeleton} /><span className={local.tileSkeleton} />
    </div>
  );
  const shown = show(remote.data);
  return (
    <Link href={href} className={`${box} ${local.tileLink}`}>
      {iconSlot}
      <dl><dt>{label}</dt><dd className={shown.negative ? local.negative : undefined}>{shown.value}<small>{shown.hint}</small></dd></dl>
    </Link>
  );
}

/** Bốn số chính của Kế toán; ô nào tài khoản không được xem thì không có (nguồn đó cũng không được đọc). */
export function FinanceKpiTiles({ reads }: Readonly<{ reads: MoneyReads }>) {
  const tiles: ReactNode[] = [];
  if (reads.cash) tiles.push(<Tile key="cash" label="Tồn quỹ" icon="payment" href={CASH_BOOK_HREF} remote={reads.cash}
    show={(cash) => ({ value: vnd(cash.closing), negative: cash.closing < 0, hint: `Thu ${vnd(cash.totalIn)} · Chi ${vnd(cash.totalOut)} hôm nay` })} />);
  if (reads.customers) tiles.push(<Tile key="customers" label="Phải thu khách" icon="users" href={CUSTOMER_LIST_HREF} remote={reads.customers}
    show={(debt) => ({ value: vnd(debt.total), hint: debt.count ? `${debt.count} khách còn nợ` : "Không khách nào còn nợ" })} />);
  if (reads.suppliers) tiles.push(<Tile key="suppliers" label="Phải trả NCC" icon="supplier" href={SUPPLIER_LIST_HREF} remote={reads.suppliers}
    show={(debt) => ({ value: vnd(debt.total), hint: debt.count ? `${debt.count} nhà cung cấp` : "Không còn khoản phải trả" })} />);
  if (reads.payroll) tiles.push(<Tile key="payroll" label="Lương chờ chi" icon="employee" href={PAYROLL_HREF} remote={reads.payroll}
    show={(due) => ({ value: vnd(due.total), hint: `${due.sheets.length} bảng lương · ${due.hireCount} thuê ngoài` })} />);
  if (!tiles.length) return null;
  return <div className={`${styles.tiles} ${local.kpis}`} role="group" aria-label="Số liệu chính">{tiles}</div>;
}
