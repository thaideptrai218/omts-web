"use client";
import { ErrorScreen } from "@/components/feedback/error-screen";

/** Signed-in pages: the app shell (menu, header) stays, only the page content is replaced. The shell already provides <main>. */
export default function ApplicationError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} homeHref="/dashboard" homeLabel="Về tổng quan" />;
}
