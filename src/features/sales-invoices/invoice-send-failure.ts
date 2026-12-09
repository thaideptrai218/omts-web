type SendAnswer = Readonly<{ message: string | null; failureCode?: string | null; invoice: { customer?: unknown } }>;

/**
 * Why the invoice did not reach the customer, in the words of the screen. The backend answers MSG-SALE-16 when there was nothing to send
 * (walk-in customer, no phone number) and a failure code when the Zalo service refused or did not answer.
 */
export function sendFailureText(sent: SendAnswer): string {
  if (sent.message) return sent.invoice.customer ? "Hóa đơn chưa gửi được cho khách: hồ sơ khách chưa có số điện thoại." : "Hóa đơn chưa gửi được: đây là khách lẻ, chưa có hồ sơ khách để gửi.";
  const code = sent.failureCode ?? "";
  if (code === "NOT_CONFIGURED") return "Hóa đơn chưa gửi được: dịch vụ gửi tin Zalo của hợp tác xã chưa được cấu hình. Hãy báo quản trị viên, rồi bấm Gửi lại.";
  if (code === "ZNS_AUTH") return "Hóa đơn chưa gửi được: Zalo từ chối xác thực của hợp tác xã. Hãy báo quản trị viên kiểm tra kết nối Zalo, rồi bấm Gửi lại.";
  if (code.startsWith("ZNS_")) return `Hóa đơn chưa gửi được: Zalo không nhận tin cho số điện thoại này (mã lỗi ${code.slice(4)}). Hãy kiểm tra số điện thoại của khách rồi bấm Gửi lại.`;
  if (code) return "Hóa đơn chưa gửi được: dịch vụ gửi tin Zalo chưa phản hồi. Hãy bấm Gửi lại sau ít phút.";
  return "Hóa đơn chưa gửi được cho khách. Hãy bấm Gửi lại; nếu vẫn lỗi, báo quản trị viên.";
}
