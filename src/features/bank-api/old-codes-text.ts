/** The {old_codes_text} of MSG-DEBT-01: empty unless unpaid invoices hold a VietQR code of the old account. */
export function oldCodesText(count: number | undefined): string {
  if (!count) return "";
  return count === 1
    ? "1 hóa đơn chưa thanh toán đã được gửi mã VietQR của tài khoản cũ; chuyển khoản theo mã đó sẽ không được ghi nhận tự động. "
    : `${count} hóa đơn chưa thanh toán đã được gửi mã VietQR của tài khoản cũ; chuyển khoản theo các mã đó sẽ không được ghi nhận tự động. `;
}
