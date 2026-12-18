"use client";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { HelpLink, ManagementLayout, ViewSwitch } from "@/components/ui/management-screen/management-layout";
import { ColumnPicker, ListStateMessage, ManagementPagination, ManagementScroller } from "@/components/ui/management-screen/management-table";
import { useStoredValue } from "@/components/ui/management-screen/use-stored-value";
import { ScreenGuide } from "@/components/ui/screen-guide";
import { useToast } from "@/components/ui/toast-provider";
import { emptyUserFilters, filterUserAccounts, hasUserFilters, sortUserAccounts, type AccountSort, type UserFilters } from "@/features/account-access/user-account-list-model";
import { UserCreateDialog } from "@/features/account-access/user-create-dialog";
import { useUserAccounts } from "@/features/account-access/use-user-accounts";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { PermissionDeniedNotice } from "@/features/employee-api/permission-denied-notice";
import { accountColumns, defaultAccountColumns } from "./user-accounts-columns";
import { UserAccountsFilters } from "./user-accounts-filters";
import { UserAccountsTable } from "./user-accounts-table";
import { UserRolesTable } from "./user-roles-table";
import { useLinkedEmployees } from "./use-linked-employees";
import styles from "./user-accounts.module.css";
import { useRememberedFilters } from "@/components/ui/management-screen/use-remembered-filters";

export const ACCOUNT_COLUMNS_STORAGE = "omts-columns-user-accounts-v2";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pinned = ["name", "state"], pickable = accountColumns.filter((column) => !pinned.includes(column.key));
type Tab = "accounts" | "roles";
const tabs = [{ key: "accounts", label: "Tài khoản người dùng", icon: "id-card" }, { key: "roles", label: "Quản lý vai trò", icon: "roles" }] as const;

/**
 * "Quản lý người dùng" (Cài đặt > Người dùng): one screen, two tabs. Tài khoản người dùng lists every login of the cooperative (apart from the
 * employee records of the Nhân viên screen); Quản lý vai trò lists the fixed roles with their holders and permissions. Owner only, like the
 * backend. `?tab=roles` opens the roles tab and a single valid `?accountId=` opens that account. Filtering, sorting and paging happen here over
 * the full list (a cooperative has a handful of accounts), so a role or zone filter never misses a row on another page.
 */
export function UserManagementScreen() {
  const context = useApiWorkspace();
  if (context.identity.subjectType !== "CooperativeOwner") return <PermissionDeniedNotice />;
  return <UserManagementContent selfId={context.identity.accountId} ownerName={`Bạn (@${context.identity.username})`} />;
}

function UserManagementContent({ selfId, ownerName }: { selfId: string; ownerName: string }) {
  const params = useSearchParams(), ids = params?.getAll("accountId") ?? [];
  const linkedId = ids.length === 1 && UUID_PATTERN.test(ids[0]) ? ids[0] : undefined;
  const [tab, setTab] = useState<Tab>(params?.get("tab") === "roles" && !linkedId ? "roles" : "accounts");
  const [linkPending, setLinkPending] = useState(linkedId), [missing, setMissing] = useState(false);
  const [openId, setOpenId] = useState<string>(), [openRole, setOpenRole] = useState<string>();
  const [filters, setFilters] = useRememberedFilters<UserFilters>("user-accounts", emptyUserFilters, { linked: !!linkedId });
  const [sort, setSort] = useState<AccountSort>({ key: "", direction: "asc" });
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [creating, setCreating] = useState(false);
  const [stored, store] = useStoredValue(ACCOUNT_COLUMNS_STORAGE, defaultAccountColumns.join(","));
  const { notify } = useToast(), data = useUserAccounts(true), employees = useLinkedEmployees(true);
  const visible = accountColumns.filter((column) => pinned.includes(column.key) || stored.split(",").includes(column.key)).map((column) => column.key);
  const names = useMemo(() => new Map([...employees.byId].map(([id, employee]) => [id, employee.name])), [employees.byId]);
  const rows = useMemo(() => sortUserAccounts(filterUserAccounts(data.accounts ?? [], filters, names), sort), [data.accounts, filters, names, sort]);
  const last = Math.max(1, Math.ceil(rows.length / pageSize)), current = Math.min(page, last);
  const pageRows = rows.slice((current - 1) * pageSize, current * pageSize);
  const filtering = hasUserFilters(filters);
  // A link names one account: once the list is here, jump to its page and open it, or say it is gone (a deleted account is never listed).
  if (linkPending && data.accounts) {
    const index = rows.findIndex((account) => account.id === linkPending);
    setLinkPending(undefined);
    if (index >= 0) { setPage(Math.floor(index / pageSize) + 1); setOpenId(linkPending); } else setMissing(true);
  }
  const change = (apply: () => void) => { apply(); setPage(1); setOpenId(undefined); };
  const reset = () => change(() => { setFilters(emptyUserFilters); });
  const refreshAll = () => { data.refresh(); employees.refresh(); };
  const onAccounts = tab === "accounts";
  return <>
    <ScreenGuide id="user-management-screen-v1" steps={[
      { title: "Hai tab", text: "Tài khoản người dùng để tạo và quản lý người đăng nhập. Quản lý vai trò để xem các vai trò cố định và quyền của từng vai trò.", target: 'div[aria-label="Chọn tab"]' },
      { title: "Tìm tài khoản", text: "Gõ tên đăng nhập, tên, số điện thoại hoặc email.", target: 'input[aria-label="Tìm tài khoản"]' },
      { title: "Tạo tài khoản", text: "Bấm Tạo tài khoản, nhập thông tin và chọn vai trò theo vùng. Mật khẩu tạm hiện một lần sau khi lưu.", target: "text:Tạo tài khoản" },
      { title: "Mở một tài khoản", text: "Bấm vào dòng để xem thông tin, đổi vai trò và vùng, đặt lại mật khẩu, ngừng hoạt động hoặc xóa.", target: 'button[aria-label^="Mở tài khoản"]' },
    ]} />
    <ManagementLayout storageKey="user-accounts" icon="id-card" title="Quản lý người dùng" filterLabel="Bộ lọc tài khoản"
      afterSearch={<ViewSwitch<Tab> label="Chọn tab" value={tab} options={tabs} onChange={setTab} />}
      filters={onAccounts ? <UserAccountsFilters filters={filters} setFilters={(next) => change(() => setFilters(next))} zones={data.zones} onReset={reset} /> : undefined}
      filtersActive={hasUserFilters({ ...filters, search: "" })}
      search={onAccounts ? <input type="search" aria-label="Tìm tài khoản" placeholder="Theo tên đăng nhập, tên, điện thoại hoặc email" maxLength={200} value={filters.search} onChange={(event) => { const search = event.target.value; change(() => setFilters((now) => ({ ...now, search }))); }} /> : undefined}
      actions={onAccounts ? <>
        <Button className="w-auto" onClick={() => setCreating(true)}><InterfaceIcon name="add" className="mr-1 size-4" />Tạo tài khoản</Button>
        <ColumnPicker columns={pickable} visible={visible} onChange={(keys) => store(keys.join(","))} /><HelpLink />
      </> : <HelpLink />}
      footer={onAccounts ? <ManagementPagination page={current} pageSize={pageSize} total={rows.length} unit="tài khoản" disabled={data.loading} onPage={(next) => { setPage(next); setOpenId(undefined); }} onPageSize={(size) => change(() => setPageSize(size))} /> : undefined}>
      {missing && onAccounts && <p role="status" className="flex-none border-b border-border px-3 py-2 text-sm">
        <strong>Không tìm thấy tài khoản.</strong> Tài khoản này không còn trong danh sách. <button type="button" className="ml-1 font-semibold underline" onClick={() => setMissing(false)}>Đóng</button></p>}
      <ManagementScroller busy={data.loading}>
        {data.error ? <ListStateMessage error={data.error} onRetry={data.reload} retryLabel="Tải lại" />
          : !data.accounts ? <div role="status" aria-label="Đang tải danh sách" className={styles.skeleton}>{[1, 2, 3, 4, 5].map((key) => <div key={key} />)}</div>
          : !onAccounts ? <UserRolesTable accounts={data.accounts} ownerName={ownerName} openCode={openRole} onToggle={(code) => setOpenRole((now) => now === code ? undefined : code)} />
          : !rows.length ? <ListStateMessage>{filtering ? "Không có tài khoản phù hợp bộ lọc." : "Chưa có tài khoản nào."}
            {filtering ? <button type="button" className="ml-2 font-semibold underline" onClick={reset}>Xóa bộ lọc</button> : <button type="button" className="ml-2 font-semibold underline" onClick={() => setCreating(true)}>Tạo tài khoản</button>}</ListStateMessage>
          : <UserAccountsTable items={pageRows} visible={visible} openId={openId} selfId={selfId} employees={employees.byId} sort={sort} onSort={(next) => change(() => setSort(next))}
            onToggle={(id) => setOpenId((now) => now === id ? undefined : id)} onChanged={refreshAll} />}
      </ManagementScroller>
      {creating && <UserCreateDialog onClose={() => setCreating(false)} onCreated={(account) => { notify({ tone: "success", title: `Đã tạo tài khoản ${account.username}.` }); refreshAll(); }} />}
    </ManagementLayout>
  </>;
}
