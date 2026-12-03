import { sheetKgOf, type OrderSheet } from "@/features/harvest-lots/order-sheet-contracts";
import type { CreateInvoice, LotForSale, UpdateInvoice } from "@/features/sales-invoices/contracts";
import { toKg } from "@/features/sales-invoices/invoice-draft";
import { lineAmount, parseQuantity } from "@/features/sales-orders/order-logic";
import { rateWire, salesLineVat, type LineRate } from "@/features/sales-pos/sales-vat";
import type { DraftLine, InvoiceDraft } from "./contracts";

/** Pure rules of the invoice editor: money per unit, totals with the advance, the discount share, the lots to offer, validation and the request bodies. */

export type EditorUnit = { id: string; name: string; factor: number; salePrice: number | null };
/**
 * One line of the form. `unitId` is null for a line of an old invoice made before units existed (counted in kg). `referencePrice` is what a typed price is compared
 * with: the price of the order line, or the list price of a line added outside the order. `kg` is the weighed kg (always required); for a line counted in kg it equals the quantity.
 */
export type EditorLine = LineRate & {
  key: string; lineId: string | null; orderLineId: string | null; productId: string; productCode: string; productName: string; sizeMinCm?: number | null; sizeMaxCm?: number | null;
  units: EditorUnit[]; unitId: string | null; unitName: string; factor: number;
  quantity: string; kg: string; lotId: string; lotCode: string; unitPrice: number | null; referencePrice: number | null;
  ordered: number | null; delivered: number | null;
  /** The weighing sheet (phiếu cân) the line takes its kg from: the kg are the sheet's and cannot be typed. Absent or null for a line that sells free stock of the lot. */
  sheetId?: string | null; sheetCode?: string | null;
};

/** A line that takes its kg from a weighing sheet. */
export const isSheetLine = (line: Pick<EditorLine, "sheetId">) => !!line.sheetId;
/** The quantity in the unit of a line that `kg` make, to 3 decimals: how the API counts a line taken from a sheet counted in cages or boxes. */
export const unitQuantityOf = (kg: number, factor: number) => Math.round((kg / (factor || 1)) * 1000) / 1000;

/** A line counted in kg: the quantity is the weighed kg. */
export const countsInKg = (line: Pick<EditorLine, "factor">) => line.factor === 1;
const kgText = (value: number) => String(value);

/** The quantity of the line in its unit, or null when it is not a valid quantity. */
export function lineQuantity(line: EditorLine): number | null {
  if (!countsInKg(line)) return parseQuantity(line.quantity);
  const kg = toKg(line.kg);
  return kg > 0 && Number.isFinite(kg) ? kg : null;
}
/** Amount of a line: quantity in its unit × price per that unit, rounded half up to the dong (kg × price per kg for a kg line). Without VAT. */
export const lineMoney = (line: EditorLine) => lineAmount(lineQuantity(line), line.unitPrice);
/** The output VAT of a line: its amount × the percent of its rate, rounded half up to the dong. */
export const lineVatMoney = (line: EditorLine) => salesLineVat(lineMoney(line), line.vatPercent);
/** A line with a quantity typed takes part in the invoice; a line of the order with nothing typed (nothing left to deliver) is simply left out. */
export const isActive = (line: EditorLine) => (countsInKg(line) ? line.kg.trim() : line.quantity.trim()) !== "";

/** The kg a quantity in another unit weighs by the unit's factor (a cage of the product), as a starting value the user may correct with the scale's figure. */
const kgOf = (quantity: string, factor: number) => {
  const value = Number(quantity.replace(",", ".")) || 0;
  return value > 0 ? String(Math.round(value * (factor || 1) * 1000) / 1000) : "";
};

/** Typing the quantity sets the weighed kg too: the same number on a kg line, the quantity times the unit's kg on a cage line (a kg typed from the scale is kept). */
export function withQuantity(line: EditorLine, value: string): EditorLine {
  // The kg of a sheet line are the sheet's: typing changes nothing.
  if (isSheetLine(line)) return line;
  if (countsInKg(line)) return { ...line, quantity: value, kg: value };
  // A kg typed from the scale is kept; only an empty or still-estimated kg follows the quantity.
  const estimated = !line.kg.trim() || line.kg === kgOf(line.quantity, line.factor);
  return estimated ? { ...line, quantity: value, kg: kgOf(value, line.factor) } : { ...line, quantity: value };
}

/** A line opened from an order with a quantity but no weighed kg yet gets the kg its quantity weighs, so the field never starts empty. */
export function withEstimatedKg(line: EditorLine): EditorLine {
  return countsInKg(line) || line.kg.trim() ? line : { ...line, kg: kgOf(line.quantity, line.factor) };
}

/**
 * Choosing a weighed lot fills the quantity with the kg of the line's product still available on it (in the unit of the line), so nothing is retyped; a quantity already typed (or the order's remainder)
 * is only lowered to what the lot has. A lot the API lists has been weighed: its kg are the weighed ones.
 */
export function fillFromLot(line: EditorLine, lot: LotForSale | undefined, need?: number): EditorLine {
  if (!lot) return line;
  const kg = lot.products?.find((own) => own.productId === line.productId)?.remainingKg ?? lot.remainingKg;
  const available = Math.floor((kg / (line.factor || 1)) * 100) / 100;
  if (!(available > 0)) return line;
  const current = Number(line.quantity.replace(",", ".")) || 0;
  // With nothing typed, a lot after the first takes only what the order still asks for (`need`), else all it has.
  const wanted = current > 0 ? current : need !== undefined && need > 0 ? need : available;
  const quantity = Math.min(wanted, available), filled = withQuantity(line, String(quantity));
  // A line counted in another unit (a cage) also gets the kg that quantity weighs.
  return countsInKg(line) ? filled : { ...filled, kg: String(Math.round(quantity * (line.factor || 1) * 1000) / 1000) };
}

/** The key of a product on a lot: what the ledger holds and what the lines take are counted per product on each lot. */
const takeKey = (lotId: string, productId: string) => `${lotId}|${productId}`;

/**
 * The free kg of the product the API lists on the lot: what is left after the kg held back for the sheets of open orders (the lot's own for an old lot not split per product; a backend
 * that does not send `freeKg` has nothing held back); null for a lot the API does not list for sale.
 */
export function lotKgLeft(lot: LotForSale | undefined, productId: string): number | null {
  if (!lot) return null;
  if (!lot.products?.length) return lot.freeKg ?? lot.remainingKg;
  const own = lot.products.find((row) => row.productId === productId);
  return own ? own.freeKg ?? own.remainingKg : 0;
}

/**
 * The weighed kg the saved invoice already takes from each product on each lot's free stock: an edit gives them back before it takes again, and the API's remaining no longer counts them.
 * A line from a sheet takes nothing from the free stock (its kg leave the sheet's own reserve), so it is not counted.
 */
export function savedTakes(lines: readonly EditorLine[]): ReadonlyMap<string, number> {
  const taken = new Map<string, number>();
  for (const line of lines) if (line.lineId !== null && line.lotId && !isSheetLine(line)) taken.set(takeKey(line.lotId, line.productId), (taken.get(takeKey(line.lotId, line.productId)) ?? 0) + (toKg(line.kg) || 0));
  return taken;
}

/**
 * What is left for one free-stock line in kg: the lot's free kg plus what the saved invoice gives back, less what the other free-stock lines of the form take from the same product on the same lot.
 * A line from a sheet has its kg fixed and is not counted here: null.
 */
export function kgLeftForLine(line: EditorLine, lines: readonly EditorLine[], lots: readonly LotForSale[], saved: ReadonlyMap<string, number>): number | null {
  if (isSheetLine(line)) return null;
  const left = line.lotId ? lotKgLeft(lots.find((lot) => lot.id === line.lotId), line.productId) : null;
  if (left === null) return null;
  const key = takeKey(line.lotId, line.productId);
  const others = lines.filter((other) => other.key !== line.key && !isSheetLine(other) && isActive(other) && takeKey(other.lotId, other.productId) === key).reduce((sum, other) => sum + (toKg(other.kg) || 0), 0);
  return Math.max(0, Math.round((left + (saved.get(key) ?? 0) - others) * 1000) / 1000);
}

/** The quantity in the unit of the line that `kg` allows, rounded down so the kg it weighs never exceeds them. */
export const quantityForKg = (kg: number, factor: number) => Math.floor((kg / (factor || 1)) * 1000) / 1000;

/**
 * The lines a new invoice starts with never take more than the lots hold (the weighed kg are the truth): each line is lowered, in order, to what its lot still has after the lines before it.
 * A line counted in another unit gets the kg of that quantity.
 */
export function capToLots(lines: readonly EditorLine[], lots: readonly LotForSale[]): EditorLine[] {
  const capped: EditorLine[] = [];
  for (const line of lines) {
    const left = kgLeftForLine(line, capped, lots, new Map());
    const quantity = Number(line.quantity.replace(",", ".")) || 0;
    if (left === null || !(quantity > 0) || quantity * (line.factor || 1) <= left) { capped.push(line); continue; }
    const allowed = quantityForKg(left, line.factor);
    const next = withQuantity(line, allowed > 0 ? String(allowed) : "");
    capped.push(countsInKg(next) || !(allowed > 0) ? next : { ...next, kg: String(Math.round(allowed * (line.factor || 1) * 1000) / 1000) });
  }
  return capped;
}

/** The first product on a lot that the lines take more of than is left, in the user's words; undefined when every lot holds enough. A lot the API no longer lists is checked by the API. */
export function overdrawnLot(lines: readonly EditorLine[], lots: readonly LotForSale[], saved: ReadonlyMap<string, number>): string | undefined {
  const taken = new Map<string, { line: EditorLine; kg: number }>();
  for (const line of lines.filter(isActive)) {
    if (!line.lotId || isSheetLine(line)) continue;
    const key = takeKey(line.lotId, line.productId), kg = toKg(line.kg) || 0;
    taken.set(key, { line, kg: (taken.get(key)?.kg ?? 0) + kg });
  }
  for (const [key, { line, kg }] of taken) {
    const left = lotKgLeft(lots.find((lot) => lot.id === line.lotId), line.productId);
    if (left === null) continue;
    const available = Math.round((left + (saved.get(key) ?? 0)) * 1000) / 1000;
    if (Math.round(kg * 1000) / 1000 > available) return `Lô ${line.lotCode} chỉ còn ${kgText(available)} kg ${line.productName}, các dòng đang lấy ${kgText(Math.round(kg * 1000) / 1000)} kg. Hãy giảm số lượng hoặc chọn thêm lô khác.`;
  }
  return undefined;
}

/** A line of the draft from "Xử lý đặt hàng": what is left to deliver, at the price and in the unit of the order line, with the lot the draft proposes already chosen. */
export function lineFromDraft(source: DraftLine, key: string, productUnits: readonly EditorUnit[]): EditorLine {
  const remaining = source.quantity > 0 ? source.quantity : 0;
  const unit: EditorUnit = { id: source.unitId, name: source.unitName, factor: source.factor, salePrice: source.listPrice ?? null };
  return {
    key, lineId: null, orderLineId: source.salesOrderLineId, productId: source.productId, productCode: source.productCode, productName: source.productName, sizeMinCm: source.sizeMinCm, sizeMaxCm: source.sizeMaxCm,
    units: productUnits.some((row) => row.id === unit.id) ? [...productUnits] : [unit, ...productUnits], unitId: unit.id, unitName: unit.name, factor: unit.factor,
    quantity: remaining ? kgText(remaining) : "", kg: source.factor === 1 && remaining ? kgText(remaining) : "", lotId: source.suggestedLotId ?? "", lotCode: source.suggestedLotCode ?? "",
    unitPrice: source.unitPrice, referencePrice: source.unitPrice, ordered: source.orderedQuantity, delivered: source.deliveredQuantity,
    vatRateId: source.vatRateId ?? null, vatName: source.vatRateName ?? null, vatPercent: source.vatPercent,
  };
}

/** `lot` is the lot as the API lists it for sale; null for a lot that is only known by the code (already on the line). `suggested`: its harvest plan serves the order. */
export type LotOption = { id: string; code: string; lot: LotForSale | null; planCode: string | null; suggested: boolean; leftKg: number | null };
/**
 * The lots a line may name: the weighed lots of the harvest that hold the product and still have kg of it (a lot not split by product holds any), the lots of the harvest plan that serves the order first
 * (marked with the plan code), then the rest in the order of the API. The lot already on the line stays in the list even when it has no kg left or is no longer open (an invoice being changed).
 * `taken`: the lots the other lines of the same product already use, which the line cannot take again.
 */
export function lotOptions(line: Pick<EditorLine, "productId" | "lotId" | "lotCode">, lots: readonly LotForSale[], taken: ReadonlySet<string> = new Set()): LotOption[] {
  const fits = lots.filter((lot) => lot.id === line.lotId
    || (!taken.has(lot.id) && (!lot.products?.length || lot.products.some((own) => own.productId === line.productId)) && (lotKgLeft(lot, line.productId) ?? 0) > 0));
  const options = fits.map<LotOption>((lot) => ({ id: lot.id, code: lot.lotCode, lot, planCode: lot.harvestPlanCode ?? null, suggested: !!lot.suggested, leftKg: lotKgLeft(lot, line.productId) }));
  if (line.lotId && !options.some((row) => row.id === line.lotId)) options.push({ id: line.lotId, code: line.lotCode, lot: null, planCode: null, suggested: false, leftKg: null });
  return options.map((row, order) => ({ row, order })).sort((a, b) => Number(b.row.suggested) - Number(a.row.suggested) || a.order - b.order).map(({ row }) => row);
}

/** `roundHalfUp(a × b / c)` in integers, so large amounts do not lose digits. */
function ratio(a: number, b: number, c: number): number {
  const two = BigInt(2), base = BigInt(Math.round(c));
  return Number((two * BigInt(Math.round(a)) * BigInt(Math.round(b)) + base) / (two * base));
}
/**
 * The share of the order discount an invoice takes: the order discount split by goods amount, never more than what earlier invoices left of it. The draft already holds the
 * share for the goods it proposes (`discountShare` for `subtotal`); for other quantities the share follows the goods in proportion, never above the order discount.
 * The seller may type another amount.
 */
export function discountShare(draft: Pick<InvoiceDraft, "orderDiscount" | "discountShare" | "subtotal">, invoiceSubtotal: number): number {
  if (invoiceSubtotal === draft.subtotal) return draft.discountShare;
  if (draft.discountShare <= 0 || draft.subtotal <= 0 || invoiceSubtotal <= 0) return 0;
  return Math.min(draft.orderDiscount, ratio(draft.discountShare, invoiceSubtotal, draft.subtotal));
}

export type Totals = { subtotal: number; vatTotal: number; discount: number; otherCharges: number; total: number; advance: number; due: number; cash: number; rest: number; extra: number };
/**
 * Money of the invoice: the goods (without VAT), the output VAT (the sum of the rounded VAT of each line), and the total = goods + VAT - discount + other charges. The discount
 * and the other charges apply to the total with VAT and never change the VAT. The advance held for the order is set against it automatically (up to the total); cash is what the customer hands over for the rest;
 * what is neither is the rest (Trả sau or VietQR), what is more than the rest is extra.
 */
export function invoiceTotals(input: { lines: readonly EditorLine[]; discount: number; otherCharges: number; advanceLeft: number; cash: number }): Totals {
  const active = input.lines.filter(isActive);
  const subtotal = active.reduce((sum, line) => sum + lineMoney(line), 0), vatTotal = active.reduce((sum, line) => sum + lineVatMoney(line), 0);
  const total = Math.max(0, subtotal + vatTotal - input.discount + input.otherCharges);
  const advance = Math.min(Math.max(0, input.advanceLeft), total), due = total - advance;
  return { subtotal, vatTotal, discount: input.discount, otherCharges: input.otherCharges, total, advance, due, cash: input.cash, rest: Math.max(0, due - input.cash), extra: Math.max(0, input.cash - due) };
}

/** The answers of the user to the questions of the API in the current save. */
export type Answers = { priceLines: ReadonlySet<number>; discount: boolean; payLater: boolean; subtract: boolean | null; owedBack: boolean };
export const noAnswers: Answers = { priceLines: new Set(), discount: false, payLater: false, subtract: null, owedBack: false };

/** "transfer": the rest by bank transfer to the VietQR code shown in the panel, the invoice saved now (KiotViet "Chuyển khoản"); "vietQr": the old sale that waited for its transfer. */
export type PaymentMode = "standard" | "vietQr" | "transfer";
export type Form = {
  lines: readonly EditorLine[]; code: string; note: string; discount: number; otherCharges: number; cash: number; payLater: boolean;
  walkIn: boolean;
};
const codePattern = /^[A-Za-z0-9._-]{1,30}$/;
export const vietQrCodeLength = 25;

/** The first thing wrong with the form in the user's words; undefined when it can be sent. `payment` is false when an invoice is changed (what was paid stays as it is). */
export function firstProblem(form: Form, totals: Totals, options: { payment: boolean; mode?: PaymentMode; stock?: { lots: readonly LotForSale[]; saved: ReadonlyMap<string, number> } }): string | undefined {
  const active = form.lines.filter(isActive);
  if (!active.length) return "Nhập số lượng ít nhất một dòng hàng.";
  for (const line of active) {
    // A product can have several lot lines, so a problem is named by the product, not by a row number.
    const name = line.productName;
    if (lineQuantity(line) === null) return `${name}: số lượng phải lớn hơn 0, tối đa 3 chữ số thập phân.`;
    if (!line.lotId) return `${name}: chọn lô thu hoạch.`;
    const kg = toKg(line.kg);
    if (!(kg > 0) || Math.round(kg * 1000) / 1000 !== kg) return `${name}: nhập số kg cân, lớn hơn 0, tối đa 3 chữ số thập phân.`;
    if (!(line.unitPrice && line.unitPrice > 0)) return `${name}: nhập đơn giá.`;
  }
  const overdrawn = options.stock ? overdrawnLot(form.lines, options.stock.lots, options.stock.saved) : undefined;
  if (overdrawn) return overdrawn;
  const trimmed = form.code.trim();
  if (trimmed && !codePattern.test(trimmed)) return "Mã hóa đơn gồm chữ, số, dấu chấm, gạch ngang hoặc gạch dưới, tối đa 30 ký tự.";
  if ((options.mode === "vietQr" || options.mode === "transfer") && trimmed.length > vietQrCodeLength) return `Mã hóa đơn dùng làm nội dung chuyển khoản VietQR nên tối đa ${vietQrCodeLength} ký tự.`;
  if (totals.discount > totals.subtotal + totals.vatTotal + totals.otherCharges) return "Giảm giá không được lớn hơn tổng tiền hàng và thuế.";
  if (!options.payment) return undefined;
  if (options.mode === "vietQr") return totals.rest > 0 ? undefined : "Không còn số tiền cần thu qua VietQR: tiền mặt và tiền ứng đã đủ.";
  if (options.mode === "transfer") return trimmed ? undefined : "Chưa có mã hóa đơn cho nội dung chuyển khoản: chờ mã VietQR hiện ra.";
  if (totals.rest > 0 && !form.payLater) return "Khách chưa thanh toán đủ: nhận thêm tiền, chọn Trả sau hoặc thanh toán VietQR phần còn lại.";
  if (totals.rest > 0 && form.walkIn) return "Khách lẻ không thể trả sau: hãy nhận đủ tiền.";
  return undefined;
}

/**
 * The lines sent to the API: only the lines with a quantity, kg always, the quantity only for a unit that is not kg, the price flag only for a price changed and answered.
 * A question of the API names the line by its place in what was sent, so the answers are kept by that place.
 */
function bodyLines(form: Form, answers: Answers, keepUnit: (line: EditorLine) => boolean) {
  return form.lines.filter(isActive).map((line, index) => ({
    productId: line.productId, harvestLotId: line.lotId, kg: toKg(line.kg), ...(line.orderLineId ? { salesOrderLineId: line.orderLineId } : {}), ...(line.sheetId ? { weighingSheetId: line.sheetId } : {}),
    ...(keepUnit(line) && line.unitId ? { unitId: line.unitId } : {}), ...(!countsInKg(line) ? { quantity: lineQuantity(line)! } : {}),
    unitPrice: line.unitPrice, ...rateWire(line),
    ...(line.referencePrice !== null && line.unitPrice !== line.referencePrice ? { priceDecidedByOwner: answers.priceLines.has(index) } : {}),
  }));
}
const common = (form: Form, answers: Answers, totals: Totals, keepUnit: (line: EditorLine) => boolean) => {
  // No "sold the whole lot" marks: the API closes a lot when the invoice leaves it with no kg and reopens it when an edit gives kg back.
  const lines = bodyLines(form, answers, keepUnit);
  return {
    code: form.code.trim() || null, note: form.note.trim() || null, lines,
    discount: totals.discount || null, discountDecidedByOwner: answers.discount, otherCharges: totals.otherCharges || null,
  };
};

/** The body of POST /api/sales-invoices: customer and zone come from the order. */
export function buildCreateBody(orderId: string, form: Form, answers: Answers, totals: Totals, deduplicationKey: string, mode: PaymentMode = "standard"): CreateInvoice {
  return {
    salesOrderId: orderId, ...common(form, answers, totals, () => true),
    // VietQR: the rest waits for the transfer, so there is nothing to subtract from the debt and nothing owed.
    payment: mode === "vietQr" ? { cashAmount: totals.cash, rest: "VietQr", subtractExtraFromDebt: null, payLaterOwnerAgreed: false }
      // Chuyển khoản: the invoice takes what arrived with its code; the code (the transfer content) is in the body.
      : mode === "transfer" ? { cashAmount: totals.cash, rest: "Transfer", subtractExtraFromDebt: null, payLaterOwnerAgreed: false }
      : { cashAmount: totals.cash, rest: totals.rest > 0 ? "PayLater" : "None", subtractExtraFromDebt: answers.subtract, payLaterOwnerAgreed: answers.payLater },
    deduplicationKey,
  };
}
/**
 * The body of PUT /api/sales-invoices/{id}: the whole content again, like a receipt. A line of an old invoice keeps no unit (counted in kg).
 * The API keeps what is left out, so the amounts and the note are always sent: 0 and "" are how the user clears them.
 */
export function buildUpdateBody(rowVersion: string, form: Form, answers: Answers, totals: Totals): UpdateInvoice {
  return {
    ...common(form, answers, totals, (line) => line.unitId !== null), discount: totals.discount, otherCharges: totals.otherCharges, note: form.note.trim(),
    rowVersion, ...(answers.owedBack ? { confirmOwedBack: true } : {}),
  };
}

/** The effect on the answers of a "yes" to a question of the API, by the field it names. */
export function withAnswer(answers: Answers, patch: { kind: "line"; index: number } | { kind: "discount" | "payLater" | "subtract" | "owedBack" | "qr" }, yes: boolean): Answers {
  switch (patch.kind) {
    case "line": return { ...answers, priceLines: new Set([...answers.priceLines, patch.index]) };
    case "discount": return { ...answers, discount: true };
    case "payLater": return { ...answers, payLater: true };
    case "owedBack": return { ...answers, owedBack: true };
    case "subtract": return { ...answers, subtract: yes };
    default: return answers;
  }
}

/** The lines of one product on the invoice: the lines of an order line (or, outside the order, of one product in one unit), each on its own lot. */
export type LineGroup = { key: string; lines: EditorLine[] };
/** The lines grouped for the table, in the order each group first appears: one row per product with a sub-row per lot. */
export function groupLines(lines: readonly EditorLine[]): LineGroup[] {
  const groups = new Map<string, LineGroup>();
  for (const line of lines) {
    const key = line.orderLineId ? `order:${line.orderLineId}` : `product:${line.productId}:${line.unitId ?? "kg"}`;
    const group = groups.get(key) ?? { key, lines: [] };
    group.lines.push(line);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** What a group delivers in all and what the order asked: delivered by earlier invoices plus the lines of this one. `ordered` is null for goods outside the order. */
export function groupDelivery(group: LineGroup): { ordered: number | null; delivered: number; short: boolean } {
  const ordered = group.lines[0].ordered, before = group.lines[0].delivered ?? 0;
  const delivered = Math.round((before + group.lines.filter(isActive).reduce((sum, line) => sum + (lineQuantity(line) ?? 0), 0)) * 1000) / 1000;
  return { ordered, delivered, short: ordered !== null && delivered < ordered };
}

/** What the order still asks of the product after the other lines of the group, in the unit of the line; undefined for goods outside the order. */
export function stillNeeded(group: LineGroup, except: EditorLine): number | undefined {
  const { ordered } = groupDelivery(group);
  if (ordered === null) return undefined;
  const others = group.lines.filter((line) => line.key !== except.key && isActive(line)).reduce((sum, line) => sum + (lineQuantity(line) ?? 0), 0);
  return Math.max(0, Math.round((ordered - (group.lines[0].delivered ?? 0) - others) * 1000) / 1000);
}

/** "B1-03" out of "DEMO-01-B1-03-20261117": the lot code without the zone it starts with and the harvest date it ends with; the full code stays in a tooltip. */
export function shortLotLabel(code: string, zoneCode?: string): string {
  const withoutDate = code.replace(/-\d{8}$/, "");
  const prefix = zoneCode ? `${zoneCode}-` : "";
  const short = prefix && withoutDate.startsWith(prefix) && withoutDate.length > prefix.length ? withoutDate.slice(prefix.length) : withoutDate;
  return short || code;
}

/** "29/11" out of the harvest date of a lot; empty for a lot the API does not list. */
export const shortHarvestDate = (date: string | undefined) => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : "");

/**
 * Every lot the goods of a group may come from: the lots that hold the product (the lots of the harvest plan of the order first) and the lots its lines already name,
 * even when nothing is left on them (an invoice being changed).
 */
export function groupLotOptions(group: LineGroup, lots: readonly LotForSale[]): LotOption[] {
  const seen = new Map<string, LotOption>();
  for (const line of [{ ...group.lines[0], lotId: "", lotCode: "" }, ...group.lines.filter((line) => line.lotId && !isSheetLine(line))]) {
    for (const option of lotOptions(line, lots)) if (!seen.has(option.id)) seen.set(option.id, option);
  }
  return [...seen.values()].map((row, order) => ({ row, order })).sort((a, b) => Number(b.row.suggested) - Number(a.row.suggested) || a.order - b.order).map(({ row }) => row);
}

/** What the lines of a group take in all (in the unit of the lines) and what the order still asks of this invoice (null for goods outside the order). */
export function groupTake(group: LineGroup): { taken: number; needed: number | null } {
  const taken = Math.round(group.lines.filter(isActive).reduce((sum, line) => sum + (lineQuantity(line) ?? 0), 0) * 1000) / 1000;
  const { ordered } = groupDelivery(group);
  return { taken, needed: ordered === null ? null : Math.max(0, Math.round((ordered - (group.lines[0].delivered ?? 0)) * 1000) / 1000) };
}

/**
 * Ticks a lot for a group: the first line of the group without a lot takes it, else a new line of the same goods does. The quantity is what the order still asks (or what is typed),
 * lowered to what the lot has. A lot the group already takes from, or a lot that is not listed, changes nothing.
 */
export function takeLot(lines: readonly EditorLine[], groupKey: string, lot: LotForSale | undefined, key: string): EditorLine[] {
  const group = groupLines(lines).find((row) => row.key === groupKey);
  if (!group || !lot || group.lines.some((line) => line.lotId === lot.id && !isSheetLine(line))) return [...lines];
  const blank = group.lines.find((line) => !line.lotId);
  const base = blank ?? { ...group.lines[0], key, lineId: null, quantity: "", kg: "", lotId: "", lotCode: "", sheetId: null, sheetCode: null };
  const filled = fillFromLot({ ...base, lotId: lot.id, lotCode: lot.lotCode }, lot, stillNeeded(group, base));
  return blank ? lines.map((line) => line.key === blank.key ? filled : line) : [...lines, filled];
}

/**
 * When the lot of a line holds more weighed kg of the product than the order still asks of it: the two figures, in kg. Undefined for goods outside the order, for a line without a lot the API lists,
 * or when the lot holds no more than the order asks (a difference under a gram is no difference).
 */
export function lotSurplus(line: EditorLine, lines: readonly EditorLine[], lots: readonly LotForSale[], saved: ReadonlyMap<string, number>): { lotKg: number; orderKg: number } | undefined {
  if (!line.lotId || line.orderLineId === null) return undefined;
  const group = groupLines(lines).find((row) => row.lines.some((other) => other.key === line.key));
  const asked = group && stillNeeded(group, line), lotKg = kgLeftForLine(line, lines, lots, saved);
  if (asked === undefined || lotKg === null) return undefined;
  const orderKg = Math.round(asked * (line.factor || 1) * 1000) / 1000;
  return orderKg > 0 && lotKg > orderKg + 0.0005 ? { lotKg, orderKg } : undefined;
}

/** The line takes all the weighed kg its lot has left (the quantity is that many kg, or as many of its unit as they make, rounded down). */
export function sellWholeLot(line: EditorLine, lines: readonly EditorLine[], lots: readonly LotForSale[], saved: ReadonlyMap<string, number>): EditorLine {
  if (isSheetLine(line)) return line;
  const lotKg = kgLeftForLine(line, lines, lots, saved);
  if (lotKg === null || !(lotKg > 0)) return line;
  if (countsInKg(line)) return withQuantity(line, kgText(lotKg));
  const quantity = quantityForKg(lotKg, line.factor);
  return quantity > 0 ? { ...withQuantity(line, kgText(quantity)), kg: kgText(lotKg) } : line;
}

/** The line takes all the kg its lot has left, so saving the invoice closes the lot. */
export function takesWholeLot(line: EditorLine, lines: readonly EditorLine[], lots: readonly LotForSale[], saved: ReadonlyMap<string, number>): boolean {
  const lotKg = kgLeftForLine(line, lines, lots, saved), kg = toKg(line.kg);
  return lotKg !== null && lotKg > 0 && kg > 0 && kg >= lotKg - 0.0005;
}

/** Unticks the lot of a line: a product with other lots loses the line, a product with one lot keeps it with no lot and nothing taken. */
export function dropLot(lines: readonly EditorLine[], key: string): EditorLine[] {
  const line = lines.find((row) => row.key === key);
  if (!line) return [...lines];
  const siblings = groupLines(lines).find((group) => group.lines.some((row) => row.key === key))?.lines.length ?? 1;
  return siblings > 1 ? lines.filter((row) => row.key !== key) : lines.map((row) => row.key === key ? { ...row, lotId: "", lotCode: "", sheetId: null, sheetCode: null, quantity: "", kg: "" } : row);
}

/** What is left for a line in its unit (the kg of its product on its lot that the line may take, in the unit of the line, rounded down); null without a lot the API lists for sale. */
export function unitLeftForLine(line: EditorLine, lines: readonly EditorLine[], lots: readonly LotForSale[], saved: ReadonlyMap<string, number>): number | null {
  const kg = kgLeftForLine(line, lines, lots, saved);
  return kg === null ? null : quantityForKg(kg, line.factor);
}

/** The sheets of the order that hold kg of the product, in the order the API lists them (by lot, then sheet number). A sheet of a lot recorded before products holds any product. */
export const sheetsOfProduct = (sheets: readonly OrderSheet[], productId: string) => sheets.filter((sheet) => sheetKgOf(sheet, productId) > 0);

/** The sheet is already on a line for the product (a sheet is taken once per product). */
const sheetTaken = (lines: readonly EditorLine[], sheetId: string, productId: string) => lines.some((line) => line.sheetId === sheetId && line.productId === productId);

/**
 * Ticks a sheet of the order for a group: the first line of the group without a lot takes it, else a new line of the same goods does. The kg of the line are the sheet's kg of the product and
 * the quantity in the unit of the line follows from them (the same rule the API applies). A sheet the group already takes, or one with no kg of the product, changes nothing.
 */
export function takeSheet(lines: readonly EditorLine[], groupKey: string, sheet: OrderSheet, key: string): EditorLine[] {
  const group = groupLines(lines).find((row) => row.key === groupKey);
  if (!group) return [...lines];
  const productId = group.lines[0].productId, kg = sheetKgOf(sheet, productId);
  if (!(kg > 0) || sheetTaken(lines, sheet.sheetId, productId)) return [...lines];
  const blank = group.lines.find((line) => !line.lotId);
  const base = blank ?? { ...group.lines[0], key, lineId: null };
  const taken: EditorLine = {
    ...base, lotId: sheet.lotId, lotCode: sheet.lotCode, sheetId: sheet.sheetId, sheetCode: sheet.sheetCode, kg: kgText(kg),
    quantity: countsInKg(base) ? kgText(kg) : kgText(unitQuantityOf(kg, base.factor)),
  };
  return blank ? lines.map((line) => line.key === blank.key ? taken : line) : [...lines, taken];
}

/**
 * The lines of a new invoice started from an order: every sheet of the order that can be invoiced now is taken as a line (one per sheet and product) in the group of the order line of its product.
 * The goods a group got from sheets replace the lot the draft had proposed for it, so the same kg are never counted twice. A product of a sheet the order does not ask for, and a sheet with no kg per product, are left to the seller.
 */
export function prefillFromSheets(lines: readonly EditorLine[], sheets: readonly OrderSheet[], makeKey: () => string): EditorLine[] {
  let result = [...lines];
  const cleared = new Set<string>();
  for (const sheet of sheets.filter((row) => row.canInvoice)) {
    // A sheet of a lot recorded before products holds one undivided kg: the seller says which product it is for.
    for (const { productId } of sheet.products) {
      const group = groupLines(result).find((row) => row.lines[0].productId === productId && row.lines[0].orderLineId !== null);
      if (!group || !(sheetKgOf(sheet, productId) > 0)) continue;
      if (!cleared.has(group.key)) {
        cleared.add(group.key);
        const own = new Set(group.lines.filter((line) => !isSheetLine(line)).map((line) => line.key));
        result = result.map((line) => own.has(line.key) ? { ...line, lotId: "", lotCode: "", quantity: "", kg: "" } : line);
      }
      result = takeSheet(result, group.key, sheet, makeKey());
    }
  }
  return result;
}

/** Changing the unit of a line that takes its kg from a sheet keeps the kg and recomputes the quantity in the new unit. */
export const withSheetUnit = (line: EditorLine): EditorLine => {
  const kg = toKg(line.kg);
  return isSheetLine(line) && kg > 0 ? { ...line, quantity: countsInKg(line) ? kgText(kg) : kgText(unitQuantityOf(kg, line.factor)) } : line;
};
