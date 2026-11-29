import { businessToday } from "@/features/operations/ui";
import type { PlanKind, SeedingBatch, SeedingOptions, WorkDayPlan } from "./contracts";
import { fromLocalValue, toLocalValue } from "./plan-model";
import type { PlanBody } from "./repository";

/** What a new plan starts from: the day, the zone, and the kind (a Thu hoạch plan comes from "Kế hoạch thu hoạch", so a new one is never started as such). */
export type PlanDraftDefaults = { date?: string; zoneId?: string; raftId?: string; kind?: Exclude<PlanKind, "Harvest"> };
export type PlanValues = {
  kind: PlanKind; code: string; workDate: string; startsAt: string; expectedEndAt: string; zoneId: string; raftId: string; nurseryBatchId: string; responsibleId: string; requiredPeople: string; note: string;
  /** Thả giống: the nursery batch the seed comes from, and the pieces expected (text of the field). */
  sourceBatchId: string; expectedQuantity: string;
};

/** The values of the form of an existing plan, or the first ones of a new plan: the day (today by default) at 07:00 in the chosen or header zone. */
export function initialValues(plan: WorkDayPlan | undefined, defaults: PlanDraftDefaults, headerZone: string): PlanValues {
  if (plan) return {
    kind: plan.kind, code: plan.code, workDate: plan.workDate, startsAt: toLocalValue(plan.startsAt), expectedEndAt: toLocalValue(plan.expectedEndAt), zoneId: plan.zone.id, raftId: plan.raft?.id ?? "",
    nurseryBatchId: plan.nurseryBatch?.id ?? "", responsibleId: plan.responsible?.id ?? "", requiredPeople: String(plan.requiredPeople), note: plan.note ?? "",
    sourceBatchId: plan.sourceNurseryBatch?.id ?? "", expectedQuantity: plan.expectedQuantity == null ? "" : String(plan.expectedQuantity),
  };
  const workDate = defaults.date ?? businessToday();
  return { kind: defaults.kind ?? "Seeding", code: "", workDate, startsAt: `${workDate}T07:00`, expectedEndAt: "", zoneId: defaults.zoneId ?? headerZone, raftId: defaults.raftId ?? "", nurseryBatchId: "", responsibleId: "", requiredPeople: "1", note: "", sourceBatchId: "", expectedQuantity: "" };
}

/** The pieces typed in the quantity field: a positive number with at most 3 decimals, else undefined. */
export function quantityOf(text: string): number | undefined {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) && value > 0 && Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6 ? value : undefined;
}

/** Why a raft cannot take the chosen batch: no free lane, or its open cycle draws from another batch ("Đang nuôi từ đợt ươm NU…"). The raft the plan already stands on is never blocked. */
export function raftBlock(raft: SeedingOptions["rafts"][number], batchId: string, ownRaftId?: string): string | undefined {
  if (raft.id === ownRaftId) return undefined;
  if (!raft.canSeed) return raft.reason ?? "chưa thả giống được";
  if (batchId && raft.cycleBatchId && raft.cycleBatchId !== batchId) return `Đang nuôi từ đợt ươm ${raft.cycleBatchCode ?? ""}`.trim();
  return undefined;
}

/** What the batch field offers, one line per batch: code, the day it was ready and the pieces still available. */
export const batchText = (batch: Pick<SeedingBatch, "code" | "readyOn" | "available">) =>
  `${batch.code}${batch.readyOn ? ` · sẵn sàng ${batch.readyOn.split("-").reverse().join("/")}` : ""} · còn ${batch.available.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} mảnh`;

/** The body the API takes; text fields are trimmed and an empty optional one is sent as null. */
export function toBody(values: PlanValues): PlanBody {
  return {
    kind: values.kind, code: values.code.trim() || null, workDate: values.workDate, startsAt: fromLocalValue(values.startsAt), expectedEndAt: fromLocalValue(values.expectedEndAt),
    zoneId: values.zoneId || null, raftId: values.kind === "Nursery" ? null : values.raftId || null, nurseryBatchId: values.kind === "Nursery" ? values.nurseryBatchId || null : null,
    responsibleAccountId: values.responsibleId || null, requiredPeople: Number(values.requiredPeople), note: values.note.trim() || null,
    sourceNurseryBatchId: values.kind === "Seeding" ? values.sourceBatchId || null : null, expectedQuantity: values.kind === "Seeding" && values.sourceBatchId ? quantityOf(values.expectedQuantity) ?? null : null,
  };
}

/** What is wrong with the day and times, in the order the fields are shown; undefined when they can go. */
export function jobProblem(values: PlanValues, creating: boolean): string | undefined {
  if (!values.workDate) return "Chọn ngày làm.";
  if (creating && values.workDate < businessToday()) return "Ngày làm phải là hôm nay hoặc sau đó.";
  if (values.startsAt && values.startsAt.slice(0, 10) !== values.workDate) return "Giờ bắt đầu phải nằm trong ngày làm.";
  if (values.expectedEndAt && values.expectedEndAt.slice(0, 10) !== values.workDate) return "Giờ kết thúc dự kiến phải nằm trong ngày làm.";
  if (values.startsAt && values.expectedEndAt && values.expectedEndAt <= values.startsAt) return "Giờ kết thúc dự kiến phải sau giờ bắt đầu.";
  return undefined;
}

/** The seed a Thả giống plan needs, read from the options of its zone: the sentence of what is missing for the chosen raft, or undefined when nothing is. */
export function seedingProblem(values: PlanValues, options: SeedingOptions | undefined, ownRaftId?: string): string | undefined {
  if (values.kind !== "Seeding" || !options) return undefined;
  if (!options.hasSeedLots) return "Vùng chưa có lô giống.";
  const raft = options.rafts.find((item) => item.id === values.raftId);
  const block = raft && raftBlock(raft, values.sourceBatchId, ownRaftId);
  return block ? (raft.canSeed ? `Bè ${raft.code}: ${block.charAt(0).toLowerCase()}${block.slice(1)}.` : block) : undefined;
}

/** The batch and the pieces of a Thả giống plan: both are needed (an older plan that has neither may be saved as it is), and the pieces cannot pass what the batch still has available. */
export function batchProblem(values: PlanValues, options: SeedingOptions | undefined, legacy = false): string | undefined {
  if (values.kind !== "Seeding") return undefined;
  if (!values.sourceBatchId && !values.expectedQuantity.trim() && legacy) return undefined;
  if (!values.sourceBatchId) return options && !options.batches.length ? "Vùng chưa có đợt ươm sẵn sàng còn giống." : "Chọn đợt ươm nguồn.";
  const quantity = quantityOf(values.expectedQuantity);
  if (quantity === undefined) return "Số lượng dự kiến phải lớn hơn 0 và tối đa 3 chữ số thập phân.";
  const batch = options?.batches.find((item) => item.id === values.sourceBatchId);
  return batch && quantity > batch.available ? `Số lượng dự kiến tối đa ${batch.available.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} mảnh (số còn lại của đợt ${batch.code}).` : undefined;
}

/** What is wrong with the place and the people needed; undefined when they can go. */
export function placeProblem(values: PlanValues, options?: SeedingOptions, legacy = false, ownRaftId?: string): string | undefined {
  if (!values.zoneId) return "Chọn vùng.";
  const seeding = seedingProblem(values, options, ownRaftId);
  if (seeding === "Vùng chưa có lô giống.") return seeding;
  const batch = batchProblem(values, options, legacy);
  if (batch) return batch;
  if (values.kind === "Seeding" && !values.raftId) return "Chọn bè thả giống.";
  if (seeding) return seeding;
  if (!/^\d+$/.test(values.requiredPeople) || Number(values.requiredPeople) < 1 || Number(values.requiredPeople) > 500) return "Số người cần phải từ 1 đến 500.";
  return undefined;
}

/** What is wrong with the whole form before it is sent; undefined when it can go. */
export const planFormProblem = (values: PlanValues, creating: boolean, options?: SeedingOptions, legacy = false, ownRaftId?: string) => jobProblem(values, creating) ?? placeProblem(values, options, legacy, ownRaftId);
