/** What a failure message is about, so the user can tell a wrong field from a system fault at a glance. */
export type AlertToastKind = Readonly<{ title: string; tone: "danger" | "warning" }>;

// Order matters: the first match wins. A message that fits none keeps the neutral title rather than a guessed cause.
const kinds: ReadonlyArray<readonly [RegExp, AlertToastKind]> = [
  [/Phiên đăng nhập/i, { title: "Hết phiên đăng nhập", tone: "danger" }],
  [/không có quyền/i, { title: "Không có quyền", tone: "danger" }],
  [/Chưa kết nối được|Dịch vụ chưa phản hồi|chưa khớp phiên bản|Chưa xác nhận được kết quả|Chưa xác định được kết quả|Không tải được|Chưa tải được|Chưa thể xử lý tệp/i, { title: "Lỗi hệ thống hoặc kết nối", tone: "danger" }],
  [/đã thay đổi|đã tồn tại|Trạng thái hiện tại|đang được sử dụng/i, { title: "Dữ liệu không cho phép", tone: "warning" }],
  [/(^|\n)(Vui lòng (nhập|chọn|kiểm tra|đánh dấu)|Hãy (nhập|chọn)|Nhập |Chọn )|không hợp lệ|đăng nhập không đúng|chưa đúng định dạng|phải (là|lớn|nhỏ|từ|có|chọn|nhập|sau|trước|bằng)|tối đa|ít nhất|không được (để trống|vượt|lớn|nhỏ)/i, { title: "Thông tin nhập chưa hợp lệ", tone: "warning" }],
];

export function alertToastKind(message: string): AlertToastKind {
  return kinds.find(([pattern]) => pattern.test(message))?.[1] ?? { title: "Chưa thực hiện được", tone: "danger" };
}
