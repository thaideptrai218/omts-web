import { redirect } from "next/navigation";

/** Trang chi tiết lô đã gộp vào trang truy xuất; đường dẫn cũ chuyển về đúng lô trên trang đó. */
export default async function OriginLotPage({ params }: { params: Promise<{ qrToken: string; lotCode: string }> }) {
  const { qrToken, lotCode } = await params;
  redirect(`/origin/${encodeURIComponent(qrToken)}#lot-${encodeURIComponent(decodeURIComponent(lotCode))}`);
}
