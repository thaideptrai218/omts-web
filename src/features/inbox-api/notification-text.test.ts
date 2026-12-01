import { describe, expect, it } from "vitest";
import { categorizedTypes, categoryOf } from "./notification-kinds";
import { neutralNotificationText, notificationText, typeWording } from "./notification-text";

const fallback = { title: "Historical", body: "Original text" };
const sentence = (text: string) => ({ text });
const planAt = "2026-11-14T06:00:00+07:00";

/** Every notification type of the backend (`NotificationTypes.All` and the trader message types), as the registry lists them. */
const backendTypes = ["WORK_ASSIGNMENT", "NEW_ORDER", "TRACE_QR_SENT", "WORK_PLAN_STAFF_RESPONDED", "PURCHASE_SHIFT_INVITED", "PURCHASE_SHIFT_ASSIGNED", "PURCHASE_SHIFT_RESPONDED", "PURCHASE_SHIFT_CLOSED",
  "PURCHASE_SHIFT_CONFIRMED", "EMPLOYEE_LEAVE_REQUESTED", "EMPLOYEE_LEAVE_REVIEWED", "PURCHASE_REQUEST_RESPONDED", "WATER_ALERT", "WATER_ALERT_WITHDRAWN", "WATER_MEASUREMENT_OVERDUE", "ZONE_LICENSE_EXPIRY",
  "COOPERATIVE_CERTIFICATION_EXPIRY", "STAFF_ACCOUNT_LOCK_REMINDER", "EMPLOYEE_LOGIN_CODE", "EMPLOYEE_REQUEST_NEW", "PURCHASE_REQUEST_NEW", "PURCHASE_REQUEST_CANCELLED", "PURCHASE_REQUEST_RESPONSE",
  "PURCHASE_REQUEST_PROPOSAL", "PURCHASE_REQUEST_PROPOSAL_ANSWERED", "PURCHASE_REQUEST_COUNTERED", "CYCLE_SEEDING_COMPLETED", "HARVEST_LOT_RECORDED", "LANE_DAMAGED", "LANE_OUT_OF_SERVICE", "LANE_PROGRESS_CHANGED",
  "NURSERY_RECORDED", "HARVEST_LOT_AUTO_CLOSE_WARNING", "CYCLE_CLOSE_REMINDER", "CYCLE_CLOSED", "PURCHASE_RECEIPT_COMPLETED", "PURCHASE_RECEIPT_CANCELLED_ADVANCE", "SUPPLIER_TRANSACTION", "SUPPLIER_SMS_BUDGET",
  "CULTIVATION_LOG_RECORDED", "SALE_COMPLETED", "PENDING_SALE_STOPPED", "CUSTOMER_PAYMENT_TRANSACTION", "PROVENANCE_WITHDRAWN", "HARVEST_PLAN_ASSIGNED", "HARVEST_PLAN_LANES_SKIPPED", "HARVEST_PLAN_HANDED_OVER",
  "WORK_DAY_PLAN_INVITED", "WORK_DAY_PLAN_UNSUCCESSFUL", "WORK_DAY_PLAN_CHANGED", "WORK_DAY_PLAN_ORDER", "ZALO_ZNS_AUTH_FAILED", "EMPLOYEE_ACCOUNT_CREATED_VIA_ZALO", "WORK_DAY_PLAN_STAFFING", "CUSTOMER_MONEY_OWED_BACK", "TRADER_ACCESS_REQUESTED", "TRADER_ACCESS_APPROVED", "QUALITY_CLAIM_NEW", "QUALITY_CLAIM_RESPONSE", "SALES_RETURN_RECORDED",
  "SALES_INVOICE_MESSAGE", "SALES_INVOICE_CANCELLED_MESSAGE"];

type Case = { type: string; code: string; params: unknown; title: string; body: string[]; refs?: [string, string][]; serverTitle?: string };
const cases: Case[] = [
  { type: "WATER_ALERT", code: "MSG-WATER-03", params: { corrected: false, zone_name: "Vùng A", raft_code: "B1", measurement_time: "2026-11-25T08:05:00+07:00",
    values_outside: [{ indicator: "PH", value: 9, unit: null, direction: "High", min: 7, max: 8.5 }] }, title: "Cảnh báo chất lượng nước", body: ["Vùng Vùng A, bè B1", "pH 9 cao hơn ngưỡng cho phép (7–8,5)"] },
  { type: "WATER_ALERT_WITHDRAWN", code: "MSG-WATER-04", params: { zone_name: "Vùng A", measurement_time: "2026-11-25T08:05:00+07:00", user_name: "Lan", corrected_or_voided: "voided", reason: "Đo nhầm bè" },
    title: "Cảnh báo nước đã được rút lại", body: ["Lan đã hủy phép đo", "Lý do: Đo nhầm bè."] },
  { type: "WATER_MEASUREMENT_OVERDUE", code: "MSG-WATER-06", params: { zone_name: "Vùng A", last_date: "2026-10-01" }, title: "Nhắc đo nước", body: ["01/10/2026"] },
  { type: "ZONE_LICENSE_EXPIRY", code: "MSG-FARM-01", params: { document_type: "AQUACULTURE_LICENSE", document_number: "GP01", zone_codes: ["KV1"], expiry_date: "2026-12-01", days: 5 }, title: "Giấy phép sắp hết hạn", body: ["GP01", "còn 5 ngày"] },
  { type: "ZONE_LICENSE_EXPIRY", code: "MSG-FARM-02", params: { document_type: "OTHER", document_number: "GP02", zone_codes: [], expiry_date: "2026-11-01" }, title: "Giấy phép đã hết hạn", body: ["đã hết hạn ngày 01/11/2026"] },
  { type: "COOPERATIVE_CERTIFICATION_EXPIRY", code: "MSG-FARM-01", params: { certification_name: "VietGAP", certification_number: "VG1", expiry_date: "2026-12-01", days: 3 }, title: "Chứng nhận HTX sắp hết hạn", body: ["VG1"] },
  { type: "CYCLE_SEEDING_COMPLETED", code: "MSG-CYCLE-02", params: { raft_code: "B1", seeded_count: 4, lane_count: 5 }, title: "Đã hoàn thành thả giống", body: ["Bè B1", "4/5 làn"], refs: [["raft", "B1"]] },
  { type: "CULTIVATION_LOG_RECORDED", code: "MSG-CYCLE-04", params: { raft_code: "B1", visit_date: "2026-11-20" }, title: "Đã ghi nhật ký nuôi", body: ["20/11/2026"], refs: [["raft", "B1"]] },
  { type: "CYCLE_CLOSED", code: "MSG-CYCLE-06", params: { raft_code: "B1", close_date: "2026-11-20", closed_early: true, lane_numbers: [2, 3], seed_quantity: 12000, seed_unit: "con", kg_harvested: 1250.5, days: 90 },
    title: "Đã đóng chu kỳ nuôi", body: ["đóng sớm, luống chưa thu: 2, 3", "12.000 con", "1.250,5 kg", "90"] },
  { type: "CYCLE_CLOSE_REMINDER", code: "MSG-CYCLE-08", params: { raft_code: "B1" }, title: "Nhắc đóng chu kỳ nuôi", body: ["Bè B1"] },
  { type: "HARVEST_LOT_RECORDED", code: "MSG-HARVEST-01", params: { raft_code: "B1", harvest_date: "2026-11-20", lot_code: "LTH000001", cage_count: 30, estimated_kg: 900, plan_code: "KHT000002" },
    title: "Đã ghi nhận thu hoạch", body: ["lô LTH000001", "30 lồng", "900 kg", "KHT000002"], refs: [["harvestLot", "LTH000001"], ["raft", "B1"], ["harvestPlan", "KHT000002"]] },
  { type: "HARVEST_LOT_AUTO_CLOSE_WARNING", code: "MSG-HARVEST-05", params: { lot_code: "LTH000001", raft_code: "B1", close_date: "2026-11-30" }, title: "Lô thu hoạch sắp tự đóng", body: ["LTH000001", "30/11/2026"] },
  { type: "HARVEST_PLAN_ASSIGNED", code: "MSG-PLAN-05", params: { plan_code: "KHT000001", zone_code: "Z1", planned_at: planAt, line_count: 3 }, title: "Kế hoạch thu hoạch đã chốt", body: ["KHT000001", "vùng Z1", "14/11/2026 06:00", "3 bè"], refs: [["harvestPlan", "KHT000001"]] },
  { type: "HARVEST_PLAN_LANES_SKIPPED", code: "MSG-PLAN-06", params: { plan_code: "KHT000001", raft_code: "B1", lane_numbers: [2, 3], reason: "Hàu chưa đủ cỡ" }, title: "Luống không thu theo kế hoạch",
    body: ["Kế hoạch KHT000001, bè B1: luống 2, 3 không thu. Lý do: Hàu chưa đủ cỡ."] },
  { type: "PURCHASE_RECEIPT_COMPLETED", code: "MSG-PURCHASE-01", params: { user_name: "Lan", receipt_code: "PN000005", supplier_name: "NCC An", line_count: 2, total_amount: 1250000 }, title: "Phiếu nhập đã hoàn thành",
    body: ["Lan đã hoàn thành phiếu PN000005", "NCC An", "1.250.000 ₫"], refs: [["purchaseReceipt", "PN000005"]] },
  { type: "SUPPLIER_TRANSACTION", code: "MSG-PURCHASE-04", params: { user_name: "Lan", transaction_kind: "PaymentCancelled", payment_code: "TT000012", amount: 500000, supplier_name: "NCC An", debt_amount: -200000 },
    title: "Đã hủy thanh toán nhà cung cấp", body: ["TT000012", "500.000 ₫", "HTX đã trả trước cho NCC An 200.000 ₫"], refs: [["supplierPayment", "TT000012"]] },
  { type: "PURCHASE_RECEIPT_CANCELLED_ADVANCE", code: "MSG-PURCHASE-08", params: { user_name: "Lan", receipt_code: "PN000005", supplier_name: "NCC An", advance_amount: 300000 }, title: "Có khoản trả trước sau khi hủy phiếu", body: ["300.000 ₫"] },
  { type: "SUPPLIER_SMS_BUDGET", code: "MSG-PURCHASE-11", params: { sent_count: 40, daily_budget: 50, percent: 80 }, title: "Sắp hết ngân sách tin nhắn thanh toán", body: ["40/50", "80%"] },
  { type: "PURCHASE_REQUEST_NEW", code: "MSG-SALE-01", params: { customer_name: "Thương lái Bình", requested_cages: 20, product_name: "Hàu thịt", pickup_date: "2026-12-02", note: "Lấy buổi sáng." }, title: "Yêu cầu mua hàng mới",
    body: ["Thương lái Bình muốn mua 20 lồng Hàu thịt", "02/12/2026", "Lấy buổi sáng."] },
  { type: "PURCHASE_REQUEST_CANCELLED", code: "MSG-SALE-02", params: { customer_name: "Thương lái Bình", request_date: "2026-11-28", requested_cages: 20, product_name: "Hàu thịt", reason: null }, title: "Thương lái hủy yêu cầu mua", body: ["28/11/2026"] },
  { type: "PURCHASE_REQUEST_RESPONSE", code: "MSG-SALE-03", params: { cooperative_short_name: "HTX Vân Đồn", requested_cages: 20, product_name: "Hàu thịt", accepted: true, accepted_cages: 15, pickup_date: "2026-12-02", pay_later: true },
    title: "Yêu cầu mua đã được chấp nhận", body: ["15 lồng", "trả sau"] },
  { type: "PURCHASE_REQUEST_RESPONSE", code: "MSG-SALE-03", params: { cooperative_short_name: "HTX Vân Đồn", requested_cages: 20, product_name: "Hàu thịt", accepted: false, note: "Hết hàng." }, title: "Yêu cầu mua bị từ chối", body: ["Hết hàng."] },
  { type: "PURCHASE_REQUEST_RESPONSE", code: "MSG-ORDER-04", params: { cooperative_short_name: "HTX Vân Đồn", order_code: "DH000009", pickup_at: planAt }, title: "Yêu cầu mua đã được đặt hàng", body: ["DH000009", "14/11/2026 06:00"], refs: [["salesOrder", "DH000009"]] },
  { type: "PURCHASE_REQUEST_PROPOSAL", code: "MSG-SALE-27", params: { cooperative_short_name: "HTX Vân Đồn", requested_cages: 20, product_name: "Hàu thịt", proposed_cages: 10, proposed_price_per_kg: 90000 }, title: "HTX đề xuất điều kiện khác", body: ["90.000 ₫/kg"] },
  { type: "PURCHASE_REQUEST_PROPOSAL_ANSWERED", code: "MSG-SALE-28", params: { customer_name: "Bình", request_code: "YC000003", proposed_cages: 10, proposed_price_per_kg: 90000, agreed: true }, title: "Thương lái đồng ý điều kiện đề xuất", body: ["YC000003"] },
  { type: "PURCHASE_REQUEST_PROPOSAL_ANSWERED", code: "MSG-SALE-29", params: { customer_name: "Bình", request_code: "YC000003", agreed: false, reason: "Giá cao." }, title: "Thương lái từ chối điều kiện đề xuất", body: ["Giá cao."] },
  { type: "PURCHASE_REQUEST_COUNTERED", code: "MSG-SALE-30", params: { customer_name: "Bình", request_code: "YC000003", cages: 12, price_per_kg: 85000, pickup_date: "2026-12-03" }, title: "Thương lái đề nghị điều kiện khác", body: ["12 lồng", "85.000 ₫/kg", "03/12/2026"] },
  { type: "SALE_COMPLETED", code: "MSG-SALE-08", params: { user_name: "Lan", total_kg: 120.5, customer_name: "a walk-in customer", total_amount: 3000000, invoice_code: "HD000123", payment_term: "Pay later" }, title: "Có hóa đơn bán mới",
    body: ["120,5 kg cho khách lẻ", "3.000.000 ₫", "HD000123", "trả sau"], refs: [["salesInvoice", "HD000123"]] },
  { type: "CUSTOMER_MONEY_OWED_BACK", code: "MSG-SALE-18", params: { user_name: "Lan", action_text: "cancelled", invoice_code: "HD000123", customer_name: "Bình", owed_back_amount: 400000 }, title: "HTX cần hoàn tiền cho khách",
    body: ["đã hủy hóa đơn HD000123", "400.000 ₫"] },
  { type: "PENDING_SALE_STOPPED", code: "MSG-SALE-24", params: { invoice_code: "HD000124", total_amount: 700000, cash_amount: 200000 }, title: "Đơn bán bị dừng cuối ngày", body: ["HD000124", "700.000 ₫", "200.000 ₫"] },
  { type: "CUSTOMER_PAYMENT_TRANSACTION", code: "MSG-DEBT-03", params: { user_name: "Lan", transaction_kind: "Payment", payment_code: "PT000005", amount: 1000000, customer_name: "Bình", debt_amount: 500000 }, title: "Khách đã thanh toán",
    body: ["Lan đã ghi nhận phiếu thu PT000005, 1.000.000 ₫ của khách Bình", "Khách Bình còn nợ 500.000 ₫"], refs: [["customerPayment", "PT000005"]] },
  { type: "CUSTOMER_PAYMENT_TRANSACTION", code: "MSG-DEBT-03", params: { user_name: "Lan", transaction_kind: "PaidBack", payment_code: "PT000006", amount: 100000, customer_name: null, debt_amount: null }, title: "Đã trả lại tiền cho khách",
    body: ["phiếu chi trả lại khách PT000006", "không gắn hồ sơ khách hàng"] },
  { type: "CUSTOMER_PAYMENT_TRANSACTION", code: "MSG-DEBT-03", params: { user_name: "Lan", transaction_kind: "Confirmations", confirmed_codes: ["PT1", "PT2"], confirmed_count: 2, confirmed_more_count: 0, confirmed_amount: 300000,
    cancelled_codes: [], cancelled_count: 0, cancelled_more_count: 0, cancelled_amount: 0, debts: [], debts_more_count: 0 }, title: "Xác nhận thanh toán của khách",
    body: ["đã xác nhận 2 phiếu (PT1, PT2), tổng 300.000 ₫", "Công nợ khách hàng không thay đổi."], refs: [["customerPayment", "PT1"], ["customerPayment", "PT2"]] },
  { type: "QUALITY_CLAIM_NEW", code: "MSG-CLAIM-01", params: { customer_name: "Bình", invoice_code: "HD000123", description_start: "Hàu chết nhiều" }, title: "Khiếu nại chất lượng mới", body: ["Hàu chết nhiều."] },
  { type: "QUALITY_CLAIM_RESPONSE", code: "MSG-CLAIM-02", params: { cooperative_short_name: "HTX", invoice_code: "HD000123", result: "Accepted", offer: "PriceCut", offer_amount: 200000, note: null, cooperative_phone: "0901234567" },
    title: "Khiếu nại đã được chấp nhận", body: ["giảm 200.000 ₫", "0901234567"] },
  { type: "SALES_RETURN_RECORDED", code: "MSG-CLAIM-05", params: { user_name: "Lan", return_code: "TL000002", invoice_code: "HD000123", customer_name: "Bình", return_value: 600000, back_for_sale_kg: 10, discarded_kg: 2.5, debt_amount: -100000 },
    title: "Có phiếu trả hàng bán", body: ["TL000002", "10 kg nhập lại để bán, 2,5 kg bỏ", "HTX đang nợ khách Bình 100.000 ₫"], refs: [["salesReturn", "TL000002"], ["salesInvoice", "HD000123"]] },
  { type: "PROVENANCE_WITHDRAWN", code: "MSG-TRACE-05", params: { cooperative_short_name: "HTX", lot_code: "LTH000001", invoice_codes: ["HD1", "HD2"], cooperative_phone: null }, title: "Thông tin nguồn gốc đã thu hồi", body: ["LTH000001", "HD1, HD2"] },
  { type: "STAFF_ACCOUNT_LOCK_REMINDER", code: "MSG-LABOR-02", params: { employee_name: "Hoa", last_working_day: "2026-11-15", username: "hoa" }, title: "Nhắc khóa tài khoản nhân viên", body: ["Hoa đã thôi làm việc sau ngày 15/11/2026"] },
  { type: "EMPLOYEE_LOGIN_CODE", code: "MSG-LABOR-08", params: { employee_name: "Hoa", code: "123456", expiry_time: planAt, phone_number: "0901234567" }, title: "Mã đăng nhập của nhân viên", body: ["123456", "14/11/2026 06:00"] },
  { type: "EMPLOYEE_LOGIN_CODE", code: "MSG-LABOR-19", params: { employee_name: "Hoa", reason: "TooManyWrongEntries" }, title: "Mã đăng nhập đã bị hủy", body: ["5 lần nhập sai"] },
  { type: "EMPLOYEE_REQUEST_NEW", code: "MSG-LABOR-23", params: { employee_name: "Hoa", request_text: "for leave from 01/12/2026 to 03/12/2026", reason: "Việc nhà" }, title: "Yêu cầu mới của nhân viên",
    body: ["Hoa gửi yêu cầu nghỉ phép từ 01/12/2026 đến 03/12/2026. Lý do: Việc nhà."] },
  { type: "EMPLOYEE_REQUEST_NEW", code: "MSG-LABOR-23", params: { employee_name: "Hoa", request_text: "for a missed check-in on 01/12/2026 at 07:30", reason: "Quên chấm" }, title: "Yêu cầu mới của nhân viên", body: ["bổ sung giờ vào ngày 01/12/2026 lúc 07:30"] },
  // The notices without parameters: one finished sentence under the generic code.
  { type: "NURSERY_RECORDED", code: "MINI_APP_NOTIFICATION", params: sentence("Nursery batch NU000001 started in zone KV1: 5000 pieces."), title: "Đã bắt đầu ươm giống", body: ["NU000001", "vùng KV1", "5.000 con"] },
  { type: "NURSERY_RECORDED", code: "MINI_APP_NOTIFICATION", params: sentence("Nursery batch NU000001 in zone KV1 was cancelled: nhập nhầm. The pieces are back in the stock."), title: "Đã hủy đợt ươm giống", body: ["nhập nhầm."] },
  { type: "NURSERY_RECORDED", code: "MINI_APP_NOTIFICATION", params: sentence("Nursery batch NU000001 in zone KV1 is done: about 4500 of 5000 pieces survived (counted by eye) and are ready to be seeded."), title: "Đã hoàn thành ươm giống", body: ["4.500/5.000 con"] },
  { type: "NURSERY_RECORDED", code: "MINI_APP_NOTIFICATION", params: sentence("Nursery batch NU000001 in zone KV1 was closed: 300 pieces left were written off as an estimated loss (nước đục)."), title: "Đã đóng đợt ươm giống", body: ["300 con", "(nước đục)"] },
  { type: "NURSERY_RECORDED", code: "MINI_APP_NOTIFICATION", params: sentence("Nursery batch NU000001 in zone KV1: survivors corrected from 4500 to 4200 pieces (đếm lại)."), title: "Đã sửa số con còn sống", body: ["từ 4.500 thành 4.200 con", "Lý do: đếm lại."] },
  { type: "NURSERY_RECORDED", code: "MINI_APP_NOTIFICATION", params: sentence("Nursery batch NU000001 in zone KV1 was edited: 5200 pieces."), title: "Đã sửa đợt ươm giống", body: ["5.200 con"] },
  { type: "LANE_DAMAGED", code: "MINI_APP_NOTIFICATION", params: sentence("Raft B1, lane 3 is reported damaged: dây đứt. Seeding and harvest on it are blocked until it is repaired."), title: "Luống bị hư hỏng",
    body: ["Bè B1, luống 3 được báo hư hỏng: dây đứt."], refs: [["raft", "B1"]] },
  { type: "LANE_OUT_OF_SERVICE", code: "MINI_APP_NOTIFICATION", params: sentence("Raft B1, lane 3 is out of service: hỏng nặng. The seed on it is recorded as lost."), title: "Luống ngừng sử dụng", body: ["hỏng nặng.", "Giống trên luống được ghi là mất."] },
  { type: "LANE_PROGRESS_CHANGED", code: "MINI_APP_NOTIFICATION", params: sentence("Raft B1, lane 3: seeded 50% to 80%, harvested not entered to 10% (nhập lại)."), title: "Đã chỉnh tiến độ luống",
    body: ["thả giống 50% → 80%; thu hoạch chưa nhập → 10%", "Lý do: nhập lại."] },
  { type: "TRADER_ACCESS_REQUESTED", code: "MINI_APP_NOTIFICATION", params: sentence("Nguyễn Văn Bình (090****567) asks for a trader account from the Zalo Mini App."), title: "Yêu cầu tài khoản thương lái",
    body: ["Nguyễn Văn Bình (090****567) xin cấp tài khoản thương lái"] },
  { type: "TRADER_ACCESS_APPROVED", code: "MINI_APP_NOTIFICATION", params: sentence("The cooperative approved your trader account. Open OMTS from Zalo to start."), title: "Tài khoản thương lái đã được duyệt", body: ["HTX đã duyệt tài khoản thương lái của bạn"] },
  // Notices already written in Vietnamese are shown as the backend wrote them.
  { type: "WORK_DAY_PLAN_INVITED", code: "MINI_APP_NOTIFICATION", params: sentence("Kế hoạch thu hoạch KNL000003 ngày 02/12/2026, bè B1: bạn được mời tham gia."), title: "Lời mời làm việc", serverTitle: "Lời mời làm việc", body: ["KNL000003", "bạn được mời tham gia"] },
  { type: "WORK_DAY_PLAN_STAFFING", code: "MINI_APP_NOTIFICATION", params: sentence("Kế hoạch thu hoạch KNL000003 đã đủ người (4/4)."), title: "Kế hoạch ngày làm: Đã đủ người", serverTitle: "Kế hoạch ngày làm: Đã đủ người", body: ["đã đủ người (4/4)"] },
  { type: "ZALO_ZNS_AUTH_FAILED", code: "MINI_APP_NOTIFICATION", params: sentence("Zalo từ chối token OA, hãy cập nhật."), title: "Zalo ZNS mất kết nối — cập nhật token OA", body: ["Zalo từ chối token OA"] },
  { type: "EMPLOYEE_ACCOUNT_CREATED_VIA_ZALO", code: "MINI_APP_NOTIFICATION", params: sentence("Tài khoản nhân viên được tạo qua Zalo: Lan, SĐT 09****12."), title: "Tài khoản nhân viên được tạo qua Zalo", body: ["Lan, SĐT 09****12"] },
  { type: "WORK_DAY_PLAN_ORDER", code: "MINI_APP_NOTIFICATION", params: sentence("Kế hoạch KNL000003 ngày 02/12/2026, bè B1: hãy có mặt lúc 07:00."), title: "Lệnh làm việc KNL000003", serverTitle: "Lệnh làm việc KNL000003", body: ["KNL000003", "hãy có mặt lúc 07:00"] },
  { type: "WORK_DAY_PLAN_UNSUCCESSFUL", code: "MINI_APP_NOTIFICATION", params: sentence("Kế hoạch KNL000003 đã đủ người nên lời mời không thành công."), title: "Lời mời không thành công", serverTitle: "Lời mời không thành công", body: ["lời mời không thành công"] },
  { type: "WORK_DAY_PLAN_CHANGED", code: "MINI_APP_NOTIFICATION", params: sentence("Kế hoạch KNL000003 đã chốt lịch."), title: "Lịch đã chốt", serverTitle: "Lịch đã chốt", body: ["đã chốt lịch"] },
  { type: "PURCHASE_SHIFT_RESPONDED", code: "MINI_APP_NOTIFICATION", params: sentence("YC000003: Hoa đồng ý. Đã đủ 3/3 người."), title: "Nhân viên phản hồi ca làm", body: ["Hoa đồng ý"] },
];

describe("notification wording", () => {
  it.each(cases.map((c, index) => [`${c.type} ${c.code} #${index}`, c] as const))("words %s in Vietnamese from its parameters", (_name, c) => {
    const result = notificationText(c.code, c.params, { title: c.serverTitle ?? "English title", body: "English body" }, { type: c.type });
    expect(result, "parameters were not accepted").toBeDefined();
    expect(result!.title).toBe(c.title);
    for (const part of c.body) expect(result!.body).toContain(part);
    expect(`${result!.title} ${result!.body}`).not.toMatch(/English|Nursery|Raft |lane |invoice |cages|asks for/);
    expect(result!.references?.map((r) => [r.kind, r.code]) ?? []).toEqual(expect.arrayContaining(c.refs ?? []));
  });

  it("names the button of a money voucher after what it is", () => {
    const paid = notificationText("MSG-DEBT-03", { user_name: "Lan", transaction_kind: "PaidBack", payment_code: "PT1", amount: 1, customer_name: "Bình", debt_amount: 0 }, fallback, { type: "CUSTOMER_PAYMENT_TRANSACTION" });
    expect(paid?.references).toEqual([{ kind: "customerPayment", code: "PT1", action: "Mở phiếu chi" }]);
  });

  it("knows every backend notification type, with a title and a plain sentence", () => {
    expect(backendTypes.filter((type) => !typeWording[type])).toEqual([]);
    expect(Object.keys(typeWording).filter((type) => !backendTypes.includes(type))).toEqual([]);
    for (const type of backendTypes) expect(typeWording[type].title.length).toBeGreaterThan(3);
  });

  it("never gives a known type the neutral text, whatever its message code or parameters", () => {
    for (const type of backendTypes) {
      for (const [code, params] of [["MSG-UNKNOWN-99", {}], ["MSG-SALE-08", { broken: true }], ["MINI_APP_NOTIFICATION", sentence("an English sentence nobody planned for")], ["MINI_APP_NOTIFICATION", null]] as const) {
        const result = notificationText(code, params, { title: "Server title", body: "Server body" }, { type });
        expect(result, `${type} ${code}`).toBeDefined();
        expect(result!.title, `${type} ${code}`).not.toBe(neutralNotificationText.title);
        expect(result!.body, `${type} ${code}`).not.toBe(neutralNotificationText.body);
        expect(result!.body, `${type} ${code}`).not.toContain("Server");
      }
    }
  });

  it("sorts every backend type into a category, with the rest left to the system", () => {
    const outside = backendTypes.filter((type) => !categorizedTypes.includes(type));
    expect(outside.sort()).toEqual(["COOPERATIVE_CERTIFICATION_EXPIRY", "TRADER_ACCESS_APPROVED", "TRADER_ACCESS_REQUESTED", "ZALO_ZNS_AUTH_FAILED", "ZONE_LICENSE_EXPIRY"]);
    for (const type of outside) expect(categoryOf(type)).toBe("system");
    expect(categoryOf("WATER_ALERT")).toBe("water"); expect(categoryOf("SALE_COMPLETED")).toBe("sales"); expect(categoryOf("FUTURE_TYPE")).toBe("system");
  });
});

describe("older and later notifications", () => {
  it("accepts certification expiry with the same FARM code as zone licences", () => {
    const result = notificationText("MSG-FARM-01", { certification_name: "An toàn thực phẩm", certification_number: "ATTP01", expiry_date: "2026-11-26", days: 20 }, fallback);
    expect(result?.title).toBe("Chứng nhận HTX sắp hết hạn");
    expect(result?.body).toContain("ATTP01");
  });
  it("formats an atomic water alert in Vietnamese and Vietnam time", () => {
    const result = notificationText("MSG-WATER-03", { corrected: true, zone_name: "Vùng A", raft_code: null, measurement_time: "2026-10-20T23:30:00Z",
      values_outside: [{ indicator: "SALINITY", value: 12, unit: "‰", direction: "Low", min: 15, max: 30 }] }, fallback);
    expect(result?.title).toContain("đã hiệu chỉnh"); expect(result?.body).toContain("21/10/2026 06:30");
    expect(result?.body).toContain("Độ mặn 12 ‰ thấp"); expect(result?.body).toContain("15–30 ‰"); expect(result?.body).not.toContain("Original");
  });
  it("formats a temperature alert, the third water indicator", () => {
    const result = notificationText("MSG-WATER-03", { corrected: false, zone_name: "Bãi Dài 2", raft_code: "KV04-B01", measurement_time: "2026-11-25T08:05:00+07:00",
      values_outside: [{ indicator: "TEMPERATURE", value: 45, unit: "°C", direction: "High", min: 15, max: 32 }] }, fallback);
    expect(result?.body).toContain("Nhiệt độ 45 °C cao hơn ngưỡng cho phép (15–32 °C)");
  });
  it("rejects malformed structured values instead of rendering a server phrase", () => {
    expect(notificationText("MSG-WATER-03", { values_outside: "arbitrary English phrase" }, fallback)).toBeUndefined();
    expect(notificationText("MSG-FARM-01", { expiry_date: "yesterday", days: -1 }, fallback)).toBeUndefined();
    expect(notificationText("MSG-PLAN-06", { plan_code: "K", raft_code: "B1", lane_numbers: [], reason: "x" }, fallback)).toBeUndefined();
  });
  it("preserves historical content and gives later unknown codes a neutral translation", () => {
    expect(notificationText(null, null, fallback)).toEqual(fallback);
    expect(notificationText("FUTURE", {}, fallback)).toEqual({ title: "Thông báo mới", body: "Bạn có thông báo mới từ hợp tác xã." });
    expect(notificationText("FUTURE", {}, fallback, { type: "FUTURE_TYPE" })).toEqual(neutralNotificationText);
  });
});
