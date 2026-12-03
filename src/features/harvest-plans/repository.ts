import { bffClient, errorText as inputErrorText, problemText as inputProblemText, type Failure, type ListQuery, type Result, type SaveBody } from "@/features/input-items/repository";
import { notLockedPlansText, shortPlansText } from "@/features/work-day-plans/repository";
import * as c from "./contracts";

export type { Failure, Result };

const { read, json } = bffClient("/api/harvest-plans");

/** The API's own sentence for the plan rules (it names the lane and the raft); otherwise the usual wording of the code. */
/** A refusal of a rule of the plan or of one of its rafts (a day already past, a raft that cannot be locked) is worded by the API in Vietnamese: show that sentence. */
const vietnamese = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ]/i;
/** An order cannot leave the plan while its weighing sheet is on an invoice that stands. */
const orderInvoicedText = (result: Failure) => result.code === "MSG-GEN-09" && result.problem?.reasonCode === "PLAN_ORDER_INVOICED"
  ? `Đơn${result.problem.orderCode ? ` ${result.problem.orderCode}` : ""} đã có hóa đơn trên phiếu cân${result.problem.sheetCode ? ` ${result.problem.sheetCode}` : ""} nên chưa gỡ khỏi kế hoạch thu hoạch được. Hãy hủy hóa đơn đó trước.` : undefined;
const own = (result: Failure) => orderInvoicedText(result) ?? (result.code?.startsWith("MSG-PLAN-") && result.problem?.message ? result.problem.message
  : result.code === "MSG-GEN-09" && result.problem?.message && vietnamese.test(result.problem.message) && result.problem.reasonCode !== "PLAN_NOT_LOCKED" && result.problem.reasonCode !== "PLAN_SHORT_OF_PEOPLE" ? result.problem.message
  : result.code === "MSG-GEN-09" && result.problem?.reasonCode === "PLAN_NOT_LOCKED" && result.problem.plans?.length ? `Chưa chốt được: ${notLockedPlansText(result.problem.plans)} chưa chốt lịch. Hãy mở tab Bè và nhân công, chốt lịch từng bè rồi chốt kế hoạch.`
    : result.code === "MSG-GEN-09" && result.problem?.reasonCode === "PLAN_SHORT_OF_PEOPLE" && result.problem.plans?.length ? `Chưa chốt được: ${shortPlansText(result.problem.plans)} chưa đủ người. Hãy mở tab Bè và nhân công để bổ sung người.` : undefined);
export const errorText = (result: Result<unknown>) => result.status === "success" ? undefined : own(result) ?? inputErrorText(result);
export const problemText = (result: Failure) => own(result) ?? inputProblemText(result);

export const planRepository = {
  list: (values: ListQuery, signal?: AbortSignal) => read("plans", values, c.planPage, signal),
  detail: (id: string, signal?: AbortSignal) => read("plan", { id }, c.planView, signal),
  byCode: (code: string, signal?: AbortSignal) => read("plan-by-code", { code }, c.planView, signal),
  nextCode: (signal?: AbortSignal) => read("plan-next-code", {}, c.nextCode, signal),
  /** The form of a plan made from an order (Owner): the order, its pickup time and its products with the cages worked out. */
  orderDraft: (orderId: string, signal?: AbortSignal) => read("plan-order-draft", { id: orderId }, c.planDraft, signal),
  /** The rafts a plan can use, with the product each farms and the state of each lane; one zone, or every zone without `zoneId` (Owner). */
  eligibleRafts: (zoneId?: string, signal?: AbortSignal) => read("plan-eligible-rafts", zoneId ? { zoneId } : {}, c.eligibleRafts, signal),
  /** The plans Đã chốt or Đang thu that have a line in the zone manager's zones. */
  assigned: (signal?: AbortSignal) => read("plans-assigned", {}, c.planList, signal),
  create: (body: SaveBody) => json("plan-create", { body }, c.planAnswer),
  update: (id: string, body: SaveBody) => json("plan-update", { id, body }, c.planAnswer),
  /** "Chốt kế hoạch": a Phiếu tạm becomes Đã chốt and every open raft work-day plan is locked with it, in one go. A short raft refuses with 409 CONFIRM_SHORT (nothing saved) until `confirmShort`; see `confirmHarvestPlan`. */
  confirm: (id: string, rowVersion?: string, confirmShort = false) => json("plan-confirm", { id, body: { ...(rowVersion ? { rowVersion } : {}), ...(confirmShort ? { confirmShort } : {}) } }, c.confirmed),
  cancel: (id: string, reason: string, rowVersion?: string) => json("plan-cancel", { id, body: { reason, ...(rowVersion ? { rowVersion } : {}) } }, c.ack),
  skipLanes: (id: string, lineId: string, laneNumbers: number[], reason: string) => json("plan-skip-lanes", { id, lineId, body: { laneNumbers, reason } }, c.ack),
  unskipLanes: (id: string, lineId: string, laneNumbers: number[]) => json("plan-unskip-lanes", { id, lineId, body: { laneNumbers } }, c.ack),
};
