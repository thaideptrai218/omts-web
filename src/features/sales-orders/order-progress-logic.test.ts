import { describe, expect, it } from "vitest";
import type { OrderView } from "./contracts";
import { orderStage, progressSteps, weighedOf, type StripPlan } from "./order-progress-logic";

const links = { plan: (code: string) => `/p/${code}`, invoice: (code: string) => `/i/${code}` };
const order = (over: Partial<OrderView> = {}) => ({ statusId: 4401, harvestPlans: [], invoices: [], ...over }) as unknown as OrderView;
const lot = (weighedKg: number | null) => ({ id: "l", lotCode: "L", cageCount: 1, estimatedKg: 10, harvestedAt: "x", weighedKg });
const plan = (over: Partial<StripPlan> = {}) => ({
  code: "KHT1", statusId: 4203, lines: [{ lot: lot(100) }, { lot: lot(50.5) }], progress: { lines: 2, linesDone: 2, lanes: 0, lanesHarvested: 0, lanesSkipped: 0 },
  staffing: { requiredPeople: 6, confirmed: 6, invited: 0, missing: 0, ready: true }, ...over,
}) as unknown as StripPlan;
const ref = { id: "p", code: "KHT1", statusId: 4203, status: "", plannedAt: null };

describe("progress strip", () => {
  it("an order with no plan has only Đặt done and blank plan steps", () => {
    const steps = progressSteps(order(), undefined, links);
    expect(steps.map((step) => [step.key, step.value, step.done])).toEqual([
      ["ordered", "Đã đặt", true], ["plan", "Chưa lập", false], ["crew", "—", false], ["harvested", "—", false], ["weighed", "—", false], ["invoice", "Chưa lập", false],
    ]);
  });
  it("a staffed, harvested and weighed plan with an invoice has every step done", () => {
    const steps = progressSteps(order({ harvestPlans: [ref], invoices: [{ id: "i", code: "HD1", statusId: 3501 }] as OrderView["invoices"] }), plan(), links);
    expect(steps.map((step) => step.done)).toEqual([true, true, true, true, true, true]);
    expect(steps.map((step) => step.value)).toEqual(["Đã đặt", "KHT1", "6/6", "2/2 bè", "150,5 kg", "HD1"]);
    expect(steps[1].href).toBe("/p/KHT1");
    expect(steps[5].href).toBe("/i/HD1");
  });
  it("a short crew and a half-harvested plan are not done; a lot not weighed yet keeps Đã cân open", () => {
    const steps = progressSteps(order({ harvestPlans: [ref] }), plan({ staffing: { requiredPeople: 6, confirmed: 4, invited: 1, missing: 2, ready: false }, progress: { lines: 2, linesDone: 1, lanes: 0, lanesHarvested: 0, lanesSkipped: 0 }, lines: [{ lot: lot(100) }, { lot: lot(null) }] } as Partial<StripPlan>), links);
    expect(steps.map((step) => step.done)).toEqual([true, true, false, false, false, false]);
    expect(weighedOf(plan({ lines: [{ lot: lot(100) }, { lot: lot(null) }, { lot: null }] } as Partial<StripPlan>))).toEqual({ kg: 100, lots: 2, weighedLots: 1 });
  });
  it("a cancelled plan and a cancelled invoice do not count", () => {
    const steps = progressSteps(order({ harvestPlans: [{ ...ref, statusId: 4205 }], invoices: [{ id: "i", code: "HD1", statusId: 3502 }] as OrderView["invoices"] }), undefined, links);
    expect([steps[1].done, steps[5].done]).toEqual([false, false]);
  });
});

describe("stage of the order", () => {
  it("weighed lots lead to the invoice, else a plan to opening it, else to making one", () => {
    expect(orderStage(order(), true)).toBe("invoice");
    expect(orderStage(order({ harvestPlans: [ref] }), false)).toBe("plan-open");
    expect(orderStage(order(), false)).toBe("plan-new");
  });
  it("no stage once the order has its invoice or is not open", () => {
    expect(orderStage(order({ invoices: [{ id: "i", code: "HD1", statusId: 3501 }] as OrderView["invoices"] }), true)).toBe("none");
    expect(orderStage(order({ statusId: 4403 }), true)).toBe("none");
    expect(orderStage(order({ statusId: 4404 }), false)).toBe("none");
    expect(orderStage(order({ statusId: 4402 }), false)).toBe("plan-new");
  });
});
