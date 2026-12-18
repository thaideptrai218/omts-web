/** "2026-11-01" -> "01/11/2026" (định dạng dd/MM/yyyy của SRS); giá trị lạ trả nguyên văn. */
export function formatOriginDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

const dateTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "2026-11-01T01:30:00Z" -> "01/11/2026 08:30" theo giờ Việt Nam, ngày trước giờ sau; giá trị lạ trả nguyên văn. */
export function formatOriginDateTime(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : dateTime.format(at).replace(",", "");
}

/** Số điện thoại chỉ giữ chữ số và dấu +, dùng cho liên kết tel:. Trả null nếu không đủ dài. */
export function telHref(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/[^\d+]/gu, "");
  return /^\+?\d{8,15}$/u.test(digits) ? `tel:${digits}` : null;
}

/** Số ngày từ ngày này đến ngày kia ("2026-03-12" → "2026-04-02" = 21); null khi ngày không hợp lệ hoặc ngược. */
export function daysBetween(from: string, to: string): number | null {
  const start = Date.parse(`${from}T00:00:00Z`), end = Date.parse(`${to}T00:00:00Z`);
  return Number.isNaN(start) || Number.isNaN(end) || end < start ? null : Math.round((end - start) / 86_400_000);
}

/** Chỉ cho phép liên kết http(s) cho website/mạng xã hội của hợp tác xã. */
export function safeWebHref(value: string | null | undefined): string | null {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch { return null; }
}
