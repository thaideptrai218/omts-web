import { z } from "zod";

/**
 * Shapes of the attendance sheet of the backend (api/attendance), as the BFF at /api/attendance-sheet hands them over. Dates are "yyyy-MM-dd", times ISO-8601 with offset.
 * `cong` and `minutes` are worked out by the backend as payroll works them out; the web only adds them up for display and never applies the hours to công table.
 */
const id = z.guid(), text = z.string(), opt = text.nullish();

export const sheetStatuses = ["Complete", "Missing", "NotChecked", "ExcusedLeave", "UnexcusedLeave", "Upcoming"] as const;
export type SheetStatus = (typeof sheetStatuses)[number];
export const planKinds = ["Harvest", "Nursery", "Seeding", "Other"] as const;

export const sheetCard = z.object({
  key: text, employeeId: id, date: text, planId: id.nullish(), planCode: opt, planKind: z.enum(planKinds).nullish(), job: text, raftCode: opt, zoneId: id.nullish(), shiftName: opt, planNote: opt,
  plannedStart: opt, plannedEnd: opt, checkInAt: opt, checkOutAt: opt, status: z.enum(sheetStatuses), cong: z.number(), minutes: z.number(),
  absenceReason: opt, substituteEmployeeId: id.nullish(), substituteName: opt, fromRequest: z.boolean().optional(),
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
});
export type RequestRow = z.infer<typeof requestRow>;
export const requestList = z.array(requestRow);

export const saved = z.object({ message: text, messageCode: opt });
export const reviewOutcomes = z.array(z.object({ id, ok: z.boolean(), message: text, messageCode: opt }));
export type ReviewOutcome = z.infer<typeof reviewOutcomes>[number];

export const requestStatusIds = { awaiting: 3801, approved: 3802, rejected: 3803 } as const;
