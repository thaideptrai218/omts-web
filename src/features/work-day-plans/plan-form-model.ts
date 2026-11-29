import { businessToday } from "@/features/operations/ui";
import type { PlanKind, SeedingOptions, WorkDayPlan } from "./contracts";
import { fromLocalValue, toLocalValue } from "./plan-model";
import type { PlanBody } from "./repository";

/** What a new plan starts from: the day, the zone, and the kind (a Thu hoạch plan comes from "Kế hoạch thu hoạch", so a new one is never started as such). */
export type PlanDraftDefaults = { date?: string; zoneId?: string; raftId?: string; kind?: Exclude<PlanKind, "Harvest"> };
export type PlanValues = {
  kind: PlanKind; code: string; workDate: string; startsAt: string; expectedEndAt: string; zoneId: string; raftId: string; nurseryBatchId: string; responsibleId: string; requiredPeople: string; note: string;
};

/** The values of the form of an existing plan, or the first ones of a new plan: the day (today by default) at 07:00 in the chosen or header zone. */
export function initialValues(plan: WorkDayPlan | undefined, defaults: PlanDraftDefaults, headerZone: string): PlanValues {
  if (plan) return {
    kind: plan.kind, code: plan.code, workDate: plan.workDate, startsAt: toLocalValue(plan.startsAt), expectedEndAt: toLocalValue(plan.expectedEndAt), zoneId: plan.zone.id, raftId: plan.raft?.id ?? "",
    nurseryBatchId: plan.nurseryBatch?.id ?? "", responsibleId: plan.responsible?.id ?? "", requiredPeople: String(plan.requiredPeople), note: plan.note ?? "",
  };
  const workDate = defaults.date ?? businessToday();
  return { kind: defaults.kind ?? "Seeding", code: "", workDate, startsAt: `${workDate}T07:00`, expectedEndAt: "", zoneId: defaults.zoneId ?? headerZone, raftId: defaults.raftId ?? "", nurseryBatchId: "", responsibleId: "", requiredPeople: "1", note: "" };
}

/** The body the API takes; text fields are trimmed and an empty optional one is sent as null. */
export function toBody(values: PlanValues): PlanBody {
  return {
    kind: values.kind, code: values.code.trim() || null, workDate: values.workDate, startsAt: fromLocalValue(values.startsAt), expectedEndAt: fromLocalValue(values.expectedEndAt),
    zoneId: values.zoneId || null, raftId: values.kind === "Nursery" ? null : values.raftId || null, nurseryBatchId: values.kind === "Nursery" ? values.nurseryBatchId || null : null,
    responsibleAccountId: values.responsibleId || null, requiredPeople: Number(values.requiredPeople), note: values.note.trim() || null,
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
export function seedingProblem(values: PlanValues, options: SeedingOptions | undefined): string | undefined {
  if (values.kind !== "Seeding" || !options) return undefined;
  if (!options.hasSeedLots) return "Vùng chưa có lô giống.";
  const raft = options.rafts.find((item) => item.id === values.raftId);
  return raft && !raft.canSeed ? raft.reason ?? "Bè này chưa thả giống được." : undefined;
}

/** What is wrong with the place and the people needed; undefined when they can go. */
export function placeProblem(values: PlanValues, options?: SeedingOptions): string | undefined {
  if (!values.zoneId) return "Chọn vùng.";
  const seeding = seedingProblem(values, options);
  if (seeding === "Vùng chưa có lô giống.") return seeding;
  if (values.kind === "Seeding" && !values.raftId) return "Chọn bè thả giống.";
  if (seeding) return seeding;
  if (!/^\d+$/.test(values.requiredPeople) || Number(values.requiredPeople) < 1 || Number(values.requiredPeople) > 500) return "Số người cần phải từ 1 đến 500.";
  return undefined;
}

/** What is wrong with the whole form before it is sent; undefined when it can go. */
export const planFormProblem = (values: PlanValues, creating: boolean) => jobProblem(values, creating) ?? placeProblem(values);
