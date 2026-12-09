import { describe, expect, it } from "vitest";
import { convertedTiers, defaultTiers, estimateShifts, plannedMinutes, settingsOn, shiftsOfMinutes, type AttendanceSettings, type EstimateSettings } from "./plan-shift-estimate";

const none: EstimateSettings = { breakStart: null, breakEnd: null, roundingUnit: "None", hoursCounted: "Actual", tiers: [] };
const day = "2026-12-10";
const at = (time: string, date = day) => `${date}T${time}`;
const plan = (from: string, to: string, extra: object = {}) => ({ workDate: day, startsAt: at(from), expectedEndAt: at(to), requiredPeople: "", ...extra });
const table = { ...none, tiers: [{ fromMinutes: 0, toMinutes: 120, shifts: 0.5 }, { fromMinutes: 120, toMinutes: 360, shifts: 1 }, { fromMinutes: 360, toMinutes: null, shifts: 1.5 }] };

describe("the default hours to công table", () => {
  it("is the converted 180 minute shift with 15 minutes of tolerance, as the backend builds it", () => {
    expect(defaultTiers.slice(0, 4)).toEqual([
      { fromMinutes: 75, toMinutes: 165, shifts: 0.5 }, { fromMinutes: 165, toMinutes: 255, shifts: 1 }, { fromMinutes: 255, toMinutes: 345, shifts: 1.5 }, { fromMinutes: 345, toMinutes: 435, shifts: 2 },
    ]);
    expect(defaultTiers[defaultTiers.length - 1].toMinutes).toBeNull();
    expect(defaultTiers[defaultTiers.length - 1].fromMinutes).toBe(705);
  });
  it("starts at 0 when the tolerance is longer than the first half shift", () => expect(convertedTiers(60, 45)[0]).toMatchObject({ fromMinutes: 0, shifts: 0.5 }));
  it("counts the boundaries: 0 below the first row, the row from its start minute (inclusive) to below its end", () => {
    expect([0, 74, 75, 164, 165, 254, 255].map((minutes) => shiftsOfMinutes(none, minutes))).toEqual([0, 0, 0.5, 0.5, 1, 1, 1.5]);
  });
});

describe("shiftsOfMinutes with a saved table", () => {
  it("takes the row that holds the minutes and stays at the open ended row", () => {
    expect([0, 1, 119, 120, 359, 360, 1000].map((minutes) => shiftsOfMinutes(table, minutes))).toEqual([0, 0.5, 0.5, 1, 1, 1.5, 1.5]);
  });
  it("is 0 below the first row of a table that does not start at 0", () => expect(shiftsOfMinutes({ tiers: [{ fromMinutes: 30, toMinutes: null, shifts: 0.5 }] }, 29)).toBe(0));
});

describe("settingsOn", () => {
  const version = (effectiveFrom: string | null, shifts: number) => ({ effectiveFrom, breakStart: null, breakEnd: null, roundingUnit: "None" as const, hoursCounted: "Actual" as const, tiers: [{ fromMinutes: 0, toMinutes: null, shifts }] });
  const overview = (versions: ReturnType<typeof version>[]) => ({ current: versions[0] ?? version(null, 1), versions, rowVersion: "v" }) as AttendanceSettings;
  it("takes the latest version from the day or before, the default when there is none yet", () => {
    const settings = overview([version("2026-12-10", 2), version("2026-01-01", 1), version("2026-12-20", 3)]);
    expect(settingsOn(settings, "2026-12-10").tiers[0].shifts).toBe(2);
    expect(settingsOn(settings, "2026-12-09").tiers[0].shifts).toBe(1);
    expect(settingsOn(settings, "2025-12-31")).toEqual(none);
    expect(settingsOn(overview([version(null, 9)]), "2026-12-10")).toEqual(none);
  });
});

describe("plannedMinutes", () => {
  it("is the time from the start to the end, nothing while either is missing or the end is not after the start", () => {
    expect(plannedMinutes(plan("07:00", "11:30"), none)).toBe(270);
    expect(plannedMinutes({ ...plan("07:00", "11:30"), expectedEndAt: "" }, none)).toBeUndefined();
    expect(plannedMinutes({ ...plan("07:00", "11:30"), startsAt: "" }, none)).toBeUndefined();
    expect(plannedMinutes(plan("07:00", "07:00"), none)).toBeUndefined();
    expect(plannedMinutes(plan("08:00", "07:00"), none)).toBeUndefined();
  });
  it("runs past midnight into the next day", () => expect(plannedMinutes({ ...plan("22:00", "06:00"), expectedEndAt: at("06:00", "2026-12-11") }, none)).toBe(480));
  it("takes the part of the settings' break inside the hours when the plan has no shift", () => {
    const withBreak = { ...none, breakStart: "11:00:00", breakEnd: "12:00:00" };
    expect(plannedMinutes(plan("07:00", "17:00"), withBreak)).toBe(540);
    expect(plannedMinutes(plan("07:00", "11:30"), withBreak)).toBe(240);
    expect(plannedMinutes(plan("07:00", "10:00"), withBreak)).toBe(180);
    expect(plannedMinutes(plan("12:00", "15:00"), withBreak)).toBe(180);
  });
  it("takes the break of the shift, not the settings' break, when the plan has a shift", () => {
    const shift = { start: "06:00", end: "12:00", breakMinutes: 30 };
    expect(plannedMinutes(plan("06:00", "12:00", { shift }), { ...none, breakStart: "08:00:00", breakEnd: "09:00:00" })).toBe(330);
    expect(plannedMinutes(plan("06:00", "06:20", { shift }), none)).toBe(0);
  });
  it("counts only the hours inside the shift when the settings say so", () => {
    const shift = { start: "06:00", end: "12:00", breakMinutes: 0 };
    const inside = { ...none, hoursCounted: "InsideShift" as const };
    expect(plannedMinutes(plan("05:00", "13:00", { shift }), inside)).toBe(360);
    expect(plannedMinutes(plan("05:00", "13:00", { shift }), none)).toBe(480);
    expect(plannedMinutes(plan("13:00", "15:00", { shift }), inside)).toBe(0);
    expect(plannedMinutes(plan("13:00", "15:00"), inside)).toBe(120);
  });
  it("rounds the minutes down to the unit of the settings", () => {
    expect(plannedMinutes(plan("07:00", "08:50"), { ...none, roundingUnit: "Minutes30" })).toBe(90);
    expect(plannedMinutes(plan("07:00", "08:50"), { ...none, roundingUnit: "Minutes15" })).toBe(105);
    expect(plannedMinutes(plan("07:00", "08:50"), { ...none, roundingUnit: "Hour1" })).toBe(60);
  });
});

describe("estimateShifts", () => {
  it("gives the công of one person and of the crew", () => {
    expect(estimateShifts({ ...plan("07:00", "11:00"), requiredPeople: "5" }, table)).toEqual({ minutes: 240, perPerson: 1, people: 5, total: 5 });
    expect(estimateShifts({ ...plan("07:00", "14:00"), requiredPeople: "4" }, table)).toMatchObject({ perPerson: 1.5, total: 6 });
  });
  it("gives only the per person figure while the people needed is empty or not a number", () => {
    for (const requiredPeople of ["", "0", "abc", "-2"]) expect(estimateShifts({ ...plan("07:00", "11:00"), requiredPeople }, table)).toEqual({ minutes: 240, perPerson: 1 });
  });
  it("is undefined without a time range", () => expect(estimateShifts({ ...plan("07:00", "11:00"), expectedEndAt: "", requiredPeople: "3" }, table)).toBeUndefined());
});
