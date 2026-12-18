import { fetchOriginPhoto } from "@/server/public/origin-photo-proxy";

// Tệp chứng nhận của HTX (ảnh hoặc PDF) mở từ trang nguồn gốc công khai. Cùng kiểm tra chữ ký như proxy ảnh; nằm ngoài /origin
// vì chính sách bảo mật của trang đó (sandbox, object-src 'none') chặn trình xem PDF của trình duyệt.
export async function GET(request: Request) {
  const result = await fetchOriginPhoto(new URL(request.url).searchParams, process.env, fetch, "document");
  if (result.status !== "ok") {
    const status = result.status === "bad-request" ? 400 : result.status === "not-found" ? 404 : 502;
    return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  }
  const pdf = result.contentType === "application/pdf";
  return new Response(Buffer.from(result.body), {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Length": String(result.body.byteLength),
      "Content-Disposition": `inline; filename="chung-nhan.${pdf ? "pdf" : result.contentType.split("/")[1]}"`,
      "X-Content-Type-Options": "nosniff",
      // Ảnh không chạy được gì nên khóa hẳn; PDF cần trình xem của trình duyệt nên không dùng sandbox.
      ...(pdf ? {} : { "Content-Security-Policy": "default-src 'none'; sandbox" }),
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
