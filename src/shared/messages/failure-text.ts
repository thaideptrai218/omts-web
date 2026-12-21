/**
 * The shared Vietnamese sentences of a failed request: what went wrong, where, and what to do next.
 * Every screen reaches them through `workspaceError` / `operationError`; a feature only words what it alone understands.
 */

/** Session ended: nothing the user typed is lost by logging in again in another tab. */
export const SESSION_ENDED_TEXT = "Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại để làm tiếp.";
/** Session ended after a write was sent: the write may or may not have been saved. */
export const SESSION_ENDED_UNSURE_TEXT = "Phiên đăng nhập đã kết thúc nên chưa biết việc vừa làm đã lưu hay chưa. Hãy đăng nhập lại và xem lại dữ liệu trước khi làm tiếp.";
/** A stale rowVersion (MSG06) or any 409 that says the record changed meanwhile. */
export const STALE_DATA_TEXT = "Dữ liệu vừa được người khác sửa. Bấm Tải lại để xem bản mới rồi làm lại.";
/** The server cannot be reached or did not answer (network, 503, 5xx). */
export const OFFLINE_TEXT = "Không kết nối được máy chủ. Hãy thử lại sau ít phút.";
/** A write was sent but no answer came back: it may have been saved. */
export const UNSURE_RESULT_TEXT = "Chưa biết việc vừa làm đã lưu hay chưa vì máy chủ không trả lời. Hãy tải lại để xem rồi mới làm tiếp, tránh ghi hai lần.";
/** The web sent a request the BFF or the backend cannot read: a fault of the screen, not of what the user typed. */
export const SCREEN_FAULT_TEXT = "Màn hình gửi yêu cầu không đúng. Hãy tải lại trang rồi thử lại; nếu vẫn gặp, báo cho quản trị viên.";
/** The record is gone (deleted or never visible to this account). */
export const NOT_FOUND_TEXT = "Không tìm thấy bản ghi này, có thể đã bị xóa. Hãy tải lại danh sách.";
/** A field is wrong but the backend did not say which one the screen can name. */
export const SOME_FIELD_TEXT = "Có ô còn trống hoặc nhập chưa đúng. Hãy xem lại các ô vừa nhập rồi thử lại.";

/** Vietnamese text from the backend (a `detail`, `hint` or `message` written for the user); English developer text is never shown. */
export function isVietnameseText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 1000 && /[À-ỹ]/.test(value);
}

const normalize = (name: string) => name.toLowerCase().replace(/[\s_-]+/g, "");

/** The `field` names the backend sends with MSG-GEN-01 (English, as in its text), as the user sees the field on screen. */
const FIELD_LABELS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries({
  "Account": "Tài khoản", "Adjustments": "Điều chỉnh", "Advance amount": "Số tiền tạm ứng", "Amount": "Số tiền", "Birthday": "Ngày sinh",
  "Caption": "Chú thích ảnh", "Cash account": "Tài khoản quỹ", "Cash amount": "Tiền mặt", "Cash given back": "Tiền trả lại khách", "Certificate": "Chứng nhận",
  "Certificates": "Chứng nhận", "Check-in": "Giờ vào", "Check-out": "Giờ ra", "Claim": "Khiếu nại", "Close reason": "Lý do kết thúc", "Code": "Mã",
  "Cover photo": "Ảnh bìa", "Current debt": "Công nợ hiện tại", "Current password": "Mật khẩu hiện tại", "Customer": "Khách hàng",
  "Customer profile": "Hồ sơ khách hàng", "Customer profile to merge": "Hồ sơ khách hàng cần gộp", "Date": "Ngày", "Date (today only)": "Ngày (chỉ hôm nay)",
  "Date (today or later)": "Ngày (từ hôm nay trở đi)", "Discount": "Giảm giá", "Display name": "Tên hiển thị", "Email": "Email", "Employee": "Nhân viên",
  "Employee type": "Loại nhân viên", "Employees": "Nhân viên", "Estimated kg": "Kg ước tính", "Expense month": "Tháng chi phí", "Factor": "Hệ số quy đổi",
  "File": "Tệp", "From date": "Từ ngày", "Group": "Nhóm", "Harvest date": "Ngày thu hoạch", "Item": "Mặt hàng", "Items": "Mặt hàng", "Job type": "Loại công việc",
  "Job types": "Loại công việc", "Lane percent": "Phần trăm làn", "Lanes": "Làn", "Last working day": "Ngày làm việc cuối", "Lines": "Dòng hàng", "Logo": "Logo",
  "Lot code": "Mã lô", "Name": "Tên", "Note": "Ghi chú", "Number of cages": "Số lồng", "Opening quantity": "Số lượng đầu kỳ", "Paid at": "Ngày chi",
  "Password": "Mật khẩu", "Pay later": "Trả sau", "Payment": "Thanh toán", "Payments": "Thanh toán", "Period": "Kỳ", "Phone": "Số điện thoại",
  "Phone number": "Số điện thoại", "Photo": "Ảnh", "Photos": "Ảnh", "Pickup period": "Thời gian lấy hàng", "Plan member": "Người trong kế hoạch",
  "Plan responsible": "Người phụ trách", "Price": "Đơn giá", "Price cut amount": "Số tiền giảm giá", "Product": "Sản phẩm", "Product lines": "Dòng sản phẩm",
  "Purchase date": "Ngày mua", "Purchase request": "Yêu cầu mua", "Purpose": "Mục đích", "Quality claim": "Khiếu nại chất lượng", "Quantity": "Số lượng",
  "Raft": "Bè", "Reason": "Lý do", "Received at": "Thời gian nhận", "Receipt": "Phiếu nhập", "Refund": "Tiền hoàn", "Response": "Phản hồi", "Role": "Vai trò",
  "Sales order": "Đơn đặt hàng", "Seed lot": "Lô giống", "Shift invitations": "Lời mời làm ca", "Status": "Trạng thái", "Stock": "Tồn kho", "Substitute": "Người làm thay",
  "Tax code": "Mã số thuế", "To date": "Đến ngày", "Total": "Tổng tiền", "Total purchased": "Tổng tiền mua", "Total sales": "Tổng doanh số", "Type": "Loại",
  "Unit": "Đơn vị tính", "Unit code": "Mã đơn vị tính", "Unit price": "Đơn giá", "Units": "Đơn vị tính", "Username": "Tên đăng nhập", "Weighed at": "Giờ cân",
  "Weighed kg": "Kg cân", "Work date": "Ngày làm", "Work day plan": "Kế hoạch ngày", "Work plan": "Kế hoạch ngày", "Working zones": "Vùng làm việc", "Zone": "Vùng",
}).map(([key, label]) => [normalize(key), label]));

/** Names the screen sends by itself (sorting, filters, ids, tokens): a refusal of one of them is a fault of the screen, not of the user's input. */
const SCREEN_PARAMETERS: ReadonlySet<string> = new Set([
  "Action", "Client operation", "Counter", "Created", "Deduplication key", "Filter", "Filters", "Ids", "InvoiceCode", "itemIds", "Kind", "LaneNumbers",
  "Location token", "Mode", "Proposal", "replacementId", "Request", "RowVersion", "SalesOrderIds", "Scan attempt", "Search", "Section", "Sort", "Sort by",
  "Sort direction", "SortBy", "SortDir", "Source", "State", "vatRateId", "ZoneIds",
].map(normalize));

/** The Vietnamese label of a backend field name; "lines[2].quantity" reads "Số lượng (dòng 3)". Undefined when unknown. */
export function fieldLabel(field: string | undefined): string | undefined {
  if (!field) return undefined;
  const row = /^\w+\[(\d+)\]\.(.+)$/.exec(field);
  if (row) {
    const inner = fieldLabel(row[2]);
    return inner && `${inner} (dòng ${Number(row[1]) + 1})`;
  }
  return FIELD_LABELS[normalize(field.replace(/^\$\./, ""))];
}

/** True when the refused field is one the screen fills by itself. */
export function isScreenParameter(field: string | undefined): boolean {
  return !!field && SCREEN_PARAMETERS.has(normalize(field.replace(/^\$\./, "")));
}

export type FieldProblemLike = { field?: string; fields?: readonly string[]; hint?: string; detail?: string; message?: string };

/**
 * The sentence of a refused field (400 MSG-GEN-01): the backend's own Vietnamese hint when it wrote one, else the field(s) by their label on screen.
 * The sentence starts with `Ô “label”` so the screen can find and focus that field (see `namedFieldLabel`).
 */
export function invalidFieldText(problem: FieldProblemLike | undefined): string | undefined {
  if (!problem) return undefined;
  const hint = [problem.hint, problem.detail, problem.message].find(isVietnameseText);
  const names = [...new Set([problem.field, ...(problem.fields ?? [])].filter((name): name is string => !!name))];
  if (!hint && names.some(isScreenParameter) && names.every((name) => isScreenParameter(name) || !fieldLabel(name))) return SCREEN_FAULT_TEXT;
  const labels = [...new Set(names.map(fieldLabel).filter((label): label is string => !!label))];
  if (hint) return labels.length === 1 && !hint.toLowerCase().includes(labels[0].toLowerCase()) ? `Ô “${labels[0]}”: ${hint}` : hint;
  if (labels.length === 1) return `Ô “${labels[0]}” còn trống hoặc nhập chưa đúng. Hãy sửa ô này rồi thử lại.`;
  if (labels.length > 1) return `Các ô ${labels.map((label) => `“${label}”`).join(", ")} còn trống hoặc nhập chưa đúng. Hãy sửa các ô này rồi thử lại.`;
  return undefined;
}

/** The label a failure sentence points at (`Ô “Số lượng”…`), so the form can move the focus there. */
export function namedFieldLabel(message: string): string | undefined {
  return /^(?:Ô|Các ô) “([^”]+)”/.exec(message)?.[1]?.replace(/\s*\(dòng \d+\)$/, "");
}

/** Why one record of a bulk change (ngừng dùng / sử dụng lại nhiều dòng) was left as it was; follows "Tên bản ghi: ". */
export function bulkOutcomeText(code: string | null | undefined, message?: string | null): string {
  if (isVietnameseText(message)) return message;
  if (code === "MSG-GEN-09" || code === "MSG61") return "đang ở trạng thái khác (có thể đã được đổi trước đó) nên giữ nguyên.";
  if (code === "MSG06") return "vừa được người khác sửa. Bấm Tải lại rồi làm lại cho dòng này.";
  if (code === "MSG-GEN-06" || code === "MSG11") return "đang được dùng ở chứng từ khác nên chưa đổi được.";
  if (code === "MSG-GEN-08" || code === "MSG02") return "bạn không có quyền đổi bản ghi này.";
  return "chưa đổi được. Hãy mở bản ghi này để xem lại rồi thử riêng.";
}

/** What the permission the BFF checked lets a person do, as a verb of the refusal. */
const PERMISSION_VERBS: Readonly<Record<string, string>> = {
  View: "xem", LogsView: "xem", Mine: "xem", Create: "thêm mới", Edit: "sửa", Update: "sửa", LogsEdit: "ghi và sửa", AttendanceEdit: "sửa chấm công",
  Delete: "xóa", Export: "xuất tệp", Publish: "công bố", Correct: "đính chính", Respond: "phản hồi", Review: "duyệt", Approve: "duyệt", Submit: "gửi",
  Owner: "làm việc dành cho Chủ hợp tác xã",
};

/** 403: which right is missing when the BFF says it, and who can grant it. Always starts with "Bạn không có quyền" (see isPermissionDenied). */
export function permissionDeniedText(permission?: string): string {
  const verb = permission ? PERMISSION_VERBS[permission] : undefined;
  if (permission === "Owner") return "Bạn không có quyền làm việc này: chỉ Chủ hợp tác xã làm được.";
  return verb
    ? `Bạn không có quyền ${verb} ở chức năng này. Nếu cần, hãy nhờ Chủ hợp tác xã cấp quyền cho tài khoản của bạn.`
    : "Bạn không có quyền làm việc này, hoặc dữ liệu thuộc vùng bạn chưa được giao. Nếu cần, hãy nhờ Chủ hợp tác xã cấp quyền.";
}
