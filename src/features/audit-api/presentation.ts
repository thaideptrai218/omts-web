export const recordNames: Record<string, string> = { SupplierPayment: "Giao dịch nhà cung cấp", PurchaseReceipt: "Phiếu nhập", PurchaseReturn: "Phiếu trả hàng", FarmingZone: "Vùng nuôi", Raft: "Bè nuôi", RaftLane: "Làn nuôi", CultivationCycle: "Chu kỳ nuôi", CultivationLog: "Nhật ký nuôi", HarvestLot: "Lô thu hoạch", SeedingRecord: "Lần thả giống", WaterMeasurement: "Phép đo nước", Account: "Tài khoản", Employee: "Nhân viên", Supplier: "Nhà cung cấp", InputItem: "Vật tư", CooperativeCertification: "Chứng nhận HTX", ZoneComplianceDocument: "Giấy tờ vùng nuôi" };
export const actionNames: Record<string, string> = { Create: "Tạo mới", Created: "Tạo mới", Update: "Cập nhật", Updated: "Cập nhật", Edit: "Chỉnh sửa", Delete: "Xóa", Deleted: "Xóa", Remove: "Gỡ bỏ", Cancel: "Hủy", Cancelled: "Hủy", Complete: "Hoàn thành", Completed: "Hoàn thành", Correct: "Hiệu chỉnh", Corrected: "Hiệu chỉnh", Start: "Mở chu kỳ", Close: "Đóng chu kỳ", Resume: "Khôi phục sử dụng", Discontinue: "Ngừng sử dụng", StatusChanged: "Đổi trạng thái", ChangeStatus: "Đổi trạng thái" };
const values: Record<string, string> = { Payment: "Thanh toán nhà cung cấp", PaidBack: "Nhà cung cấp hoàn tiền", Cash: "Tiền mặt", BankTransfer: "Chuyển khoản", Open: "Đang nuôi", Closed: "Đã kết thúc", Draft: "Nháp", Completed: "Hoàn thành", Cancelled: "Đã hủy", Active: "Đang dùng", Inactive: "Ngừng dùng", InUse: "Đang dùng", Discontinued: "Ngừng dùng", ZONE_MANAGER: "Quản lý vùng", ACCOUNTANT: "Kế toán", AllZones: "Tất cả vùng", SpecificZone: "Một vùng" };
Object.assign(recordNames, { AccessGrant: "Phân quyền vùng", Cooperative: "Hồ sơ hợp tác xã", FarmingInputItem: "Vật tư", MaterialUsage: "Sử dụng vật tư", Role: "Vai trò", ZoneLicense: "Giấy phép vùng", WaterThreshold: "Ngưỡng chất lượng nước" });
// Record types written by the sales, harvest planning, nursery, labour and cash modules.
Object.assign(recordNames, {
  AttendanceSettingsVersion: "Thiết lập chấm công", CashAccount: "Tài khoản quỹ", Customer: "Khách hàng", CustomerPayment: "Phiếu thu khách hàng", HarvestPlan: "Kế hoạch thu hoạch",
  InputIssue: "Phiếu xuất vật tư", InputUnit: "Đơn vị tính", JobType: "Loại công việc", NurseryBatch: "Đợt ươm", Payroll: "Bảng lương", Product: "Sản phẩm", ProductCategory: "Nhóm sản phẩm",
  SalesInvoice: "Hóa đơn bán", SalesOrder: "Đơn đặt hàng", SalesReturn: "Phiếu trả hàng bán", WagePayment: "Phiếu chi lương", WorkAssignment: "Phân công làm việc",
});
Object.assign(actionNames, { Started: "Mở chu kỳ", Recorded: "Ghi nhận", Confirmed: "Xác nhận", Voided: "Hủy kết quả", Granted: "Cấp quyền", Registered: "Đăng ký", Updated: "Cập nhật", SeedingCompleted: "Hoàn thành thả giống", LanesChanged: "Thay đổi số làn", PhotosChanged: "Thay đổi ảnh bè", CoverPhotoChanged: "Thay đổi ảnh bìa", LogoChanged: "Thay đổi biểu trưng", Replaced: "Thay thế giấy tờ", DemoCredentialsSet: "Cập nhật tài khoản thử nghiệm" });
export const auditAction = (action: string) => actionNames[action] ?? actionNames[action.split(".").at(-1) ?? ""] ?? "Ghi nhận thao tác";
type Format = "money" | "date" | "text" | "number";
const fields: Record<string, [string, Format]> = {
  kind: ["Loại giao dịch", "text"], amount: ["Số tiền", "money"], paymentDate: ["Ngày giao dịch", "date"], method: ["Phương thức", "text"], bankReference: ["Mã giao dịch ngân hàng", "text"], note: ["Ghi chú", "text"], notes: ["Ghi chú", "text"], reason: ["Lý do", "text"], cancelReason: ["Lý do hủy", "text"],
  name: ["Tên", "text"], fullName: ["Họ và tên", "text"], displayName: ["Tên hiển thị", "text"], code: ["Mã hồ sơ", "text"], supplierName: ["Nhà cung cấp", "text"], receiptDate: ["Ngày nhập", "date"], total: ["Tổng tiền", "money"], unitPrice: ["Đơn giá", "money"], quantity: ["Số lượng", "number"],
  role: ["Vai trò", "text"], zoneCode: ["Mã vùng", "text"], zoneName: ["Vùng nuôi", "text"], scope: ["Phạm vi vùng", "text"],
  // Cooperative profile (Hồ sơ hợp tác xã).
  shortName: ["Tên viết tắt", "text"], taxCode: ["Mã số thuế", "text"], yearEstablished: ["Năm thành lập", "text"], officeAddress: ["Địa chỉ trụ sở", "text"], website: ["Website", "text"], socialLink: ["Liên kết mạng xã hội", "text"],
  introductionVi: ["Giới thiệu (tiếng Việt)", "text"], introductionEn: ["Giới thiệu (tiếng Anh)", "text"], legalRepresentative: ["Người đại diện pháp luật", "text"], businessLines: ["Ngành nghề kinh doanh", "text"],
  startDate: ["Ngày bắt đầu", "date"], closeDate: ["Ngày kết thúc", "date"], expectedHarvestDate: ["Ngày thu hoạch dự kiến", "date"], expectedSeedQuantity: ["Lượng giống dự kiến", "number"], targetYieldKg: ["Sản lượng mục tiêu (kg)", "number"], harvestDate: ["Ngày thu hoạch", "date"], cageCount: ["Số lồng", "number"], estimatedKg: ["Sản lượng ước tính (kg)", "number"], visitDate: ["Ngày kiểm tra", "date"], status: ["Trạng thái", "text"], phoneNumber: ["Số điện thoại", "text"], email: ["Email", "text"], address: ["Địa chỉ", "text"], laneCount: ["Số làn", "number"],
};
function snapshot(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") { try { return snapshot(JSON.parse(raw)); } catch { return {}; } }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([key]) => key.length > 0).map(([key, value]) => [key[0].toLowerCase() + key.slice(1), value]));
}
function display(value: unknown, kind: Format): string {
  if (value == null || value === "") return "Chưa có";
  if (typeof value === "number") return value.toLocaleString("vi-VN") + (kind === "money" ? " đồng" : "");
  if (typeof value === "boolean") return value ? "Có" : "Không";
  if (Array.isArray(value)) return value.every((item) => typeof item === "string" || typeof item === "number") ? (value.length ? value.join(", ") : "Chưa có") : "Không có thông tin hiển thị";
  if (typeof value !== "string") return "Không có thông tin hiển thị";
  if (kind === "date" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10).split("-").reverse().join("/");
  return values[value] ?? value;
}
/** Internal references and bookkeeping that are never shown: ids, row versions, files, tokens and secrets. */
const internalKey = /(^id$|Ids?$|version|url$|key$|token|secret|hash|password)/i;
/** A field with no listed label is still shown, under its own name in words ("shortName" → "Short name"), so a change never goes missing from the log. */
const humanize = (key: string) => { const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase(); return words[0].toUpperCase() + words.slice(1); };
const isPlain = (value: unknown) => value == null || typeof value !== "object" || Array.isArray(value) && value.every((item) => typeof item === "string" || typeof item === "number");
const changed = (previous: Record<string, unknown>, current: Record<string, unknown>, key: string) =>
  (key in previous || key in current) && JSON.stringify(previous[key] ?? null) !== JSON.stringify(current[key] ?? null);
/** The changed business fields: the listed ones first, with their label and format, then any other plain field that changed; never raw JSON, internal IDs or versions. */
export function importantChanges(before: unknown, after: unknown) {
  const previous = snapshot(before), current = snapshot(after);
  const listed = Object.entries(fields).filter(([key]) => changed(previous, current, key)).map(([key, [label, kind]]) => ({ label, before: display(previous[key], kind), after: display(current[key], kind) }));
  const others = [...new Set([...Object.keys(previous), ...Object.keys(current)])]
    .filter((key) => !(key in fields) && !internalKey.test(key) && isPlain(previous[key]) && isPlain(current[key]) && changed(previous, current, key))
    .map((key) => ({ label: humanize(key), before: display(previous[key], "text"), after: display(current[key], "text") }));
  return [...listed, ...others];
}
export const auditTime = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "medium" }).format(new Date(value));
/** An action as the filter lists it: the verb alone repeats across record types ("Ghi nhận"), so the record it belongs to comes first. */
export function actionOptionLabel(action: string) {
  const [type, verb] = action.includes(".") ? [action.slice(0, action.indexOf(".")), action.slice(action.indexOf(".") + 1)] : ["", action];
  const name = type ? recordNames[type] ?? type : "";
  return name ? `${name} · ${actionNames[verb] ?? auditAction(action)}` : actionNames[verb] ?? auditAction(action);
}
/** The log is kept 5 years and the backend refuses a longer period, so "all time" asks for the longest period it accepts (two days of margin for the clock). */
export function longestAuditFrom(now = new Date()) {
  const from = new Date(now.getFullYear() - 5, now.getMonth(), now.getDate() + 2);
  return `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(from.getDate()).padStart(2, "0")}`;
}
