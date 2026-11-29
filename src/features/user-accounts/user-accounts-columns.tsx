import type { ReactNode } from "react";
import { StatusPill } from "@/components/ui/management-page";
import { accountState, accountStateLabel } from "@/features/account-access/user-account-list-model";
import type { UserAccount } from "@/features/account-access/user-account-model";
import { AccountRoleSummary } from "@/features/account-access/user-grant-chips";
import { LinkedEmployeeText, type LinkedEmployee } from "@/features/account-access/user-info-section";
import styles from "./user-accounts.module.css";

export type AccountColumn = { key: string; label: string; sort?: string; defaultHidden?: boolean; render(account: UserAccount, context: { employee: LinkedEmployee | undefined; selfId: string }): ReactNode };
const tone = { active: "success", pending: "warning", locked: "danger", deleted: "neutral" } as const;
const plain = (value: string | null | undefined) => <span className={styles.wrap}>{value || "—"}</span>;

/**
 * Columns of the account list, in the order of the KiotViet user table: name (with "Tôi" on your own account), login, phone, role, state.
 * The name column is first and the state last (the split pane keeps the first and the last column). Email, linked employee and the Owner's
 * note stay off until picked. Text wraps, so nothing is cut.
 */
export const accountColumns: readonly AccountColumn[] = [
  { key: "name", label: "Tên hiển thị", sort: "name", render: (account, { selfId }) => <span className={`${styles.wrap} font-semibold`}>{account.displayName}{account.id === selfId && <span className={styles.me}>Tôi</span>}</span> },
  { key: "username", label: "Tên đăng nhập", sort: "username", render: (account) => <span className={styles.wrap}>{account.username}</span> },
  { key: "phone", label: "Điện thoại", sort: "phone", render: (account) => plain(account.phoneNumber) },
  { key: "email", label: "Email", sort: "email", defaultHidden: true, render: (account) => plain(account.email) },
  { key: "roles", label: "Vai trò", render: (account) => <AccountRoleSummary account={account} /> },
  { key: "employee", label: "Nhân viên", defaultHidden: true, render: (account, { employee }) => <span className={styles.wrap}><LinkedEmployeeText account={account} employee={employee} /></span> },
  { key: "note", label: "Ghi chú", sort: "note", defaultHidden: true, render: (account) => plain(account.note) },
  { key: "state", label: "Trạng thái", sort: "state", render: (account) => { const state = accountState(account); return <StatusPill tone={tone[state]}>{accountStateLabel[state]}</StatusPill>; } },
];
export const defaultAccountColumns = accountColumns.filter((column) => !column.defaultHidden).map((column) => column.key);
