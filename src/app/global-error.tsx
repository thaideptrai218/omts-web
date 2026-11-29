"use client";
import { ErrorScreen } from "@/components/feedback/error-screen";
import "./globals.css";

/** Replaces the root layout when that layout itself fails, so it renders its own document and uses no app providers. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return <html lang="vi" className="h-full antialiased">
    <body className="min-h-full flex flex-col">
      <title>Lỗi hệ thống</title>
      <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-surface-subtle">
        <ErrorScreen error={error} retry={retry} homeHref="/" homeLabel="Về trang chủ" />
      </main>
    </body>
  </html>;
}
