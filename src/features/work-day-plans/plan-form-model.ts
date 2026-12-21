import { businessToday } from "@/features/operations/ui";
import type { NurseryAction, PlanKind, SeedLotOption, SeedingBatch, SeedingOptions, WorkDayPlan } from "./contracts";
import { fromLocalValue, nextDay, toLocalValue } from "./plan-model";
import type { PlanBody } from "./repository";

/** What a new plan starts from: the day, the zone, and the kind (a Thu hoạch plan comes from "Kế hoạch thu hoạch", so a new one is never started as such). */
export type PlanDraftDefaults = { date?: string; zoneId?: string; raftId?: string; kind?: Exclude<PlanKind, "Harvest">; /** Ươm giống: the action and the batch a new plan starts on (Hoàn tất ươm of a batch). */ nurseryAction?: NurseryAction; nurseryBatchId?: string;
  /** Thả giống: the finished nursery batch the seed comes from ("Thả giống vào bè" of a batch); the plan fields fill its pieces once the zone's batches are read. */
  sourceBatchId?: string };
export type PlanValues = {
  kind: PlanKind; code: string; workDate: string; startsAt: string; expectedEndAt: string; zoneId: string; raftId: string; nurseryBatchId: string; responsibleId: string; requiredPeople: string; note: string;
  /** Thả giống: the nursery batch the seed comes from, and the pieces expected (text of the field). */
  sourceBatchId: string; expectedQuantity: string;
  /** Ươm giống: what the plan does (the batch of Care and Complete is `nurseryBatchId`; Start takes `sourceSeedLotId` and the pieces in `expectedQuantity`). "" only on an older plan that has none. */
  nurseryAction: NurseryAction | ""; sourceSeedLotId: string;
  /** Việc khác: the job type of the plan (its shift rate pays the people on it). */
  jobTypeId: string;
  /** The work shift of the plan ("" for none): its hours fill the start and end, which stay editable. */
  workShiftId: string;
};

/** The three jobs of an Ươm giống plan, with the words of the radio group "Công việc ươm". */
export const nurseryActionLabel: Record<NurseryAction, string> = { Start: "Bắt đầu mẻ ươm mới", Care: "Chăm sóc đợt ươm", Complete: "Hoàn tất ươm" };
/** The one line under each job in the radio group. */
export const nurseryActionHint: Record<NurseryAction, string> = {
  Start: "Lấy giống từ một lô trong kho để bắt đầu một mẻ ươm mới. Mẻ được tạo khi ghi nhận.",
  Care: "Chỉ nhân công, không ghi nhận gì. Chọn đợt ươm đang chạy; xong việc thì bấm Hoàn thành.",
  Complete: "Chọn đợt ươm đang chạy; ghi số mảnh còn sống để hoàn tất đợt ươm.",
};

/** One line of the "Loại kế hoạch" select. Ươm giống is three lines, one per job of the plan; the list is flat, so each of them carries the group name in its label. */
export type KindChoiceValue = "Harvest" | "Seeding" | `Nursery:${NurseryAction}` | "Other";
export const kindChoices: readonly { value: KindChoiceValue; kind: PlanKind; label: string }[] = [
  { value: "Harvest", kind: "Harvest", label: "Thu hoạch (lập từ KHT)" },
  { value: "Seeding", kind: "Seeding", label: "Thả giống" },
  { value: "Nursery:Start", kind: "Nursery", label: `Ươm giống · ${nurseryActionLabel.Start}` },
  { value: "Nursery:Care", kind: "Nursery", label: `Ươm giống · ${nurseryActionLabel.Care}` },
  { value: "Nursery:Complete", kind: "Nursery", label: `Ươm giống · ${nurseryActionLabel.Complete}` },
  { value: "Other", kind: "Other", label: "Việc khác" },
];
/** The lines a new plan can take. "Hoàn tất ươm" is recorded on the batch itself and needs no plan, so it stays in `kindChoices` only to name the plans made before. */
export const newKindChoices = kindChoices.filter((choice) => choice.value !== "Nursery:Complete");
/** The line of the select a plan stands on; an older nursery plan without a job reads as the API reads it (Start without a batch, Care with one). */
export const choiceOf = (values: Pick<PlanValues, "kind" | "nurseryAction" | "nurseryBatchId">): KindChoiceValue =>
  values.kind === "Nursery" ? `Nursery:${values.nurseryAction || (values.nurseryBatchId ? "Care" : "Start")}` : values.kind;
/** The kind and the job a line of the select stands for. */
export function choicePatch(value: KindChoiceValue): Pick<PlanValues, "kind" | "nurseryAction"> {
  const [kind, action] = value.split(":") as [PlanKind, NurseryAction | undefined];
  return { kind, nurseryAction: kind === "Nursery" ? action ?? "Start" : "Start" };
}

/** The values of the form of an existing plan, or the first ones of a new plan: the day (today by default) at 07:00 in the chosen or header zone. */
export function initialValues(plan: WorkDayPlan | undefined, defaults: PlanDraftDefaults, headerZone: string): PlanValues {
  if (plan) return {
    kind: plan.kind, code: plan.code, workDate: plan.workDate, startsAt: toLocalValue(plan.startsAt), expectedEndAt: toLocalValue(plan.expectedEndAt), zoneId: plan.zone.id, raftId: plan.raft?.id ?? "",
    nurseryBatchId: plan.nurseryBatch?.id ?? "", responsibleId: plan.responsible?.id ?? "", requiredPeople: String(plan.requiredPeople), note: plan.note ?? "",
    sourceBatchId: plan.sourceNurseryBatch?.id ?? "", expectedQuantity: plan.expectedQuantity == null ? "" : String(plan.expectedQuantity),
    nurseryAction: plan.nurseryAction ?? "", sourceSeedLotId: plan.sourceSeedLot?.id ?? "", jobTypeId: plan.jobType?.id ?? "", workShiftId: plan.workShift?.id ?? "",
  };
  const workDate = defaults.date ?? businessToday();
  return { kind: defaults.kind ?? "Seeding", code: "", workDate, startsAt: `${workDate}T07:00`, expectedEndAt: "", zoneId: defaults.zoneId ?? headerZone, raftId: defaults.raftId ?? "", nurseryBatchId: defaults.nurseryBatchId ?? "", responsibleId: "", requiredPeople: "", note: "", sourceBatchId: defaults.kind === "Seeding" || !defaults.kind ? defaults.sourceBatchId ?? "" : "", expectedQuantity: "", nurseryAction: defaults.nurseryAction ?? "Start", sourceSeedLotId: "", jobTypeId: "", workShiftId: "" };
}

/** A work shift can be chosen for a plan of this zone: it is active (or the plan already has it) and names no zone or this zone. With no zone chosen yet every active shift is offered. */
export const shiftFits = (shift: { id: string; isActive: boolean; zones: readonly { id: string }[] }, zoneId: string, keepId?: string) =>
  shift.id === keepId || shift.isActive && (!zoneId || !shift.zones.length || shift.zones.some((zone) => zone.id === zoneId));

/** The pieces typed in the quantity field: a positive number with at most 3 decimals, else undefined. */
export function quantityOf(text: string): number | undefined {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) && value > 0 && Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6 ? value : undefined;
}

/** Why a raft cannot take a batch of the chosen oyster kind: no free lane, or its open cycle farms another kind ("Đang nuôi Hàu sữa"). The raft the plan already stands on is never blocked. */
export function raftBlock(raft: SeedingOptions["rafts"][number], batchKindId: string | null | undefined, ownRaftId?: string): string | undefined {
  if (raft.id === ownRaftId) return undefined;
  if (!raft.canSeed) return raft.reason ?? "chưa thả giống được";
  if (batchKindId && raft.cycleProductId && raft.cycleProductId !== batchKindId) return `Đang nuôi ${raft.cycleProductName ?? "loại hàu khác"}`;
  return undefined;
}

/** The batches a raft can be seeded from: with an open cycle only the batches of its oyster kind, a raft without a cycle (or none chosen yet) takes any. The batch the plan already names stays. */
export function batchesForRaft(batches: readonly SeedingBatch[], raft: SeedingOptions["rafts"][number] | undefined, keepId?: string): SeedingBatch[] {
  return batches.filter((batch) => batch.id === keepId || !raft?.cycleProductId || !batch.kindProductId || batch.kindProductId === raft.cycleProductId);
}

/** What the batch field offers, one line per batch: code, the oyster kind, the day it was ready and the pieces still available. */
export const batchText = (batch: Pick<SeedingBatch, "code" | "readyOn" | "available" | "kindName">) =>
  `${batch.code}${batch.kindName ? ` · ${batch.kindName}` : ""}${batch.readyOn ? ` · sẵn sàng ${batch.readyOn.split("-").reverse().join("/")}` : ""} · còn ${batch.available.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} mảnh`;

/** What the seed-lot field of a nursery Start plan offers, one line per lot: code, item, and the pieces free for this plan. */
export const seedLotText = (lot: Pick<SeedLotOption, "code" | "itemName" | "available" | "unit">) =>
  `${lot.code}${lot.itemName ? ` · ${lot.itemName}` : ""} · còn ${lot.available.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} ${lot.unit || "mảnh"}`;

/** The body the API takes; text fields are trimmed and an empty optional one is sent as null. */
export function toBody(values: PlanValues): PlanBody {
  const nursery = values.kind === "Nursery", start = nursery && values.nurseryAction === "Start", seeding = values.kind === "Seeding";
  return {
    kind: values.kind, code: values.code.trim() || null, workDate: values.workDate, startsAt: fromLocalValue(values.startsAt), expectedEndAt: fromLocalValue(values.expectedEndAt),
    zoneId: values.zoneId || null, raftId: nursery ? null : values.raftId || null, nurseryBatchId: nursery && !start ? values.nurseryBatchId || null : null,
    responsibleAccountId: values.responsibleId || null, requiredPeople: Number(values.requiredPeople), note: values.note.trim() || null,
    sourceNurseryBatchId: seeding ? values.sourceBatchId || null : null,
    expectedQuantity: seeding && values.sourceBatchId || start && values.sourceSeedLotId ? quantityOf(values.expectedQuantity) ?? null : null,
    nurseryAction: nursery ? values.nurseryAction || null : null, sourceSeedLotId: start ? values.sourceSeedLotId || null : null,
    jobTypeId: values.kind === "Other" ? values.jobTypeId || null : null,
    workShiftId: values.workShiftId || null,
  };
}

/** What is wrong with the day and times, in the order the fields are shown; undefined when they can go. */
export function jobProblem(values: PlanValues, creating: boolean): string | undefined {
  if (values.kind === "Other" && !values.jobTypeId) return "Chọn loại công việc.";
  if (!values.workDate) return "Chọn ngày làm.";
  if (creating && values.workDate < businessToday()) return "Ngày làm phải là hôm nay hoặc sau đó.";
  // A new plan says when its work starts and ends: the công of its people and the other plans they can take that day are read from the two times.
  if (creating && !values.startsAt) return "Chọn giờ bắt đầu.";
  if (creating && !values.expectedEndAt) return "Chọn số công hoặc giờ kết thúc.";
  if (values.startsAt && values.startsAt.slice(0, 10) !== values.workDate) return "Giờ bắt đầu phải nằm trong ngày làm.";
  // A plan with a work shift that runs overnight ends on the day after its work date.
  const endDay = values.expectedEndAt.slice(0, 10);
  if (values.expectedEndAt && endDay !== values.workDate && !(values.workShiftId && endDay === nextDay(values.workDate))) return "Giờ kết thúc dự kiến phải nằm trong ngày làm.";
  if (values.startsAt && values.expectedEndAt && values.expectedEndAt <= values.startsAt) return "Giờ kết thúc dự kiến phải sau giờ bắt đầu.";
  return undefined;
}

/** The seed a Thả giống plan needs, read from the options of its zone: the sentence of what is missing for the chosen raft, or undefined when nothing is. */
export function seedingProblem(values: PlanValues, options: SeedingOptions | undefined, ownRaftId?: string): string | undefined {
  if (values.kind !== "Seeding" || !options) return undefined;
  if (!options.hasSeedLots) return "Vùng chưa có lô giống.";
  const raft = options.rafts.find((item) => item.id === values.raftId);
  const block = raft && raftBlock(raft, options.batches.find((item) => item.id === values.sourceBatchId)?.kindProductId, ownRaftId);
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

/**
 * The job of an Ươm giống plan: Start needs a seed lot in stock and the pieces (at most what is free of it for this plan), Care and Complete need a running batch. An older plan with no job
 * (`legacy`) is saved as it is.
 */
export function nurseryProblem(values: PlanValues, lots?: readonly SeedLotOption[], legacy = false): string | undefined {
  if (values.kind !== "Nursery") return undefined;
  if (!values.nurseryAction) return legacy ? undefined : "Chọn công việc ươm.";
  if (values.nurseryAction !== "Start") return values.nurseryBatchId ? undefined : "Chọn đợt ươm đang chạy.";
  if (!values.sourceSeedLotId) return lots && !lots.length ? "Vùng chưa có lô giống còn tồn kho để bắt đầu ươm." : "Chọn lô giống nguồn.";
  const quantity = quantityOf(values.expectedQuantity);
  if (quantity === undefined) return "Số mảnh dự kiến phải lớn hơn 0 và tối đa 3 chữ số thập phân.";
  const lot = lots?.find((item) => item.id === values.sourceSeedLotId);
  return lot && quantity > lot.available ? `Số mảnh dự kiến tối đa ${lot.available.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} (số còn lại của lô ${lot.code}, đã trừ các kế hoạch ươm khác đang mở).` : undefined;
}

/** What is wrong with the place and the people needed; undefined when they can go. */
export function placeProblem(values: PlanValues, options?: SeedingOptions, legacy = false, ownRaftId?: string, lots?: readonly SeedLotOption[]): string | undefined {
  if (!values.zoneId) return "Chọn vùng.";
  const nursery = nurseryProblem(values, lots, legacy);
  if (nursery) return nursery;
  const seeding = seedingProblem(values, options, ownRaftId);
  if (seeding === "Vùng chưa có lô giống.") return seeding;
  const batch = batchProblem(values, options, legacy);
  if (batch) return batch;
  if (values.kind === "Seeding" && !values.raftId) return "Chọn bè thả giống.";
  if (seeding) return seeding;
  if (!values.requiredPeople.trim()) return "Nhập số người cần.";
  if (!/^\d+$/.test(values.requiredPeople) || Number(values.requiredPeople) < 1 || Number(values.requiredPeople) > 500) return "Số người cần phải từ 1 đến 500.";
  return undefined;
}

/** What is wrong with the whole form before it is sent; undefined when it can go. */
export const planFormProblem = (values: PlanValues, creating: boolean, options?: SeedingOptions, legacy = false, ownRaftId?: string, lots?: readonly SeedLotOption[]) =>
  jobProblem(values, creating) ?? placeProblem(values, options, legacy, ownRaftId, lots);
