"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoginForm } from "./login-form";
import { Button, buttonClassName } from "@/components/ui/button";
import { LOCAL_SIGN_OUT_MESSAGE, loginWithApi, logoutWithApi } from "../api/api-auth-client";
import { formatMessage, messageCatalog, type MessageCode } from "@/shared/messages/message-catalog";

// Why "Đăng nhập bằng Zalo" sent the browser back to /login (?zalo=<reason>, set by the callback route).
const zaloFailures: Readonly<Record<string, string>> = {
  "not-linked": "Tài khoản Zalo này chưa liên kết với OMTS. Hãy mở OMTS trong Zalo, bấm Liên kết tài khoản, rồi đăng nhập lại.",
  refused: "Tài khoản liên kết với Zalo này chưa được dùng hệ thống. Hãy liên hệ chủ hợp tác xã.",
  cancelled: "Bạn chưa cho phép OMTS dùng tài khoản Zalo. Hãy thử lại nếu muốn đăng nhập bằng Zalo.",
  expired: "Lượt đăng nhập bằng Zalo đã hết hạn. Hãy bấm Đăng nhập bằng Zalo lần nữa.",
  invalid: "Zalo chưa xác nhận được tài khoản. Hãy bấm Đăng nhập bằng Zalo lần nữa.",
  unavailable: "Chưa thể đăng nhập bằng Zalo lúc này. Hãy thử lại sau hoặc đăng nhập bằng mật khẩu.",
};

export function ApiLoginForm({ zaloEnabled = false }: Readonly<{ zaloEnabled?: boolean }>) {
  const zaloReason = useSearchParams().get("zalo");
  const [error, setError] = useState<string | undefined>(zaloReason && Object.hasOwn(zaloFailures, zaloReason) ? zaloFailures[zaloReason] : undefined);
  const [reset, setReset] = useState(false);
  const [pending, setPending] = useState(false);
  return <section className="login-panel">
    <p className="login-eyebrow">CHÀO MỪNG TRỞ LẠI</p>
    <h1 className="login-title">Đăng nhập hệ thống</h1>
    <p className="login-description">Đăng nhập để quản lý hoạt động nuôi hàu, mua bán và thông tin truy xuất nguồn gốc.</p>
    <LoginForm formError={error} onSubmit={async (values) => {
      setError(undefined); setReset(false);
      const result = await loginWithApi(values);
      if (result.destination) { window.location.replace(result.destination); return true; }
      if (result.status === "rejected" && result.code && Object.hasOwn(messageCatalog, result.code)) {
        setError(formatMessage({ code: result.code as MessageCode }));
      } else if (result.status === "unsupported") {
        setError("Trình duyệt chưa hỗ trợ đăng nhập an toàn giữa các tab. Hãy cập nhật Chrome, Edge, Firefox hoặc Safari và mở lại trang.");
      } else if (result.status === "waited") {
        setError("Thao tác ở tab khác đã kết thúc. Hãy bấm Đăng nhập để tiếp tục.");
      } else {
        setError("Chưa thể xác nhận phiên đăng nhập. Hãy kiểm tra lại trước khi tiếp tục.");
        setReset(true);
      }
      return result.status === "waited";
    }} />
    {zaloEnabled && <div className="mt-4 grid gap-3">
      <div className="flex items-center gap-3 text-xs text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />hoặc<span className="h-px flex-1 bg-border" />
      </div>
      {/* A full navigation: the start route answers with a redirect to Zalo. */}
      <a href="/api/auth/zalo/start" className={buttonClassName("secondary")}>Đăng nhập bằng Zalo</a>
    </div>}
    <div className="login-links mt-5 flex flex-wrap gap-4 text-sm font-semibold text-primary"><Link href="/recover">Quên mật khẩu</Link></div>
    {reset && <div className="mt-4 grid gap-3">
      <Button variant="secondary" onClick={() => window.location.reload()}>Kiểm tra lại phiên</Button>
      <Button variant="secondary" isPending={pending} onClick={async () => {
        setPending(true);
        const result = await logoutWithApi();
        setPending(false);
        if (result.status === "signed-out-local") { setReset(false); setError(LOCAL_SIGN_OUT_MESSAGE); }
        else if (result.destination) window.location.replace(result.destination);
        else setError("Chưa thể kết thúc lượt đăng nhập. Hãy thử lại khi có kết nối.");
      }}>Kết thúc lượt đăng nhập này</Button>
    </div>}
  </section>;
}
