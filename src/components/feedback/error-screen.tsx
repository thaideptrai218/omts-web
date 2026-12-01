"use client";
import { Button, buttonClassName } from "@/components/ui/button";

type ErrorScreenProps = {
  /** Thrown value forwarded by the error boundary; only its digest is ever shown. */
  error: unknown;
  retry: () => void;
  homeHref: string;
  homeLabel: string;
};

/** The server log identifier of the error. The message itself stays hidden: it may carry internal details. */
function errorDigest(error: unknown) {
  return error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : undefined;
}

/** Vietnamese fallback for a page that failed to render, shared by the error boundaries. */
export function ErrorScreen({ error, retry, homeHref, homeLabel }: ErrorScreenProps) {
  const digest = errorDigest(error);
  return <div role="alert" data-no-toast="" className="flex flex-col items-center gap-4 px-4 py-10 text-center">
    <h1 className="text-2xl font-semibold text-text">Trang này đang gặp lỗi</h1>
    <p className="max-w-md text-sm leading-6 text-text-muted">
      Hệ thống chưa hiển thị được nội dung. Hãy thử lại. Nếu bạn vừa lưu dữ liệu, hãy kiểm tra lại trước khi nhập lần nữa.
    </p>
    {digest && <p className="text-sm text-text-muted">Mã lỗi: {digest}</p>}
    <div className="flex flex-wrap justify-center gap-3">
      <Button className="w-auto" onClick={() => retry()}>Thử lại</Button>
      {/* A full page load, not a client navigation: it also drops the broken state. */}
      <a href={homeHref} className={buttonClassName("secondary", "w-auto")}>{homeLabel}</a>
    </div>
  </div>;
}
