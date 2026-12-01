import { z } from "zod";
import { formatVietnameseDateTime } from "@/shared/format/date-time";
import { formatVndWithSymbol } from "@/shared/format/vnd";
import type { RecordReference } from "./record-kinds";

/** What a notification says, worded here from the atomic message parameters; `references` are the record codes the text names. */
export type NotificationWording = { title: string; body: string | null; references?: RecordReference[] };
type Built = { title: string; body: string; references?: RecordReference[] };
/** `serverTitle` is the title the backend stored: only used for the notices whose title is already Vietnamese and varies with the event. */
export type NotificationTextContext = { type: string | null; serverTitle?: string };

const text = z.string().trim().min(1).max(500), day = z.iso.date(), instant = z.iso.datetime({ offset: true }), count = z.number().int().nonnegative();
const date = (value: string) => value.split("-").reverse().join("/");
const when = (value: string) => formatVietnameseDateTime(value);
const amount = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 6 });
const money = (value: number) => formatVndWithSymbol(value);
const ref = (kind: RecordReference["kind"], code: string, action?: string): RecordReference => ({ kind, code, ...(action ? { action } : {}) });
const listOf = (items: readonly (string | number)[]) => items.join(", ");
const note = (value: string | null | undefined) => value?.trim() ? ` ${value.trim()}` : "";
/** A sentence that ends with a full stop, whatever the typed reason ended with. */
const sentence = (value: string) => /[.!?]$/.test(value.trim()) ? value.trim() : `${value.trim()}.`;

const licenseNames = { SEA_AREA_ALLOCATION: "Quyết định giao khu vực biển", AQUACULTURE_LICENSE: "Giấy phép nuôi trồng thủy sản", FOOD_SAFETY_COMMITMENT: "Cam kết an toàn thực phẩm", OTHER: "Giấy tờ" };
const license = z.object({ document_type: z.enum(["SEA_AREA_ALLOCATION", "AQUACULTURE_LICENSE", "FOOD_SAFETY_COMMITMENT", "OTHER"]), document_number: text, zone_codes: z.array(text).max(100), expiry_date: day });
const outside = z.object({ indicator: z.enum(["PH", "SALINITY", "TEMPERATURE"]), value: z.number().finite(), unit: z.string().nullable(), direction: z.enum(["High", "Low"]), min: z.number().finite().nullable(), max: z.number().finite().nullable() });

type Builder = (parameters: unknown, context: NotificationTextContext) => Built | undefined;
const message = <S extends z.ZodType>(schema: S, build: (p: z.infer<S>) => Built): Builder => (parameters) => {
  const parsed = schema.safeParse(parameters);
  return parsed.success ? build(parsed.data) : undefined;
};

const waterAlert = message(z.object({ corrected: z.boolean(), zone_name: text, raft_code: text.nullable(), measurement_time: instant, values_outside: z.array(outside).min(1).max(3) }), (p) => {
  const values = p.values_outside.map((v) => {
    const unit = { PH: "", SALINITY: " ‰", TEMPERATURE: " °C" }[v.indicator], metric = { PH: "pH", SALINITY: "Độ mặn", TEMPERATURE: "Nhiệt độ" }[v.indicator];
    const limit = v.min !== null && v.max !== null ? `${amount(v.min)}–${amount(v.max)}${unit}` : v.min !== null ? `ít nhất ${amount(v.min)}${unit}` : v.max !== null ? `tối đa ${amount(v.max)}${unit}` : "chưa đặt ngưỡng";
    return `${metric} ${amount(v.value)}${unit} ${v.direction === "High" ? "cao" : "thấp"} hơn ngưỡng cho phép (${limit})`;
  }).join("; ");
  return { title: p.corrected ? "Cảnh báo nước — phép đo đã hiệu chỉnh" : "Cảnh báo chất lượng nước",
    body: `Vùng ${p.zone_name}, bè ${p.raft_code ?? "—"}, đo lúc ${when(p.measurement_time)}. ${values}. Vui lòng kiểm tra nước.` };
});

const expiry = (code: string): Builder => (parameters) => {
  const soon = code === "MSG-FARM-01";
  const certification = z.object({ certification_name: text, certification_number: text, expiry_date: day, days: z.number().int().nonnegative().optional() }).safeParse(parameters);
  if (certification.success) {
    const p = certification.data;
    return { title: soon ? "Chứng nhận HTX sắp hết hạn" : "Chứng nhận HTX đã hết hạn",
      body: `${p.certification_name} · ${p.certification_number} ${soon ? "hết hạn" : "đã hết hạn"} ngày ${date(p.expiry_date)}. Vui lòng kiểm tra và cập nhật chứng nhận.` };
  }
  const parsed = (soon ? license.extend({ days: z.number().int().nonnegative() }) : license).safeParse(parameters);
  if (!parsed.success) return undefined;
  const p = parsed.data, document = `${licenseNames[p.document_type]} ${p.document_number}${p.zone_codes.length ? ` (${listOf(p.zone_codes)})` : ""}`;
  return soon ? { title: "Giấy phép sắp hết hạn", body: `${document} hết hạn ngày ${date(p.expiry_date)}, còn ${"days" in p ? p.days : 0} ngày. Vui lòng gia hạn và cập nhật giấy tờ.` }
    : { title: "Giấy phép đã hết hạn", body: `${document} đã hết hạn ngày ${date(p.expiry_date)}. Vui lòng gia hạn và cập nhật giấy tờ.` };
};

const supplierKinds: Record<string, [title: string, verb: string]> = {
  Payment: ["Đã thanh toán nhà cung cấp", "ghi nhận thanh toán"], PaidBack: ["Nhà cung cấp trả lại tiền", "ghi nhận nhà cung cấp trả lại tiền"],
  PaymentCancelled: ["Đã hủy thanh toán nhà cung cấp", "hủy thanh toán"], PaidBackCancelled: ["Đã hủy khoản nhà cung cấp trả lại", "hủy khoản nhà cung cấp trả lại"],
};
const customerKinds: Record<string, { title: string; verb: string; action: string }> = {
  Payment: { title: "Khách đã thanh toán", verb: "ghi nhận phiếu thu", action: "Mở phiếu thu" },
  PaidBack: { title: "Đã trả lại tiền cho khách", verb: "ghi nhận phiếu chi trả lại khách", action: "Mở phiếu chi" },
  PaymentCancelled: { title: "Đã hủy phiếu thu", verb: "hủy phiếu thu", action: "Mở phiếu thu" },
  PaidBackCancelled: { title: "Đã hủy phiếu trả lại tiền khách", verb: "hủy phiếu chi trả lại khách", action: "Mở phiếu chi" },
};
const debtOf = (name: string, debt: number) => debt < 0 ? `HTX đang nợ khách ${name} ${money(-debt)}.` : debt === 0 ? `Khách ${name} đã hết công nợ.` : `Khách ${name} còn nợ ${money(debt)}.`;

const customerPayment = message(z.object({ user_name: text, transaction_kind: text, payment_code: text, amount: z.number(), customer_name: text.nullable(), debt_amount: z.number().nullable() }), (p) => {
  const kind = customerKinds[p.transaction_kind] ?? customerKinds.Payment, owner = p.customer_name ? ` ${p.transaction_kind.startsWith("PaidBack") ? "cho" : "của"} khách ${p.customer_name}` : " không gắn hồ sơ khách hàng";
  const debt = p.customer_name && p.debt_amount !== null ? ` ${debtOf(p.customer_name, p.debt_amount)}` : "";
  return { title: kind.title, body: `${p.user_name} đã ${kind.verb} ${p.payment_code}, ${money(p.amount)}${owner}.${debt}`, references: [ref("customerPayment", p.payment_code, kind.action)] };
});
const customerBatch = message(z.object({ user_name: text, transaction_kind: z.literal("Confirmations"), confirmed_codes: z.array(text), confirmed_count: count, confirmed_more_count: count, confirmed_amount: z.number(),
  cancelled_codes: z.array(text), cancelled_count: count, cancelled_more_count: count, cancelled_amount: z.number(), settled_codes: z.array(text).default([]), settled_count: count.default(0), settled_more_count: count.default(0),
  settled_amount: z.number().default(0), debts: z.array(z.object({ customer_name: text, debt_amount: z.number() })).default([]), debts_more_count: count.default(0) }), (p) => {
  const part = (verb: string, codes: string[], total: number, more: number, sum: number) => total === 0 ? undefined
    : `${verb} ${total} phiếu (${listOf(codes)}${more ? ` và ${more} phiếu khác` : ""}), tổng ${money(sum)}`;
  const parts = [part("đã xác nhận", p.confirmed_codes, p.confirmed_count, p.confirmed_more_count, p.confirmed_amount), part("đã hủy", p.cancelled_codes, p.cancelled_count, p.cancelled_more_count, p.cancelled_amount),
    part("đã tất toán", p.settled_codes, p.settled_count, p.settled_more_count, p.settled_amount)].filter(Boolean);
  const debts = p.debts.length ? p.debts.map((d) => debtOf(d.customer_name, d.debt_amount)).join(" ") + (p.debts_more_count ? ` Công nợ của ${p.debts_more_count} khách khác cũng thay đổi.` : "") : "Công nợ khách hàng không thay đổi.";
  const codes = [...p.confirmed_codes, ...p.cancelled_codes, ...p.settled_codes];
  return { title: "Xác nhận thanh toán của khách", body: `${p.user_name} ${parts.join("; ")}. ${debts}`, references: codes.map((code) => ref("customerPayment", code, "Mở phiếu thu")) };
});

const requestHead = (customer: string, cages: number, product: string) => `${customer} muốn mua ${amount(cages)} lồng ${product}`;
const claimOffer = (offer: string | null | undefined, cut: number | null | undefined) => offer === "ReturnAllGoods" ? "HTX đề nghị nhận lại toàn bộ hàng" : cut ? `HTX đề nghị giảm ${money(cut)} cho cả hóa đơn` : "HTX đề nghị giảm giá cho cả hóa đơn";
const walkIn = (name: string) => name === "a walk-in customer" ? "khách lẻ" : name;

/** The request text of MSG-LABOR-23 is one of four fixed English phrases of the backend; anything else is shown as a plain request. */
function requestText(value: string) {
  const request = value.trim(), dayText = "(\\d{2}/\\d{2}/\\d{4})";
  let found = new RegExp(`^for leave on ${dayText}$`).exec(request);
  if (found) return `gửi yêu cầu nghỉ phép ngày ${found[1]}`;
  if ((found = new RegExp(`^for leave from ${dayText} to ${dayText}$`).exec(request))) return `gửi yêu cầu nghỉ phép từ ${found[1]} đến ${found[2]}`;
  if ((found = new RegExp(`^for a missed check-in on ${dayText} at (\\d{2}:\\d{2})$`).exec(request))) return `gửi yêu cầu bổ sung giờ vào ngày ${found[1]} lúc ${found[2]}`;
  if ((found = new RegExp(`^for a missed check-out on ${dayText} at (\\d{2}:\\d{2})$`).exec(request))) return `gửi yêu cầu bổ sung giờ ra ngày ${found[1]} lúc ${found[2]}`;
  return "gửi một yêu cầu";
}

/** The messages the backend stores with parameters, by message code. A parameter set this client cannot read gives undefined. */
const messages: Readonly<Record<string, Builder>> = {
  "MSG-WATER-03": waterAlert,
  "MSG-WATER-04": message(z.object({ zone_name: text, measurement_time: instant, user_name: text, corrected_or_voided: text, reason: text }), (p) => ({ title: "Cảnh báo nước đã được rút lại",
    body: `Cảnh báo nước của vùng ${p.zone_name} (đo lúc ${when(p.measurement_time)}) đã được rút lại: ${p.user_name} đã ${p.corrected_or_voided === "voided" ? "hủy" : "hiệu chỉnh"} phép đo. Lý do: ${sentence(p.reason)}` })),
  "MSG-WATER-06": message(z.object({ zone_name: text, last_date: day }), (p) => ({ title: "Nhắc đo nước",
    body: `Vùng ${p.zone_name} chưa có phép đo nước kể từ ${date(p.last_date)}. Vui lòng đo và ghi kết quả vào sổ theo dõi của HTX.` })),
  "MSG-FARM-01": expiry("MSG-FARM-01"), "MSG-FARM-02": expiry("MSG-FARM-02"),
  "MSG-CYCLE-02": message(z.object({ raft_code: text, seeded_count: z.number(), lane_count: z.number() }), (p) => ({ title: "Đã hoàn thành thả giống",
    body: `Bè ${p.raft_code} đã thả giống ${amount(p.seeded_count)}/${amount(p.lane_count)} làn. Vui lòng xem lại các lần thả giống.`, references: [ref("raft", p.raft_code)] })),
  "MSG-CYCLE-04": message(z.object({ raft_code: text, visit_date: day }), (p) => ({ title: "Đã ghi nhật ký nuôi",
    body: `Bè ${p.raft_code} có nhật ký ngày ${date(p.visit_date)}. Vui lòng xem nội dung kiểm tra.`, references: [ref("raft", p.raft_code)] })),
  "MSG-CYCLE-06": message(z.object({ raft_code: text, close_date: day, closed_early: z.boolean(), lane_numbers: z.array(z.number().int()).default([]), seed_quantity: z.number(), seed_unit: z.string().nullable(), kg_harvested: z.number(), days: z.number() }), (p) => ({
    title: "Đã đóng chu kỳ nuôi",
    body: `Bè ${p.raft_code}: chu kỳ nuôi đã đóng ngày ${date(p.close_date)}${p.closed_early ? p.lane_numbers.length ? ` (đóng sớm, luống chưa thu: ${listOf(p.lane_numbers)})` : " (đóng sớm)" : ""}. Giống đã thả: ${amount(p.seed_quantity)}${p.seed_unit ? ` ${p.seed_unit}` : ""}. Sản lượng thu: khoảng ${amount(p.kg_harvested)} kg. Số ngày nuôi: ${amount(p.days)}.`,
    references: [ref("raft", p.raft_code)] })),
  "MSG-CYCLE-08": message(z.object({ raft_code: text }), (p) => ({ title: "Nhắc đóng chu kỳ nuôi",
    body: `Bè ${p.raft_code} đã thu hoạch xong các làn có giống. Vui lòng kiểm tra và đóng chu kỳ nuôi.`, references: [ref("raft", p.raft_code)] })),
  "MSG-HARVEST-01": message(z.object({ raft_code: text, harvest_date: day, lot_code: text, cage_count: z.number(), estimated_kg: z.number(), plan_code: text.optional() }), (p) => ({ title: "Đã ghi nhận thu hoạch",
    body: `Bè ${p.raft_code}, ngày ${date(p.harvest_date)}: lô ${p.lot_code}, ${amount(p.cage_count)} lồng, sản lượng ước tính ${amount(p.estimated_kg)} kg${p.plan_code ? `, theo kế hoạch ${p.plan_code}` : ""}.`,
    references: [ref("harvestLot", p.lot_code), ref("raft", p.raft_code), ...(p.plan_code ? [ref("harvestPlan", p.plan_code)] : [])] })),
  "MSG-HARVEST-05": message(z.object({ lot_code: text, raft_code: text, close_date: day }), (p) => ({ title: "Lô thu hoạch sắp tự đóng",
    body: `Lô ${p.lot_code} (bè ${p.raft_code}) sẽ tự đóng vào đầu ngày ${date(p.close_date)}. Hãy bán hết hoặc đóng lô trước thời điểm đó.`, references: [ref("harvestLot", p.lot_code), ref("raft", p.raft_code)] })),
  "MSG-PLAN-05": message(z.object({ plan_code: text, zone_code: text, planned_at: instant, line_count: count }), (p) => ({ title: "Kế hoạch thu hoạch đã chốt",
    body: `Kế hoạch ${p.plan_code} của vùng ${p.zone_code} đã được chốt, dự kiến ${when(p.planned_at)}, ${amount(p.line_count)} bè. Vui lòng thu hoạch theo kế hoạch.`, references: [ref("harvestPlan", p.plan_code)] })),
  "MSG-PLAN-06": message(z.object({ plan_code: text, raft_code: text, lane_numbers: z.array(z.number().int().positive()).min(1).max(200), reason: z.string().trim().min(1).max(500) }), (p) => ({ title: "Luống không thu theo kế hoạch",
    body: `Kế hoạch ${p.plan_code}, bè ${p.raft_code}: luống ${listOf(p.lane_numbers)} không thu. Lý do: ${sentence(p.reason)}`, references: [ref("harvestPlan", p.plan_code), ref("raft", p.raft_code)] })),
  "MSG-PURCHASE-01": message(z.object({ user_name: text, receipt_code: text, supplier_name: text, line_count: count, total_amount: z.number().nonnegative() }), (p) => ({ title: "Phiếu nhập đã hoàn thành",
    body: `${p.user_name} đã hoàn thành phiếu ${p.receipt_code}, nhà cung cấp ${p.supplier_name}: ${p.line_count} dòng, tổng ${money(p.total_amount)}.`, references: [ref("purchaseReceipt", p.receipt_code)] })),
  "MSG-PURCHASE-04": message(z.object({ user_name: text, transaction_kind: text, payment_code: text, amount: z.number(), supplier_name: text, debt_amount: z.number() }), (p) => {
    const [title, verb] = supplierKinds[p.transaction_kind] ?? ["Giao dịch nhà cung cấp", "ghi nhận giao dịch"];
    return { title, body: `${p.user_name} đã ${verb} ${p.payment_code}, ${money(p.amount)} với ${p.supplier_name}. ${p.debt_amount < 0 ? `HTX đã trả trước cho ${p.supplier_name} ${money(-p.debt_amount)}.` : `HTX còn nợ ${p.supplier_name} ${money(p.debt_amount)}.`}`,
      references: [ref("supplierPayment", p.payment_code)] };
  }),
  "MSG-PURCHASE-08": message(z.object({ user_name: text, receipt_code: text, supplier_name: text, advance_amount: z.number().nonnegative() }), (p) => ({ title: "Có khoản trả trước sau khi hủy phiếu",
    body: `${p.user_name} đã hủy phiếu ${p.receipt_code}. Khoản trả trước cho ${p.supplier_name} hiện là ${money(p.advance_amount)}.`, references: [ref("purchaseReceipt", p.receipt_code)] })),
  "MSG-PURCHASE-11": message(z.object({ sent_count: count, daily_budget: count, percent: z.number() }), (p) => ({ title: "Sắp hết ngân sách tin nhắn thanh toán",
    body: `Hôm nay đã gửi ${p.sent_count}/${p.daily_budget} tin nhắn thanh toán nhà cung cấp (${amount(p.percent)}% ngân sách trong ngày).` })),
  "MSG-SALE-01": message(z.object({ customer_name: text, requested_cages: z.number(), product_name: text, pickup_date: day, note: z.string().nullable().optional() }), (p) => ({ title: "Yêu cầu mua hàng mới",
    body: `${requestHead(p.customer_name, p.requested_cages, p.product_name)}, hẹn lấy hàng ngày ${date(p.pickup_date)}.${note(p.note)} Hãy nhờ Quản lý vùng kiểm tra hàu rồi phản hồi.` })),
  "MSG-SALE-02": message(z.object({ customer_name: text, request_date: day, requested_cages: z.number(), product_name: text, reason: z.string().nullable().optional() }), (p) => ({ title: "Thương lái hủy yêu cầu mua",
    body: `${p.customer_name} đã hủy yêu cầu mua ngày ${date(p.request_date)} (${amount(p.requested_cages)} lồng ${p.product_name}).${note(p.reason)}` })),
  "MSG-SALE-03": message(z.object({ cooperative_short_name: text, requested_cages: z.number(), product_name: text, accepted: z.boolean(), accepted_cages: z.number().optional(), pickup_date: day.optional(), pay_later: z.boolean().optional(), note: z.string().nullable().optional() }), (p) => p.accepted
    ? { title: "Yêu cầu mua đã được chấp nhận", body: `${p.cooperative_short_name} đã nhận yêu cầu ${amount(p.requested_cages)} lồng ${p.product_name} của bạn: ${amount(p.accepted_cages ?? p.requested_cages)} lồng${p.pickup_date ? `, hẹn lấy hàng ngày ${date(p.pickup_date)}` : ""}${p.pay_later ? ", được trả sau" : ""}.${note(p.note)}` }
    : { title: "Yêu cầu mua bị từ chối", body: `${p.cooperative_short_name} chưa nhận yêu cầu ${amount(p.requested_cages)} lồng ${p.product_name} của bạn.${note(p.note)}` }),
  "MSG-SALE-27": message(z.object({ cooperative_short_name: text, requested_cages: z.number(), product_name: text, proposed_cages: z.number(), proposed_price_per_kg: z.number(), note: z.string().nullable().optional() }), (p) => ({ title: "HTX đề xuất điều kiện khác",
    body: `${p.cooperative_short_name} đề xuất ${amount(p.proposed_cages)} lồng ${p.product_name}, giá ${money(p.proposed_price_per_kg)}/kg, thay cho ${amount(p.requested_cages)} lồng bạn yêu cầu. Hãy đồng ý hoặc từ chối trong ứng dụng.${note(p.note)}` })),
  "MSG-SALE-28": message(z.object({ customer_name: text, request_code: text, proposed_cages: z.number(), proposed_price_per_kg: z.number() }), (p) => ({ title: "Thương lái đồng ý điều kiện đề xuất",
    body: `${p.customer_name} đồng ý ${amount(p.proposed_cages)} lồng, giá ${money(p.proposed_price_per_kg)}/kg cho yêu cầu ${p.request_code}. Hãy lên kế hoạch thu hoạch cho yêu cầu này.`, references: [ref("purchaseRequest", p.request_code)] })),
  "MSG-SALE-29": message(z.object({ customer_name: text, request_code: text, reason: z.string().nullable().optional() }), (p) => ({ title: "Thương lái từ chối điều kiện đề xuất",
    body: `${p.customer_name} từ chối điều kiện đề xuất của yêu cầu ${p.request_code}; yêu cầu đã được hủy.${note(p.reason)}`, references: [ref("purchaseRequest", p.request_code)] })),
  "MSG-SALE-30": message(z.object({ customer_name: text, request_code: text, cages: z.number(), price_per_kg: z.number(), pickup_date: day, note: z.string().nullable().optional() }), (p) => ({ title: "Thương lái đề nghị điều kiện khác",
    body: `${p.customer_name} gửi điều kiện khác cho yêu cầu ${p.request_code}: ${amount(p.cages)} lồng, giá ${money(p.price_per_kg)}/kg, hẹn lấy hàng ngày ${date(p.pickup_date)}. Hãy trả lời yêu cầu.${note(p.note)}`, references: [ref("purchaseRequest", p.request_code)] })),
  "MSG-SALE-08": message(z.object({ user_name: text, total_kg: z.number(), customer_name: text, total_amount: z.number(), invoice_code: text, payment_term: text }), (p) => ({ title: "Có hóa đơn bán mới",
    body: `${p.user_name} đã bán ${amount(p.total_kg)} kg cho ${walkIn(p.customer_name)}, tổng ${money(p.total_amount)} (hóa đơn ${p.invoice_code}, ${p.payment_term === "Pay later" ? "trả sau" : "trả ngay"}).`, references: [ref("salesInvoice", p.invoice_code)] })),
  "MSG-SALE-18": message(z.object({ user_name: text, action_text: text, invoice_code: text, customer_name: text, owed_back_amount: z.number() }), (p) => ({ title: "HTX cần hoàn tiền cho khách",
    body: `${p.user_name} đã ${({ cancelled: "hủy", corrected: "hiệu chỉnh", edited: "sửa" } as Record<string, string>)[p.action_text] ?? "thay đổi"} hóa đơn ${p.invoice_code} của ${p.customer_name}. HTX đang nợ khách ${money(p.owed_back_amount)}; hãy hoàn tiền tại Thanh toán của khách.`,
    references: [ref("salesInvoice", p.invoice_code)] })),
  "MSG-SALE-24": message(z.object({ invoice_code: text, total_amount: z.number(), cash_amount: z.number().default(0) }), (p) => ({ title: "Đơn bán bị dừng cuối ngày",
    body: `Đơn bán ${p.invoice_code} (${money(p.total_amount)}) đã bị dừng cuối ngày vì tiền chuyển khoản chưa về.${p.cash_amount > 0 ? ` Tiền mặt ${money(p.cash_amount)} đã được ghi cùng đơn.` : ""}` })),
  "MSG-ORDER-04": message(z.object({ cooperative_short_name: text, order_code: text, pickup_at: instant.nullable().optional() }), (p) => ({ title: "Yêu cầu mua đã được đặt hàng",
    body: `${p.cooperative_short_name} đã đặt hàng ${p.order_code}${p.pickup_at ? `, hẹn lấy ${when(p.pickup_at)}` : ""}.`, references: [ref("salesOrder", p.order_code)] })),
  "MSG-DEBT-03": (parameters, context) => customerPayment(parameters, context) ?? customerBatch(parameters, context),
  "MSG-CLAIM-01": message(z.object({ customer_name: text, invoice_code: text, description_start: text }), (p) => ({ title: "Khiếu nại chất lượng mới",
    body: `${p.customer_name} báo vấn đề chất lượng của hóa đơn ${p.invoice_code}: ${sentence(p.description_start)} Hãy nhờ Quản lý vùng kiểm tra rồi phản hồi.`, references: [ref("salesInvoice", p.invoice_code)] })),
  "MSG-CLAIM-02": message(z.object({ cooperative_short_name: text, invoice_code: text, result: z.enum(["Accepted", "Rejected"]), offer: z.string().nullable().optional(), offer_amount: z.number().nullable().optional(), note: z.string().nullable().optional(), cooperative_phone: z.string().nullable().optional() }), (p) => ({
    title: p.result === "Accepted" ? "Khiếu nại đã được chấp nhận" : "Khiếu nại chưa được chấp nhận",
    body: `${p.cooperative_short_name}: khiếu nại chất lượng của hóa đơn ${p.invoice_code} ${p.result === "Accepted" ? `đã được chấp nhận. ${claimOffer(p.offer, p.offer_amount)}.` : "chưa được chấp nhận."}${note(p.note)} Vui lòng gọi ${p.cooperative_phone ?? "HTX"}.`,
    references: [ref("salesInvoice", p.invoice_code)] })),
  "MSG-CLAIM-05": message(z.object({ user_name: text, return_code: text, invoice_code: text, customer_name: text, return_value: z.number(), back_for_sale_kg: z.number(), discarded_kg: z.number(), debt_amount: z.number() }), (p) => ({ title: "Có phiếu trả hàng bán",
    body: `${p.user_name} đã ghi nhận phiếu trả ${p.return_code} của hóa đơn ${p.invoice_code} (${p.customer_name}, ${money(p.return_value)}): ${amount(p.back_for_sale_kg)} kg nhập lại để bán, ${amount(p.discarded_kg)} kg bỏ. ${debtOf(p.customer_name, p.debt_amount)}`,
    references: [ref("salesReturn", p.return_code), ref("salesInvoice", p.invoice_code)] })),
  "MSG-TRACE-05": message(z.object({ cooperative_short_name: text, lot_code: text, invoice_codes: z.array(text).default([]), cooperative_phone: z.string().nullable().optional() }), (p) => ({ title: "Thông tin nguồn gốc đã thu hồi",
    body: `${p.cooperative_short_name}: thông tin nguồn gốc của lô hàu ${p.lot_code}${p.invoice_codes.length ? ` (hóa đơn ${listOf(p.invoice_codes)})` : ""} đã được thu hồi. Bạn không cần trả lại hàu. Vui lòng gọi ${p.cooperative_phone ?? "HTX"}.` })),
  "MSG-LABOR-02": message(z.object({ employee_name: text, last_working_day: day, username: text }), (p) => ({ title: "Nhắc khóa tài khoản nhân viên",
    body: `${p.employee_name} đã thôi làm việc sau ngày ${date(p.last_working_day)}. Tài khoản ${p.username} dùng cùng số điện thoại: hãy khóa tài khoản tại Tài khoản người dùng nếu không còn cần.` })),
  "MSG-LABOR-08": message(z.object({ employee_name: text, code: text, expiry_time: instant, phone_number: text }), (p) => ({ title: "Mã đăng nhập của nhân viên",
    body: `Mã đăng nhập của ${p.employee_name}: ${p.code}. Mã dùng một lần, hết hạn lúc ${when(p.expiry_time)}. Hãy đưa mã trực tiếp hoặc gọi ${p.phone_number}.` })),
  "MSG-LABOR-19": message(z.object({ employee_name: text }), (p) => ({ title: "Mã đăng nhập đã bị hủy",
    body: `Mã đăng nhập của ${p.employee_name} đã bị hủy sau 5 lần nhập sai. Nếu không phải ${p.employee_name} nhập, có thể người khác biết số điện thoại của họ: hãy cấp mã mới và đưa trực tiếp.` })),
  "MSG-LABOR-23": message(z.object({ employee_name: text, request_text: text, reason: z.string().nullable().optional() }), (p) => ({ title: "Yêu cầu mới của nhân viên",
    body: `${p.employee_name} ${requestText(p.request_text)}.${p.reason?.trim() ? ` Lý do: ${sentence(p.reason)}` : ""}` })),
};

/** Every notification type of the backend: its title, and what it says when the parameters cannot be read. */
export const typeWording: Readonly<Record<string, { title: string; body: string }>> = {
  WORK_ASSIGNMENT: { title: "Phân công công việc", body: "Bạn có một phân công công việc mới." },
  NEW_ORDER: { title: "Đơn đặt hàng mới", body: "Có một đơn đặt hàng mới." },
  TRACE_QR_SENT: { title: "Đã gửi mã QR truy xuất", body: "Mã QR truy xuất nguồn gốc đã được gửi cho bạn." },
  TRADER_ACCESS_REQUESTED: { title: "Yêu cầu tài khoản thương lái", body: "Có thương lái xin cấp tài khoản từ Zalo Mini App." },
  TRADER_ACCESS_APPROVED: { title: "Tài khoản thương lái đã được duyệt", body: "HTX đã duyệt tài khoản thương lái của bạn. Hãy mở OMTS từ Zalo để bắt đầu." },
  WATER_ALERT: { title: "Cảnh báo chất lượng nước", body: "Có chỉ số nước ngoài ngưỡng cho phép. Vui lòng kiểm tra nước." },
  WATER_ALERT_WITHDRAWN: { title: "Cảnh báo nước đã được rút lại", body: "Một cảnh báo nước trước đó đã được rút lại sau khi phép đo bị hiệu chỉnh hoặc hủy." },
  WATER_MEASUREMENT_OVERDUE: { title: "Nhắc đo nước", body: "Có vùng nuôi đã lâu chưa đo nước. Vui lòng đo và ghi kết quả." },
  ZONE_LICENSE_EXPIRY: { title: "Giấy phép vùng đến hạn", body: "Có giấy phép vùng nuôi sắp hết hạn hoặc đã hết hạn. Vui lòng gia hạn và cập nhật giấy tờ." },
  COOPERATIVE_CERTIFICATION_EXPIRY: { title: "Chứng nhận HTX đến hạn", body: "Có chứng nhận của HTX sắp hết hạn hoặc đã hết hạn. Vui lòng kiểm tra và cập nhật." },
  STAFF_ACCOUNT_LOCK_REMINDER: { title: "Nhắc khóa tài khoản nhân viên", body: "Một nhân viên đã thôi việc. Hãy khóa tài khoản của họ nếu không còn cần." },
  EMPLOYEE_LOGIN_CODE: { title: "Mã đăng nhập của nhân viên", body: "Có thông báo về mã đăng nhập của một nhân viên." },
  ZALO_ZNS_AUTH_FAILED: { title: "Zalo ZNS mất kết nối — cập nhật token OA", body: "Zalo từ chối tài khoản OA nên chưa gửi được tin ZNS. Hãy cập nhật token OA của hợp tác xã." },
  EMPLOYEE_ACCOUNT_CREATED_VIA_ZALO: { title: "Tài khoản nhân viên được tạo qua Zalo", body: "Một nhân viên vừa đăng nhập bằng Zalo và được tạo tài khoản. Mở hồ sơ để kiểm tra." },
  EMPLOYEE_REQUEST_NEW: { title: "Yêu cầu mới của nhân viên", body: "Có một nhân viên vừa gửi yêu cầu cần xét duyệt." },
  PURCHASE_REQUEST_NEW: { title: "Yêu cầu mua hàng mới", body: "Có thương lái vừa gửi yêu cầu mua hàu. Hãy phản hồi yêu cầu." },
  PURCHASE_REQUEST_CANCELLED: { title: "Thương lái hủy yêu cầu mua", body: "Một thương lái đã hủy yêu cầu mua hàu." },
  PURCHASE_REQUEST_RESPONSE: { title: "HTX đã phản hồi yêu cầu mua", body: "HTX đã phản hồi yêu cầu mua hàu của bạn." },
  PURCHASE_REQUEST_RESPONDED: { title: "HTX đã phản hồi yêu cầu mua", body: "HTX đã phản hồi yêu cầu mua hàu của bạn." },
  PURCHASE_REQUEST_PROPOSAL: { title: "HTX đề xuất điều kiện khác", body: "HTX đề xuất điều kiện khác cho yêu cầu mua của bạn. Hãy đồng ý hoặc từ chối trong ứng dụng." },
  PURCHASE_REQUEST_PROPOSAL_ANSWERED: { title: "Thương lái trả lời đề xuất", body: "Thương lái đã trả lời điều kiện HTX đề xuất cho một yêu cầu mua." },
  PURCHASE_REQUEST_COUNTERED: { title: "Thương lái đề nghị điều kiện khác", body: "Thương lái gửi điều kiện khác cho một yêu cầu mua. Hãy trả lời yêu cầu." },
  CYCLE_SEEDING_COMPLETED: { title: "Đã hoàn thành thả giống", body: "Một bè đã thả giống xong. Vui lòng xem lại các lần thả giống." },
  HARVEST_LOT_RECORDED: { title: "Đã ghi nhận thu hoạch", body: "Có một lô thu hoạch mới cần xem lại." },
  LANE_DAMAGED: { title: "Luống bị hư hỏng", body: "Một luống được báo hư hỏng. Thả giống và thu hoạch trên luống bị chặn cho tới khi sửa xong." },
  LANE_OUT_OF_SERVICE: { title: "Luống ngừng sử dụng", body: "Một luống đã được chuyển sang ngừng sử dụng." },
  LANE_PROGRESS_CHANGED: { title: "Đã chỉnh tiến độ luống", body: "Quản lý vùng đã chỉnh tay phần trăm thả giống hoặc thu hoạch của một luống." },
  NURSERY_RECORDED: { title: "Cập nhật ươm giống", body: "Một đợt ươm giống vừa được cập nhật." },
  HARVEST_LOT_AUTO_CLOSE_WARNING: { title: "Lô thu hoạch sắp tự đóng", body: "Có lô thu hoạch sẽ tự đóng trong ngày tới. Hãy bán hết hoặc đóng lô trước đó." },
  CYCLE_CLOSE_REMINDER: { title: "Nhắc đóng chu kỳ nuôi", body: "Một bè đã thu hoạch xong các làn có giống. Vui lòng kiểm tra và đóng chu kỳ nuôi." },
  CYCLE_CLOSED: { title: "Đã đóng chu kỳ nuôi", body: "Một chu kỳ nuôi vừa được đóng, kèm số liệu tổng kết." },
  PURCHASE_RECEIPT_COMPLETED: { title: "Phiếu nhập đã hoàn thành", body: "Có một phiếu nhập vừa hoàn thành." },
  PURCHASE_RECEIPT_CANCELLED_ADVANCE: { title: "Có khoản trả trước sau khi hủy phiếu", body: "Sau khi hủy phiếu nhập, HTX đã trả trước cho nhà cung cấp." },
  SUPPLIER_TRANSACTION: { title: "Giao dịch nhà cung cấp", body: "Có một giao dịch thanh toán nhà cung cấp mới." },
  SUPPLIER_SMS_BUDGET: { title: "Sắp hết ngân sách tin nhắn thanh toán", body: "Tin nhắn thanh toán nhà cung cấp hôm nay đã dùng gần hết ngân sách ngày." },
  CULTIVATION_LOG_RECORDED: { title: "Đã ghi nhật ký nuôi", body: "Có một nhật ký nuôi mới cần xem lại." },
  SALE_COMPLETED: { title: "Có hóa đơn bán mới", body: "Có một hóa đơn bán vừa được lập." },
  PENDING_SALE_STOPPED: { title: "Đơn bán bị dừng cuối ngày", body: "Một đơn bán đã bị dừng cuối ngày vì tiền chuyển khoản chưa về." },
  CUSTOMER_PAYMENT_TRANSACTION: { title: "Thanh toán của khách", body: "Có một giao dịch thanh toán của khách hàng mới." },
  PROVENANCE_WITHDRAWN: { title: "Thông tin nguồn gốc đã thu hồi", body: "HTX đã thu hồi thông tin nguồn gốc của một lô hàu bạn mua. Vui lòng gọi HTX." },
  CUSTOMER_MONEY_OWED_BACK: { title: "HTX cần hoàn tiền cho khách", body: "Sau một thay đổi, HTX đang nợ một khách hàng. Hãy hoàn tiền tại Thanh toán của khách." },
  QUALITY_CLAIM_NEW: { title: "Khiếu nại chất lượng mới", body: "Có thương lái báo vấn đề chất lượng. Hãy nhờ Quản lý vùng kiểm tra rồi phản hồi." },
  QUALITY_CLAIM_RESPONSE: { title: "HTX đã phản hồi khiếu nại", body: "HTX đã phản hồi khiếu nại chất lượng của bạn. Vui lòng gọi HTX." },
  SALES_RETURN_RECORDED: { title: "Có phiếu trả hàng bán", body: "Có một phiếu trả hàng bán vừa được ghi nhận." },
  HARVEST_PLAN_ASSIGNED: { title: "Kế hoạch thu hoạch đã chốt", body: "Có kế hoạch thu hoạch mới của vùng bạn phụ trách. Vui lòng thu hoạch theo kế hoạch." },
  HARVEST_PLAN_LANES_SKIPPED: { title: "Luống không thu theo kế hoạch", body: "Có luống trong kế hoạch thu hoạch sẽ không thu, kèm lý do." },
  HARVEST_PLAN_HANDED_OVER: { title: "Đã bàn giao kế hoạch thu hoạch", body: "Một kế hoạch thu hoạch đã được bàn giao." },
  WORK_DAY_PLAN_INVITED: { title: "Lời mời làm việc", body: "Bạn được mời tham gia một kế hoạch ngày làm." },
  WORK_DAY_PLAN_STAFFING: { title: "Kế hoạch ngày làm", body: "Số người của một kế hoạch ngày làm vừa thay đổi." },
  WORK_DAY_PLAN_UNSUCCESSFUL: { title: "Lời mời không thành công", body: "Một lời mời làm việc không còn chỗ hoặc đã hết hạn." },
  WORK_DAY_PLAN_CHANGED: { title: "Kế hoạch làm việc thay đổi", body: "Một kế hoạch ngày làm bạn tham gia vừa thay đổi." },
  WORK_DAY_PLAN_ORDER: { title: "Lệnh làm việc", body: "Có lệnh làm việc cho một kế hoạch ngày làm. Mở kế hoạch để xem." },
  WORK_PLAN_STAFF_RESPONDED: { title: "Nhân viên phản hồi ca làm", body: "Một nhân viên vừa đồng ý hoặc từ chối ca làm." },
  PURCHASE_SHIFT_INVITED: { title: "Mời xác nhận ca làm", body: "Bạn được mời xác nhận một ca làm cho đơn mua. Vui lòng đồng ý hoặc từ chối." },
  PURCHASE_SHIFT_ASSIGNED: { title: "Được phân ca làm", body: "Bạn được phân một ca làm cho đơn mua." },
  PURCHASE_SHIFT_RESPONDED: { title: "Nhân viên phản hồi ca làm", body: "Một nhân viên vừa đồng ý hoặc từ chối ca làm của đơn mua." },
  PURCHASE_SHIFT_CLOSED: { title: "Ca làm đã đóng", body: "Một ca làm của đơn mua đã đóng, bạn không cần trả lời nữa." },
  PURCHASE_SHIFT_CONFIRMED: { title: "HTX đã nhận đơn", body: "HTX đã nhận đơn mua mà bạn được mời làm ca." },
  EMPLOYEE_LEAVE_REQUESTED: { title: "Yêu cầu nghỉ phép", body: "Có một nhân viên xin nghỉ phép. Hãy xét duyệt." },
  EMPLOYEE_LEAVE_REVIEWED: { title: "Yêu cầu nghỉ phép đã được xét", body: "Yêu cầu nghỉ phép của bạn đã được xét." },
  SALES_INVOICE_MESSAGE: { title: "Tin nhắn hóa đơn", body: "Một tin nhắn về hóa đơn đã được gửi cho khách hàng." },
  SALES_INVOICE_CANCELLED_MESSAGE: { title: "Tin nhắn hủy hóa đơn", body: "Một tin nhắn thông báo hủy hóa đơn đã được gửi cho khách hàng." },
};

/**
 * The notices the backend sends as one finished sentence (message code `MINI_APP_NOTIFICATION`, parameter `text`). The work-day and
 * purchase-shift sentences are already Vietnamese and shown as written; the English ones are re-worded here from their fixed templates.
 */
const vietnameseSentence = new Set(["ZALO_ZNS_AUTH_FAILED", "EMPLOYEE_ACCOUNT_CREATED_VIA_ZALO", "WORK_DAY_PLAN_INVITED", "WORK_DAY_PLAN_UNSUCCESSFUL", "WORK_DAY_PLAN_CHANGED", "WORK_DAY_PLAN_ORDER", "WORK_DAY_PLAN_STAFFING", "WORK_PLAN_STAFF_RESPONDED", "PURCHASE_SHIFT_INVITED", "PURCHASE_SHIFT_ASSIGNED", "PURCHASE_SHIFT_RESPONDED", "PURCHASE_SHIFT_CLOSED", "PURCHASE_SHIFT_CONFIRMED"]);
const variableTitle = new Set(["WORK_DAY_PLAN_INVITED", "WORK_DAY_PLAN_UNSUCCESSFUL", "WORK_DAY_PLAN_CHANGED", "WORK_DAY_PLAN_ORDER", "WORK_DAY_PLAN_STAFFING"]);
const pieces = (value: string) => amount(Number(value));
const percentText = (value: string) => value === "not entered" ? "chưa nhập" : value;
const sentenceRules: Readonly<Record<string, readonly (readonly [RegExp, (m: RegExpExecArray) => Built])[]>> = {
  NURSERY_RECORDED: [
    [/^Nursery batch (\S+) started in zone (\S+): (\S+) pieces\.$/, (m) => ({ title: "Đã bắt đầu ươm giống", body: `Đợt ươm ${m[1]} bắt đầu ở vùng ${m[2]}: ${pieces(m[3])} con.` })],
    [/^Nursery batch (\S+) in zone (\S+) was edited: (\S+) pieces\.$/, (m) => ({ title: "Đã sửa đợt ươm giống", body: `Đợt ươm ${m[1]} ở vùng ${m[2]} đã được sửa: ${pieces(m[3])} con.` })],
    [/^Nursery batch (\S+) in zone (\S+) was cancelled: ([\s\S]*)\. The pieces are back in the stock\.$/, (m) => ({ title: "Đã hủy đợt ươm giống", body: `Đợt ươm ${m[1]} ở vùng ${m[2]} đã bị hủy: ${sentence(m[3])} Số con đã trả về kho.` })],
    [/^Nursery batch (\S+) in zone (\S+) is done: about (\S+) of (\S+) pieces survived \(counted by eye\) and are ready to be seeded\.$/, (m) => ({ title: "Đã hoàn thành ươm giống",
      body: `Đợt ươm ${m[1]} ở vùng ${m[2]} đã xong: còn sống khoảng ${pieces(m[3])}/${pieces(m[4])} con (đếm bằng mắt), sẵn sàng thả giống.` })],
    [/^Nursery batch (\S+) in zone (\S+) was closed: (\S+) pieces left were written off as an estimated loss(?: \(([\s\S]*)\))?\.$/, (m) => ({ title: "Đã đóng đợt ươm giống",
      body: `Đợt ươm ${m[1]} ở vùng ${m[2]} đã đóng: ${pieces(m[3])} con còn lại được ghi hao hụt ước tính${m[4] ? ` (${m[4]})` : ""}.` })],
    [/^Nursery batch (\S+) in zone (\S+): survivors corrected from (\S+) to (\S+) pieces \(([\s\S]*)\)\.$/, (m) => ({ title: "Đã sửa số con còn sống",
      body: `Đợt ươm ${m[1]} ở vùng ${m[2]}: số con còn sống sửa từ ${pieces(m[3])} thành ${pieces(m[4])} con. Lý do: ${sentence(m[5])}` })],
  ],
  LANE_DAMAGED: [[/^Raft (\S+), lane (\d+) is reported damaged: ([\s\S]*)\. Seeding and harvest on it are blocked until it is repaired\.$/, (m) => ({ title: "Luống bị hư hỏng",
    body: `Bè ${m[1]}, luống ${m[2]} được báo hư hỏng: ${sentence(m[3])} Thả giống và thu hoạch trên luống bị chặn cho tới khi sửa xong.`, references: [ref("raft", m[1])] })]],
  LANE_OUT_OF_SERVICE: [[/^Raft (\S+), lane (\d+) is out of service: ([\s\S]*?)\.( The seed on it is recorded as lost\.)?$/, (m) => ({ title: "Luống ngừng sử dụng",
    body: `Bè ${m[1]}, luống ${m[2]} đã ngừng sử dụng: ${sentence(m[3])}${m[4] ? " Giống trên luống được ghi là mất." : ""}`, references: [ref("raft", m[1])] })]],
  LANE_PROGRESS_CHANGED: [[/^Raft (\S+), lane (\d+): ([\s\S]*) \(([\s\S]*)\)\.$/, (m) => {
    const changes = [...m[3].matchAll(/(seeded|harvested) (not entered|[\d.]+%) to (not entered|[\d.]+%)/g)].map((c) => `${c[1] === "seeded" ? "thả giống" : "thu hoạch"} ${percentText(c[2])} → ${percentText(c[3])}`);
    return { title: "Đã chỉnh tiến độ luống", body: `Bè ${m[1]}, luống ${m[2]}: ${changes.length ? changes.join("; ") : "tiến độ đã được chỉnh tay"}. Lý do: ${sentence(m[4])}`, references: [ref("raft", m[1])] };
  }]],
  TRADER_ACCESS_REQUESTED: [[/^([\s\S]*) \(([^()]*)\) asks for a trader account from the Zalo Mini App\.$/, (m) => ({ title: "Yêu cầu tài khoản thương lái", body: `${m[1]} (${m[2]}) xin cấp tài khoản thương lái từ Zalo Mini App.` })]],
};

const sentenceMessage: Builder = (parameters, context) => {
  const type = context.type ?? "", parsed = z.object({ text: z.string().trim().min(1).max(4000) }).safeParse(parameters);
  if (!parsed.success) return undefined;
  if (vietnameseSentence.has(type)) return { title: variableTitle.has(type) && context.serverTitle?.trim() ? context.serverTitle.trim() : typeWording[type].title, body: parsed.data.text };
  for (const [pattern, build] of sentenceRules[type] ?? []) {
    const found = pattern.exec(parsed.data.text.trim());
    if (found) return build(found);
  }
  return undefined;
};

/**
 * Translates the atomic parameters of a message into Vietnamese; the only English it reads is the fixed sentence templates of the notices
 * that carry no parameters. A type this client knows keeps its own title and a plain sentence when the parameters cannot be read; a code
 * and type it has never seen get the neutral text so one row never hides the whole list. Without a type, unreadable parameters give undefined.
 */
export function notificationText(code: string | null, parameters: unknown, fallback: { title: string; body: string | null }, context?: NotificationTextContext): NotificationWording | undefined {
  if (code === null) return fallback; // Historical rows can predate structured content.
  const ctx: NotificationTextContext = { serverTitle: fallback.title, ...context, type: context?.type ?? null };
  const built = (code === "MINI_APP_NOTIFICATION" ? sentenceMessage : messages[code])?.(parameters, ctx);
  if (built) return built;
  const known = ctx.type ? typeWording[ctx.type] : undefined;
  if (known) return { title: variableTitle.has(ctx.type!) && fallback.title.trim() ? fallback.title.trim() : known.title, body: known.body };
  return code in messages || code === "MINI_APP_NOTIFICATION" ? undefined : neutralNotificationText;
}

/** Shown for a later code, and for a known code whose parameters this client cannot read, so one row never hides the whole list. */
export const neutralNotificationText = { title: "Thông báo mới", body: "Bạn có thông báo mới từ hợp tác xã." };
