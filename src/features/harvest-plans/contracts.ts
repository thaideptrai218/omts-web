import { z } from "zod";
import { orderSheet } from "@/features/harvest-lots/order-sheet-contracts";
import { planStatuses as workPlanStatuses } from "@/features/work-day-plans/contracts";

/**
 * Shapes of the Kế hoạch thu hoạch (KHT) module of the backend (api/harvest-plans), as the BFF at /api/harvest-plans hands them over. Times are ISO-8601
 * with offset, enums travel as strings. A plan is one planned time with lines over rafts of any zones; a line is one raft (its zone is the zone of the raft) with its
 * lanes, the product its raft farms and the cages expected, and the lot recorded from it. A lane is Planned, Harvested (it is in the lot of its line) or Skipped ("Không thu", with a reason).
 */
const id = z.guid(), text = z.string(), opt = text.nullish(), count = z.number().int(), cages = z.number();

/** The status ids of a plan; 4202 is "Đã chốt". 4206 and 4207 (received, handed over) are never produced any more: the API moved those plans to 4202, 4203 or 4204. */
export const PLAN = { draft: 4201, assigned: 4202, harvesting: 4203, completed: 4204, cancelled: 4205 } as const;
export const laneStates = ["Planned", "Harvested", "Skipped"] as const;
export type PlanLaneState = (typeof laneStates)[number];
/**
 * What the caller may do with a plan now (`allowedActions`); the screens show exactly these buttons. A plan is Phiếu tạm, then "Chốt kế hoạch" makes it Đã chốt (only when every raft's work-day plan is Đủ người),
 * the first lot makes it Đang thu, and it becomes Hoàn thành by itself when every line is done: there is no one to give it to, to receive it, to hand it over or to finish it by hand.
 */
export type PlanAction = "Edit" | "Confirm" | "Cancel" | "Harvest" | "SkipLane";

const account = z.object({ id, name: text });
export const zoneRef = z.object({ id, code: text, name: text });
export const planLane = z.object({ laneId: id, laneNumber: count, state: z.enum(laneStates), lotCode: opt, skippedAt: opt, skippedBy: account.nullish(), skipReason: opt });
/** `weighedKg` is null until the lot is weighed. */
export const planLot = z.object({ id, lotCode: text, cageCount: cages, estimatedKg: z.number(), harvestedAt: text, weighedKg: z.number().nullish() });
export const planLine = z.object({
  id, lineNumber: count, raftId: id, raftCode: text, zone: zoneRef,
  /** The product the raft farms, read from the raft when the plan was saved: never typed on the plan. */
  expectedProduct: z.object({ id, code: text, name: text, sizeMinCm: z.number().nullish(), sizeMaxCm: z.number().nullish() }).nullish(), expectedCageCount: cages.nullish(), note: opt,
  state: z.enum(["Open", "Harvested", "Skipped"]), lot: planLot.nullish(), lanes: z.array(planLane),
  /** A lot can be recorded from the line now, or lanes left out (the caller still needs HARVESTS Create). */
  canHarvest: z.boolean(),
  /** The line has its lot or a lane left out: the Owner can no longer change it. */
  locked: z.boolean(),
  /** The first day the oysters of the raft are mature ("yyyy-MM-dd"), null when the seed gives no days; only a warning before an early harvest, never a block. */
  expectedHarvestDate: z.iso.date().nullish(),
  /** The work-day plan (Kế hoạch ngày làm) of the line's raft: who harvests it. Opened in its own dialog; `full` false = the raft is short of people and the plan cannot be handed out. */
  workPlan: z.object({ id, code: text, status: z.enum(workPlanStatuses), requiredPeople: count, present: count, missing: count, full: z.boolean(), /** Who is in charge of the raft's work: an Owner or a Zone Manager of its zone. */ responsible: account.nullish() }).nullish(),
});
export const planOrder = z.object({ id, code: text, statusId: count, status: text, customer: z.object({ id, code: text, name: text }).nullish(), unacceptedRequestCode: opt });
/**
 * One row of "Cân và giao hàng": an order of the plan (or an order outside it that has a sheet on a lot of the plan, `inPlan` false) with the kg it asked, the kg its completed sheets weighed on the plan's lots,
 * its sheets and invoices; `canInvoice` when any sheet can be invoiced now.
 */
export const orderOverview = z.object({
  orderId: id, orderCode: text, statusId: count, status: text.nullish(), customer: z.object({ id, code: text, name: text }).nullish(), inPlan: z.boolean().default(true),
  orderedKg: z.number().default(0), weighedKg: z.number().default(0), sheets: z.array(orderSheet).default([]), invoiceCodes: z.array(text).default([]), canInvoice: z.boolean().default(false),
});
export const planProgress = z.object({ lines: count, linesDone: count, lanes: count, lanesHarvested: count, lanesSkipped: count });
export const planView = z.object({
  id, code: text, statusId: count, status: text, zones: z.array(zoneRef), plannedAt: text, note: opt, createdBy: account.nullish(),
  assignedAt: opt, assignedBy: account.nullish(), completedAt: opt, cancelledAt: opt, cancelledBy: account.nullish(), cancelReason: opt,
  lines: z.array(planLine), orders: z.array(planOrder), progress: planProgress, allowedActions: z.array(text), createdAt: text, rowVersion: text,
  /** The people of the plan's rafts against the people needed, summed over their work-day plans. */
  staffing: z.object({ requiredPeople: count.nullish(), confirmed: count, invited: count, missing: count, ready: z.boolean() }).nullish(),
  /** One row per order of the plan with its ordered and weighed kg, sheets and invoices; an API without it leaves the list empty. */
  orderOverview: z.array(orderOverview).default([]),
});
export const planRow = z.object({
  id, code: text, statusId: count, status: text, zones: z.array(zoneRef), plannedAt: text, note: opt, raftCodes: z.array(text), orders: z.array(planOrder), progress: planProgress,
  createdBy: opt, rowVersion: text, expectedCageCount: cages.nullish(),
});
export const planPage = z.object({ items: z.array(planRow), page: count, pageSize: count, total: count });
export const nextCode = z.object({ code: text });
/** The form of a new plan made from an order: the order and its pickup time, and its products with the cages worked out where the product has a Lồng unit (for reference only). */
export const planDraft = z.object({
  salesOrder: planOrder, plannedAt: opt,
  products: z.array(z.object({ productId: id, productCode: text, productName: text, unitId: id, unitCode: text, unitName: text, quantity: z.number(), expectedCageCount: cages.nullish() })),
});
/** A lane of a raft the plan can still use: Free, waiting in another open plan (`planCode`), or already harvested in the cycle. */
export const eligibleLaneStates = ["Free", "InAnotherPlan", "Harvested"] as const;
export const eligibleLane = z.object({ laneId: id, laneNumber: count, state: z.enum(eligibleLaneStates), planCode: opt });
/** A raft that can be planned for harvest: In Use, in a zone In Use, with an Open cycle and a lane that can be harvested; the product is the one it farms. */
export const eligibleRaft = z.object({
  raftId: id, raftCode: text, zone: zoneRef, product: z.object({ id, code: text, name: text, sizeMinCm: z.number().nullish(), sizeMaxCm: z.number().nullish() }).nullish(), lanes: z.array(eligibleLane),
  /** When the cycle started, the days its seed needs to mature and the first day it can be harvested ("yyyy-MM-dd"); null when no seed gives the days. */
  cycleStartDate: z.iso.date().nullish(), maturityDays: count.nullish(), expectedHarvestDate: z.iso.date().nullish(),
});
/** The API answers `{ rafts }`; the BFF hands on the list itself, which the browser reads with the same schema. */
export const eligibleRafts = z.union([z.object({ rafts: z.array(eligibleRaft) }).transform((value) => value.rafts), z.array(eligibleRaft)]);

/** A save, confirm or cancel answers `{ plan, message, messageCode }`; the skip actions answer the plan itself. */
export const planAnswer = z.union([z.object({ plan: planView }).transform((value) => value.plan), planView]);
/** The answer of confirm, cancel and the skip actions is not read: the screen reloads the plan. */
export const ack = z.unknown();
/** The answer of "Chốt kế hoạch": what the person should know though it was saved (the rafts still short of people), and nothing else of the body. */
export const confirmed = z.object({ warnings: z.array(z.string().max(300)).max(50).nullish() }).catch({});
/** The plans of the caller's zones that are Đã chốt or Đang thu. */
export const planList = z.union([z.object({ plans: z.array(planView) }).transform((value) => value.plans), z.array(planView)]);

export type PlanView = z.infer<typeof planView>;
export type OrderOverview = z.infer<typeof orderOverview>;
export type PlanLine = z.infer<typeof planLine>;
export type PlanLane = z.infer<typeof planLane>;
export type PlanRow = z.infer<typeof planRow>;
export type PlanPage = z.infer<typeof planPage>;
export type PlanDraft = z.infer<typeof planDraft>;
export type PlanZone = z.infer<typeof zoneRef>;
export type EligibleLane = z.infer<typeof eligibleLane>;
export type EligibleRaft = z.infer<typeof eligibleRaft>;
