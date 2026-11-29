"use client";
import { Fragment } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { DetailRow } from "@/components/ui/management-screen/detail-pane";
import { SortableHeader, managementStyles, type SortState } from "@/components/ui/management-screen/management-table";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import type { AccountSort } from "@/features/account-access/user-account-list-model";
import type { UserAccount } from "@/features/account-access/user-account-model";
import type { LinkedEmployee } from "@/features/account-access/user-info-section";
import { accountColumns } from "./user-accounts-columns";
import { UserAccountDetail } from "./user-account-detail";
import styles from "./user-accounts.module.css";

/**
 * The account list: a click on a row (or its chevron) opens that account right under it, one at a time, with the Thông tin / Phân quyền /
 * Thiết bị đăng nhập tabs. There are no action buttons on a closed row.
 */
export function UserAccountsTable({ items, visible, openId, selfId, employees, sort, onSort, onToggle, onChanged }: {
  items: readonly UserAccount[]; visible: readonly string[]; openId?: string; selfId: string; employees: ReadonlyMap<string, LinkedEmployee>;
  sort: AccountSort; onSort(next: SortState): void; onToggle(id: string): void; onChanged(): void;
}) {
  const columns = accountColumns.filter((column) => visible.includes(column.key));
  return <table className={styles.table}>
    <thead><tr>
      <th scope="col" className={styles.expandCell}><span className="sr-only">Mở dòng</span></th>
      {columns.map((column) => <SortableHeader key={column.key} label={column.label} sortKey={column.sort} sort={sort} onSort={onSort} />)}
    </tr></thead>
    <tbody>{items.map((account) => {
      const open = openId === account.id, employee = account.employeeId ? employees.get(account.employeeId) : undefined;
      return <Fragment key={account.id}>
        <OpenableTableRow data-selected={open || undefined} onOpen={() => onToggle(account.id)}>
          <td className={styles.expandCell}><button type="button" aria-expanded={open} aria-label={`${open ? "Thu gọn" : "Mở"} tài khoản ${account.displayName}`} onClick={() => onToggle(account.id)}><InterfaceIcon name={open ? "chevron-down" : "chevron-right"} /></button></td>
          {columns.map((column) => <td key={column.key} data-label={column.label}>{column.render(account, { employee, selfId })}</td>)}
        </OpenableTableRow>
        {open && <DetailRow colSpan={columns.length + 1} className={styles.detailCell}>
          <div className={managementStyles.viewWidth}><UserAccountDetail accountId={account.id} selfId={selfId} employee={employee} onChanged={onChanged} onClose={() => onToggle(account.id)} /></div>
        </DetailRow>}
      </Fragment>;
    })}</tbody>
  </table>;
}
