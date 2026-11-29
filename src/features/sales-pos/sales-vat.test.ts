import { describe, expect, it } from "vitest";
import { emptyVatCatalogue, legacyVatCatalogue, vatRateRow } from "@/features/input-items/vat-rate";
import { allExempt, lineRateOf, productLineRate, rateLabel, rateWire, salesLineVat, salesVatTotal } from "./sales-vat";

const rate = (id: string, name: string, percent: number | null, patch: object = {}) => vatRateRow.parse({ id, name, percent, active: true, ...patch });
const catalogue = { legacy: false, rates: [rate("kct", "KCT", null), rate("r8", "8%", 8, { isSalesDefault: true }), rate("r10", "10%", 10)] };

describe("output VAT of a sales line", () => {
  it("rounds half up to the dong, per line", () => {
    expect(salesLineVat(370_362, 8)).toBe(29_629);
    expect(salesLineVat(5, 10)).toBe(1);
    expect(salesLineVat(1_000_000, 8)).toBe(80_000);
    expect(salesLineVat(12_345, 8)).toBe(988);
    expect(salesLineVat(1_000_001, 8.25)).toBe(82_500);
    expect(salesVatTotal([{ amount: 5, vatPercent: 10 }, { amount: 5, vatPercent: 10 }, { amount: 5, vatPercent: 10 }])).toBe(3);
  });
  it("is 0 for KCT, 0% and a line without a rate", () => {
    expect(salesLineVat(1_000_000, null)).toBe(0);
    expect(salesLineVat(1_000_000, 0)).toBe(0);
    expect(salesLineVat(1_000_000, undefined)).toBe(0);
    expect(salesLineVat(0, 8)).toBe(0);
  });
  it("keeps large amounts exact", () => {
    expect(salesLineVat(999_999_999_999, 10)).toBe(100_000_000_000);
  });
  it("tells a document with no taxed line from one with a 0% line", () => {
    expect(allExempt([{ vatPercent: null }, { vatPercent: undefined }])).toBe(true);
    expect(allExempt([{ vatPercent: null }, { vatPercent: 0 }])).toBe(false);
    expect(rateLabel(null)).toBe("KCT");
    expect(rateLabel("8%")).toBe("8%");
  });
});

describe("the rate of a line", () => {
  it("starts at the rate of the product, else at the sales default, else at none", () => {
    expect(productLineRate({ salesVatRateId: "r10", salesVatRateName: "10%", salesVatPercent: 10 }, catalogue)).toEqual({ vatRateId: "r10", vatName: "10%", vatPercent: 10 });
    expect(productLineRate({ salesVatRateId: "kct", salesVatRateName: "KCT", salesVatPercent: null }, catalogue)).toEqual({ vatRateId: "kct", vatName: "KCT", vatPercent: null });
    expect(productLineRate({}, catalogue)).toEqual({ vatRateId: "r8", vatName: "8%", vatPercent: 8 });
    expect(productLineRate({}, emptyVatCatalogue)).toEqual({ vatRateId: null, vatName: null, vatPercent: null });
    expect(productLineRate({}, legacyVatCatalogue)).toEqual({ vatRateId: null, vatName: null, vatPercent: null });
  });
  it("takes name and percent from the catalogue when a rate is picked, and sends only a known rate", () => {
    expect(lineRateOf(catalogue, "r10")).toEqual({ vatRateId: "r10", vatName: "10%", vatPercent: 10 });
    expect(lineRateOf(catalogue, "nope")).toBeUndefined();
    expect(rateWire({ vatRateId: "r8" })).toEqual({ vatRateId: "r8" });
    expect(rateWire({ vatRateId: null })).toEqual({});
  });
});
