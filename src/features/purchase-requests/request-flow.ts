import { REQUEST_STATUS_IDS as S } from "@/features/trader-purchases/contracts";
import type { PurchaseRequest } from "@/features/operations/new-module-contracts";
import { vnLocal } from "@/features/purchase-documents/document-parts";

/**
 * Logic of the purchase-request review dialog on the Đặt hàng screen: which requests wait for whom, what the buttons may do now and why not,
 * the five steps of the flow and the history of the agreement. Pure: the screens only draw what is decided here.
 */
export type RequestGroup = "waiting" | "trader" | "done";
/** The statuses of each group: "waiting" is what the cooperative must answer (3205 is the older flow, answered the same way). */
export const GROUP_STATUSES: Readonly<Record<RequestGroup, readonly number[]>> = { waiting: [S.awaiting, S.awaitingStaff], trader: [S.awaitingTrader], done: [S.accepted, S.declined, S.cancelled, S.ordered] };
export const groupLabel: Readonly<Record<RequestGroup, string>> = { waiting: "Chờ HTX phản hồi", trader: "Chờ thương lái đồng ý", done: "Đã xử lý" };
export const groupOf = (statusId: number): RequestGroup => statusId === S.awaitingTrader ? "trader" : GROUP_STATUSES.waiting.includes(statusId) ? "waiting" : "done";
export const statusLabel = (request: Pick<PurchaseRequest, "statusId" | "fulfilled">) => request.fulfilled ? "Đã hoàn thành" : ({
  [S.awaiting]: "Chờ HTX phản hồi", [S.awaitingStaff]: "Chờ HTX phản hồi", [S.awaitingTrader]: "Chờ thương lái đồng ý", [S.accepted]: "Đã nhận đơn", [S.declined]: "HTX đã từ chối", [S.cancelled]: "Đã hủy", [S.ordered]: "Đã lập đơn",
} as Record<number, string>)[request.statusId] ?? "Chờ HTX phản hồi";

const isOpen = (statusId: number) => statusId === S.awaiting || statusId === S.awaitingStaff || statusId === S.awaitingTrader;

/** The terms in force: the agreed ones (the trader's, or an agreed proposal), or what the cooperative accepted once it did. kg and amount are estimates. */
export type Terms = { cages: number; pricePerKg: number | null; pickupDate: string; kgPerCage: number | null; kg: number | null; amount: number | null };
export function termsOf(request: PurchaseRequest, fallbackKgPerCage?: number): Terms {
  const accepted = request.response?.acceptedCages ?? null;
  const cages = accepted ?? (request.agreedCages || request.requestedCages);
  const pricePerKg = request.agreedPricePerKg ?? request.pricePerKg ?? null;
  const pickupDate = request.response?.pickupDate ?? request.agreedPickupDate ?? request.pickupDate;
  const kgPerCage = request.estimate?.kgPerCage ?? fallbackKgPerCage ?? null;
  const kg = request.estimate?.kg ?? (kgPerCage ? cages * kgPerCage : null);
  const amount = request.estimate ? request.estimate.amount : kg !== null && pricePerKg ? Math.round(kg * pricePerKg) : null;
  return { cages, pricePerKg, pickupDate, kgPerCage, kg, amount };
}
/** What cages at a price per kg come to, for the form that proposes other terms; null without a usable kg per cage. */
export function estimateOf(cages: number, pricePerKg: number | null, kgPerCage: number | null) {
  if (!kgPerCage || kgPerCage <= 0 || !Number.isInteger(cages) || cages < 1) return null;
  const kg = cages * kgPerCage;
  return { kg, amount: pricePerKg && pricePerKg > 0 ? Math.round(kg * pricePerKg) : null };
}

/** Who harvests the request: its own work day plan (made in the mobile app) or the harvest plan (KHT) that serves its order. */
export type PlanInfo = { source: "work-day" | "harvest-plan"; id: string; code: string; date: string; rafts: string[]; present: number | null; required: number | null; staffed: boolean; responsible: string[] };
/** "loading" while read, "none" when no plan is made, "unknown" when it cannot be read (no right to view plans, or an error): the API then judges. */
export type PlanState = "loading" | "none" | "unknown" | PlanInfo;
const STAFFED = new Set(["Ready", "Locked", "InProgress", "Completed"]);
export const isStaffedStatus = (status: string) => STAFFED.has(status);

type PlanLike = { code: string; id: string; plannedAt: string; lines: readonly { raftCode: string; workPlan?: { status: string; requiredPeople: number; present: number; responsible?: { name: string } | null } | null }[]; staffing?: { requiredPeople?: number | null; confirmed: number } | null };
/** A harvest plan is staffed when it has lines and the work day plan of every line has enough people, as the API checks before it accepts the request. */
export function harvestPlanInfo(plan: PlanLike): PlanInfo {
  const plans = plan.lines.map((line) => line.workPlan);
  const required = plan.staffing?.requiredPeople ?? plans.reduce((sum, item) => sum + (item?.requiredPeople ?? 0), 0);
  const present = plan.staffing ? plan.staffing.confirmed : plans.reduce((sum, item) => sum + (item?.present ?? 0), 0);
  return {
    source: "harvest-plan", id: plan.id, code: plan.code, date: plan.plannedAt, rafts: plan.lines.map((line) => line.raftCode), present, required,
    staffed: plan.lines.length > 0 && plans.every((item) => !!item && isStaffedStatus(item.status)),
    responsible: [...new Set(plans.flatMap((item) => item?.responsible?.name ? [item.responsible.name] : []))],
  };
}
export const workDayPlanInfo = (plan: NonNullable<PurchaseRequest["workPlan"]>): PlanInfo =>
  ({ source: "work-day", id: plan.id, code: plan.code, date: plan.workDate, rafts: [], present: null, required: plan.requiredPeople, staffed: plan.staffed, responsible: [] });
export const peopleText = (plan: Pick<PlanInfo, "present" | "required">) => plan.required === null ? "" : plan.present === null ? `${plan.required} người` : `${plan.present}/${plan.required}`;

/** A weighed lot with free kg of the product of a request, and the lots the Owner chose to sell the request from (kg is their sum). */
export type StockLot = { id: string; code: string; raftCode: string; harvestDate: string; freeKg: number };
export type ChosenLots = { ids: string[]; kg: number };
type LotLike = { id: string; lotCode: string; raftCode: string; harvestDate: string; products?: readonly { productId: string; remainingKg: number; freeKg?: number | null }[] };
export const stockLotsOf = (lots: readonly LotLike[], productId: string): StockLot[] => lots.flatMap((lot) => {
  const freeKg = (lot.products ?? []).filter((item) => item.productId === productId).reduce((sum, item) => sum + (item.freeKg ?? item.remainingKg), 0);
  return freeKg > 0 ? [{ id: lot.id, code: lot.lotCode, raftCode: lot.raftCode, harvestDate: lot.harvestDate, freeKg }] : [];
});
const flowKg = (kg: number) => `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(kg)} kg`;

export type Gate = { allowed: boolean; reason?: string };
const yes: Gate = { allowed: true };
const no = (reason: string): Gate => ({ allowed: false, reason });

/** "Nhận đơn": the API accepts a request in 3201 or 3205 whose own work day plan is staffed, or, without one, whose order's harvest plan has every line staffed. With no plan it also accepts one sold from chosen lots that hold enough kg. */
export function acceptGate(request: PurchaseRequest, plan: PlanState, lots?: ChosenLots): Gate {
  if (request.statusId === S.awaitingTrader) return no("Đang chờ thương lái trả lời điều chỉnh.");
  if (request.statusId !== S.awaiting && request.statusId !== S.awaitingStaff) return no("Yêu cầu đã được xử lý.");
  if (plan === "loading") return no("Đang kiểm tra kế hoạch thu hoạch…");
  if (plan === "unknown") return yes;
  if (plan === "none" && lots?.ids.length) {
    const needed = termsOf(request).kg;
    return needed === null || lots.kg >= needed ? yes : no(`Các lô đã chọn còn ${flowKg(lots.kg)}, chưa đủ ${flowKg(needed)}. Hãy chọn thêm lô, gửi điều chỉnh số lồng hoặc lập kế hoạch thu hoạch.`);
  }
  if (plan === "none") return no(request.salesOrderId ? "Chưa có kế hoạch thu hoạch. Hãy chọn lô còn dư đủ kg, hoặc lập kế hoạch thu hoạch rồi mời đủ người." : "Yêu cầu chưa có đơn hàng nên chưa có kế hoạch thu hoạch.");
  return plan.staffed ? yes : no(`Kế hoạch ${plan.code} chưa đủ người${plan.required === null ? "" : ` (${peopleText(plan)})`}. Hãy mời thêm người hoặc gửi điều chỉnh.`);
}
export function proposeGate(request: PurchaseRequest): Gate {
  if (request.statusId === S.awaiting) return yes;
  if (request.statusId === S.awaitingTrader) return no("Đang chờ thương lái trả lời.");
  if (request.statusId === S.awaitingStaff) return no("Yêu cầu theo luồng cũ giữ nguyên số lồng và ngày.");
  return no("Yêu cầu đã được xử lý.");
}
export const declineGate = (request: PurchaseRequest): Gate => isOpen(request.statusId) ? yes : no("Yêu cầu đã được xử lý.");
/** "Lập kế hoạch" opens the harvest plan (KHT) stepper for the order of the request: only while it is open, has an order and no plan. */
export function planGate(request: PurchaseRequest, plan: PlanState): Gate {
  if (!isOpen(request.statusId)) return no("Yêu cầu đã được xử lý.");
  if (!request.salesOrderId) return no("Yêu cầu chưa có đơn hàng để lập kế hoạch.");
  return plan === "none" ? yes : no("Yêu cầu đã có kế hoạch thu hoạch.");
}

export type StepState = "done" | "current" | "blocked" | "todo" | "closed";
export type FlowStep = { key: "request" | "plan" | "agreement" | "accept" | "order"; label: string; state: StepState; note?: string };
const STEP_LABELS = { request: "Yêu cầu", plan: "Kế hoạch & người", agreement: "Thoả thuận", accept: "Nhận đơn", order: "Đơn hàng" } as const;

/** The five steps of a request, the one in hand highlighted; the step that blocks acceptance (no plan, short of people) is "blocked" with its reason. */
export function flowSteps(request: PurchaseRequest, plan: PlanState, lots?: ChosenLots): FlowStep[] {
  const fromLots = plan === "none" && !!lots?.ids.length && acceptGate(request, plan, lots).allowed;
  const staffed = typeof plan === "object" && plan.staffed || fromLots;
  const step = (key: FlowStep["key"], state: StepState, note?: string): FlowStep => ({ key, label: STEP_LABELS[key], state, note });
  const planNote = fromLots ? `Bán từ ${lots.ids.length} lô còn dư` : typeof plan === "object" ? (plan.staffed ? `Đủ người ${peopleText(plan)}`.trim() : `Chưa đủ người ${peopleText(plan)}`.trim()) : plan === "none" ? "Chưa lập kế hoạch" : plan === "loading" ? "Đang kiểm tra…" : undefined;
  const agreed = request.counter ? "Thương lái đã gửi lại" : request.proposal?.agreedAt ? "Thương lái đã đồng ý" : undefined;
  const orderNote = request.salesOrderCode ?? undefined;
  const sent = step("request", "done", request.placedByCooperative ? "HTX lập thay khách" : "Thương lái gửi");
  if (request.statusId === S.declined || request.statusId === S.cancelled) {
    return [sent, step("plan", staffed ? "done" : "todo", planNote), step("agreement", agreed ? "done" : "todo", agreed), step("accept", "closed", request.statusId === S.declined ? "HTX đã từ chối" : "Đã hủy"), step("order", "todo", orderNote)];
  }
  if (request.statusId === S.accepted || request.statusId === S.ordered) {
    return [sent, step("plan", "done", planNote), step("agreement", "done", agreed), step("accept", "done", "Đã nhận đơn"), step("order", request.statusId === S.ordered ? "done" : "current", orderNote)];
  }
  if (request.statusId === S.awaitingTrader) {
    return [sent, step("plan", staffed ? "done" : "todo", planNote), step("agreement", "current", "Chờ thương lái trả lời"), step("accept", "todo"), step("order", "todo", orderNote)];
  }
  const blocked = !acceptGate(request, plan, lots).allowed && plan !== "loading";
  return [
    sent,
    step("plan", staffed ? "done" : blocked ? "blocked" : "current", planNote),
    step("agreement", agreed ? "done" : "todo", agreed ?? "Khi cần"),
    step("accept", staffed || plan === "unknown" ? "current" : "todo", plan === "unknown" ? "Kiểm tra ở bước nhận đơn" : undefined),
    step("order", "todo", orderNote),
  ];
}
/** The reason a blocked step gives, shown beside the ⚠. */
export const blockedReason = (request: PurchaseRequest, plan: PlanState, lots?: ChosenLots) => acceptGate(request, plan, lots).reason;

export type HistoryEvent = { key: string; at: string; title: string; detail?: string; tone?: "danger" | "success" };
/**
 * What the view tells of the agreement: the request being sent, the Owner's proposal and its answer, the trader's counter, and the response. The API keeps no full log: once a proposal
 * is agreed or countered, the first terms are no longer known, and a counter clears the proposal it answered.
 */
export function agreementHistory(request: PurchaseRequest, money: (value: number) => string, date: (iso: string) => string): HistoryEvent[] {
  const terms = (cages: number, price: number | null | undefined, pickup: string) => `${cages} lồng${price ? ` · ${money(price)}/kg` : ""} · nhận ${date(pickup)}`;
  const events: HistoryEvent[] = [];
  const original = !request.counter && !request.proposal?.agreedAt;
  events.push({ key: "sent", at: request.sentAt, title: request.placedByCooperative ? "HTX lập yêu cầu thay khách" : "Thương lái gửi yêu cầu",
    detail: [original ? terms(request.requestedCages, request.pricePerKg, request.pickupDate) : undefined, request.note ?? undefined].filter(Boolean).join(" — ") || undefined });
  const proposal = request.proposal;
  if (proposal) {
    events.push({ key: "proposal", at: proposal.proposedAt, title: "HTX đề xuất điều kiện khác", detail: [terms(proposal.cages, proposal.pricePerKg, proposal.pickupDate), proposal.note ?? undefined].filter(Boolean).join(" — ") });
    if (proposal.agreedAt) events.push({ key: "agreed", at: proposal.agreedAt, title: "Thương lái đồng ý đề xuất", tone: "success" });
  }
  if (request.counter) events.push({ key: "counter", at: request.counter.counteredAt, title: "Thương lái gửi lại điều kiện",
    detail: [terms(request.requestedCages, request.pricePerKg, request.pickupDate), request.counter.note ?? undefined].filter(Boolean).join(" — ") });
  const response = request.response;
  if (response) {
    const accepted = response.acceptedCages !== null;
    events.push({ key: "response", at: response.respondedAt, title: accepted ? "HTX nhận đơn" : "HTX từ chối", tone: accepted ? "success" : "danger",
      detail: accepted ? [`${response.acceptedCages} lồng`, response.pickupDate ? `giao ${date(response.pickupDate)}` : undefined, response.payLaterAgreed ? "cho trả sau" : "không trả sau", response.note ?? undefined].filter(Boolean).join(" · ") : response.note ?? undefined });
  }
  if (request.cancelledAt) events.push({ key: "cancelled", at: request.cancelledAt, title: "Yêu cầu đã hủy", tone: "danger", detail: request.cancelReason ?? undefined });
  return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
/** The customer search of the filter rail: name, code or phone, without regard to case or accents. */
export const matchesCustomer = (request: PurchaseRequest, term: string) => {
  const wanted = plain(term.trim());
  return !wanted || plain([request.customer.name, request.customer.code ?? "", request.customer.phoneNumber ?? ""].join(" ")).includes(wanted);
};
/** The time filter: the day the request was sent (Vietnam time) lies in from..to; an empty end is open. */
export const inTimeRange = (request: PurchaseRequest, from: string, to: string) => {
  const day = vnLocal(request.sentAt).slice(0, 10);
  return (!from || day >= from) && (!to || day <= to);
};
