import type { Metadata } from "next";
import { Suspense } from "react";
import { lookupErrors, TraceLookupView, type LookupError } from "@/features/trace-lookup/trace-lookup-view";

export const metadata: Metadata = { title: "Tra cứu nguồn gốc", description: "Nhập mã hóa đơn hoặc quét mã QR để xem nguồn gốc lô hàu." };

/** Lỗi và mã vừa gõ quay về từ /tra-cuu/ket-qua qua địa chỉ trang. */
async function LookupWithResult({ searchParams }: Pick<PageProps<"/tra-cuu">, "searchParams">) {
  const { ma, loi } = await searchParams;
  const error = typeof loi === "string" && Object.hasOwn(lookupErrors, loi) ? (loi as LookupError) : undefined;
  return <TraceLookupView code={typeof ma === "string" ? ma.slice(0, 30) : ""} error={error} />;
}

export default function TraceLookupPage({ searchParams }: PageProps<"/tra-cuu">) {
  return (
    <Suspense fallback={<TraceLookupView />}>
      <LookupWithResult searchParams={searchParams} />
    </Suspense>
  );
}
