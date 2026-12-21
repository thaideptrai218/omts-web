/** What a failure message is about, so the user can tell a wrong field from a system fault at a glance. */
export type AlertToastKind = Readonly<{ title: string; tone: "danger" | "warning" }>;

// Order matters: the first match wins. A message that fits none keeps the neutral title rather than a guessed cause.
const kinds: ReadonlyArray<readonly [RegExp, AlertToastKind]> = [
  [/Phiên đăng nhập/i, { title: "Hết phiên đăng nhập", tone: "danger" }],
  [/không có quyền/i, { title: "Chưa được cấp quyền", tone: "danger" }],
  [/Màn hình gửi yêu cầu không đúng/i, { title: "Cần tải lại trang", tone: "danger" }],
  [/Không kết nối được|Chưa kết nối được|Dịch vụ chưa phản hồi|chưa khớp phiên bản|chưa đọc được|Chưa biết việc vừa làm|máy chủ không trả lời|Máy chủ chưa trả lời|Chưa xác nhận được kết quả|Chưa xác định được kết quả|Không tải được|Chưa tải được|Chưa thể xử lý tệp/i, { title: "Mất kết nối hoặc máy chủ gặp sự cố", tone: "danger" }],
  [/người khác sửa|đã thay đổi|đã tồn tại|đã có trên hệ thống|Trạng thái hiện tại|trạng thái không cho phép|đang được (sử )?dùng/i, { title: "Dữ liệu vừa thay đổi hoặc đang được dùng", tone: "warning" }],
  [/(^|\n)(Ô “|Các ô “|Vui lòng (nhập|chọn|kiểm tra|đánh dấu)|Hãy (nhập|chọn)|Nhập |Chọn )|không hợp lệ|nhập chưa đúng|đăng nhập không đúng|chưa đúng định dạng|phải (là|lớn|nhỏ|từ|có|chọn|nhập|sau|trước|bằng)|tối đa|ít nhất|không được (để trống|vượt|lớn|nhỏ)/i, { title: "Cần sửa thông tin đã nhập", tone: "warning" }],
];

export function alertToastKind(message: string): AlertToastKind {
  return kinds.find(([pattern]) => pattern.test(message))?.[1] ?? { title: "Không làm được việc này", tone: "danger" };
}
