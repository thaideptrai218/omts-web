import { describe, expect, it } from "vitest";
import { cycleStartFailure, cycleStartForm, emptyCycleStart, validateCycleStart } from "./cycle-start-model";
import { cycleEditInput, cycleStartInput } from "./contracts";

const product = "00000000-0000-4000-8000-0000000000b1";
const filled = { productId: product, expectedSeedQuantity: "", targetYieldKg: "2000", startDate: "2026-11-12", note: "" };

describe("start form validation", () => {
  it("passes with an oyster kind, a yield above 0, a date not after today; the pieces of seed are optional", () => expect(validateCycleStart(filled, "2026-11-13")).toEqual({}));
  it("asks for every missing required input", () => {
    const errors = validateCycleStart({ ...emptyCycleStart("2026-11-13"), startDate: "" }, "2026-11-13");
    expect(Object.keys(errors).sort()).toEqual(["productId", "startDate", "targetYieldKg"]);
  });
  it("refuses a zero yield, a future date and bad pieces of seed", () => {
    expect(validateCycleStart({ ...filled, targetYieldKg: "0" }, "2026-11-13").targetYieldKg).toBeTruthy();
    expect(validateCycleStart({ ...filled, targetYieldKg: "1,5" }, "2026-11-13")).toEqual({});
    expect(validateCycleStart({ ...filled, startDate: "2026-11-14" }, "2026-11-13").startDate).toBeTruthy();
    expect(validateCycleStart({ ...filled, expectedSeedQuantity: "0" }, "2026-11-13").expectedSeedQuantity).toBeTruthy();
    expect(validateCycleStart({ ...filled, expectedSeedQuantity: "12000,5" }, "2026-11-13").expectedSeedQuantity).toBeTruthy();
  });
  it("keeps both numbers within the sanity limits and names the limit", () => {
    expect(validateCycleStart({ ...filled, expectedSeedQuantity: "10000000", targetYieldKg: "1000000" }, "2026-11-13")).toEqual({});
    expect(validateCycleStart({ ...filled, expectedSeedQuantity: "1" }, "2026-11-13")).toEqual({});
    expect(validateCycleStart({ ...filled, expectedSeedQuantity: "10000001" }, "2026-11-13").expectedSeedQuantity).toContain("10.000.000");
    expect(validateCycleStart({ ...filled, targetYieldKg: "1000000.01" }, "2026-11-13").targetYieldKg).toContain("1.000.000 kg");
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 1231231313 }).success).toBe(false);
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 2000, expectedSeedQuantity: 10_000_001 }).success).toBe(false);
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 2000, expectedSeedQuantity: 1.5 }).success).toBe(false);
    expect(cycleEditInput.safeParse({ targetYieldKg: 1_000_001 }).success).toBe(false);
  });
});

describe("start request", () => {
  it("builds the multipart fields of the backend contract: kind, yield, date, optional pieces of seed and note", () => {
    const form = cycleStartForm({ ...filled, targetYieldKg: "2000,5", expectedSeedQuantity: "12000", note: " Lứa mới " });
    expect([...form.keys()].sort()).toEqual(["expectedSeedQuantity", "note", "productId", "startDate", "targetYieldKg"]);
    expect(form.get("productId")).toBe(product); expect(form.get("targetYieldKg")).toBe("2000.5"); expect(form.get("expectedSeedQuantity")).toBe("12000");
    expect(form.has("nurseryBatchId")).toBe(false);
    expect(cycleStartForm(filled).has("note")).toBe(false);
    expect(cycleStartForm(filled).has("expectedSeedQuantity")).toBe(false);
  });
  it("matches the server schema: a kind, never a nursery batch", () => {
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 2000 }).success).toBe(true);
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 2000, expectedSeedQuantity: 100 }).success).toBe(true);
    expect(cycleStartInput.safeParse({ productId: product, nurseryBatchId: product, startDate: "2026-11-12", targetYieldKg: 2000 }).success).toBe(false);
    expect(cycleStartInput.safeParse({ startDate: "2026-11-12", targetYieldKg: 2000 }).success).toBe(false);
  });
});

describe("start refusals", () => {
  it("puts a named field at its input", () => {
    expect(cycleStartFailure({ code: "MSG-GEN-01", problem: { field: "Target yield", hint: "Sản lượng phải lớn hơn 0." } }, "x").errors.targetYieldKg).toBe("Sản lượng phải lớn hơn 0.");
    expect(cycleStartFailure({ problem: { field: "Product" } }, undefined).errors.productId).toBeTruthy();
    expect(cycleStartFailure({ problem: { field: "Expected seed quantity" } }, "x").errors.expectedSeedQuantity).toBe("x");
  });
  it("explains a raft that already has an open cycle as a general message", () => {
    const result = cycleStartFailure({ code: "MSG-GEN-06" }, "x");
    expect(result.errors).toEqual({}); expect(result.general).toContain("đã có chu kỳ đang mở");
  });
  it("keeps the generic text for anything else", () => expect(cycleStartFailure({ code: "MSG-GEN-03" }, "Lỗi tải ảnh")).toEqual({ errors: {}, general: "Lỗi tải ảnh" }));
});
