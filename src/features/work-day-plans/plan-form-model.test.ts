import { describe, expect, it } from "vitest";
import type { SeedingOptions } from "./contracts";
import { batchProblem, batchText, batchesForRaft, initialValues, nurseryProblem, placeProblem, quantityOf, raftBlock, toBody, type PlanValues } from "./plan-form-model";

const sua = "k1", dau = "k2";
const batch = { id: "b1", code: "NU000004", readyOn: "2026-11-20", piecesLeft: 750, reservedByPlans: 300, available: 450, kindProductId: sua, kindName: "Hàu sữa" };
const options = (rafts: SeedingOptions["rafts"] = []): SeedingOptions => ({ zoneId: "z", hasSeedLots: true, rafts, batches: [batch] });
const values = (patch: Partial<PlanValues> = {}): PlanValues => ({ ...initialValues(undefined, { date: "2099-01-01", zoneId: "z", kind: "Seeding" }, ""), raftId: "r1", requiredPeople: "2", ...patch });

describe("people needed", () => {
  it("starts empty and is required: a new plan assumes nothing, and the number must be 1 to 500", () => {
    expect(initialValues(undefined, { date: "2099-01-01", zoneId: "z", kind: "Seeding" }, "").requiredPeople).toBe("");
    expect(placeProblem(values({ kind: "Other", requiredPeople: "" }))).toBe("Nhập số người cần.");
    expect(placeProblem(values({ kind: "Other", requiredPeople: "  " }))).toBe("Nhập số người cần.");
    expect(placeProblem(values({ kind: "Other", requiredPeople: "0" }))).toBe("Số người cần phải từ 1 đến 500.");
    expect(placeProblem(values({ kind: "Other", requiredPeople: "501" }))).toBe("Số người cần phải từ 1 đến 500.");
    expect(placeProblem(values({ kind: "Other", requiredPeople: "3" }))).toBeUndefined();
  });
});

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
  it("blocks a raft with no free lane or whose open cycle farms another oyster kind, but never the raft the plan stands on", () => {
    const free = { id: "r1", code: "B01", canSeed: true }, full = { id: "r2", code: "B02", canSeed: false, reason: "Bè B02 không còn làn nào để thả giống." };
    const other = { id: "r3", code: "B03", canSeed: true, cycleProductId: dau, cycleProductName: "Hàu dầu" }, same = { id: "r4", code: "B04", canSeed: true, cycleProductId: sua, cycleProductName: "Hàu sữa" };
    expect(raftBlock(free, sua)).toBeUndefined();
    expect(raftBlock(same, sua)).toBeUndefined();
    expect(raftBlock(full, sua)).toContain("không còn làn");
    expect(raftBlock(other, sua)).toBe("Đang nuôi Hàu dầu");
    expect(raftBlock(other, undefined)).toBeUndefined();
    expect(raftBlock(other, sua, "r3")).toBeUndefined();
    expect(placeProblem(values({ sourceBatchId: "b1", expectedQuantity: "100", raftId: "r3" }), options([other]))).toContain("đang nuôi Hàu dầu");
    expect(placeProblem(values({ sourceBatchId: "b1", expectedQuantity: "100", raftId: "r1" }), options([free]))).toBeUndefined();
  });
  it("offers a raft with an open cycle only the batches of its oyster kind, and any batch to a raft without a cycle", () => {
    const wet = { ...batch, id: "b2", code: "NU000005", kindProductId: dau, kindName: "Hàu dầu" };
    const farming = { id: "r3", code: "B03", canSeed: true, cycleProductId: dau, cycleProductName: "Hàu dầu" }, empty = { id: "r1", code: "B01", canSeed: true };
    expect(batchesForRaft([batch, wet], farming).map((item) => item.id)).toEqual(["b2"]);
    expect(batchesForRaft([batch, wet], empty).map((item) => item.id)).toEqual(["b1", "b2"]);
    expect(batchesForRaft([batch, wet], undefined).map((item) => item.id)).toEqual(["b1", "b2"]);
    expect(batchesForRaft([batch, wet], farming, "b1").map((item) => item.id)).toEqual(["b1", "b2"]);
  });
  it("sends the batch and the pieces of a Thả giống plan and nothing for other kinds", () => {
    expect(toBody(values({ sourceBatchId: "b1", expectedQuantity: "300" }))).toMatchObject({ sourceNurseryBatchId: "b1", expectedQuantity: 300 });
    expect(toBody(values({ kind: "Nursery", nurseryAction: "Care", sourceBatchId: "b1", expectedQuantity: "300" }))).toMatchObject({ sourceNurseryBatchId: null, expectedQuantity: null });
  });
  it("words a batch for the picker as its code, the oyster kind, the day it was ready and the pieces available", () => {
    expect(batchText(batch)).toBe("NU000004 · Hàu sữa · sẵn sàng 20/11/2026 · còn 450 mảnh");
  });
});

describe("job of an Ươm giống plan", () => {
  const lot = { id: "l1", code: "LG000001", unit: "mảnh", onHand: 1000, reservedByPlans: 300, available: 700 };
  const nursery = (patch: Partial<PlanValues> = {}) => values({ kind: "Nursery", ...patch });
  it("starts as Start and sends only the seed lot and the pieces for it", () => {
    expect(nursery().nurseryAction).toBe("Start");
    expect(toBody(nursery({ sourceSeedLotId: "l1", expectedQuantity: "500", nurseryBatchId: "nb" }))).toMatchObject({ nurseryAction: "Start", sourceSeedLotId: "l1", expectedQuantity: 500, nurseryBatchId: null, sourceNurseryBatchId: null, raftId: null });
  });
  it("sends only the running batch for Care and Complete", () => {
    for (const action of ["Care", "Complete"] as const)
      expect(toBody(nursery({ nurseryAction: action, nurseryBatchId: "nb", sourceSeedLotId: "l1", expectedQuantity: "500" }))).toMatchObject({ nurseryAction: action, nurseryBatchId: "nb", sourceSeedLotId: null, expectedQuantity: null });
  });
  it("needs a seed lot and the pieces for Start, at most what is free of the lot", () => {
    expect(nurseryProblem(nursery(), [lot])).toBe("Chọn lô giống nguồn.");
    expect(nurseryProblem(nursery(), [])).toContain("chưa có lô giống còn tồn kho");
    expect(nurseryProblem(nursery({ sourceSeedLotId: "l1" }), [lot])).toContain("Số mảnh dự kiến");
    expect(nurseryProblem(nursery({ sourceSeedLotId: "l1", expectedQuantity: "701" }), [lot])).toContain("tối đa 700");
    expect(nurseryProblem(nursery({ sourceSeedLotId: "l1", expectedQuantity: "700" }), [lot])).toBeUndefined();
  });
  it("needs a running batch for Care and Complete, and lets an older plan with no job be saved as it is", () => {
    expect(nurseryProblem(nursery({ nurseryAction: "Care" }), [])).toBe("Chọn đợt ươm đang chạy.");
    expect(nurseryProblem(nursery({ nurseryAction: "Complete", nurseryBatchId: "nb" }), [])).toBeUndefined();
    expect(nurseryProblem(nursery({ nurseryAction: "" }), [])).toBe("Chọn công việc ươm.");
    expect(nurseryProblem(nursery({ nurseryAction: "" }), [], true)).toBeUndefined();
    expect(nurseryProblem(values(), [])).toBeUndefined();
  });
});
