import { describe, expect, it } from "vitest";
import { cycleStartFailure, cycleStartForm, emptyCycleStart, validateCycleStart } from "./cycle-start-model";
import { cycleEditInput, cycleStartInput } from "./contracts";

const product = "00000000-0000-4000-8000-0000000000b1";
const filled = { productId: product, targetYieldKg: "2000", startDate: "2026-11-12", note: "" };

describe("start form validation", () => {
  it("passes with an oyster kind, a yield above 0, a date not after today; the pieces of seed are optional", () => expect(validateCycleStart(filled, "2026-11-13")).toEqual({}));
  it("asks for every missing required input", () => {
    const errors = validateCycleStart({ ...emptyCycleStart("2026-11-13"), startDate: "" }, "2026-11-13");
    expect(Object.keys(errors).sort()).toEqual(["productId", "startDate", "targetYieldKg"]);
  });
  it("refuses a zero yield and a future date", () => {
    expect(validateCycleStart({ ...filled, targetYieldKg: "0" }, "2026-11-13").targetYieldKg).toBeTruthy();
    expect(validateCycleStart({ ...filled, targetYieldKg: "1,5" }, "2026-11-13")).toEqual({});
    expect(validateCycleStart({ ...filled, startDate: "2026-11-14" }, "2026-11-13").startDate).toBeTruthy();
  });
  it("keeps the yield within the sanity limit and names the limit", () => {
    expect(validateCycleStart({ ...filled, targetYieldKg: "1000000" }, "2026-11-13")).toEqual({});
    expect(validateCycleStart({ ...filled, targetYieldKg: "1000000.01" }, "2026-11-13").targetYieldKg).toContain("1.000.000 kg");
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 1231231313 }).success).toBe(false);
    expect(cycleEditInput.safeParse({ targetYieldKg: 1_000_001 }).success).toBe(false);
  });
});

describe("start request", () => {
  it("builds the multipart fields of the backend contract: kind, yield, date and note, never the pieces of seed", () => {
    const form = cycleStartForm({ ...filled, targetYieldKg: "2000,5", note: " Lứa mới " });
    expect([...form.keys()].sort()).toEqual(["note", "productId", "startDate", "targetYieldKg"]);
    expect(form.get("productId")).toBe(product); expect(form.get("targetYieldKg")).toBe("2000.5");
    expect(form.has("nurseryBatchId")).toBe(false);
    expect(cycleStartForm(filled).has("note")).toBe(false);
  });
  it("matches the server schema: a kind, never a nursery batch", () => {
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 2000 }).success).toBe(true);
    // A request of an older page may still carry the pieces of seed.
    expect(cycleStartInput.safeParse({ productId: product, startDate: "2026-11-12", targetYieldKg: 2000, expectedSeedQuantity: 100 }).success).toBe(true);
    expect(cycleStartInput.safeParse({ productId: product, nurseryBatchId: product, startDate: "2026-11-12", targetYieldKg: 2000 }).success).toBe(false);
    expect(cycleStartInput.safeParse({ startDate: "2026-11-12", targetYieldKg: 2000 }).success).toBe(false);
  });
});

describe("start refusals", () => {
  it("puts a named field at its input", () => {
    expect(cycleStartFailure({ code: "MSG-GEN-01", problem: { field: "Target yield", hint: "Sản lượng phải lớn hơn 0." } }, "x").errors.targetYieldKg).toBe("Sản lượng phải lớn hơn 0.");
    expect(cycleStartFailure({ problem: { field: "Product" } }, undefined).errors.productId).toBeTruthy();
  });
  it("explains a raft that already has an open cycle as a general message", () => {
    const result = cycleStartFailure({ code: "MSG-GEN-06" }, "x");
    expect(result.errors).toEqual({}); expect(result.general).toContain("đã có chu kỳ đang mở");
  });
  it("keeps the generic text for anything else", () => expect(cycleStartFailure({ code: "MSG-GEN-03" }, "Lỗi tải ảnh")).toEqual({ errors: {}, general: "Lỗi tải ảnh" }));
});
