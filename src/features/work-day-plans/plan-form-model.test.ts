import { describe, expect, it } from "vitest";
import type { SeedingOptions } from "./contracts";
import { batchProblem, batchText, initialValues, placeProblem, quantityOf, raftBlock, toBody, type PlanValues } from "./plan-form-model";

const batch = { id: "b1", code: "NU000004", readyOn: "2026-11-20", piecesLeft: 750, reservedByPlans: 300, available: 450 };
const options = (rafts: SeedingOptions["rafts"] = []): SeedingOptions => ({ zoneId: "z", hasSeedLots: true, rafts, batches: [batch] });
const values = (patch: Partial<PlanValues> = {}): PlanValues => ({ ...initialValues(undefined, { date: "2099-01-01", zoneId: "z", kind: "Seeding" }, ""), raftId: "r1", ...patch });

describe("source batch of a Thả giống plan", () => {
  it("reads the pieces as a positive number with at most 3 decimals", () => {
    expect(quantityOf("450")).toBe(450);
    expect(quantityOf("12,5")).toBe(12.5);
    expect(quantityOf("0")).toBeUndefined();
    expect(quantityOf("1.2345")).toBeUndefined();
    expect(quantityOf("")).toBeUndefined();
  });
  it("needs the batch and the pieces, and not more than the batch has available", () => {
    expect(batchProblem(values(), options())).toBe("Chọn đợt ươm nguồn.");
    expect(batchProblem(values({ sourceBatchId: "b1" }), options())).toContain("Số lượng dự kiến");
    expect(batchProblem(values({ sourceBatchId: "b1", expectedQuantity: "451" }), options())).toContain("tối đa 450");
    expect(batchProblem(values({ sourceBatchId: "b1", expectedQuantity: "450" }), options())).toBeUndefined();
    expect(batchProblem(values({ kind: "Nursery" }), options())).toBeUndefined();
  });
  it("says there is no batch to choose when the zone has none, and lets an older plan without a batch be saved as it is", () => {
    expect(batchProblem(values(), { ...options(), batches: [] })).toBe("Vùng chưa có đợt ươm sẵn sàng còn giống.");
    expect(batchProblem(values(), options(), true)).toBeUndefined();
    expect(batchProblem(values({ sourceBatchId: "b1" }), options(), true)).toContain("Số lượng dự kiến");
  });
  it("blocks a raft with no free lane or whose open cycle draws from another batch, but never the raft the plan stands on", () => {
    const free = { id: "r1", code: "B01", canSeed: true }, full = { id: "r2", code: "B02", canSeed: false, reason: "Bè B02 không còn làn nào để thả giống." };
    const other = { id: "r3", code: "B03", canSeed: true, cycleBatchId: "b2", cycleBatchCode: "NU000003" }, same = { id: "r4", code: "B04", canSeed: true, cycleBatchId: "b1", cycleBatchCode: "NU000004" };
    expect(raftBlock(free, "b1")).toBeUndefined();
    expect(raftBlock(same, "b1")).toBeUndefined();
    expect(raftBlock(full, "b1")).toContain("không còn làn");
    expect(raftBlock(other, "b1")).toBe("Đang nuôi từ đợt ươm NU000003");
    expect(raftBlock(other, "b1", "r3")).toBeUndefined();
    expect(placeProblem(values({ sourceBatchId: "b1", expectedQuantity: "100", raftId: "r3" }), options([other]))).toContain("đang nuôi từ đợt ươm NU000003");
    expect(placeProblem(values({ sourceBatchId: "b1", expectedQuantity: "100", raftId: "r1" }), options([free]))).toBeUndefined();
  });
  it("sends the batch and the pieces of a Thả giống plan and nothing for other kinds", () => {
    expect(toBody(values({ sourceBatchId: "b1", expectedQuantity: "300" }))).toMatchObject({ sourceNurseryBatchId: "b1", expectedQuantity: 300 });
    expect(toBody(values({ kind: "Nursery", sourceBatchId: "b1", expectedQuantity: "300" }))).toMatchObject({ sourceNurseryBatchId: null, expectedQuantity: null });
  });
  it("words a batch for the picker as its code, the day it was ready and the pieces available", () => {
    expect(batchText(batch)).toBe("NU000004 · sẵn sàng 20/11/2026 · còn 450 mảnh");
  });
});
