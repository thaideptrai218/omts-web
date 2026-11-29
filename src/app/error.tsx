"use client";
import { ErrorScreen } from "@/components/feedback/error-screen";

/** Public and sign-in pages: the fallback takes the whole screen. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-surface-subtle">
    <ErrorScreen error={error} retry={retry} homeHref="/" homeLabel="Về trang chủ" />
  </main>;
}
