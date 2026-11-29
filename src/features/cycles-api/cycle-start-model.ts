import { validateTargetYield } from "./cycle-model";

/** The form of "Bắt đầu chu kỳ nuôi": text values as typed (numbers keep the machine format of UnitField). The cycle farms one oyster kind (a product); any ready nursery batch of that kind may seed it. */
export type CycleStartValues = { productId: string; expectedSeedQuantity: string; targetYieldKg: string; startDate: string; note: string };
export type CycleStartField = "productId" | "expectedSeedQuantity" | "targetYieldKg" | "startDate";
export type CycleStartErrors = Partial<Record<CycleStartField, string>>;

export const emptyCycleStart = (today: string): CycleStartValues => ({ productId: "", expectedSeedQuantity: "", targetYieldKg: "", startDate: today, note: "" });

const decimal = (text: string) => Number(text.trim().replace(",", "."));
/** The pieces of seed expected (optional): above 0 with at most 3 decimals. */
export function validateExpectedSeed(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const value = decimal(text);
  return Number.isFinite(value) && value > 0 && Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6 ? undefined : "Số mảnh giống dự kiến phải lớn hơn 0, tối đa 3 chữ số thập phân; để trống nếu chưa biết.";
}

/** Required: an oyster kind, a yield above 0, a start date not after today (a cycle has no photos of its own); the pieces of seed are optional. */
export function validateCycleStart(values: CycleStartValues, today: string): CycleStartErrors {
  const errors: CycleStartErrors = {};
  if (!values.productId) errors.productId = "Chọn loại hàu nuôi.";
  const seedError = validateExpectedSeed(values.expectedSeedQuantity);
  if (seedError) errors.expectedSeedQuantity = seedError;
  const yieldError = validateTargetYield(values.targetYieldKg, true);
  if (yieldError) errors.targetYieldKg = yieldError;
  if (!values.startDate) errors.startDate = "Chọn ngày bắt đầu.";
  else if (values.startDate > today) errors.startDate = "Ngày bắt đầu không được sau hôm nay.";
  return errors;
}

/** Multipart body of the start: `writeCycle` adds the raft (`id`) and the action; the oyster kind is the only thing that says what the raft farms. */
export function cycleStartForm(values: CycleStartValues): FormData {
  const form = new FormData();
  form.set("productId", values.productId);
  form.set("startDate", values.startDate);
  form.set("targetYieldKg", String(decimal(values.targetYieldKg)));
  if (values.expectedSeedQuantity.trim()) form.set("expectedSeedQuantity", String(decimal(values.expectedSeedQuantity)));
  if (values.note.trim()) form.set("note", values.note.trim());
  return form;
}

type StartFailure = { code?: string; problem?: { field?: string; fields?: string[]; code?: string; reasonCode?: string; hint?: string; message?: string; detail?: string } };
const fieldOf: Record<string, CycleStartField> = {
  product: "productId", productid: "productId", "product id": "productId", targetyieldkg: "targetYieldKg", "target yield": "targetYieldKg", "target yield kg": "targetYieldKg",
  expectedseedquantity: "expectedSeedQuantity", "expected seed quantity": "expectedSeedQuantity", startdate: "startDate", "start date": "startDate",
};
const openCycle = /^(MSG-GEN-06|CYCLE_ALREADY_OPEN)$/;
const vietnamese = (text?: string) => text && /[À-ỹ]/.test(text) ? text : undefined;

/** Puts a refusal at the input it names (kind, pieces, yield, date); `general` is what no input owns, such as a raft that already has an open cycle. */
export function cycleStartFailure(failure: StartFailure | undefined, fallback: string | undefined): { errors: CycleStartErrors; general?: string } {
  const problem = failure?.problem, reasons = [failure?.code, problem?.code, problem?.reasonCode].filter((value): value is string => !!value);
  const hint = vietnamese(problem?.hint) ?? vietnamese(problem?.detail) ?? vietnamese(problem?.message);
  if (reasons.some(reason => openCycle.test(reason))) return { errors: {}, general: "Bè này đã có chu kỳ đang mở. Hãy tải lại danh sách để đối chiếu." };
  const owners = [problem?.field, ...(problem?.fields ?? [])].map(field => field ? fieldOf[field.toLowerCase()] : undefined);
  const named = owners.find((owner): owner is CycleStartField => !!owner);
  if (!named) return { errors: {}, general: hint ?? fallback };
  const text = named === "productId" ? hint ?? "Loại hàu này không dùng được. Hãy chọn loại hàu khác." : hint ?? fallback ?? "Giá trị chưa hợp lệ.";
  return { errors: { [named]: text } };
}
