"use client";
import { DevicesPanel } from "@/features/device-sessions-api/devices-panel";
import type { UserAccount } from "@/features/account-access/user-account-model";

/**
 * "Thiết bị đăng nhập" of one account. The server lists devices only for the signed-in account, so your own account shows the real list
 * (with sign out); for anyone else the tab says so and points to what the Owner can do, rather than showing an invented list.
 */
export function UserDevicesTab({ account, isSelf }: { account: Pick<UserAccount, "displayName">; isSelf: boolean }) {
  if (isSelf) return <DevicesPanel />;
  return <section aria-label="Thiết bị đăng nhập" className="space-y-2 text-sm">
    <p>Danh sách thiết bị chỉ xem được khi chính {account.displayName} đăng nhập, ở menu tài khoản, mục Thiết bị đăng nhập.</p>
    <p className="text-text-muted">Muốn đăng xuất mọi thiết bị của người này ngay, hãy bấm Đổi mật khẩu hoặc Ngừng hoạt động ở tab Thông tin.</p>
  </section>;
}
