import { bffClient, errorText as inputErrorText, problemText as inputProblemText, type Failure, type ListQuery, type Result, type SaveBody } from "@/features/input-items/repository";
import { shortPlansText } from "@/features/work-day-plans/repository";
import * as c from "./contracts";

export type { Failure, Result };

const { read, json } = bffClient("/api/harvest-plans");

/** The API's own sentence for the plan rules (it names the lane and the raft); otherwise the usual wording of the code. */
const own = (result: Failure) => result.code?.startsWith("MSG-PLAN-") && result.problem?.message ? result.problem.message
  : result.code === "MSG-GEN-09" && result.problem?.reasonCode === "PLAN_SHORT_OF_PEOPLE" && result.problem.plans?.length ? `Chưa giao được: ${shortPlansText(result.problem.plans)} chưa đủ người. Hãy mở tab Bè và nhân công để bổ sung người.` : undefined;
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
  /** The plans given out to the zone manager's zones that are still to receive or being harvested. */
  assigned: (signal?: AbortSignal) => read("plans-assigned", {}, c.planList, signal),
  create: (body: SaveBody) => json("plan-create", { body }, c.planAnswer),
  update: (id: string, body: SaveBody) => json("plan-update", { id, body }, c.planAnswer),
  /** Gives the plan out; `executor` says who harvests it (the API takes the zone manager when it is left out) and cannot change afterwards. */
  assign: (id: string, rowVersion?: string, executor?: c.PlanExecutor) => json("plan-assign", { id, body: { ...(rowVersion ? { rowVersion } : {}), ...(executor ? { executor } : {}) } }, c.ack),
  /** The Zone Manager takes the plan given to the zone ("Nhận kế hoạch"). */
  receive: (id: string, rowVersion?: string) => json("plan-receive", { id, body: rowVersion ? { rowVersion } : {} }, c.ack),
  /** The Zone Manager hands the plan over to the Owner once every line is done ("Bàn giao cho chủ"). */
  handOver: (id: string, rowVersion?: string) => json("plan-hand-over", { id, body: rowVersion ? { rowVersion } : {} }, c.ack),
  finish: (id: string, rowVersion?: string) => json("plan-finish", { id, body: rowVersion ? { rowVersion } : {} }, c.ack),
  cancel: (id: string, reason: string, rowVersion?: string) => json("plan-cancel", { id, body: { reason, ...(rowVersion ? { rowVersion } : {}) } }, c.ack),
  skipLanes: (id: string, lineId: string, laneNumbers: number[], reason: string) => json("plan-skip-lanes", { id, lineId, body: { laneNumbers, reason } }, c.ack),
  unskipLanes: (id: string, lineId: string, laneNumbers: number[]) => json("plan-unskip-lanes", { id, lineId, body: { laneNumbers } }, c.ack),
};
