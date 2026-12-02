import { toInstant } from "@/features/sales-orders/order-logic";
import { foldVietnamese } from "@/shared/presentation/fold-text";
import type { PlanLine, PlanView } from "./contracts";
import { PLAN } from "./contracts";

/** Pure rules of the harvest plan: the totals of a plan, the form lines and the body sent to the API. */
/** A line (a raft) can be harvested now when the API says so (the plan is Đã chốt or Đang thu, the raft's work-day plan is Đủ người or Đang làm, the caller may harvest there) and it has no lot yet. */
export const lineCanHarvest = (line: Pick<PlanLine, "lot" | "canHarvest">) => line.canHarvest && !line.lot;

/** The rafts of a plan whose work-day plan is not locked yet ("Bè B01, B02 chưa chốt lịch"), or undefined when every raft is. Such a plan cannot be confirmed ("Chốt kế hoạch"). A raft short of people only warns. */
export function unlockedRaftsText(plan: Pick<PlanView, "lines">) {
  const open = plan.lines.filter((line) => line.workPlan && (line.workPlan.status === "Staffing" || line.workPlan.status === "Ready")).map((line) => line.raftCode);
  return open.length ? `Bè ${open.join(", ")} chưa chốt lịch` : undefined;
}

/** Who reads the plan: the Owner (makes, confirms and cancels it) or the person that works it in the zone (records the harvest). */
export type PlanViewer = "owner" | "zone";
/**
 * One line telling the viewer what comes next on a plan of this status; empty for a plan that is over. The buttons themselves come from `allowedActions`,
 * so this only explains the stage. A plan is confirmed once, then harvested raft by raft, and completes by itself when every raft is done.
 */
export function planNextStepHint(statusId: number, viewer: PlanViewer): string {
  const owner = viewer === "owner";
  switch (statusId) {
    case PLAN.draft: return owner ? "Phiếu tạm: kiểm tra các dòng và nhân công của từng bè, rồi bấm Chốt kế hoạch để chốt đội các bè." : "";
    case PLAN.assigned: return "Đã chốt: bấm Ghi nhận thu hoạch ở từng bè khi kế hoạch ngày làm của bè đã chốt lịch.";
    case PLAN.harvesting: return "Đang thu: kế hoạch tự hoàn thành khi mọi bè đã thu xong.";
    default: return "";
  }
}

/** The totals of a plan by raft line: rafts, expected cages, lines with a lot. */
export function planTotals(lines: readonly PlanLine[]) {
  const cages = lines.some((line) => line.expectedCageCount != null) ? lines.reduce((sum, line) => sum + (line.expectedCageCount ?? 0), 0) : null;
  return { rafts: new Set(lines.map((line) => line.raftId)).size, cages, lots: lines.filter((line) => line.lot).length, lines: lines.length };
}

/**
 * One line of the form: one raft (no lanes are planned; its zone is the zone of the raft) with its expected cages, the people its work needs and the person in charge (empty = the default one of the API:
 * the Zone Manager of the zone, the Owner when it has none). The product is the one the raft farms and is never typed. A line with a lot or a skipped lane cannot be changed once the plan is given out.
 */
export type FormLine = { key: string; id?: string; zoneId: string; raftId: string; cages: string; note: string; people: string; responsibleId: string; locked: boolean };
/** `responsibleId` is the person in charge of the order when one is chosen; empty keeps the one the plan has (a new plan: who makes it). */
export type PlanForm = { code: string; plannedAt: string; note: string; orderIds: string[]; lines: FormLine[]; responsibleId?: string; rowVersion?: string };

/** A new line starts with the people needed empty: the Owner must say how many, nothing is assumed. */
export const blankFormLine = (zoneId = ""): FormLine => ({ key: crypto.randomUUID(), zoneId, raftId: "", cages: "", note: "", people: "", responsibleId: "", locked: false });

export function formLineOf(line: PlanLine, givenOut: boolean): FormLine {
  return {
    key: crypto.randomUUID(), id: line.id, zoneId: line.zone.id, raftId: line.raftId,
    cages: line.expectedCageCount == null ? "" : String(line.expectedCageCount), note: line.note ?? "",
    people: line.workPlan ? String(line.workPlan.requiredPeople) : "", responsibleId: line.workPlan?.responsible?.id ?? "", locked: givenOut && line.locked,
  };
}
/** The form of an existing plan; `plannedAt` is the wall time at +07:00 the caller worked out (the picker works in it). */
export const formOf = (plan: PlanView, plannedAt: string): PlanForm => ({
  code: plan.code, plannedAt, note: plan.note ?? "", orderIds: plan.orders.map((order) => order.id), rowVersion: plan.rowVersion,
  lines: plan.lines.map((line) => formLineOf(line, plan.statusId !== PLAN.draft)),
});

/**
 * What the linked orders still ask of one product, from an order line: ordered less delivered, in the unit of the line (`factor` kg per unit). `kgPerCage` is what the API says one cage of the product weighs
 * (the Lồng factor of the product, else the average of the cooperative); an older API leaves it out.
 */
export type OrderNeedLine = { productId: string; productName: string; unitId: string; unitName: string; factor: number; quantity: number; deliveredQuantity: number; kgPerCage?: number | null };
export type CoverageState = "enough" | "short" | "over" | "unknown";
/**
 * One product of the linked orders against the plan: `need` is what is still to deliver and `planned` what the lines of rafts farming it expect, both in `unit`
 * (the unit of the order lines when they all share one, otherwise kg). `planned` is null when the cages cannot be turned into that unit (no kg per cage known).
 * `gap` is planned less need (rounded to one decimal). A gap smaller than one cage is "Đủ" (cages are approximate: a cage more or less still sells), so `short` and `over` mean at least one cage; `cagesShort`
 * is the cages still missing, rounded to the nearest whole cage (at least 1 when short), for a new line to start from.
 */
export type CoverageRow = {
  productId: string; productName: string; unit: string; need: number; planned: number | null; gap: number | null; state: CoverageState; cagesShort: number;
  /** How many of `unit` one cage makes (1 when the unit is the cage) and the kg of one cage; null when not known. They turn a quantity of `unit` into cages and cages into kg. */
  perCage: number | null; kgPerCage: number | null;
};

const round1 = (value: number) => Math.round(value * 10) / 10;
const KG_PER_TON = 1000;
/** The "Lồng" unit of a product, by name without diacritics (the order unit list names it so). */
export const isCageUnit = (unitName: string) => ["long", "cage"].includes(foldVietnamese(unitName.trim()).toLowerCase());

/**
 * The coverage of every product the orders still have to deliver by the cages the plan expects of it. With one unit on the order lines the result is in that unit
 * (cages compare directly; any other unit goes through kg: cages x kg per cage / factor); with several units, or when orders mix units, in kg (quantity x factor
 * against cages x kg per cage). Lines with nothing left to deliver are ignored.
 */
export function coverage(lines: readonly OrderNeedLine[], plannedCages: ReadonlyMap<string, number>): CoverageRow[] {
  const left = lines.map((line) => ({ ...line, remaining: line.quantity - line.deliveredQuantity })).filter((line) => line.remaining > 0);
  const byProduct = new Map<string, typeof left>();
  for (const line of left) byProduct.set(line.productId, [...(byProduct.get(line.productId) ?? []), line]);
  return [...byProduct.entries()].map(([productId, rows]): CoverageRow => {
    const cages = plannedCages.get(productId) ?? 0, productName = rows[0].productName, remaining = rows.reduce((sum, row) => sum + row.remaining, 0);
    const oneUnit = new Set(rows.map((row) => isCageUnit(row.unitName) ? "cage" : row.unitId)).size === 1, first = rows[0];
    // The kg of one cage of this product: what the API says on a line, else the factor of a Lồng line of the orders; none when neither is known.
    const cageKg = rows.find((row) => row.kgPerCage != null && row.kgPerCage > 0)?.kgPerCage ?? rows.find((row) => isCageUnit(row.unitName) && row.factor > 0)?.factor ?? null;
    // `perCage`: how many of `unit` one cage makes; null when that is not known.
    let unit: string, need: number, perCage: number | null;
    if (oneUnit && isCageUnit(first.unitName)) { unit = first.unitName; need = remaining; perCage = 1; }
    else if (oneUnit && first.factor > 0) { unit = first.unitName; need = remaining; perCage = cageKg && cageKg / first.factor; }
    else { unit = "kg"; need = rows.reduce((sum, row) => sum + row.remaining * row.factor, 0); perCage = cageKg; }
    const planned = perCage == null ? null : round1(cages * perCage), gap = planned == null ? null : round1(planned - round1(need));
    // Whether the plan is less than one cage off is judged on the exact figures, not on the rounded ones shown.
    const exactGap = perCage == null ? null : cages * perCage - need;
    // Less than one cage off is "Đủ"; a unit that cannot say what a cage is falls back to an exact match.
    const oneCage = perCage ?? 0, state: CoverageState = gap == null || exactGap == null ? "unknown" : Math.abs(exactGap) < 1e-9 || Math.abs(exactGap) < oneCage - 1e-9 ? "enough" : exactGap < 0 ? "short" : "over";
    return { productId, productName, unit, need: round1(need), planned, gap, state, cagesShort: state === "short" && gap != null && perCage ? Math.max(1, Math.round(-gap / perCage)) : 0, perCage, kgPerCage: cageKg };
  }).sort((a, b) => a.productName.localeCompare(b.productName, "vi"));
}

const quantityFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
export const coverageQuantity = (value: number, unit: string) => `${quantityFormat.format(value)} ${unit}`;
/** "72 Lồng (≈ 3,6 tấn)" or "3 Tấn (≈ 60 lồng)": a quantity in the unit of the orders with its equivalent in the other unit, so the office reads it in tons and the crew follows it by cages. */
export function coverageQuantityWithEquivalent(row: CoverageRow, value: number): string {
  const main = coverageQuantity(value, row.unit);
  if (isCageUnit(row.unit)) return row.kgPerCage ? `${main} (≈ ${weightText(value * row.kgPerCage)})` : main;
  return row.perCage ? `${main} (≈ ${quantityFormat.format(Math.round(value / row.perCage))} lồng)` : main;
}
/** The weight of some cages, "≈ 250 kg" or "≈ 2,5 tấn"; empty when the kg of a cage is not known. */
export const cageWeightText = (cages: number, kgPerCage?: number | null) => kgPerCage && kgPerCage > 0 && cages > 0 ? `≈ ${weightText(cages * kgPerCage)}` : "";
function weightText(kg: number) { return kg >= KG_PER_TON ? `${quantityFormat.format(round1(kg / KG_PER_TON))} tấn` : `${quantityFormat.format(round1(kg))} kg`; }
/** "Đủ", "Thiếu 40 Lồng" or "Dư 10 Lồng"; "Chưa quy đổi được" when the cages cannot be turned into the unit of the orders. */
export function coverageText(row: CoverageRow): string {
  if (row.state === "unknown" || row.gap == null) return "Chưa quy đổi được";
  return row.state === "enough" ? "Đủ" : `${row.state === "short" ? "Thiếu" : "Dư"} ${coverageQuantity(Math.abs(row.gap), row.unit)}`;
}
/** What the plan still lacks of the orders, as "40 Lồng Hàu béo, 10 kg Cá"; undefined when nothing is short. */
export const shortageText = (rows: readonly CoverageRow[]) => {
  const short = rows.filter((row) => row.state === "short" && row.gap != null).map((row) => `${coverageQuantity(-(row.gap ?? 0), row.unit)} ${row.productName}`);
  return short.length ? short.join(", ") : undefined;
};

/** The cages the lines expect of each product (the product of the raft of each line), leaving out the line `except`. */
export function plannedCages(lines: readonly FormLine[], productOf: (raftId: string) => string | undefined, except?: string): Map<string, number> {
  const total = new Map<string, number>();
  for (const line of lines) {
    const product = line.key === except ? undefined : productOf(line.raftId), cages = cageCount(line.cages);
    if (product && cages) total.set(product, (total.get(product) ?? 0) + cages);
  }
  return total;
}

/** Cages typed with a comma or a point: above 0, at most 100.000 and at most 2 decimals (0,5 is half a cage), otherwise null. */
export const cageCount = (value: string) => { const parsed = Number(value.trim().replace(",", ".")); return value.trim() && Number.isFinite(parsed) && parsed > 0 && parsed <= 100_000 && Math.abs(parsed * 100 - Math.round(parsed * 100)) < 1e-6 ? parsed : null; };

/** People a line needs: a whole number from 1 to 500. */
export const peopleCount = (value: string) => /^\d+$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= 500 ? Number(value) : null;

/** What is wrong with the first step (the order and the time), in the user's words; undefined when it is fine. */
export function ordersStepProblem(form: Pick<PlanForm, "plannedAt" | "orderIds">): string | undefined {
  if (!form.plannedAt) return "Chọn thời gian dự kiến.";
  // A plan is made for exactly one sales order (MSG-PLAN-07), so every lot of it belongs to one customer.
  if (!form.orderIds.length) return "Chọn đơn đặt hàng cho kế hoạch thu hoạch.";
  if (form.orderIds.length > 1) return "Mỗi kế hoạch chỉ gắn một đơn đặt hàng. Hãy bỏ bớt đơn.";
  return undefined;
}

/** What is wrong with the rafts of the second step; undefined when they are fine. */
export function raftsStepProblem(form: Pick<PlanForm, "lines">): string | undefined {
  if (!form.lines.length) return "Thêm ít nhất một dòng bè.";
  const rafts = new Set<string>();
  for (const [index, line] of form.lines.entries()) {
    const position = index + 1;
    if (!line.raftId) return `Dòng ${position}: chọn bè.`;
    // One raft is one line (one lot).
    if (rafts.has(line.raftId)) return `Dòng ${position}: bè đã có ở dòng khác của kế hoạch.`;
    rafts.add(line.raftId);
    if (line.cages.trim() && !cageCount(line.cages)) return `Dòng ${position}: lồng dự kiến phải lớn hơn 0 và có tối đa 2 số lẻ (được nhập 0,5).`;
    if (!line.people.trim()) return `Dòng ${position}: nhập số người cần.`;
    if (!peopleCount(line.people)) return `Dòng ${position}: số người cần phải từ 1 đến 500.`;
  }
  return undefined;
}

/** The first thing wrong with the form, in the user's words; undefined when it can be sent. */
export const planFormProblem = (form: PlanForm): string | undefined => ordersStepProblem(form) ?? raftsStepProblem(form);

/** The JSON body of a save. Lines of an existing plan carry their id so the API keeps the lot and the lanes an older plan has (an empty `laneNumbers` leaves them as they are). */
export function buildPlanBody(form: PlanForm) {
  return {
    code: form.code.trim() || null, plannedAt: toInstant(form.plannedAt), note: form.note.trim() || null, salesOrderIds: form.orderIds,
    lines: form.lines.map((line) => ({
      ...(line.id ? { id: line.id } : {}), raftId: line.raftId, laneNumbers: [],
      expectedCageCount: cageCount(line.cages), note: line.note.trim() || null,
      requiredPeople: peopleCount(line.people) ?? 1, ...(line.responsibleId ? { responsibleAccountId: line.responsibleId } : {}),
    })),
    ...(form.responsibleId ? { responsibleAccountId: form.responsibleId } : {}),
    ...(form.rowVersion ? { rowVersion: form.rowVersion } : {}),
  };
}

/** "8/10 lồng": the cages recorded against the cages of the order; only the cages recorded when the order does not say its cages; nothing from an older API. */
export function orderCagesText(plan: Pick<PlanView, "orderedCages" | "harvestedCages">): string | undefined {
  if (plan.harvestedCages == null) return undefined;
  const harvested = plan.harvestedCages.toLocaleString("vi-VN");
  return plan.orderedCages == null ? `${harvested} lồng` : `${harvested}/${plan.orderedCages.toLocaleString("vi-VN")} lồng`;
}

/** What the harvest form needs of a plan line: the raft, what the line expects (to start the cages from) and the orders the plan serves, with their customers. */
export const harvestPlanFor = (plan: Pick<PlanView, "code"> & Partial<Pick<PlanView, "orders" | "id">>, line: PlanLine) => ({
  orders: plan.orders ?? [], planId: plan.id,
  lineId: line.id, planCode: plan.code, raftId: line.raftId, raftCode: line.raftCode,
  expectedProductId: line.expectedProduct?.id, expectedCageCount: line.expectedCageCount ?? undefined, expectedHarvestDate: line.expectedHarvestDate ?? undefined,
});
export type HarvestPlanTarget = ReturnType<typeof harvestPlanFor>;
