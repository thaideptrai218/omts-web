"use client";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { DetailRow } from "@/components/ui/management-screen/detail-pane";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import { OWNER_ROLE, fixedRoleViews, holderNames } from "@/features/account-access/fixed-roles";
import { RolePermissionDetail } from "@/features/account-access/role-permission-detail";
import type { UserAccount } from "@/features/account-access/user-account-model";
import styles from "./user-accounts.module.css";

/**
 * "Quản lý vai trò": the fixed roles of the cooperative with who holds each. Roles cannot be created, edited or deleted, so the only action is
 * "Xem quyền", which opens the read-only permissions under the row (the same as a click on the row).
 */
export function UserRolesTable({ accounts, ownerName, openCode, onToggle }: { accounts: readonly UserAccount[]; /** The signed-in Owner: the staff account list never includes the Owner account itself. */ ownerName: string; openCode?: string; onToggle(code: string): void }) {
  return <table className={styles.table}>
    <thead><tr>
      <th scope="col" className={styles.expandCell}><span className="sr-only">Mở dòng</span></th>
      <th scope="col">Vai trò</th><th scope="col">Mô tả</th><th scope="col">Tài khoản</th><th scope="col">Thao tác</th>
    </tr></thead>
    <tbody>{fixedRoleViews.map((role) => {
      const open = openCode === role.code, holders = holderNames(accounts, role.code) || (role.code === OWNER_ROLE ? ownerName : "");
      return <Fragment key={role.code}>
        <OpenableTableRow data-selected={open || undefined} onOpen={() => onToggle(role.code)}>
          <td className={styles.expandCell}><button type="button" aria-expanded={open} aria-label={`${open ? "Thu gọn" : "Mở"} vai trò ${role.label}`} onClick={() => onToggle(role.code)}><InterfaceIcon name={open ? "chevron-down" : "chevron-right"} /></button></td>
          <td className={styles.roleTitle}>{role.label}</td>
          <td><span className={styles.wrap}>{role.description}</span></td>
          <td>{holders ? <span className={styles.wrap}>{holders}</span> : <span className={styles.muted}>Chưa có</span>}</td>
          <td><Button className="w-auto" variant="secondary" aria-label={`Xem quyền của ${role.label}`} onClick={() => onToggle(role.code)}>Xem quyền</Button></td>
        </OpenableTableRow>
        {open && <DetailRow colSpan={5} className={styles.detailCell}><div className={managementStyles.viewWidth}><RolePermissionDetail role={role} /></div></DetailRow>}
      </Fragment>;
    })}</tbody>
  </table>;
}
