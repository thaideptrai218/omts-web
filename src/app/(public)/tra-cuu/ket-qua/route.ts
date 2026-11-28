import { LOOKUP_PATH, parseInvoiceCode } from "@/features/trace-lookup/qr-content";
import { lookupInvoiceCode } from "@/server/public/trace-lookup-fetch";

/** Chuyển hướng thật (303) để trang nguồn gốc được tải mới, kèm header bảo mật của nó. */
const go = (location: string) => new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const typed = (new URL(request.url).searchParams.get("ma") ?? "").slice(0, 30);
  const back = (error: string) => go(`${LOOKUP_PATH}?${new URLSearchParams({ ma: typed, loi: error })}`);
  const code = parseInvoiceCode(typed);
  if (!code) return back("khong-thay");
  const result = await lookupInvoiceCode(code, process.env, fetch, request.headers);
  if (result.status === "ok") return go(`/origin/${result.qrToken}`);
  return back(result.status === "not-found" ? "khong-thay" : result.status === "rate-limited" ? "qua-nhieu" : "loi");
}
