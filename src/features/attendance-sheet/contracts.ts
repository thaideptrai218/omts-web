import { z } from "zod";

/**
 * Shapes of the attendance sheet of the backend (api/attendance), as the BFF at /api/attendance-sheet hands them over. Dates are "yyyy-MM-dd", times ISO-8601 with offset.
 * `cong` and `minutes` are worked out by the backend as payroll works them out; the web only adds them up for display and never applies the hours to công table.
 */
const id = z.guid(), text = z.string(), opt = text.nullish();

export const sheetStatuses = ["Complete", "Missing", "NotChecked", "ExcusedLeave", "UnexcusedLeave", "Upcoming"] as const;
export type SheetStatus = (typeof sheetStatuses)[number];
export const planKinds = ["Harvest", "Nursery", "Seeding", "Other"] as const;

/** The scan behind a recorded time (`accepted`) or the refused scan an approved request answers; `locationSource` is Zalo or Browser (the browser one is less reliable), `deviceLabel` names the hashed phone. */
export const scanEvidence = z.object({
  scanAttemptId: id, accepted: z.boolean(), at: text, distanceMeters: z.number().int().nullish(), locationSource: opt, deviceLabel: opt, sessionOpenedBy: opt, sessionId: id.nullish(), reasonCode: opt,
});
export type ScanEvidence = z.infer<typeof scanEvidence>;
/** A scan of the person for the plan that was refused for a reason that points at the scan (not "not on the plan"). */
export const refusedScan = z.object({ id, at: text, action: text, reasonCode: text, reason: text, distanceMeters: z.number().int().nullish(), deviceLabel: opt });
export type RefusedScan = z.infer<typeof refusedScan>;

export const sheetCard = z.object({
  key: text, employeeId: id, date: text, planId: id.nullish(), planCode: opt, planKind: z.enum(planKinds).nullish(), job: text, raftCode: opt, zoneId: id.nullish(), shiftName: opt, planNote: opt,
  plannedStart: opt, plannedEnd: opt, checkInAt: opt, checkOutAt: opt, status: z.enum(sheetStatuses), cong: z.number(), minutes: z.number(),
  absenceReason: opt, substituteEmployeeId: id.nullish(), substituteName: opt, fromRequest: z.boolean().optional(),
  /** How a time was recorded: QR, Manual, Request, Correction or CrewStart; null while the time is missing. */
  checkInMethod: opt, checkOutMethod: opt, checkInEvidence: scanEvidence.nullish(), checkOutEvidence: scanEvidence.nullish(), suspicious: z.boolean().nullish(), refusedScans: z.array(refusedScan).nullish(),
});
export type SheetCard = z.infer<typeof sheetCard>;

export const sheetDay = z.object({ date: text, cards: z.array(sheetCard), cong: z.number(), minutes: z.number(), status: z.enum(sheetStatuses).nullish() });
export type SheetDay = z.infer<typeof sheetDay>;

export const sheetEmployee = z.object({
  id, code: opt, name: text, type: z.enum(["SeasonalWorker", "Staff"]), phoneNumber: opt, photoUrl: opt, days: z.array(sheetDay), cong: z.number(), minutes: z.number(), hours: z.number(),
});
export type SheetEmployee = z.infer<typeof sheetEmployee>;

export const attendanceSheet = z.object({ from: text, to: text, employees: z.array(sheetEmployee), awaitingRequests: z.number().int() });
export type AttendanceSheet = z.infer<typeof attendanceSheet>;

export const sheetPerson = z.object({ employeeId: id, code: opt, name: text, state: text });
export const sheetPeople = z.array(sheetPerson);
export type SheetPerson = z.infer<typeof sheetPerson>;

export const historyEntry = z.object({ id, at: text, action: text, actionLabel: text, method: opt, methodLabel: opt, by: opt, role: opt, content: text });
export const historyList = z.array(historyEntry);
export type HistoryEntry = z.infer<typeof historyEntry>;

export const requestTypes = ["Leave", "MissedCheckIn", "MissedCheckOut"] as const;
export type RequestType = (typeof requestTypes)[number];
export const requestRow = z.object({
  id, employeeId: id, employeeCode: opt, employeeName: text, phoneNumber: opt, type: z.enum(requestTypes), from: text, to: text, requestedTime: opt, reason: text, statusId: z.number().int(), status: text,
  sentAt: text, reviewedAt: opt, reviewNote: opt, rowVersion: text, plans: z.array(z.object({ planId: id, code: text, job: text, raftCode: opt })),
  /** The refused scan a request was sent from (distance, why it was refused): the evidence to read before approving. */
  scan: z.object({ scanAttemptId: id, planId: id.nullish(), planCode: opt, at: text, distanceMeters: z.number().int().nullish(), reasonCode: opt, reason: opt, locationSource: opt, deviceLabel: opt }).nullish(),
});
export type RequestRow = z.infer<typeof requestRow>;
export const requestList = z.array(requestRow);

export const saved = z.object({ message: text, messageCode: opt });
export const reviewOutcomes = z.array(z.object({ id, ok: z.boolean(), message: text, messageCode: opt }));
export type ReviewOutcome = z.infer<typeof reviewOutcomes>[number];

export const requestStatusIds = { awaiting: 3801, approved: 3802, rejected: 3803 } as const;

/** Settings of the attendance by position (Owner): the radius, how long a session lasts and whether a position is required. */
export const locationSettings = z.object({ radiusMeters: z.number().int(), gpsAllowanceMeters: z.number().int(), sessionMinutes: z.number().int(), requireLocation: z.boolean(), rowVersion: text });
export type LocationSettings = z.infer<typeof locationSettings>;
export const locationSettingsSaved = z.object({ settings: locationSettings, message: text, messageCode: opt });
export const radiusLimits = { min: 10, max: 5000 } as const;
export const gpsAllowanceLimits = { min: 0, max: 100 } as const;
/** A session never runs past 4 hours from its opening, so one session lasts at most 239 minutes. */
export const sessionMinuteLimits = { min: 1, max: 239 } as const;
