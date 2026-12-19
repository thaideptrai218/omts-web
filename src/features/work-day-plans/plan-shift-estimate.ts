import type { z } from "zod";
import { attendanceRoundingMinutes, type attendanceSettingsSchema } from "@/features/operations/new-module-contracts";
import { shiftsFor, type SettingsVersion, type Tier } from "@/features/staff-settings/staff-settings-model";

export type AttendanceSettings = z.infer<typeof attendanceSettingsSchema>;
/** The part of one settings version the shifts of a day depend on. */
export type EstimateSettings = Pick<SettingsVersion, "breakStart" | "breakEnd" | "roundingUnit" | "hoursCounted" | "tiers">;
/** The work shift of a plan as the estimate reads it: clock times (HH:mm) and the minutes inside the shift that are not worked. */
export type EstimateShift = { start: string; end: string; breakMinutes: number };

const DAY = 1440;
const HALF = 0.5;
const DEFAULT_SHIFT_MINUTES = 180, DEFAULT_TOLERANCE_MINUTES = 15, CONVERTED_UP_TO_MINUTES = 12 * 60;

/**
 * The rows that count the same as the old "shift length and tolerance" rule up to 12 hours (backend `AttendanceTierRules.Convert`): each half công starts at
 * `ceil(k * shiftMinutes / 2) - tolerance` minutes, the last row is open ended.
 */
export function convertedTiers(shiftMinutes: number, toleranceMinutes: number): Tier[] {
  const starts: { from: number; shifts: number }[] = [];
  for (let k = 1; ; k++) {
    const from = Math.max(0, Math.floor((k * shiftMinutes + 1) / 2) - toleranceMinutes);
    if (k > 1 && from > CONVERTED_UP_TO_MINUTES) break;
    starts.push({ from, shifts: k * HALF });
  }
  return starts.map((row, i) => ({ fromMinutes: row.from, toMinutes: i + 1 < starts.length ? starts[i + 1].from : null, shifts: row.shifts }));
}

/** What a day before the first saved version (or a version without rows) counts. */
export const defaultTiers: readonly Tier[] = convertedTiers(DEFAULT_SHIFT_MINUTES, DEFAULT_TOLERANCE_MINUTES);

/** The settings in force on a day: the latest version from that day or before; none means no break, no rounding, actual hours and the default table. */
export function settingsOn(overview: AttendanceSettings, day: string): EstimateSettings {
  const version = overview.versions.filter((item) => item.effectiveFrom !== null && item.effectiveFrom <= day).sort((a, b) => b.effectiveFrom!.localeCompare(a.effectiveFrom!))[0];
  return version ?? { breakStart: null, breakEnd: null, roundingUnit: "None", hoursCounted: "Actual", tiers: [] };
}

/** The công of worked minutes under the settings (the default table when the version has no rows). Same rule as the backend `AttendanceSettingsVersion.ShiftsOf`. */
export const shiftsOfMinutes = (settings: Pick<EstimateSettings, "tiers">, minutes: number) => shiftsFor(settings.tiers.length ? settings.tiers : defaultTiers, minutes);

const clockMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** A local "yyyy-MM-ddTHH:mm" as minutes on a continuous scale (the business time zone has no daylight saving); undefined when it is not one. */
function localMinutes(value: string): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])) / 60_000 : undefined;
}
const dayMinutes = (day: string) => localMinutes(`${day}T00:00`);

/**
 * The paid minutes a plan gives one person when they work exactly its planned hours: the same steps as the backend `WorkHoursCalculator` for one job period (only the
 * hours inside the shift when the settings say so, less the break of the shift or, without a shift, the part of the settings' break that falls inside), rounded down
 * to the settings' unit. Undefined while the start or the end is missing or the end is not after the start.
 */
export function plannedMinutes(plan: { workDate: string; startsAt: string; expectedEndAt: string; shift?: EstimateShift }, settings: EstimateSettings): number | undefined {
  const start = localMinutes(plan.startsAt), end = localMinutes(plan.expectedEndAt), day = dayMinutes(plan.workDate);
  if (start === undefined || end === undefined || day === undefined || end <= start) return undefined;
  let from = start, to = end, taken: number;
  const { shift } = plan;
  if (shift) {
    if (settings.hoursCounted === "InsideShift") {
      const windowStart = day + clockMinutes(shift.start), length = (clockMinutes(shift.end) - clockMinutes(shift.start) + DAY) % DAY || DAY;
      from = Math.max(from, windowStart); to = Math.min(to, windowStart + length);
    }
    taken = Math.min(shift.breakMinutes, Math.max(0, Math.floor(to - from)));
  } else if (settings.breakStart && settings.breakEnd) {
    const startDay = Math.floor(start / DAY) * DAY;
    taken = Math.max(0, Math.min(to, startDay + clockMinutes(settings.breakEnd)) - Math.max(from, startDay + clockMinutes(settings.breakStart)));
  } else taken = 0;
  if (to <= from) return 0;
  const net = Math.floor(to - from - taken), unit = attendanceRoundingMinutes[settings.roundingUnit];
  return unit ? Math.floor(net / unit) * unit : net;
}

const pad = (value: number) => String(value).padStart(2, "0");
/** Minutes of the continuous scale of `localMinutes` back to a local "yyyy-MM-ddTHH:mm". */
function localValue(minutes: number) {
  const date = new Date(minutes * 60_000);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

const STEP = 5, LONGEST = 18 * 60;
/**
 * The earliest end (on a 5-minute step) at which one person working from the planned start earns `shifts` công, by the same rules as `plannedMinutes` (break, shift, rounding, table).
 * Undefined without a start or when no end within 18 hours reaches it.
 */
export function endForShifts(plan: { workDate: string; startsAt: string; shift?: EstimateShift }, settings: EstimateSettings, shifts: number): string | undefined {
  const start = localMinutes(plan.startsAt);
  if (start === undefined) return undefined;
  for (let end = start + STEP; end <= start + LONGEST; end += STEP) {
    const minutes = plannedMinutes({ ...plan, expectedEndAt: localValue(end) }, settings);
    if (minutes !== undefined && shiftsOfMinutes(settings, minutes) >= shifts) return localValue(end);
  }
  return undefined;
}

/** The start moved by `delta` minutes, kept within its day. */
export function shiftStart(startsAt: string, delta: number) {
  const start = localMinutes(startsAt);
  if (start === undefined) return startsAt;
  const moved = localValue(start + delta);
  return moved.slice(0, 10) === startsAt.slice(0, 10) ? moved : startsAt;
}

/** The settings used when the real ones cannot be read: no break, no rounding, the default table. */
export const fallbackSettings: EstimateSettings = { breakStart: null, breakEnd: null, roundingUnit: "None", hoursCounted: "Actual", tiers: [] };

export type ShiftEstimate = { minutes: number; perPerson: number; people?: number; total?: number };

/** The estimate of a plan form: công per person for the planned hours, and for the whole crew when the number of people is a whole number from 1. */
export function estimateShifts(plan: Parameters<typeof plannedMinutes>[0] & { requiredPeople: string }, settings: EstimateSettings): ShiftEstimate | undefined {
  const minutes = plannedMinutes(plan, settings);
  if (minutes === undefined) return undefined;
  const perPerson = shiftsOfMinutes(settings, minutes), count = /^\d{1,3}$/.test(plan.requiredPeople.trim()) ? Number(plan.requiredPeople) : 0;
  return count >= 1 ? { minutes, perPerson, people: count, total: perPerson * count } : { minutes, perPerson };
}
