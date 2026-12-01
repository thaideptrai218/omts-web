"use client";
import Link from "next/link";
import { OverviewCard, type RemoteView } from "@/features/api-workspace/overview-card";
import owner from "@/features/api-workspace/owner-overview.module.css";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { formatVndWithSymbol as vnd } from "@/shared/format/vnd";
import type { DebtSummary } from "./money-today-model";
import local from "./finance-home.module.css";

type Props = Readonly<{ title: string; party: string; unit: string; empty: string; remote: RemoteView<DebtSummary>; listHref: string }>;

/** Bảng xếp hạng gọn: đối tác nợ nhiều nhất (tên, mã mở đúng đối tác theo `?code=`, số tiền canh phải) và link "Xem tất cả" tới danh sách. */
export function FinanceTopDebts({ title, party, unit, empty, remote, listHref }: Props) {
  return (
    <OverviewCard title={title} remote={remote}>
      {(debt) => debt.top.length === 0 ? <p className={owner.empty}>{empty}</p> : <>
        <table className={local.rankTable}>
          <caption className="sr-only">{title}</caption>
          <thead><tr><th scope="col" className={local.rank}>#</th><th scope="col">{party}</th><th scope="col" className={local.num}>Còn nợ</th></tr></thead>
          <tbody>{debt.top.map((row, index) => (
            <tr key={row.code}>
              <td className={local.rank}>{index + 1}</td>
              <td><Link href={row.href} className={local.rowLink}><strong title={row.name}>{row.name}</strong><small>{row.code}</small></Link></td>
              <td className={local.num}>{vnd(row.amount)}</td>
            </tr>
          ))}</tbody>
        </table>
        <div className={local.footer}>
          <span>{debt.count} {unit} · {vnd(debt.total)}</span>
          <Link href={listHref} className={local.footerLink}>Xem tất cả<InterfaceIcon name="arrow" /></Link>
        </div>
      </>}
    </OverviewCard>
  );
}
