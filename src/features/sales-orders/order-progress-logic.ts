import { PLAN, type PlanView } from "@/features/harvest-plans/contracts";
import { ORDER, type OrderView } from "./contracts";

/** What the progress strip of an order needs from its harvest plan: undefined while the plan is not read (or may not be read), so those steps stay blank. */
export type StripPlan = Pick<PlanView, "code" | "statusId" | "lines" | "progress" | "staffing">;
export type ProgressStep = { key: "ordered" | "plan" | "crew" | "harvested" | "weighed" | "invoice"; label: string; value: string; done: boolean; href?: string };
/** What the primary button of the order row does now. */
export type OrderStage = "plan-new" | "plan-open" | "invoice" | "none";

const INVOICE_CANCELLED = 3502;
const num = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 }).format(value);

/** The plan an order is served by: an order has at most one that is not cancelled. */
export const activePlanOf = (order: Pick<OrderView, "harvestPlans">) => order.harvestPlans.find((plan) => plan.statusId !== PLAN.cancelled);
/** The invoice of the order that is not cancelled: an order has one at a time. */
export const liveInvoiceOf = (order: Pick<OrderView, "invoices">) => order.invoices.find((invoice) => invoice.statusId !== INVOICE_CANCELLED);
/** The kg weighed on the lots of the plan, and whether every lot recorded so far has been weighed. */
export function weighedOf(plan: StripPlan) {
  const lots = plan.lines.flatMap((line) => line.lot ? [line.lot] : []);
  return { kg: lots.reduce((sum, lot) => sum + (lot.weighedKg ?? 0), 0), lots: lots.length, weighedLots: lots.filter((lot) => lot.weighedKg != null).length };
}

/**
 * The six steps of the strip: Đặt → KHT → Nhân công n/m → Đã thu x/y bè → Đã cân kg → Hóa đơn. A step is done when its work is finished; the values of the plan steps are "—" without a plan.
 * `planHref` / `invoiceHref` make the plan and invoice codes links.
 */
export function progressSteps(order: OrderView, plan: StripPlan | undefined, links: { plan(code: string): string; invoice(code: string): string }): ProgressStep[] {
  const ref = activePlanOf(order), invoice = liveInvoiceOf(order);
  const staffing = plan?.staffing, required = staffing?.requiredPeople ?? 0;
  const weighed = plan ? weighedOf(plan) : undefined;
  return [
    { key: "ordered", label: "Đặt", value: "Đã đặt", done: true },
    { key: "plan", label: "KHT", value: ref?.code ?? "Chưa lập", done: !!ref, href: ref ? links.plan(ref.code) : undefined },
    { key: "crew", label: "Nhân công", value: staffing ? `${num(staffing.confirmed)}/${num(required)}` : "—", done: !!staffing && required > 0 && staffing.ready },
    { key: "harvested", label: "Đã thu", value: plan ? `${num(plan.progress.linesDone)}/${num(plan.progress.lines)} bè` : "—", done: !!plan && plan.progress.lines > 0 && plan.progress.linesDone === plan.progress.lines },
    { key: "weighed", label: "Đã cân", value: weighed ? `${num(weighed.kg)} kg` : "—", done: !!weighed && weighed.kg > 0 && weighed.weighedLots === weighed.lots },
    { key: "invoice", label: "Hóa đơn", value: invoice?.code ?? "Chưa lập", done: !!invoice, href: invoice ? links.invoice(invoice.code) : undefined },
  ];
}

/**
 * Which button leads the row: with weighed lots to sell, "Tạo hóa đơn"; else, with a plan, "Mở kế hoạch"; else "Lập kế hoạch thu hoạch". Nothing once the order has its invoice or is not open.
 * `hasWeighedLots` is what the lots for sale say for the order (a lot weighed from a plan, or from a purchase request's own harvest).
 */
export function orderStage(order: OrderView, hasWeighedLots: boolean): OrderStage {
  if (order.statusId !== ORDER.draft && order.statusId !== ORDER.delivering) return "none";
  if (liveInvoiceOf(order)) return "none";
  return hasWeighedLots ? "invoice" : activePlanOf(order) ? "plan-open" : "plan-new";
}
