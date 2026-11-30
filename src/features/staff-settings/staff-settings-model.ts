import type { z } from "zod";
import { SHIFT_BREAK_MAX, type attendanceSettingsVersionSchema, type workShiftSchema } from "@/features/operations/new-module-contracts";

export type Tier = { fromMinutes: number; toMinutes: number | null; shifts: number };
export type SettingsVersion = z.infer<typeof attendanceSettingsVersionSchema>;
export type WorkShift = z.infer<typeof workShiftSchema>;
export type HoursCounted = SettingsVersion["hoursCounted"];

const DAY = 1440;
/** The unit of the pay: one "công". The table counts it in halves. */
export const STEP = 0.5;
export const MAX_TIERS = 60;

/** "06:00:00" -> "06:00". */
export const clock = (value: string) => value.slice(0, 5);
export const minutesOf = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
const pad = (value: number) => String(value).padStart(2, "0");
export const clockOf = (minutes: number) => `${pad(Math.floor(((minutes % DAY) + DAY) % DAY / 60))}:${pad(((minutes % 60) + 60) % 60)}`;

/** "5 giờ 10 phút", "6 giờ", "45 phút". */
export const durationText = (minutes: number) => minutes % 60 === 0 ? `${minutes / 60} giờ` : minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút`;
/** "1,5 công". */
export const congText = (value: number) => `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} công`;

/** The minutes a person typed as "h:mm" ("5:10"), whole hours ("5") or decimal hours ("5,5"); undefined when it is none of them. */
export function parseDuration(text: string): number | undefined {
  const value = text.trim();
  const clockForm = /^(\d{1,2}):([0-5]?\d)$/.exec(value);
  if (clockForm) return Number(clockForm[1]) * 60 + Number(clockForm[2]);
  if (/^\d{1,2}([.,]\d{1,2})?$/.test(value)) return Math.round(Number(value.replace(",", ".")) * 60);
  return undefined;
}
/** "5:10". */
export const formatDuration = (minutes: number) => `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`;

/** The công of the worked minutes: the row that holds them (from inclusive, to exclusive), 0 below the first row. The server counts it the same way. */
export function shiftsFor(tiers: readonly Tier[], minutes: number): number {
  if (minutes <= 0) return 0;
  const tier = tiers.filter((row) => row.fromMinutes <= minutes).sort((a, b) => b.fromMinutes - a.fromMinutes)[0];
  return tier && (tier.toMinutes === null || minutes < tier.toMinutes) ? tier.shifts : 0;
}

/** The first problem of the table in the user's words, or undefined: in order without gaps, the last open ended, công in steps of 0,5 and growing. Same rules as the server. */
export function tiersProblem(tiers: readonly Tier[]): string | undefined {
  if (!tiers.length) return "Cần ít nhất một mức quy đổi.";
  if (tiers.length > MAX_TIERS) return `Tối đa ${MAX_TIERS} mức quy đổi.`;
  for (const [index, row] of tiers.entries()) {
    const last = index === tiers.length - 1;
    if (row.fromMinutes < 0 || row.fromMinutes > DAY || row.toMinutes !== null && (row.toMinutes <= row.fromMinutes || row.toMinutes > DAY) || (row.toMinutes === null) !== last || index > 0 && row.fromMinutes !== tiers[index - 1].toMinutes) {
      return "Mỗi mức phải bắt đầu đúng chỗ mức trước kết thúc, và \"đến dưới\" phải lớn hơn \"từ\" (tối đa 24 giờ).";
    }
    const halves = row.shifts / STEP;
    if (!(row.shifts > 0) || row.shifts > 24 || halves !== Math.trunc(halves) || index > 0 && row.shifts <= tiers[index - 1].shifts) return "Số công phải là bội của 0,5, lớn hơn 0 và tăng dần theo từng mức.";
  }
  return undefined;
}

/** A new last row after the table: it starts where the open ended row now stops, an hour on, one half công more. */
export function addTier(tiers: readonly Tier[]): Tier[] {
  const last = tiers[tiers.length - 1];
  if (!last) return [{ fromMinutes: 0, toMinutes: null, shifts: STEP }];
  const from = last.fromMinutes + 60;
  return [...tiers.slice(0, -1), { ...last, toMinutes: from }, { fromMinutes: from, toMinutes: null, shifts: last.shifts + STEP }];
}

/** Moves the end of a row; the next row starts there, so the rows stay in a line. */
export function setTierEnd(tiers: readonly Tier[], index: number, minutes: number): Tier[] {
  return tiers.map((row, i) => i === index ? { ...row, toMinutes: minutes } : i === index + 1 ? { ...row, fromMinutes: minutes } : row);
}

/** Takes a row out: the one before it carries on to where the removed row ended. The only row cannot go. */
export function removeTier(tiers: readonly Tier[], index: number): Tier[] {
  if (tiers.length < 2) return [...tiers];
  const gone = tiers[index];
  const rest = tiers.filter((_, i) => i !== index);
  if (index === 0) return rest.map((row, i) => i === 0 ? { ...row, fromMinutes: gone.fromMinutes } : row);
  return rest.map((row, i) => i === index - 1 ? { ...row, toMinutes: gone.toMinutes } : row);
}

/** The time between the check-in and the check-out (the next day when the out is not later), less the break; 0 when nothing is left. */
export function workedMinutes(checkIn: string, checkOut: string, breakMinutes: number) {
  if (!/^\d\d:\d\d$/.test(checkIn) || !/^\d\d:\d\d$/.test(checkOut)) return 0;
  const gross = (minutesOf(checkOut) - minutesOf(checkIn) + DAY) % DAY || DAY;
  return Math.max(0, gross - Math.max(0, breakMinutes));
}

/** "Vào 05:30, ra 11:10, nghỉ 30 phút → làm 5 giờ 10 phút → 1,5 công". */
export function exampleText(tiers: readonly Tier[], checkIn: string, checkOut: string, breakMinutes: number) {
  const worked = workedMinutes(checkIn, checkOut, breakMinutes);
  return `Vào ${checkIn}, ra ${checkOut}, nghỉ ${breakMinutes} phút → làm ${worked ? durationText(worked) : "0 phút"} → ${congText(shiftsFor(tiers, worked))}`;
}

export const hoursCountedLabel: Record<HoursCounted, string> = { Actual: "Giờ làm thực tế", InsideShift: "Giờ trong ca" };

/** One line for the history: from when, how the hours count, and the table. */
export const versionSummary = (version: SettingsVersion) =>
  `${hoursCountedLabel[version.hoursCounted]}; ${version.tiers.map((row) => `${durationText(row.fromMinutes)}${row.toMinutes === null ? " trở lên" : ` đến dưới ${durationText(row.toMinutes)}`} = ${congText(row.shifts)}`).join("; ")}`;

// ---- Work shifts ----

export const shiftLength = (start: string, end: string) => ((minutesOf(end) - minutesOf(start) + DAY) % DAY) || DAY;
export const endsNextDay = (start: string, end: string) => minutesOf(end) <= minutesOf(start);
/** "06:00 - 12:00", "22:00 - 06:00 (hôm sau)". */
export const shiftRange = (shift: Pick<WorkShift, "start" | "end">) => `${clock(shift.start)} - ${clock(shift.end)}${endsNextDay(shift.start, shift.end) ? " (hôm sau)" : ""}`;

export type ShiftDraft = { name: string; start: string; end: string; breakMinutes: string; checkInFrom: string; checkInTo: string; zoneIds: string[]; isActive: boolean };

/** The check-in window a new shift starts with: from an hour before it begins until it ends. */
export const defaultWindow = (start: string, end: string) => ({ checkInFrom: clockOf(minutesOf(start) - 60), checkInTo: end });

export const emptyShift = (): ShiftDraft => ({ name: "", start: "06:00", end: "12:00", breakMinutes: "0", checkInFrom: "05:00", checkInTo: "12:00", zoneIds: [], isActive: true });
export const draftOfShift = (shift: WorkShift): ShiftDraft => ({
  name: shift.name, start: clock(shift.start), end: clock(shift.end), breakMinutes: String(shift.breakMinutes), checkInFrom: clock(shift.checkInFrom), checkInTo: clock(shift.checkInTo), zoneIds: shift.zones.map((zone) => zone.id), isActive: shift.isActive,
});

/** The first problem of a shift form in the user's words, or undefined. */
export function shiftProblem(draft: ShiftDraft): string | undefined {
  const times = [draft.start, draft.end, draft.checkInFrom, draft.checkInTo];
  if (!draft.name.trim()) return "Nhập tên ca.";
  if (draft.name.trim().length > 100) return "Tên ca tối đa 100 ký tự.";
  if (times.some((time) => !/^\d\d:\d\d$/.test(time))) return "Chọn đủ giờ làm việc và giờ cho phép chấm công.";
  if (draft.start === draft.end) return "Giờ kết thúc phải khác giờ bắt đầu.";
  const breakMinutes = Number(draft.breakMinutes);
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > SHIFT_BREAK_MAX) return `Nghỉ giữa ca là số phút từ 0 đến ${SHIFT_BREAK_MAX}.`;
  if (breakMinutes >= shiftLength(draft.start, draft.end)) return "Nghỉ giữa ca phải ngắn hơn thời gian làm của ca.";
  return undefined;
}

export const zoneText = (shift: Pick<WorkShift, "zones">) => shift.zones.length ? shift.zones.map((zone) => zone.code || zone.name).join(", ") : "Tất cả vùng";
