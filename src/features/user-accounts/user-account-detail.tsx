"use client";
import { useCallback, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Subtabs } from "@/components/ui/management-screen/management-table";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useToast } from "@/components/ui/toast-provider";
import { createWorkspaceRepository } from "@/features/api-workspace/workspace-repository";
import { accountantWarningFromServer } from "@/features/account-access/accountant-uniqueness-warning";
import { missingWorkingZones, pairZoneLabel, toUserAccount } from "@/features/account-access/user-account-model";
import { UserAccountFooter } from "@/features/account-access/user-account-footer";
import { UserCreateDialog } from "@/features/account-access/user-create-dialog";
import { UserGrantEditor } from "@/features/account-access/user-grant-editor";
import { UserInfoEditForm, UserInfoFacts, type LinkedEmployee } from "@/features/account-access/user-info-section";
import { ZoneWorkHint } from "@/features/account-access/zone-work-hint";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { UserDevicesTab } from "./user-devices-tab";
import styles from "./user-accounts.module.css";

type Tab = "info" | "grants" | "devices";
const tabs = [{ key: "info", label: "Thông tin" }, { key: "grants", label: "Phân quyền" }, { key: "devices", label: "Thiết bị đăng nhập" }] as const;

/**
 * One account, opened under its row with three tabs: Thông tin (facts, edited in place, with the account actions in the footer), Phân quyền
 * (the role and zone editor) and Thiết bị đăng nhập. The record is read from the server when the row opens, so a link with `?accountId=`
 * shows the newest data and the row version an edit needs. `selfId` is the signed-in account, which can never be locked or deleted here.
 */
export function UserAccountDetail({ accountId, selfId, employee, onChanged, onClose }: {
  accountId: string; selfId: string; employee?: LinkedEmployee; onChanged(): void; onClose(): void;
}) {
  const detail = useRemote(useCallback((signal: AbortSignal) => createWorkspaceRepository("accounts").detail(accountId, signal), [accountId]));
  const account = useMemo(() => detail.data ? toUserAccount(detail.data) : undefined, [detail.data]);
  const [tab, setTab] = useState<Tab>("info"), [editing, setEditing] = useState(false), [copying, setCopying] = useState(false), prefix = useId();
  const confirmation = useActionDialog(), { notify } = useToast();
  const changed = () => { detail.refresh(); onChanged(); };
  // A second Accountant only warns (decision D9): OK continues.
  const beforeGrant = async (role: string) => {
    const warning = role === "ACCOUNTANT" ? await accountantWarningFromServer(accountId) : undefined;
    return !warning || confirmation.confirm(warning);
  };
  return <section className={styles.detail} aria-label={account && !account.deleted ? `Chi tiết tài khoản ${account.displayName}` : "Chi tiết tài khoản"}>
    {confirmation.dialog}
    {detail.loading && !account && <Skeleton />}
    <ErrorNotice error={detail.error} />{detail.error && <Button className="w-auto" variant="secondary" onClick={detail.reload}>Tải lại</Button>}
    {account?.deleted && <p role="status" className="mt-3 rounded-control bg-surface-subtle p-3 text-sm">
      <strong>Không tìm thấy tài khoản.</strong> Tài khoản này không còn trong danh sách.{" "}
      <button type="button" className="font-semibold underline" onClick={onClose}>Đóng</button>
    </p>}
    {account && !account.deleted && <>
      <Subtabs<Tab> label="Chi tiết tài khoản" tabs={tabs} value={tab} onChange={setTab} idPrefix={prefix} />
      <div role="tabpanel" id={`${prefix}-panel-${tab}`} aria-labelledby={`${prefix}-tab-${tab}`} tabIndex={0} className={styles.tabBody}>
        {tab === "info" && (editing
          ? <UserInfoEditForm key={account.rowVersion} account={account} onCancel={() => setEditing(false)}
            onSaved={() => { setEditing(false); notify({ tone: "success", title: `Đã lưu tài khoản ${account.username}.` }); changed(); }} />
          : <div className="space-y-4">
            <UserInfoFacts account={account} employee={employee} />
            <UserAccountFooter account={account} isSelf={account.id === selfId} onEdit={() => setEditing(true)} onCopyGrants={() => setCopying(true)} onChanged={changed} onDeleted={onClose} />
          </div>)}
        {tab === "grants" && <div className="space-y-3">
          {account.employeeId && employee?.zoneIds && <ZoneWorkHint zoneNames={missingWorkingZones(account.pairs, employee.zoneIds).map(pairZoneLabel)} employeeId={account.employeeId} employeeName={employee.name} />}
          <UserGrantEditor accountId={account.id} beforeGrant={beforeGrant} onChanged={changed} />
        </div>}
        {tab === "devices" && <UserDevicesTab account={account} isSelf={account.id === selfId} />}
      </div>
      {copying && <UserCreateDialog copyGrantsFrom={account} onClose={() => setCopying(false)}
        onCreated={(created) => { notify({ tone: "success", title: `Đã tạo tài khoản ${created.username}.` }); onChanged(); }} />}
    </>}
  </section>;
}
