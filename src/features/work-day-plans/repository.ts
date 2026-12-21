import { bffClient, inputError, type Failure, type Result } from "@/features/input-items/repository";
import { formatMessage } from "@/shared/messages/message-catalog";
import { planGateText, planNotLockedText } from "@/shared/messages/plan-gate-text";
import * as c from "./contracts";

export type { Failure, Result };

const { read, json } = bffClient("/api/work-day-plans");
const ids = (values?: readonly string[]) => values?.length ? values.join(",") : undefined;

export type PlanBody = {
  kind: c.PlanKind; code: string | null; workDate: string; startsAt: string | null; expectedEndAt: string | null; zoneId: string | null; raftId: string | null;
  nurseryBatchId: string | null; responsibleAccountId: string | null; requiredPeople: number; note: string | null;
  /** Thả giống only: the nursery batch the seed comes from and the pieces expected. */
  sourceNurseryBatchId: string | null; expectedQuantity: number | null;
  /** Ươm giống only: what the plan does, and for Start the seed lot it takes from (Care and Complete name `nurseryBatchId` instead). */
  nurseryAction: c.NurseryAction | null; sourceSeedLotId: string | null;
  /** Việc khác only: the job type of the plan. */
  jobTypeId: string | null;
  /** The work shift of the plan (optional): the start and end default from it. */
  workShiftId: string | null;
};
export type OutsiderBody = { people: number; ratePerSession: number; payeeName: string | null; note: string | null };
export type OutsiderPayBody = { method: "Cash" | "BankTransfer"; paidAt?: string; cashAccountId?: string; paidById?: string; note?: string };

/** Calls of the BFF door of Kế hoạch ngày làm. Every write answers the whole plan, so a screen replaces its copy with the answer. */
export const planRepository = {
  /** The plans of a period (at most 62 days); `zoneIds` empty = every zone the caller sees. The list carries no members or outsider lines. */
  list: (query: { from: string; to: string; zoneIds?: readonly string[]; kind?: c.PlanKind; status?: c.PlanStatus }, signal?: AbortSignal) =>
    read("plans", { from: query.from, to: query.to, zoneIds: ids(query.zoneIds), kind: query.kind, status: query.status }, c.planList, signal),
  detail: (id: string, signal?: AbortSignal) => read("plan", { id }, c.workDayPlan, signal),
  /** The plans of one day the caller can still staff: the "invite into a plan" choices. */
  dayOptions: (date: string, zoneIds?: readonly string[], signal?: AbortSignal) => read("day-options", { date, zoneIds: ids(zoneIds) }, c.planList, signal),
  /** The outsider lines of the plans, newest day last (Owner and Accountant); `paid: false` = still to pay. `zoneIds` empty = every zone. */
  outsiderHires: (query: { paid?: boolean; zoneIds?: readonly string[] }, signal?: AbortSignal) =>
    read("outsider-hires", { paid: query.paid === undefined ? undefined : String(query.paid), zoneIds: ids(query.zoneIds) }, c.outsiderHireList, signal),
  responsibles: (zoneId: string, signal?: AbortSignal) => read("responsibles", { zoneId }, c.responsibles, signal),
  /** The nursery batches and rafts of a zone a Thả giống plan can be made from, with the reason for each raft that cannot. `planId` is the plan being edited, so its own pieces are not counted against it. */
  seedingOptions: (zoneId: string, date: string, signal?: AbortSignal, planId?: string) => read("seeding-options", { zoneId, date, planId }, c.seedingOptions, signal),
  /** The seed lots of a zone a nursery Start plan can take from, with what is free for it (`planId` is the plan being edited, so its own pieces are not counted against it). */
  seedLotOptions: (zoneId: string, signal?: AbortSignal, planId?: string) => read("seed-lot-options", { zoneId, planId }, c.seedLotOptions, signal),
  /** The job types a Việc khác plan can use. */
  otherJobOptions: (signal?: AbortSignal) => read("other-job-options", {}, c.otherJobOptions, signal),
  fieldJobOptions: (signal?: AbortSignal) => read("field-job-options", {}, c.fieldJobOptions, signal),
  workShifts: (signal?: AbortSignal) => read("work-shifts", {}, c.workShiftOptions, signal),
  availability: (date: string, employeeIds: readonly string[], signal?: AbortSignal) => read("availability", { date, employeeIds: ids(employeeIds) }, c.availability, signal),
  create: (body: PlanBody & { clientOperationId: string }) => json("create", { body }, c.workDayPlan),
  update: (id: string, body: PlanBody, rowVersion: string) => json("update", { id, body: { ...body, rowVersion } }, c.workDayPlan),
  cancel: (id: string, reason: string, rowVersion?: string) => json("cancel", { id, body: { reason, ...(rowVersion ? { rowVersion } : {}) } }, c.workDayPlan),
  complete: (id: string, rowVersion?: string) => json("complete", { id, body: rowVersion ? { rowVersion } : {} }, c.workDayPlan),
  /** "Chốt lịch": fixes the team. A plan short of people is refused (409 CONFIRM_SHORT, see `shortQuestion`) until `confirmShort` says the caller knows. */
  lock: (id: string, confirmShort = false, rowVersion?: string) => json("lock", { id, body: { ...(confirmShort ? { confirmShort } : {}), ...(rowVersion ? { rowVersion } : {}) } }, c.workDayPlan),
  /** "Mở lại lịch": the plan goes back to Đủ người or Chưa đủ người, so people can be invited again. */
  unlock: (id: string, rowVersion?: string) => json("unlock", { id, body: rowVersion ? { rowVersion } : {} }, c.workDayPlan),
  invite: (id: string, employeeIds: readonly string[], deadlineMinutes: c.DeadlineMinutes) => json("invite", { id, body: { employeeIds, deadlineMinutes } }, c.workDayPlan),
  /** Confirms an invited person on their behalf (answered by phone or Zalo); `moveExisting` answers the question of MSG-LABOR-06. */
  confirm: (id: string, memberId: string, reason: string, moveExisting = false) => json("confirm", { id, memberId, body: { reason, ...(moveExisting ? { moveExisting } : {}) } }, c.workDayPlan),
  /** Confirms an employee who is not on the plan yet on their behalf: no invitation or message is sent. */
  confirmEmployee: (id: string, employeeId: string, reason: string, moveExisting = false) => json("confirm-employee", { id, body: { employeeId, reason, ...(moveExisting ? { moveExisting } : {}) } }, c.workDayPlan),
  removeMember: (id: string, memberId: string) => json("remove-member", { id, memberId, body: {} }, c.workDayPlan),
  setRequiredPeople: (id: string, requiredPeople: number, rowVersion?: string) => json("required-people", { id, body: { requiredPeople, ...(rowVersion ? { rowVersion } : {}) } }, c.workDayPlan),
  addOutsider: (id: string, body: OutsiderBody) => json("outsider-add", { id, body }, c.workDayPlan),
  updateOutsider: (id: string, outsiderId: string, body: OutsiderBody, rowVersion?: string) => json("outsider-update", { id, outsiderId, body: { ...body, ...(rowVersion ? { rowVersion } : {}) } }, c.workDayPlan),
  removeOutsider: (id: string, outsiderId: string) => json("outsider-remove", { id, outsiderId }, c.workDayPlan),
  payOutsider: (id: string, outsiderId: string, body: OutsiderPayBody) => json("outsider-pay", { id, outsiderId, body }, c.workDayPlan),
  /** Điểm danh QR. The open session of the plan with who scanned and who was refused, and a fresh code while it is open (404 = none open). Poll it while the code is on the screen. */
  sessionCurrent: (id: string, action: c.AttendanceAction, signal?: AbortSignal) => read("session-current", { id, attendanceAction: action }, c.sessionLive, signal),
  /** Opens the session with the position of the browser (`accuracy` in metres; none is accepted only when the cooperative asks for no position); the API refuses a plan that is not locked or running today (409 PLAN_NOT_LOCKED, PLAN_CLOSED), no position (409 LOCATION_REQUIRED) and a second session (409 SESSION_ALREADY_OPEN). */
  openSession: (id: string, action: c.AttendanceAction, browserLocation?: BrowserLocation) => json("session-open", { id, body: { action, ...(browserLocation ? { browserLocation } : {}) } }, c.sessionOpened),
  extendSession: (id: string, sessionId: string) => json("session-extend", { id, sessionId }, c.attendanceSession),
  closeSession: (id: string, sessionId: string) => json("session-close", { id, sessionId }, c.attendanceSession),
  /** "Ghi tay": the person in charge records the check-in or check-out of a confirmed person; a `reason` is required after a refused scan of the person (400 `Reason`). Answers the whole plan. */
  recordMember: (id: string, memberId: string, action: c.AttendanceAction, reason?: string) =>
    json(action === "CheckIn" ? "member-check-in" : "member-check-out", { id, memberId, body: reason?.trim() ? { reason: reason.trim() } : {} }, c.workDayPlan),
};
export type BrowserLocation = { lat: number; lng: number; accuracy?: number | null };

/** The fields a refused plan form names, in the words of the screen. */
const fieldNames: Record<string, string> = {
  Kind: "Loại kế hoạch", Zone: "Vùng", Raft: "Bè", "Nursery batch": "Đợt ươm", "Work date": "Ngày làm", "Required people": "Số người cần", "Starts at": "Giờ bắt đầu",
  "Expected end at": "Giờ kết thúc dự kiến", Code: "Mã", Note: "Ghi chú", "Plan responsible": "Người phụ trách", Employees: "Nhân viên", "Deadline minutes": "Hạn trả lời",
  "Paid at": "Thời gian chi", Method: "Phương thức thanh toán", "Cash account": "Tài khoản chi", "Paid by": "Người chi", Amount: "Số tiền", People: "Số người", "Rate per session": "Đơn giá mỗi buổi",
  "Payee name": "Người nhận", Reason: "Lý do", "Job type": "Loại việc", "Source nursery batch": "Đợt ươm nguồn", "Expected quantity": "Số lượng dự kiến",
  "Nursery action": "Công việc ươm", "Source seed lot": "Lô giống nguồn",
};
const vietnamese = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/i;
const dayText = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value.slice(8)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : value;

/** A catalogue sentence filled from the `parameters` of the problem (dates as dd/mm/yyyy); a placeholder without a value is dropped. */
function filled(code: "MSG-LABOR-04" | "MSG-LABOR-06" | "MSG-LABOR-07", parameters: Record<string, unknown>) {
  const params = Object.fromEntries(Object.entries(parameters).map(([key, value]) => [key, typeof value === "string" ? dayText(value) : Array.isArray(value) ? value.join(", ") : String(value ?? "")]));
  return formatMessage({ code, params }).replace(/\{[a-z_0-9]+\}/g, "").replace(/\s+/g, " ").trim();
}

/** The question the Zone Manager answers when confirming someone who is on another raft that day (409 MSG-LABOR-06); undefined for any other failure. */
export const moveQuestion = (result: Failure) => result.code === "MSG-LABOR-06" && result.problem?.parameters ? filled("MSG-LABOR-06", result.problem.parameters) : undefined;

/** The question of "Chốt lịch" for a plan short of people (409 CONFIRM_SHORT); undefined for any other failure. */
export const shortQuestion = (result: Failure) => result.httpStatus === 409 && result.problem?.reasonCode === "CONFIRM_SHORT" ? `Chốt khi còn thiếu ${result.problem.missing ?? "một số"} người?` : undefined;

/** The plans a KHT cannot be confirmed for yet because they are not locked, as "bè B01, B02" (the plan code when it has no raft). */
export const notLockedPlansText = (plans: readonly NamedPlan[]) => plans.map(planName).join(", ");

/** Text of the plans still short of people, as "bè B01 (3/5), B02 (0/2)". */
type NamedPlan = { raftCode?: string | null; code?: string | null; planCode?: string | null; required?: number | null; present?: number | null };
const planName = (plan: NamedPlan) => plan.raftCode ? `bè ${plan.raftCode}` : plan.planCode ?? plan.code ?? "kế hoạch";
export const shortPlansText = (plans: readonly NamedPlan[]) =>
  plans.map((plan) => `${planName(plan)} (${plan.present ?? 0}/${plan.required ?? 0})`).join(", ");

/** The text of a failed call: the API's Vietnamese sentence for a plan rule, the filled catalogue sentence for the labour rules, the named fields of a refused form, otherwise the usual wording. */
export function planError(result: Failure): string {
  const { code, problem } = result;
  if (code === "MSG-GEN-09" && problem?.reasonCode === "PLAN_SHORT_OF_PEOPLE" && problem.plans?.length) return `Chưa đủ người: ${shortPlansText(problem.plans)}. Hãy mời thêm người, thêm nhân công thuê ngoài hoặc giảm số người cần.`;
  if (code === "MSG-GEN-09" && problem?.reasonCode === "PLAN_NOT_LOCKED" && problem.planCode) return planNotLockedText(problem.planCode);
  if (code === "MSG-GEN-09" && problem?.reasonCode === "PLAN_NOT_LOCKED" && problem.plans?.length) return `Chưa chốt lịch: ${notLockedPlansText(problem.plans)}. Hãy chốt lịch của các kế hoạch này trước.`;
  if (code === "MSG-GEN-09" && problem?.message && vietnamese.test(problem.message)) return problem.message;
  if (result.httpStatus === 409 && problem?.reasonCode && planGateText(problem.reasonCode)) return planGateText(problem.reasonCode)!;
  if ((code === "MSG-LABOR-04" || code === "MSG-LABOR-06" || code === "MSG-LABOR-07") && problem?.parameters) return filled(code, problem.parameters);
  if (code === "MSG-LABOR-06") return "Có nhân viên đã được phân công ở bè khác trong ngày này.";
  if (code === "MSG-LABOR-07") return "Có nhân viên đã điểm danh trong ngày nên không thể gỡ hoặc đổi chỗ làm.";
  if (code === "MSG-GEN-02" && problem?.field === "Code") return "Mã kế hoạch này đã có. Hãy nhập mã khác hoặc để trống để hệ thống tự tạo.";
  const names = [...(problem?.fields ?? []), ...(problem?.field ? [problem.field] : [])].map((name) => fieldNames[name] ?? name);
  if (result.httpStatus === 400 && names.length) return `Chưa lưu được vì các ô sau chưa đúng: ${[...new Set(names)].join(", ")}. Sửa các ô này rồi lưu lại.`;
  return inputError(result);
}
