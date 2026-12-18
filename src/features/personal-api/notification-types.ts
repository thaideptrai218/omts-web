/**
 * Vietnamese name, "when it is sent" line and business group of every notification type the backend can offer in the
 * preferences (NotificationTypes.All). The backend's own names are English and are never shown: a type missing here
 * is listed as "Thông báo khác" under Hệ thống until it is added.
 */
export type NotificationGroup = "zone" | "farming" | "sales" | "purchasing" | "work" | "system";

export const notificationGroups: readonly { id: NotificationGroup; label: string }[] = [
  { id: "zone", label: "Vùng nuôi & môi trường nước" },
  { id: "farming", label: "Nuôi trồng & thu hoạch" },
  { id: "sales", label: "Bán hàng & thương lái" },
  { id: "purchasing", label: "Mua hàng & nhà cung cấp" },
  { id: "work", label: "Nhân sự & lịch làm việc" },
  { id: "system", label: "Hệ thống" },
];

type TypeText = { group: NotificationGroup; label: string; when: string };

export const notificationTypeTexts: Readonly<Record<string, TypeText>> = {
  // Vùng nuôi & môi trường nước
  WATER_ALERT: { group: "zone", label: "Cảnh báo nước", when: "Khi chỉ số nước của vùng vượt ngưỡng cho phép." },
  WATER_ALERT_WITHDRAWN: { group: "zone", label: "Thu hồi cảnh báo nước", when: "Khi lần đo gây cảnh báo được sửa hoặc hủy." },
  WATER_MEASUREMENT_OVERDUE: { group: "zone", label: "Nhắc đo nước", when: "Khi vùng đã quá hạn đo chỉ số nước." },
  ZONE_LICENSE_EXPIRY: { group: "zone", label: "Nhắc hạn giấy phép vùng", when: "Khi giấy phép vùng nuôi sắp hết hạn hoặc đã hết hạn." },
  COOPERATIVE_CERTIFICATION_EXPIRY: { group: "zone", label: "Nhắc hạn chứng nhận HTX", when: "Khi chứng nhận của hợp tác xã sắp hết hạn hoặc đã hết hạn." },

  // Nuôi trồng & thu hoạch
  NURSERY_RECORDED: { group: "farming", label: "Cập nhật ươm giống", when: "Khi quản lý vùng bắt đầu, sửa, hủy hoặc hoàn thành một đợt ươm." },
  CYCLE_SEEDING_COMPLETED: { group: "farming", label: "Hoàn thành thả giống", when: "Khi một bè thả giống xong, để bạn xem lại." },
  CULTIVATION_LOG_RECORDED: { group: "farming", label: "Nhật ký nuôi mới", when: "Khi có nhật ký chăm sóc mới cần xem." },
  LANE_DAMAGED: { group: "farming", label: "Làn bị hư hỏng", when: "Khi một làn của bè được báo hư hỏng." },
  LANE_OUT_OF_SERVICE: { group: "farming", label: "Làn ngừng sử dụng", when: "Khi một làn của bè được chuyển sang ngừng sử dụng." },
  LANE_PROGRESS_CHANGED: { group: "farming", label: "Sửa tiến độ làn", when: "Khi quản lý vùng sửa tay phần trăm đã thả hoặc đã thu của một làn." },
  CYCLE_CLOSE_REMINDER: { group: "farming", label: "Nhắc đóng chu kỳ nuôi", when: "Khi mọi làn đã thả của bè đều đã thu hoạch xong." },
  CYCLE_CLOSED: { group: "farming", label: "Chu kỳ nuôi đã đóng", when: "Khi một chu kỳ nuôi được đóng, kèm số liệu ngày đóng." },
  HARVEST_PLAN_ASSIGNED: { group: "farming", label: "Kế hoạch thu hoạch được giao", when: "Khi một kế hoạch thu hoạch được giao cho vùng bạn phụ trách." },
  HARVEST_PLAN_LANES_SKIPPED: { group: "farming", label: "Làn không thu theo kế hoạch", when: "Khi quản lý vùng báo không thu một số làn trong kế hoạch, kèm lý do." },
  HARVEST_PLAN_HANDED_OVER: { group: "farming", label: "Bàn giao kế hoạch thu hoạch", when: "Thông báo cũ, không còn gửi. Các tin đã nhận vẫn mở được." },
  HARVEST_LOT_RECORDED: { group: "farming", label: "Lô thu hoạch mới", when: "Khi có lô thu hoạch mới được ghi nhận." },
  HARVEST_LOT_AUTO_CLOSE_WARNING: { group: "farming", label: "Lô sắp tự đóng", when: "Khi một lô đang bán sẽ bị đóng ở lần kiểm tra cuối ngày tới." },

  // Bán hàng & thương lái
  NEW_ORDER: { group: "sales", label: "Đơn đặt hàng mới", when: "Khi có đơn đặt hàng mới." },
  PURCHASE_REQUEST_NEW: { group: "sales", label: "Yêu cầu mua mới", when: "Khi thương lái gửi yêu cầu mua hàng mới." },
  PURCHASE_REQUEST_CANCELLED: { group: "sales", label: "Thương lái hủy yêu cầu mua", when: "Khi thương lái hủy một yêu cầu mua." },
  PURCHASE_REQUEST_RESPONSE: { group: "sales", label: "Phản hồi yêu cầu mua", when: "Khi hợp tác xã nhận hoặc từ chối yêu cầu mua của bạn." },
  PURCHASE_REQUEST_RESPONDED: { group: "sales", label: "Kết quả yêu cầu mua", when: "Khi yêu cầu mua của bạn có kết quả." },
  PURCHASE_REQUEST_PROPOSAL: { group: "sales", label: "Đề xuất điều kiện khác", when: "Khi hợp tác xã đề xuất điều kiện khác cho yêu cầu mua của bạn." },
  PURCHASE_REQUEST_PROPOSAL_ANSWERED: { group: "sales", label: "Thương lái trả lời đề xuất", when: "Khi thương lái đồng ý hoặc từ chối điều kiện bạn đề xuất." },
  PURCHASE_REQUEST_COUNTERED: { group: "sales", label: "Thương lái đề xuất lại", when: "Khi thương lái trả lời đề xuất bằng điều kiện khác." },
  HARVEST_WEIGHING_SENT: { group: "sales", label: "Phiếu cân đã gửi", when: "Khi hợp tác xã cân xong lô của bạn và gửi phiếu cân để xác nhận." },
  HARVEST_WEIGHING_AGREED: { group: "sales", label: "Thương lái đồng ý phiếu cân", when: "Khi thương lái xác nhận phiếu cân." },
  HARVEST_WEIGHING_DISPUTED: { group: "sales", label: "Thương lái báo cân sai", when: "Khi thương lái báo có lồng cân sai trên phiếu cân." },
  HARVEST_WEIGHING_CLOSED: { group: "sales", label: "Phiếu cân đã chốt", when: "Khi hợp tác xã chốt phiếu cân thay bạn, kèm lý do." },
  HARVEST_WEIGHING_REOPENED: { group: "sales", label: "Mở lại phiếu cân", when: "Khi hợp tác xã mở lại phiếu cân đã chốt, kèm lý do." },
  SALE_COMPLETED: { group: "sales", label: "Hóa đơn bán mới", when: "Khi có hóa đơn bán hàng mới." },
  PENDING_SALE_STOPPED: { group: "sales", label: "Dừng bán cuối ngày", when: "Khi hệ thống dừng một đơn bán vì tiền chuyển khoản VietQR chưa về." },
  CUSTOMER_PAYMENT_TRANSACTION: { group: "sales", label: "Giao dịch thu tiền khách", when: "Khi có khoản khách trả, hoàn tiền hoặc hủy phiếu thu." },
  CUSTOMER_MONEY_OWED_BACK: { group: "sales", label: "Nợ trả lại khách", when: "Khi sửa hoặc hủy hóa đơn làm hợp tác xã nợ lại tiền khách." },
  SALES_RETURN_RECORDED: { group: "sales", label: "Phiếu trả hàng mới", when: "Khi có phiếu khách trả hàng mới." },
  QUALITY_CLAIM_NEW: { group: "sales", label: "Khiếu nại chất lượng mới", when: "Khi thương lái gửi khiếu nại chất lượng." },
  QUALITY_CLAIM_RESPONSE: { group: "sales", label: "Phản hồi khiếu nại", when: "Khi hợp tác xã trả lời khiếu nại chất lượng của bạn." },
  QUALITY_CLAIM_TRADER_ANSWER: { group: "sales", label: "Thương lái trả lời khiếu nại", when: "Khi thương lái chọn trả hàng, xin giảm giá hoặc trả lời đề nghị." },
  QUALITY_CLAIM_COOPERATIVE_ANSWER: { group: "sales", label: "Hợp tác xã trả lời giảm giá", when: "Khi hợp tác xã trả lời đề nghị giảm giá của bạn." },
  PROVENANCE_WITHDRAWN: { group: "sales", label: "Thu hồi thông tin nguồn gốc", when: "Khi thông tin nguồn gốc của lô bạn đã mua bị thu hồi." },
  TRACE_QR_SENT: { group: "sales", label: "Mã QR truy xuất", when: "Khi hợp tác xã gửi mã QR truy xuất nguồn gốc cho bạn." },
  TRADER_ACCESS_REQUESTED: { group: "sales", label: "Yêu cầu tài khoản thương lái", when: "Khi thương lái xin tài khoản từ Zalo Mini App." },
  TRADER_ACCESS_APPROVED: { group: "sales", label: "Tài khoản thương lái được duyệt", when: "Khi hợp tác xã duyệt yêu cầu tài khoản của bạn." },

  // Mua hàng & nhà cung cấp
  PURCHASE_RECEIPT_COMPLETED: { group: "purchasing", label: "Phiếu nhập hàng mới", when: "Khi một phiếu nhập hàng hoàn thành." },
  PURCHASE_RECEIPT_CANCELLED_ADVANCE: { group: "purchasing", label: "Trả trước nhà cung cấp sau khi hủy phiếu", when: "Khi hủy phiếu nhập làm nhà cung cấp còn nợ lại hợp tác xã." },
  SUPPLIER_TRANSACTION: { group: "purchasing", label: "Giao dịch với nhà cung cấp", when: "Khi có khoản trả nhà cung cấp, tiền nhận lại hoặc hủy phiếu chi." },
  SUPPLIER_SMS_BUDGET: { group: "purchasing", label: "Hạn mức tin nhắn nhà cung cấp", when: "Khi tin nhắn báo giao dịch nhà cung cấp dùng hết 80% hạn mức trong ngày." },

  // Nhân sự & lịch làm việc
  WORK_ASSIGNMENT: { group: "work", label: "Phân công công việc", when: "Khi bạn được giao một công việc." },
  WORK_PLAN_STAFF_RESPONDED: { group: "work", label: "Nhân viên trả lời phân công", when: "Khi nhân viên nhận hoặc từ chối công việc trong vùng bạn quản lý." },
  WORK_DAY_PLAN_INVITED: { group: "work", label: "Mời tham gia ngày làm", when: "Khi bạn được mời vào một kế hoạch ngày làm." },
  WORK_DAY_PLAN_UNSUCCESSFUL: { group: "work", label: "Lời mời ngày làm không thành", when: "Khi kế hoạch đã đủ người, đã chốt hoặc bạn trả lời quá hạn." },
  WORK_DAY_PLAN_CHANGED: { group: "work", label: "Ngày làm thay đổi", when: "Khi kế hoạch bạn tham gia bị hủy, đổi ngày, giờ, nơi làm hoặc chốt lại." },
  WORK_DAY_PLAN_ORDER: { group: "work", label: "Lệnh làm việc", when: "Khi kế hoạch ngày làm bạn phụ trách được chốt." },
  WORK_DAY_PLAN_STAFFING: { group: "work", label: "Tình trạng nhân sự ngày làm", when: "Khi kế hoạch bạn phụ trách đủ người, thiếu người hoặc lời mời hết hạn." },
  PURCHASE_SHIFT_INVITED: { group: "work", label: "Mời vào ca thu mua", when: "Khi bạn được mời vào một ca thu mua." },
  PURCHASE_SHIFT_ASSIGNED: { group: "work", label: "Được xếp vào ca thu mua", when: "Khi bạn được xếp vào một ca thu mua." },
  PURCHASE_SHIFT_RESPONDED: { group: "work", label: "Nhân viên trả lời ca thu mua", when: "Khi nhân viên nhận hoặc từ chối ca thu mua." },
  PURCHASE_SHIFT_CLOSED: { group: "work", label: "Ca thu mua đã đóng", when: "Khi ca thu mua bạn tham gia được đóng." },
  PURCHASE_SHIFT_CONFIRMED: { group: "work", label: "Ca thu mua đã xác nhận", when: "Khi ca thu mua bạn tham gia được xác nhận." },
  EMPLOYEE_REQUEST_NEW: { group: "work", label: "Yêu cầu mới của nhân viên", when: "Khi nhân viên gửi yêu cầu mới." },
  EMPLOYEE_LEAVE_REQUESTED: { group: "work", label: "Yêu cầu nghỉ phép", when: "Khi nhân viên xin nghỉ phép." },
  EMPLOYEE_LEAVE_REVIEWED: { group: "work", label: "Kết quả nghỉ phép", when: "Khi đơn nghỉ phép của bạn được duyệt hoặc từ chối." },
  EMPLOYEE_ACCOUNT_CREATED_VIA_ZALO: { group: "work", label: "Nhân viên có tài khoản qua Zalo", when: "Khi nhân viên liên kết Zalo trùng số điện thoại và được tạo tài khoản." },

  // Hệ thống
  ZALO_ZNS_AUTH_FAILED: { group: "system", label: "Lỗi kết nối Zalo", when: "Khi Zalo từ chối tài khoản gửi tin, lời mời ngày làm tạm dừng gửi." },
  STAFF_ACCOUNT_LOCK_REMINDER: { group: "system", label: "Nhắc kiểm tra tài khoản nhân viên", when: "Khi có tài khoản nhân viên cần xem lại để khóa." },
};

const unknownType: TypeText = { group: "system", label: "Thông báo khác", when: "Loại thông báo mới, chưa có mô tả." };

/** The Vietnamese text of a type; never the backend's English name. */
export function notificationTypeText(type: string): TypeText {
  return notificationTypeTexts[type] ?? unknownType;
}
