import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { originCopy } from "@/features/origin-page/origin-copy";
import { OriginLotDetailView } from "@/features/origin-page/origin-lot-detail-view";
import { OriginStatePanel } from "@/features/origin-page/origin-state-panel";
import { fetchProvenancePage } from "@/server/public/origin-page-fetch";

// Cùng quy tắc với trang truy xuất: mã QR là bí mật bán công khai, không lập chỉ mục, không lưu bản sao.
export const metadata: Metadata = { title: "Nhật ký nuôi trồng của lô", robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };

export default async function OriginLotPage({ params }: { params: Promise<{ qrToken: string; lotCode: string }> }) {
  await connection();
  const { qrToken, lotCode } = await params;
  const result = await fetchProvenancePage(qrToken, process.env, fetch, await headers());
  const back = `/origin/${encodeURIComponent(qrToken)}`;
  if (result.status !== "ok") {
    return <OriginStatePanel problem={result.status} copy={originCopy()} retryHref={`${back}/lo/${encodeURIComponent(lotCode)}`} backendMessage={result.status === "not-found" ? result.message : null} pageUrl={null} />;
  }
  // Chỉ lô có trên hóa đơn mới có trang chi tiết; lô đã rút thông tin thì chỉ hiện thông báo.
  const lot = result.page.lots.find((item) => item.lotCode === decodeURIComponent(lotCode));
  if (!lot) notFound();
  if (!lot.origin) return <p role="status">{lot.message} <Link href={back}>Quay lại trang truy xuất</Link></p>;
  return <OriginLotDetailView page={result.page} lot={lot} backHref={back} />;
}
