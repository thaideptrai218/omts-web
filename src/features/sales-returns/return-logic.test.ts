import { describe, expect, it } from "vitest";
import { detail as invoiceFixture } from "@/features/sales-invoice-list/invoice-list-test-fixtures";
import { invoiceDetail } from "@/features/sales-invoice-list/invoice-list-contracts";
import { claimToCarryOut, firstUndecided, groupReturnLines } from "./return-logic";
import { ids, invoiceLines, preview } from "./return-test-fixtures";

const invoice = invoiceDetail.parse(invoiceFixture({ lines: invoiceLines(invoiceFixture().lines[0]) }));

describe("the cards of a return", () => {
  it("counts a product in the unit the invoice sold it in, with the lots it came from", () => {
    const groups = groupReturnLines(preview().lines, invoice);
    expect(groups.map((group) => [group.productName, group.quantity, group.unitName, group.unitPrice, group.amount])).toEqual([["Hàu sữa", 50, "lồng", 51_000, 2_550_000], ["Hàu Pacific", 20, "kg", 85_000, 1_700_000]]);
    expect(groups[0].lines).toEqual([{ id: ids.lineA, lotCode: "LTH000007", lotStatusId: 2903, lotStatus: "Closed", kg: 30, amount: 2_550_000 }]);
  });
  it("joins the lots of one product and unit into one card, adding up quantity and money", () => {
    const lines = [...preview().lines, { ...preview().lines[0], invoiceLineId: ids.lineB, lotCode: "LTH000009", kg: 12, amount: 612_000 }];
    const sold = invoiceDetail.parse(invoiceFixture({ lines: [invoiceLines(invoiceFixture().lines[0])[0], { ...invoiceLines(invoiceFixture().lines[0])[0], id: ids.lineB, quantity: 20 }] }));
    const [group] = groupReturnLines(lines.slice(0, 1).concat(lines[2]), sold);
    expect(group.lines).toHaveLength(2);
    expect(group.quantity).toBe(70);
    expect(group.amount).toBe(2_550_000 + 612_000);
  });
  it("counts in kg without the invoice, one card per product name", () => {
    const groups = groupReturnLines(preview().lines, null);
    expect(groups.map((group) => [group.productName, group.quantity, group.unitName])).toEqual([["Hàu sữa", 30, "kg"], ["Hàu Pacific", 20, "kg"]]);
  });
  it("names the first lot line with no choice yet, and none once every line is decided", () => {
  const groups = groupReturnLines(preview().lines, invoice);
    expect(firstUndecided(groups, {})?.id).toBe(ids.lineA);
    expect(firstUndecided(groups, { [ids.lineA]: "BackForSale" })?.id).toBe(ids.lineB);
    expect(firstUndecided(groups, { [ids.lineA]: "BackForSale", [ids.lineB]: "ThrownAway" })).toBeUndefined();
  });
});

describe("the claim a return carries out", () => {
  const claim = (over: Record<string, unknown>) => ({ id: ids.claim, code: "KN000001", statusId: 3703, status: "Accepted", offer: "ReturnAllGoods", ...over });
  it("is the one named, or the only accepted return offer, and never another kind", () => {
    expect(claimToCarryOut(preview(), "kn000001")?.id).toBe(ids.claim);
    expect(claimToCarryOut(preview(), undefined)?.id).toBe(ids.claim);
    expect(claimToCarryOut(preview(), "KN000002")).toBeUndefined();
    expect(claimToCarryOut(preview({ qualityClaims: [claim({ offer: "PriceCutWholeInvoice" })] }), undefined)).toBeUndefined();
    expect(claimToCarryOut(preview({ qualityClaims: [claim({ statusId: 3706 })] }), "KN000001")).toBeUndefined();
    expect(claimToCarryOut(preview({ qualityClaims: [claim({}), claim({ id: ids.buyer, code: "KN000002" })] }), undefined)).toBeUndefined();
  });
});
