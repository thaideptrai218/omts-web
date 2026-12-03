import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { CooperativePublicPage } from "@/features/cooperative-page/cooperative-public-page";
import { getCooperativeBrand } from "@/server/public/cooperative-brand";
import { fetchLandingData } from "@/server/public/landing-page-fetch";

export async function generateMetadata(): Promise<Metadata> {
  const { fullName } = await getCooperativeBrand();
  return { title: "Giới thiệu hợp tác xã", description: `Thông tin, quy mô nuôi trồng, chứng nhận và sản phẩm của ${fullName}.` };
}

/** Hồ sơ đổi được trong Cài đặt nên đọc theo từng yêu cầu. */
async function LiveCooperativePage() {
  await connection();
  return <CooperativePublicPage data={await fetchLandingData(await headers())} />;
}

export default function CooperativePage() {
  return <Suspense fallback={<p role="status">Đang tải thông tin hợp tác xã…</p>}><LiveCooperativePage /></Suspense>;
}
