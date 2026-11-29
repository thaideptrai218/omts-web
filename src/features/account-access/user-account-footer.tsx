"use client";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useToast } from "@/components/ui/toast-provider";
import { createWorkspaceRepository } from "@/features/api-workspace/workspace-repository";
import { ErrorNotice, useMutation } from "@/features/operations/ui";
import type { AccountCredential } from "./account-credential-contract";
import { accountState } from "./user-account-list-model";
import { toUserAccount, type UserAccount } from "./user-account-model";
import { UserActionDialog } from "./user-action-dialog";
import { UserCredentialDialog } from "./user-credential-dialog";
import { resetAccountPassword } from "./user-management-repository";

type Action = "reset" | "lock" | "delete";
const LOCKED_REASON = "Tài khoản đang ngừng hoạt động. Hãy mở khóa rồi mới đặt lại mật khẩu được.";

/**
 * The footer of the Thông tin tab, Owner only. Left: the quiet actions (Xóa, Sao chép quyền). Right: Chỉnh sửa (the main action), Đổi mật khẩu and
 * Ngừng hoạt động / Mở khóa. Every change that goes through asks for confirmation, a lock or delete with a written reason, and ends in a toast.
 * The Owner account and the account you are signed in with are never locked or deleted here (the backend refuses both too).
 * `onChanged` gets the saved account so the screen shows the new status; `onDeleted` closes the open row.
 */
export function UserAccountFooter({ account, isSelf, onEdit, onCopyGrants, onChanged, onDeleted }: {
  account: UserAccount; isSelf: boolean; onEdit(): void; onCopyGrants(): void; onChanged(saved: UserAccount): void; onDeleted(): void;
}) {
  const [action, setAction] = useState<Action>(), [credential, setCredential] = useState<AccountCredential>();
  const repository = useMemo(() => createWorkspaceRepository("accounts"), []);
  const { notify } = useToast(), reset = useMutation(), change = useMutation();
  const locked = accountState(account) === "locked", protectedAccount = isSelf || (!!account.subjectType && account.subjectType !== "Staff");
  const busy = reset.pending || change.pending;
  async function resetPassword() {
    const issued = await reset.run(() => resetAccountPassword(account.id));
    if (issued) { setAction(undefined); setCredential(issued); notify({ tone: "success", title: `Đã đặt lại mật khẩu của ${account.username}.` }); }
  }
  async function toggleLock(reason: string | undefined) {
    if (!reason) return;
    const record = await change.run(() => repository.mutate(locked ? "unlock" : "lock", { reason }, account.id));
    if (record) { setAction(undefined); notify({ tone: "success", title: locked ? `Đã mở khóa ${account.username}.` : `Đã ngừng hoạt động ${account.username}.` }); onChanged(toUserAccount(record)); }
  }
  async function remove(reason: string | undefined) {
    if (!reason) return;
    const record = await change.run(() => repository.mutate("delete", { reason, rowVersion: account.rowVersion }, account.id));
    if (record) { setAction(undefined); notify({ tone: "success", title: `Đã xóa tài khoản ${account.username}.` }); onChanged(toUserAccount(record)); onDeleted(); }
  }
  const hasGrants = account.pairs.length > 0;
  return <div className="space-y-2">
    {account.mustChangePassword && <p className="text-xs text-text-muted">Người này chưa đổi mật khẩu tạm lần nào, lần đăng nhập đầu sẽ phải đổi.</p>}
    <ErrorNotice error={action ? undefined : reset.error || change.error} />
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        {!protectedAccount && <Button className="w-auto" variant="ghost" disabled={busy} onClick={() => setAction("delete")}><InterfaceIcon name="trash" className="size-4" />Xóa</Button>}
        <Button className="w-auto" variant="ghost" disabled={!hasGrants} title={hasGrants ? undefined : "Tài khoản này chưa có vai trò nào để sao chép."} onClick={onCopyGrants}><InterfaceIcon name="users" className="size-4" />Sao chép quyền</Button>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button className="w-auto" disabled={busy} onClick={onEdit}><InterfaceIcon name="pencil" className="size-4" />Chỉnh sửa</Button>
        <Button className="w-auto" variant="secondary" disabled={locked || busy} title={locked ? LOCKED_REASON : undefined} onClick={() => setAction("reset")}><InterfaceIcon name="lock" className="size-4" />Đổi mật khẩu</Button>
        {!protectedAccount && <Button className="w-auto" variant="secondary" disabled={busy} onClick={() => setAction("lock")}>{locked ? "Mở khóa" : "Ngừng hoạt động"}</Button>}
      </div>
    </footer>
    {protectedAccount && <p className="text-xs text-text-muted">{isSelf ? "Đây là tài khoản bạn đang đăng nhập nên không ngừng hoạt động hay xóa được." : "Đây là tài khoản chủ hợp tác xã nên không ngừng hoạt động hay xóa được."}</p>}
    {action === "reset" && <UserActionDialog title="Đổi mật khẩu?" body={`Đặt lại mật khẩu của ${account.displayName}? Mật khẩu tạm mới chỉ hiện một lần và mọi lần đăng nhập hiện tại của họ sẽ bị đăng xuất.`}
      confirmLabel="Đặt lại mật khẩu" pendingLabel="Đang đặt lại..." error={reset.error} onConfirm={resetPassword} onClose={() => setAction(undefined)} />}
    {action === "lock" && <UserActionDialog title={locked ? "Mở khóa tài khoản?" : "Ngừng hoạt động tài khoản?"} body={locked ? "Người này sẽ đăng nhập lại được." : "Người này sẽ bị đăng xuất và không đăng nhập được cho đến khi bạn mở khóa."}
      reasonLabel={locked ? "Lý do mở khóa" : "Lý do ngừng hoạt động"} confirmLabel={locked ? "Mở khóa" : "Ngừng hoạt động"} pendingLabel={locked ? "Đang mở khóa..." : "Đang xử lý..."} error={change.error} onConfirm={toggleLock} onClose={() => setAction(undefined)} />}
    {action === "delete" && <UserActionDialog title="Xóa người dùng?" body={`Xóa tài khoản ${account.displayName}? Người này bị đăng xuất, mất mọi vai trò và vùng, và không đăng nhập được nữa. Nhân viên đã gắn (nếu có) được gỡ ra để cấp tài khoản mới. Tên đăng nhập, số điện thoại và email vẫn được giữ.`}
      reasonLabel="Lý do xóa" confirmLabel="Xóa người dùng" pendingLabel="Đang xóa..." error={change.error} onConfirm={remove} onClose={() => setAction(undefined)} />}
    {credential && <UserCredentialDialog title="Đã đặt lại mật khẩu" credential={credential} onClose={() => setCredential(undefined)} />}
  </div>;
}
