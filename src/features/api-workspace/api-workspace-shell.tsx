"use client";
import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import type { PermissionProjection } from "@/features/access/domain/function-permission";
import type { BrowserIdentityDto } from "@/server/backend/browser-dto";
import { LOCAL_SIGN_OUT_MESSAGE, logoutWithApi } from "@/features/auth/api/api-auth-client";
import { setDisplayedAccount } from "@/features/auth/api/displayed-account";
import { resources, resourceKeys, resourceAllowed } from "./resources";
import { operationModules, operationAllowed } from "@/features/operations/permissions";
import { OwnerOverview } from "./owner-overview";
import { DashboardWaterOverview } from "@/features/water-overview/dashboard-water-overview";
import { FieldHome } from "@/features/workspace-home/field-home";
import { FinanceHome } from "@/features/workspace-home/finance-home";
import { fieldAccess, moneyBlocks } from "@/features/workspace-home/home-blocks";
import { cashBookFirst, orderGroups, roleProfile } from "@/features/workspace-home/role-profile";
import { canSeeOverview } from "./overview-access";
import { InboxBell } from "@/features/inbox-api/inbox-bell";
import { SelectedZonesProvider } from "./selected-zones";
import { ZonePicker } from "./zone-picker";
import { NavigationGroup, NavigationLink, NavigationSection } from "@/components/layout/navigation-group";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import type { SettingsSection } from "@/components/layout/header-menu";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ManagementHeading } from "@/components/ui/management-page";
import styles from "@/components/layout/app-shell.module.css";
import type { OperationArea } from "@/features/operations/permissions";
import { workspaceRoleLabel } from "@/shared/presentation/actor-label";
import { createPersonalRepository } from "@/features/personal-api/repository";
import { canReadProducts } from "@/features/products/product-permissions";
import { buildSettingsGroups } from "@/features/settings/settings-hub-groups";
import { QuickSearch } from "./quick-search";
import { buildQuickEntries } from "./quick-search-model";
import { CASH_GROUP, REPORT_GROUP, buildMenuGroups, type MenuGroup, type MenuLink } from "./workspace-menu";
import { SYSTEM_ADMIN_ACCOUNTS_ENABLED } from "@/features/admin-api/availability";

/** Areas without a screen of their own: they open from the raft record (seeding, harvest, cycles) or from the customer record (payments). */
const HIDDEN_FROM_HOME: readonly OperationArea[] = ["customer-payments", "cultivation-cycles", "seeding", "harvest"];
/** The Accountant may read the farm records, but its home shows no farming work: these areas stay off its "Công việc" list as they stay off its menu. */
const FARMING_AREAS: readonly OperationArea[] = ["water", "material-usages", "harvest-yield", "lot-tracing"];
type Context = Readonly<{ identity: BrowserIdentityDto; permissions: PermissionProjection }>;
const WorkspaceContext = createContext<Context | null>(null);
export function useApiWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("API workspace context unavailable");
  return value;
}
export function ApiWorkspaceShell({ context, children }: { context: Context; children: ReactNode }) {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  // A layout effect runs before any child data fetch, so every request carries the account this page shows.
  const accountId = context.identity.accountId;
  useLayoutEffect(() => {
    setDisplayedAccount(accountId);
    return () => setDisplayedAccount(undefined);
  }, [accountId]);
  useEffect(() => {
    if (!globalThis.BroadcastChannel) return;
    const channel = new BroadcastChannel("omts-auth-lifecycle-v1");
    channel.onmessage = (event) => { if (event.data === "changed") window.location.reload(); };
    return () => channel.close();
  }, []);
  const visible = resourceKeys.filter((key) => resourceAllowed(key, context.identity, context.permissions.functionPermissions));
  const financeWorkspace = context.identity.subjectType === "Staff" && context.permissions.functionPermissions.some(p => p.functionCode === "SUPPLIER_PAYMENTS" && p.action === "Create") && !context.permissions.functionPermissions.some(p => ["CULTIVATION_CYCLES", "WATER_MEASUREMENTS", "HARVESTS"].includes(p.functionCode) && ["Create", "Edit"].includes(p.action));
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const isOwner = context.identity.subjectType === "CooperativeOwner";
  const holds = (fn: string, action: string) => isOwner || context.identity.subjectType === "Staff" && context.permissions.functionPermissions.some((p) => p.functionCode === fn && p.action === action);
  const cashBook = holds("CASH_BOOK", "View");
  // Thứ tự nhóm theo việc hay làm nhất của vai trò (suy từ mã quyền); quyền từng mục vẫn do gate quyết định.
  const profile = roleProfile(context.identity, context.permissions.functionPermissions);
  const menuGroups = buildMenuGroups({ identity: context.identity, grants: context.permissions.functionPermissions, resourceKeys: visible, financeWorkspace, holds });
  // The Thiết lập hub groups and their gates live in settings-hub-groups.ts; here they only receive the real permission checks.
  const settingsSections: SettingsSection[] = buildSettingsGroups({
    isOwner, holds,
    operation: (area) => operationAllowed(area as OperationArea, context.identity, context.permissions.functionPermissions),
    canReadProducts: canReadProducts(context.identity, context.permissions.functionPermissions),
  });
  const navigation = ({ compact, onNavigate }: { compact: boolean; onNavigate?: () => void }) => {
    const link = ({ href, label, icon }: MenuLink) => <Link key={href} className={styles.navigationLink} href={href} aria-current={active(href) ? "page" : undefined} aria-label={label} title={compact ? label : undefined} onClick={onNavigate}><span className={styles.iconSlot}><InterfaceIcon name={icon}/></span><span className={styles.linkLabel}>{label}</span></Link>;
    const cashGroup = cashBook && <NavigationGroup key="cash" label={CASH_GROUP} compact={compact}><div className={styles.navigationItems}>{link({ href: "/operations/cash-book", label: CASH_GROUP, icon: "payment" })}</div></NavigationGroup>;
    // A group of one untitled column is a plain list; titled columns open side by side.
    const render = (group: MenuGroup) => group.sections.length === 1 && !group.sections[0].title
      ? <NavigationGroup key={group.label} label={group.label} compact={compact}><div className={styles.navigationItems}>{group.sections[0].links.map(link)}</div></NavigationGroup>
      : <NavigationGroup key={group.label} label={group.label} compact={compact} columns>{group.sections.map((column) => <NavigationSection key={column.title} title={column.title ?? group.label}>{column.links.map(link)}</NavigationSection>)}</NavigationGroup>;
    const groups = orderGroups(menuGroups, profile);
    // The cash book opens the bar for an accountant; for everyone else it sits just before the reports.
    const beforeReports = groups.findIndex((group) => group.label === REPORT_GROUP);
    const ordered = cashBookFirst(profile) ? [cashGroup, ...groups.map(render)] : [...groups.slice(0, beforeReports < 0 ? groups.length : beforeReports).map(render), cashGroup, ...groups.slice(beforeReports < 0 ? groups.length : beforeReports).map(render)];
    return <nav aria-label="Chức năng" className={styles.navigation}>
      <NavigationLink href="/dashboard" label="Tổng quan" active={active("/dashboard")} onNavigate={onNavigate} />
      {SYSTEM_ADMIN_ACCOUNTS_ENABLED && context.identity.subjectType === "SystemAdministrator" && <NavigationGroup label="Quản trị hệ thống" compact={compact}><div className={styles.navigationItems}>{link({ href: "/system/accounts", label: "Tài khoản & nhật ký", icon: "roles" })}</div></NavigationGroup>}
      {ordered}
    </nav>;
  };
  const accountPhone = useAccountPhone(context.identity.accountId);
  return <WorkspaceContext.Provider value={context}><SelectedZonesProvider accountId={context.identity.accountId} enabled={resourceAllowed("zones", context.identity, context.permissions.functionPermissions)}>
    <AppShell navigation={navigation} settingsSections={settingsSections} brandAction={<QuickSearch entries={buildQuickEntries(menuGroups, settingsSections, cashBook)} />} topAction={() => <><ZonePicker /><InboxBell /></>} accountLabel={context.identity.username} accountPhone={accountPhone} accountInitials={context.identity.username.slice(0,2).toUpperCase()} accountRole={workspaceRoleLabel(context.identity.subjectType, context.permissions.functionPermissions)} isLoggingOut={pending} onLogout={async () => {
      if (pending) return;
      setPending(true); setError(undefined);
      const result = await logoutWithApi();
      if (result.status === "signed-out-local") setError(`${LOCAL_SIGN_OUT_MESSAGE} Hãy đăng nhập lại để tiếp tục.`);
      else if (result.destination) window.location.replace(result.destination);
      else { setError("Chưa thể đăng xuất. Kiểm tra kết nối rồi thử lại."); setPending(false); }
    }}>
      {error && <p role="alert" className="mb-4 rounded-control border border-danger/30 bg-surface p-4 text-danger">{error}</p>}
      {children}
    </AppShell>
  </SelectedZonesProvider></WorkspaceContext.Provider>;
}

export function ApiWorkspaceHome() {
  const context = useApiWorkspace();
  if (context.identity.subjectType === "SystemAdministrator") return <section><ManagementHeading title="Quản trị hệ thống" description="Quản lý truy cập của các tài khoản trên hệ thống." icon="roles" />{!SYSTEM_ADMIN_ACCOUNTS_ENABLED ? <p className="mt-6 text-sm text-text-muted">Chức năng quản trị tài khoản chưa có trên hệ thống.</p> : <Link href="/system/accounts" className="mt-6 flex items-center justify-between rounded-card border border-border bg-surface p-5 font-semibold hover:border-primary">Tài khoản và nhật ký quản trị<span aria-hidden="true">→</span></Link>}</section>;
  // Chủ HTX: số liệu tổng quan, khối "Chờ chủ duyệt" nằm trong OwnerOverview. Kế toán không qua màn đó (xem overview-access.ts): nó có Tổng quan tài chính riêng,
  // không kèm danh sách chức năng vì thanh menu đã có đủ.
  if (canSeeOverview(context.identity)) return <OwnerOverview />;
  if (moneyBlocks(context.identity, context.permissions.functionPermissions).length) return <FinanceHome />;
  // Quản lý vùng (nhân viên hiện trường): việc trong vùng hôm nay, không kèm biểu đồ nước hay danh sách chức năng vì thanh menu đã có đủ.
  const field = fieldAccess(context.identity, context.permissions.functionPermissions);
  if (field) return <FieldHome access={field} />;
  const farmFree = roleProfile(context.identity, context.permissions.functionPermissions) === "finance";
  const hiddenOnHome = farmFree ? [...HIDDEN_FROM_HOME, ...FARMING_AREAS] : HIDDEN_FROM_HOME;
  const visible = resourceKeys.filter((key) => resourceAllowed(key, context.identity, context.permissions.functionPermissions) && !(farmFree && (key === "zones" || key === "rafts")));
  return <section><ManagementHeading title="Tổng quan hoạt động" description="Chọn công việc trong phạm vi được cấp." icon="dashboard" />
    <div className="mt-7 empty:hidden">{!farmFree && <DashboardWaterOverview />}</div>
    <div className="mt-7 grid gap-6 xl:grid-cols-2"><section className="min-w-0"><h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-text-muted">Danh mục quản lý</h2><div className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">{visible.map((key) => <a key={key} href={`/workspace/${key}`}
      className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 text-sm font-semibold hover:bg-surface-subtle hover:text-primary">{resources[key].title}<span aria-hidden="true">↗</span></a>)}</div></section>
    <section className="min-w-0"><h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-text-muted">Công việc</h2><div className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">{operationModules.filter((entry) => !hiddenOnHome.includes(entry.key) && operationAllowed(entry.key, context.identity, context.permissions.functionPermissions)).map((entry) => <a key={entry.key} href={`/operations/${entry.key}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 text-sm font-semibold hover:bg-surface-subtle hover:text-primary">{entry.title}<span aria-hidden="true">↗</span></a>)}</div></section></div>
    {!visible.length && !operationModules.some((entry) => !hiddenOnHome.includes(entry.key) && operationAllowed(entry.key, context.identity, context.permissions.functionPermissions)) && <p className="mt-6 rounded-card border border-border bg-surface p-6">Tài khoản hiện chưa được cấp chức năng nghiệp vụ. Bạn có thể xem hồ sơ cá nhân.</p>}
  </section>;
}

/** The phone number of the signed-in account for the account menu; null until loaded or when it has none. */
function useAccountPhone(accountId: string) {
  const [phone, setPhone] = useState<{ accountId: string; value: string | null }>();
  useEffect(() => {
    const controller = new AbortController();
    void createPersonalRepository().profile(controller.signal).then((result) => {
      if (result.status === "success") setPhone({ accountId, value: result.data.phoneNumber ?? null });
    });
    return () => controller.abort();
  }, [accountId]);
  return phone?.accountId === accountId ? phone.value : null;
}

