import { describe, expect, it } from "vitest";
import type { OrderSheet } from "@/features/harvest-lots/order-sheet-contracts";
import type { LotForSale } from "@/features/sales-invoices/contracts";
import type { DraftLine } from "./contracts";
import {
  buildCreateBody, capToLots, dropLot, groupLines, groupLotOptions, kgLeftForLine, lineFromDraft, lineMoney, overdrawnLot, prefillFromSheets, savedTakes, sellWholeLot, takeSheet, withQuantity, withSheetUnit,
  type EditorLine, type Form,
} from "./invoice-editor-logic";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lot = (n: number, over: Partial<LotForSale> = {}): LotForSale => ({
  id: id(n), lotCode: `B0${n}-1`, raftId: id(90), raftCode: "B0", zoneId: id(91), zoneCode: "VP01", zoneName: "Vùng", harvestDate: "2026-11-01", remainingKg: 100, statusId: 2901, status: "Open", originState: "NotPublished", withdrawnAt: null, ...over,
});
const sheet = (n: number, lotN: number, kgOfProduct: number, over: Partial<OrderSheet> = {}): OrderSheet => ({
  sheetId: id(50 + n), sheetCode: `B0${lotN}-1-P${n}`, lotId: id(lotN), lotCode: `B0${lotN}-1`, zoneId: id(91), zoneCode: "VP01", harvestedAt: "2026-11-01T06:00:00+07:00", weighedAt: "2026-11-01T09:30:00+07:00",
  cageCount: 4, weighedKg: kgOfProduct, products: [{ productId: id(1), productCode: "SP1", productName: "Hàu sữa", kg: kgOfProduct }], stage: "Agreed", invoiceCode: null, canInvoice: true, ...over,
});
const kgDraft: DraftLine = { salesOrderLineId: id(11), productId: id(1), productCode: "SP1", productName: "Hàu sữa", unitId: id(21), unitCode: "K", unitName: "kg", factor: 1, orderedQuantity: 100, deliveredQuantity: 0, quantity: 100, unitPrice: 50_000, listPrice: 50_000, suggestedLotId: id(3), suggestedLotCode: "B03-1", suggestedByPlan: true, vatPercent: null, vatAmount: 0 };
const cageDraft: DraftLine = { ...kgDraft, salesOrderLineId: id(12), productId: id(2), productCode: "SP2", productName: "Hàu lồng", unitId: id(22), unitName: "Lồng", factor: 15, orderedQuantity: 4, quantity: 4, unitPrice: 1_200_000, listPrice: 1_200_000, suggestedLotId: null, suggestedLotCode: null };
let counter = 0;
const key = () => `k${++counter}`;
const kgLine = () => lineFromDraft(kgDraft, "a", []);
const cageLine = () => lineFromDraft(cageDraft, "c", []);
const form = (lines: EditorLine[]): Form => ({ lines, code: "", note: "", discount: 0, otherCharges: 0, cash: 0, payLater: false, walkIn: false });
const totals = { subtotal: 0, vatTotal: 0, discount: 0, otherCharges: 0, total: 0, advance: 0, due: 0, cash: 0, rest: 0, extra: 0 };

describe("invoice lines taken from weighing sheets", () => {
  it("takes every sheet that can be invoiced as a line with the sheet kg, in place of the lot the draft proposed", () => {
    const lines = prefillFromSheets([kgLine()], [sheet(1, 3, 62.5), sheet(2, 4, 40, { canInvoice: false, stage: "AwaitingTrader" })], key);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ sheetId: id(51), sheetCode: "B03-1-P1", lotId: id(3), lotCode: "B03-1", kg: "62.5", quantity: "62.5", orderLineId: id(11) });
  });
  it("makes one line per sheet and product, in the group of the order line of its product", () => {
    const two = sheet(1, 3, 60, { products: [{ productId: id(1), kg: 60 }, { productId: id(2), kg: 30 }] });
    const lines = prefillFromSheets([kgLine(), cageLine()], [two, sheet(2, 4, 20)], key);
    const groups = groupLines(lines);
    expect(groups).toHaveLength(2);
    expect(groups[0].lines.map((line) => [line.sheetId, line.kg])).toEqual([[id(51), "60"], [id(52), "20"]]);
    expect(groups[1].lines.map((line) => [line.sheetId, line.kg])).toEqual([[id(51), "30"]]);
  });
  it("counts a line in another unit as kg divided by the unit factor, to 3 decimals, and takes the money from it", () => {
    const [line] = prefillFromSheets([cageLine()], [sheet(1, 3, 100, { products: [{ productId: id(2), kg: 100 }] })], key);
    expect(line).toMatchObject({ kg: "100", quantity: "6.667" });
    expect(lineMoney(line)).toBe(8_000_400);
    // The unit of a line from a sheet may change: the kg stay, the quantity follows.
    expect(withSheetUnit({ ...line, factor: 20 })).toMatchObject({ kg: "100", quantity: "5" });
  });
  it("fixes the kg: typing a quantity on a sheet line changes nothing and the whole-lot tick does not touch it", () => {
    const [line] = prefillFromSheets([kgLine()], [sheet(1, 3, 62.5)], key);
    expect(withQuantity(line, "10")).toBe(line);
    expect(sellWholeLot(line, [line], [lot(3)], new Map())).toBe(line);
    expect(kgLeftForLine(line, [line], [lot(3)], new Map())).toBeNull();
  });
  it("leaves a sheet of a lot recorded before products to the seller, and a sheet that is already taken changes nothing", () => {
    expect(prefillFromSheets([kgLine()], [sheet(1, 3, 50, { products: [] })], key)[0].sheetId).toBeUndefined();
    const taken = prefillFromSheets([kgLine()], [sheet(1, 3, 50)], key);
    const group = groupLines(taken)[0];
    expect(takeSheet(taken, group.key, sheet(1, 3, 50), "z")).toEqual(taken);
  });
  it("lets the seller tick a sheet into a group by hand: the first line without a lot takes it, else a new line does", () => {
    const base = [kgLine()].map((line) => ({ ...line, lotId: "", lotCode: "", quantity: "", kg: "" }));
    const first = takeSheet(base, groupLines(base)[0].key, sheet(1, 3, 40), "n1");
    expect(first).toHaveLength(1);
    const second = takeSheet(first, groupLines(first)[0].key, sheet(2, 4, 25), "n2");
    expect(second.map((line) => line.sheetId)).toEqual([id(51), id(52)]);
    expect(second[1]).toMatchObject({ key: "n2", lineId: null, kg: "25" });
  });
  it("drops a sheet line: with siblings it goes, alone it becomes an empty line again", () => {
    const base = [{ ...kgLine(), lotId: "", lotCode: "", quantity: "", kg: "" }];
    const two = takeSheet(takeSheet(base, groupLines(base)[0].key, sheet(1, 3, 40), "n1"), groupLines(base)[0].key, sheet(2, 4, 25), "n2");
    expect(dropLot(two, "n2")).toHaveLength(1);
    const alone = dropLot(takeSheet(base, groupLines(base)[0].key, sheet(1, 3, 40), "n1"), base[0].key);
    expect(alone[0]).toMatchObject({ lotId: "", sheetId: null, sheetCode: null, kg: "" });
  });

  it("sends the sheet with the line", () => {
    const lines = prefillFromSheets([kgLine()], [sheet(1, 3, 62.5)], key).map((line) => ({ ...line, unitPrice: 50_000 }));
    const body = buildCreateBody(id(99), form(lines), { priceLines: new Set(), discount: false, payLater: false, subtract: null, owedBack: false }, totals, id(98));
    expect(body.lines).toEqual([expect.objectContaining({ productId: id(1), harvestLotId: id(3), kg: 62.5, weighingSheetId: id(51) })]);
  });
});

describe("free stock next to the sheets of an order", () => {
  it("counts the free kg of a lot, not what is held back for sheets, and falls back to the remaining kg for an API without it", () => {
    const held = lot(3, { remainingKg: 100, freeKg: 30 }), line = { ...kgLine(), lotId: id(3), lotCode: "B03-1" };
    expect(kgLeftForLine(line, [line], [held], new Map())).toBe(30);
    expect(kgLeftForLine(line, [line], [lot(3)], new Map())).toBe(100);
    const split = lot(3, { freeKg: 80, products: [{ productId: id(1), productCode: "SP1", productName: "Hàu sữa", harvestedKg: 100, remainingKg: 100, freeKg: 20 }] });
    expect(kgLeftForLine(line, [line], [split], new Map())).toBe(20);
  });
  it("does not take the kg of a sheet line off the free kg of the same lot", () => {
    const sheetLine = prefillFromSheets([kgLine()], [sheet(1, 3, 60)], key)[0];
    const free = { ...kgLine(), key: "f", lotId: id(3), lotCode: "B03-1", quantity: "10", kg: "10" };
    expect(kgLeftForLine(free, [sheetLine, free], [lot(3, { freeKg: 30 })], new Map())).toBe(30);
    expect(overdrawnLot([sheetLine, free], [lot(3, { freeKg: 30 })], new Map())).toBeUndefined();
  });
  it("caps a free line to the free kg but never a sheet line", () => {
    const sheetLine = prefillFromSheets([kgLine()], [sheet(1, 3, 60)], key)[0];
    const capped = capToLots([sheetLine], [lot(3, { freeKg: 0 })]);
    expect(capped[0]).toMatchObject({ kg: "60", sheetId: id(51) });
  });
  it("offers a lot in the free table only while it has free kg, and never because a sheet line is on it", () => {
    const sheetLine = prefillFromSheets([kgLine()], [sheet(1, 3, 60)], key)[0];
    const options = groupLotOptions(groupLines([sheetLine])[0], [lot(3, { freeKg: 0 }), lot(4, { freeKg: 15 })]);
    expect(options.map((option) => option.id)).toEqual([id(4)]);
  });
  it("an invoice being changed: its own sheet lines stay selected and give nothing back to the free stock", () => {
    const own: EditorLine = { ...kgLine(), key: "own", lineId: id(70), lotId: id(3), lotCode: "B03-1", sheetId: id(51), sheetCode: "B03-1-P1", kg: "60", quantity: "60" };
    const free: EditorLine = { ...kgLine(), key: "fr", lineId: id(71), lotId: id(3), lotCode: "B03-1", kg: "5", quantity: "5" };
    const saved = savedTakes([own, free]);
    // Only the free line gives its kg back; the sheet line leaves the sheet's own reserve.
    expect(saved.get(`${id(3)}|${id(1)}`)).toBe(5);
    expect(kgLeftForLine(free, [own, free], [lot(3, { freeKg: 20 })], saved)).toBe(25);
    expect(dropLot([own, free], "own")).toEqual([free]);
  });
});
