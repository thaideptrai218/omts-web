import { z } from "zod";

/**
 * Shapes of the Kế hoạch ngày làm module of the backend (api/work-day-plans), as the BFF at /api/work-day-plans hands them over. Dates are "yyyy-MM-dd", times are ISO-8601 with
 * offset, enums travel as strings and money is whole VND. A plan is one day at one place (a raft, or a zone for Ươm giống) of one kind; its members are invited and confirmed,
 * its outsider lines are people hired outside the cooperative and paid per session.
 */
const id = z.guid(), text = z.string(), opt = text.nullish(), count = z.number().int(), instant = text;

/** Việc khác is any job type of the catalogue that is not Thu hoạch, Ươm or Treo giống; the plan names the job type (`jobType`). */
export const planKinds = ["Harvest", "Nursery", "Seeding", "Other"] as const;
export type PlanKind = (typeof planKinds)[number];
/** What an Ươm giống plan does: start a new batch from a seed lot, care for a running batch, or complete a running batch. */
export const nurseryActions = ["Start", "Care", "Complete"] as const;
export type NurseryAction = (typeof nurseryActions)[number];
/** "Locked" (Đã chốt) is the step between Đủ người and Đang làm: the team is fixed, the attendance code and the handing out of a KHT open. */
export const planStatuses = ["Staffing", "Ready", "Locked", "InProgress", "Completed", "Cancelled"] as const;
export type PlanStatus = (typeof planStatuses)[number];
export const memberStates = ["Invited", "Accepted", "ConfirmedOnBehalf", "Declined", "Expired", "Unsuccessful"] as const;
export type MemberState = (typeof memberStates)[number];
export const deadlineChoices = [15, 30, 60] as const;
export type DeadlineMinutes = (typeof deadlineChoices)[number];

const ref = z.object({ id, code: text });
export const planMember = z.object({
  id, employeeId: id, code: opt, name: text, phoneNumber: opt, state: z.enum(memberStates), invitedAt: instant.nullish(), deadline: instant.nullish(), respondedAt: instant.nullish(),
  reason: opt, confirmedBy: opt, hasAccount: z.boolean().nullish(), zaloLinked: z.boolean().nullish(), assignmentId: id.nullish(), rowVersion: text.nullish(),
  /** The times recorded for the person on the day of the plan, scanned or by hand, and how (the person in charge's "Chưa quét" list is the confirmed people without one). */
  checkInAt: instant.nullish(), checkOutAt: instant.nullish(), checkInMethod: opt, checkOutMethod: opt,
});
export const planOutsider = z.object({
  id, people: count, ratePerSession: z.number(), amount: z.number(), payeeName: opt, note: opt, paid: z.boolean(), cashVoucherId: id.nullish(), cashVoucherCode: opt,
  paidAt: instant.nullish(), paidBy: opt, rowVersion: text.nullish(),
});
/** `warning` is "Thiếu n người" while the plan is open and short: a warning only, nothing is blocked by it. */
export const planStaffing = z.object({ required: count, confirmed: count, outsiders: count, present: count, missing: count, invited: count, full: z.boolean(), warning: opt });
/** What the caller may do with the plan now; the dialog shows exactly these buttons. */
export const planAllowed = z.object({
  canEdit: z.boolean(), canCancel: z.boolean(), canComplete: z.boolean(), canStaff: z.boolean(), canSetRequiredPeople: z.boolean(), canPayOutsiders: z.boolean(),
  /** "Chốt lịch" / "Mở lại lịch": absent on an API that has no lock step. */
  canLock: z.boolean().nullish(), canUnlock: z.boolean().nullish(),
  /** "Điểm danh vào / ra": the person in charge or the Owner, on the day of a locked or running plan (the Mini App reads the same flag). */
  canTakeAttendance: z.boolean().nullish(),
});

/** The seeding session or nursery batch a plan produced (only the detail carries it): a session has no code and names its cycle, a batch has a code. */
export const planRecord = z.object({ kind: z.enum(["SeedingRecord", "NurseryBatch"]), id, code: opt, cycleId: id.nullish() });

export const workDayPlan = z.object({
  id, code: text, kind: z.enum(planKinds), status: z.enum(planStatuses), workDate: z.iso.date(), startsAt: instant.nullish(), expectedEndAt: instant.nullish(),
  zone: z.object({ id, code: text, name: text }),
  raft: ref.nullish(), nurseryBatch: ref.nullish(),
  /** A Thả giống plan: the nursery batch it takes seed from and the pieces it expects to hang (null on an older plan and on other kinds). */
  sourceNurseryBatch: ref.nullish(), expectedQuantity: z.number().nullish(),
  /** An Ươm giống plan: what it does (null on an older plan) and, for Start, the seed lot it takes from. */
  nurseryAction: z.enum(nurseryActions).nullish(), sourceSeedLot: z.object({ id, code: text, name: opt }).nullish(),
  /** The oyster kind of the plan: of the source batch (Thả giống), of the seed lot (Ươm Start) or of the batch (Care, Complete). */
  product: z.object({ id, name: opt }).nullish(),
  /** The plan may be finished by hand: a nursery Care day and any Việc khác. Every other plan completes when its record is saved (409 PLAN_RECORD_REQUIRED otherwise). */
  allowManualComplete: z.boolean().nullish(),
  /** Việc khác only: the job type of the plan (its shift rate pays the people on it). */
  jobType: z.object({ id, name: text }).nullish(),
  /** The work shift of the plan, when it has one: its hours were the default of the plan, its break is taken off the worked time and a check-in by the plan code is accepted only in its window. */
  workShift: z.object({ id, name: text, start: text, end: text, breakMinutes: count, checkInFrom: text, checkInTo: text }).nullish(),
  harvestPlan: z.object({ harvestPlanId: id, harvestPlanCode: text, lineId: id, lineNumber: count }).nullish(),
  responsible: z.object({ id, name: text }).nullish(), createdBy: opt, requiredPeople: count, staffing: planStaffing,
  note: opt, completedAt: instant.nullish(), cancelledAt: instant.nullish(), cancelReason: opt, allowed: planAllowed, createdAt: instant.nullish(), rowVersion: text,
  members: z.array(planMember).nullish(), outsiders: z.array(planOutsider).nullish(), record: planRecord.nullish(),
});
export const planList = z.array(workDayPlan);
/** One outsider line of the list "Thuê ngoài chưa trả" (Accountant and Owner), with the plan it belongs to. */
export const outsiderHire = z.object({
  id, planId: id, planCode: text, kind: z.enum(planKinds), planStatus: z.enum(planStatuses), workDate: z.iso.date(), zone: z.object({ id, code: text, name: text }), raft: ref.nullish(),
  people: count, ratePerSession: z.number(), amount: z.number(), payeeName: opt, note: opt, paid: z.boolean(), cashVoucherId: id.nullish(), cashVoucherCode: opt, paidAt: instant.nullish(), paidBy: opt, rowVersion: text.nullish(),
});
export const outsiderHireList = z.array(outsiderHire);
/** The work shifts to choose from for a plan: an inactive one is not offered; no zone means every zone. */
export const workShiftOptions = z.array(z.object({ id, name: text, start: text, end: text, endsNextDay: z.boolean(), breakMinutes: count, isActive: z.boolean(), zones: z.array(z.object({ id })) }));
export type WorkShiftOption = z.infer<typeof workShiftOptions>[number];
/** The job type that pays each kind of field plan, with its pay of one công today when the caller may read pay rates. */
export const fieldJobOptions = z.array(z.object({ kind: z.enum(["Harvest", "Nursery", "Seeding"]), jobTypeId: id, name: text, shiftRate: z.number().nullish() }));
export type FieldJobOption = z.infer<typeof fieldJobOptions>[number];
/** The job types a Việc khác plan can use (In Use, not one of the three field jobs). */
export const otherJobOptions = z.array(z.object({ id, name: text }));
export type OtherJobOption = z.infer<typeof otherJobOptions>[number];
export const responsibles = z.array(z.object({ accountId: id, name: text, isCaller: z.boolean() }));
/**
 * What a Thả giống plan can be made from in a zone: the ready nursery batches with pieces left (`available` = pieces left less what the other open plans expect) and the rafts (`canSeed`, else the
 * `reasonCode` NO_SEED_LOT or NO_FREE_LANE with the sentence). A raft with an open cycle names the oyster kind it farms (`cycleProductId`, `cycleProductName`): only a batch of that kind fits it; a raft without a cycle takes any batch.
 */
export const seedingBatch = z.object({
  id, code: text, readyOn: z.iso.date().nullish(), piecesLeft: z.number(), reservedByPlans: z.number(), available: z.number(),
  /** The oyster kind of the batch (the product of its seed). */
  kindProductId: id.nullish(), kindName: opt,
});
export const seedingOptions = z.object({
  zoneId: id, hasSeedLots: z.boolean(),
  rafts: z.array(z.object({ id, code: text, canSeed: z.boolean(), reasonCode: z.enum(["NO_SEED_LOT", "NO_FREE_LANE"]).nullish(), reason: opt, cycleProductId: id.nullish(), cycleProductName: opt })),
  batches: z.array(seedingBatch).nullish().transform((list) => list ?? []),
});
export type SeedingBatch = z.infer<typeof seedingBatch>;
/** What a nursery Start plan can take from: the seed lots of a zone in stock (`available` = stock less what the other open Start plans expect). */
export const seedLotOption = z.object({ id, code: text, itemName: opt, supplierName: opt, unit: text, productId: id.nullish(), productName: opt, onHand: z.number(), reservedByPlans: z.number(), available: z.number() });
export const seedLotOptions = z.array(seedLotOption);
export type SeedLotOption = z.infer<typeof seedLotOption>;
export const availability = z.array(z.object({ employeeId: id, onLeave: z.boolean(), checkedIn: z.boolean(), planId: id.nullish(), place: opt }));
/** A job type, raft or batch choice of a plan form is read through the workspace repositories; only the nursery batches of a zone come from the nursery door. */
export const nurseryBatchChoices = z.object({ items: z.array(z.object({ id, code: text, itemName: opt })) });

export type WorkDayPlan = z.infer<typeof workDayPlan>;
export type PlanMember = z.infer<typeof planMember>;
export type PlanOutsider = z.infer<typeof planOutsider>;
export type OutsiderHire = z.infer<typeof outsiderHire>;
export type PlanRecord = z.infer<typeof planRecord>;
export type SeedingOptions = z.infer<typeof seedingOptions>;
export type PlanAvailability = z.infer<typeof availability>[number];

/** A refusal of "Chốt kế hoạch" for the plans still short of people (409 `PLAN_SHORT_OF_PEOPLE`). */
export const shortPlans = z.array(z.object({ planId: id, code: text, raftCode: opt, required: count, present: count })).max(100);

/** Điểm danh QR: the direction of a session. */
export const attendanceActions = ["CheckIn", "CheckOut"] as const;
export type AttendanceAction = (typeof attendanceActions)[number];
/** An attendance session as the screen of the person in charge reads it; `locationSource` is Zalo or Browser (null when the cooperative needs no position). */
export const attendanceSession = z.object({
  id, planId: id, planCode: text, action: z.enum(attendanceActions), openedAt: instant, expiresAt: instant, closedAt: instant.nullish(), isOpen: z.boolean(), openedBy: opt, locationSource: opt,
  accuracyMeters: count.nullish(), radiusMeters: count, gpsAllowanceMeters: count.nullish(), requireLocation: z.boolean(), memberCount: count, scannedCount: count,
  /** Whether another extension stays within 4 hours of the opening, and how far from the point of the session a scan may be (radius plus the accuracy or the GPS allowance). */
  canExtend: z.boolean().nullish(), allowedMeters: count.nullish(),
});
export type AttendanceSession = z.infer<typeof attendanceSession>;
/** The QR code of a session: it works `lifetimeSeconds` and is drawn as it is, never parsed. */
export const attendanceCode = z.object({ planId: id, planCode: text, action: z.enum(attendanceActions), code: z.string().min(1).max(400), expiresAt: instant, lifetimeSeconds: count, sessionId: id, sessionExpiresAt: instant });
export type AttendanceCode = z.infer<typeof attendanceCode>;
export const sessionOpened = z.object({ session: attendanceSession, code: attendanceCode });
export const scannedPerson = z.object({ scanAttemptId: id, employeeId: id, code: opt, name: text, at: instant, distanceMeters: count.nullish() });
export const refusedScan = z.object({ scanAttemptId: id, employeeId: id, code: opt, name: text, phoneNumber: opt, at: instant, reasonCode: text, reason: text, distanceMeters: count.nullish() });
export const sessionLive = z.object({ session: attendanceSession, code: attendanceCode.nullish(), scanned: z.array(scannedPerson), refused: z.array(refusedScan) });
export type SessionLive = z.infer<typeof sessionLive>;
export type ScannedPerson = z.infer<typeof scannedPerson>;
export type RefusedScan = z.infer<typeof refusedScan>;
