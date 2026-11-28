/** Đọc nội dung mã QR hoặc mã người dùng gõ; chỉ trả về đường dẫn nội bộ, không bao giờ mở địa chỉ ngoài. */

export const LOOKUP_PATH = "/tra-cuu";
export const LOOKUP_RESULT_PATH = `${LOOKUP_PATH}/ket-qua`;

/** Mã hóa đơn như HD000001; cho phép gõ chữ thường và khoảng trắng. */
export function parseInvoiceCode(value: string): string | null {
  const code = value.replace(/\s+/gu, "").toUpperCase();
  return /^HD\d{1,12}$/u.test(code) ? code : null;
}

/** Mã QR trên hóa đơn là liên kết .../origin/<mã 22 ký tự>; cũng nhận mã QR chỉ chứa mã hóa đơn. */
export function destinationOfQr(text: string): string | null {
  const token = /\/origin\/([A-Za-z0-9_-]{22})(?:[/?#]|$)/u.exec(text.trim())?.[1];
  if (token) return `/origin/${token}`;
  const code = parseInvoiceCode(text);
  return code ? `${LOOKUP_RESULT_PATH}?ma=${code}` : null;
}
