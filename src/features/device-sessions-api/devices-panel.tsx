"use client";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorNotice, Skeleton, displayTime, useMutation, useRemote } from "@/features/operations/ui";
import { createDeviceSessionsRepository } from "./repository";
import type { DeviceView } from "./contracts";
import { useOptionalToast } from "@/components/ui/toast-provider";
import styles from "@/features/personal-api/account.module.css";

const signInLabels: Record<DeviceView["authMethod"], string> = { Password: "Mật khẩu", ZaloWeb: "Zalo", ZaloMiniApp: "Zalo Mini App" };

// A device is a browser or an app install. The name the client sent wins; otherwise it is read from the browser string.
export function describeDevice(device: Pick<DeviceView, "deviceName" | "userAgent" | "clientType" | "authMethod">): string {
  if (device.deviceName?.trim()) return device.deviceName.trim();
  if (device.authMethod === "ZaloMiniApp") return "Zalo Mini App";
  const agent = device.userAgent ?? "";
  const browser = /Edg\//.test(agent) ? "Edge" : /OPR\/|Opera/.test(agent) ? "Opera" : /Firefox\//.test(agent) ? "Firefox"
    : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : undefined;
  const system = /Windows/.test(agent) ? "Windows" : /Android/.test(agent) ? "Android" : /iPhone|iPad|iOS/.test(agent) ? "iOS"
    : /Mac OS X|Macintosh/.test(agent) ? "macOS" : /Linux/.test(agent) ? "Linux" : undefined;
  if (browser && system) return `${browser} trên ${system}`;
  return browser ?? system ?? (device.clientType === "Mobile" ? "Thiết bị di động" : "Thiết bị không xác định");
}

type Pending = { kind: "device"; device: DeviceView } | { kind: "others" };

export function DevicesPanel() {
  const repository = useMemo(() => createDeviceSessionsRepository(), []);
  const load = useCallback((signal: AbortSignal) => repository.devices(signal), [repository]);
  const remote = useRemote(load), mutation = useMutation();
  const [pending, setPending] = useState<Pending>();
  const toast = useOptionalToast();
  const devices = remote.data ?? [];
  const others = devices.filter((device) => !device.isCurrent).length;

  function leaveSession() {
    // Other tabs of this browser learn that the session ended.
    if (globalThis.BroadcastChannel) { const channel = new BroadcastChannel("omts-auth-lifecycle-v1"); channel.postMessage("changed"); channel.close(); }
    window.location.replace("/login");
  }
  async function confirm() {
    if (!pending) return;
    if (pending.kind === "others") {
      const result = await mutation.run(() => repository.revokeOthers());
      if (!result) return;
      setPending(undefined); toast?.notify({ tone: "success", title: result.count > 0 ? `Đã đăng xuất ${result.count} phiên trên các thiết bị khác.` : "Không có thiết bị khác đang đăng nhập." });
      remote.reload(); return;
    }
    const device = pending.device;
    const result = await mutation.run(() => repository.revoke(device.deviceKey ? { deviceKey: device.deviceKey } : { sessionId: device.sessionIds[0] }));
    if (!result) return;
    if (result.signedOut) { leaveSession(); return; }
    setPending(undefined); toast?.notify({ tone: "success", title: "Đã đăng xuất thiết bị." }); remote.reload();
  }
  function close(open: boolean) { if (!open && !mutation.pending) { setPending(undefined); mutation.reviewed(); } }

  const sorted = [...devices].sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.lastActiveAt.localeCompare(a.lastActiveAt));
  const ask = (next: Pending) => { mutation.reviewed(); setPending(next); };

  return <section aria-label="Thiết bị đang đăng nhập">
    <header className={styles.head}>
      <div><h1>Thiết bị đăng nhập</h1>
        <p>Mỗi dòng là một trình duyệt hoặc ứng dụng đang đăng nhập vào tài khoản của bạn. Thấy thiết bị lạ, hãy đăng xuất nó rồi đổi mật khẩu.</p></div>
      {others > 0 && <Button className="w-auto" variant="secondary" disabled={mutation.pending || mutation.blocked} onClick={() => ask({ kind: "others" })}>Đăng xuất các thiết bị khác</Button>}
    </header>
    {remote.loading && <Skeleton />}<ErrorNotice error={remote.error} />
    {!remote.loading && remote.error && <Button className="mt-3 w-auto" variant="secondary" onClick={remote.reload}>Tải lại danh sách</Button>}
    {!remote.loading && remote.data && (devices.length === 0 ? <p className={styles.notice}>Chưa có thiết bị nào đang đăng nhập.</p>
      : <div className={styles.tableWrap}><table className={styles.table}>
        <thead><tr><th scope="col">Thiết bị</th><th scope="col">Cách đăng nhập</th><th scope="col">Địa chỉ IP</th><th scope="col">Đăng nhập lần đầu</th><th scope="col">Hoạt động gần nhất</th><th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
        <tbody>{sorted.map((device) => <tr key={device.deviceKey ?? device.sessionIds[0]}>
          <td><span className={styles.device}>{describeDevice(device)}{device.isCurrent && <span className={styles.badge}>Thiết bị này</span>}</span></td>
          <td>{signInLabels[device.authMethod]}</td>
          <td>{device.maskedIpAddress ?? "Không rõ"}</td>
          <td>{displayTime(device.firstSignedInAt)}</td>
          <td>{displayTime(device.lastActiveAt)}</td>
          <td><button type="button" className={`${styles.linkButton} ${styles.dangerLink}`} disabled={mutation.pending || mutation.blocked}
            aria-label={`Đăng xuất ${describeDevice(device)}${device.isCurrent ? " (thiết bị này)" : ""}`}
            onClick={() => ask({ kind: "device", device })}>Đăng xuất</button></td>
        </tr>)}</tbody>
      </table></div>)}
    {mutation.blocked && <section className="mt-3 space-y-3 rounded-card border border-border p-4"><p>Chưa xác định được kết quả lần đăng xuất vừa rồi. Hãy tải lại danh sách để đối chiếu trước khi thử lại.</p>
      <Button className="w-auto" variant="secondary" onClick={() => { mutation.reviewed(); setPending(undefined); remote.reload(); }}>Tải lại danh sách</Button></section>}
    {pending && <ConfirmDialog open title={pending.kind === "others" ? "Đăng xuất các thiết bị khác?" : pending.device.isCurrent ? "Đăng xuất thiết bị này?" : "Đăng xuất thiết bị?"}
      description={pending.kind === "others" ? "Mọi thiết bị khác sẽ bị đăng xuất ngay và cần đăng nhập lại. Thiết bị bạn đang dùng được giữ nguyên."
        : pending.device.isCurrent ? "Bạn sẽ bị đăng xuất khỏi thiết bị này và quay lại trang đăng nhập."
        : pending.device.authMethod === "ZaloMiniApp" ? "Zalo Mini App trên thiết bị này sẽ bị đăng xuất ngay. Muốn dùng lại, hãy bấm Liên kết tài khoản trong ứng dụng."
        : "Thiết bị này sẽ bị đăng xuất ngay và cần đăng nhập lại."}
      confirmLabel="Đăng xuất" tone="danger" error={mutation.error} isPending={mutation.pending} onConfirm={() => void confirm()} onOpenChange={close} />}
  </section>;
}
