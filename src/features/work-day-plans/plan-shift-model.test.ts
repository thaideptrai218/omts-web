import { describe, expect, it } from "vitest";
import { initialValues, jobProblem, shiftFits, toBody } from "./plan-form-model";
import { moveToDay, nextDay, shiftTimes } from "./plan-model";
import { fieldJobText } from "./plan-create-stepper";

const night = { start: "22:00:00", end: "06:00:00", endsNextDay: true };

describe("work shift of a plan", () => {
  it("gives the start and the end of the shift on the plan day, the end on the next day when it runs overnight", () => {
    expect(shiftTimes({ start: "06:00:00", end: "12:00:00", endsNextDay: false }, "2026-11-30")).toEqual({ startsAt: "2026-11-30T06:00", expectedEndAt: "2026-11-30T12:00" });
    expect(shiftTimes(night, "2026-11-30")).toEqual({ startsAt: "2026-11-30T22:00", expectedEndAt: "2026-12-01T06:00" });
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
  });

  it("keeps the hours and the distance in days when the plan moves to another day", () => {
    expect(moveToDay({ startsAt: "2026-11-30T22:00", expectedEndAt: "2026-12-01T06:00" }, "2026-12-05")).toEqual({ startsAt: "2026-12-05T22:00", expectedEndAt: "2026-12-06T06:00" });
    expect(moveToDay({ startsAt: "2026-11-30T07:00", expectedEndAt: "2026-11-30T11:00" }, "2026-12-05")).toEqual({ startsAt: "2026-12-05T07:00", expectedEndAt: "2026-12-05T11:00" });
    expect(moveToDay({ startsAt: "2026-11-30T07:00", expectedEndAt: "" }, "2026-12-05")).toEqual({ startsAt: "2026-12-05T07:00", expectedEndAt: "" });
  });

  it("lets an end on the next day pass only with a shift", () => {
    const values = { ...initialValues(undefined, { date: "2099-01-01" }, ""), startsAt: "2099-01-01T22:00", expectedEndAt: "2099-01-02T06:00" };

    expect(jobProblem(values, true)).toBe("Giờ kết thúc dự kiến phải nằm trong ngày làm.");
    expect(jobProblem({ ...values, workShiftId: "s" }, true)).toBeUndefined();
    expect(jobProblem({ ...values, workShiftId: "s", expectedEndAt: "2099-01-03T06:00" }, true)).toBe("Giờ kết thúc dự kiến phải nằm trong ngày làm.");
  });

  it("offers an active shift that names no zone or the zone of the plan, and keeps the shift the plan already has", () => {
    const shift = (isActive: boolean, zones: string[]) => ({ id: "s", isActive, zones: zones.map((id) => ({ id })) });

    expect(shiftFits(shift(true, []), "z1")).toBe(true);
    expect(shiftFits(shift(true, ["z1"]), "z1")).toBe(true);
    expect(shiftFits(shift(true, ["z2"]), "z1")).toBe(false);
    expect(shiftFits(shift(true, ["z2"]), "")).toBe(true);
    expect(shiftFits(shift(false, []), "z1")).toBe(false);
    expect(shiftFits(shift(false, ["z2"]), "z1", "s")).toBe(true);
  });

  it("sends the chosen shift, or null", () => {
    const values = initialValues(undefined, { date: "2099-01-01", zoneId: "z" }, "");

    expect(toBody(values).workShiftId).toBeNull();
    expect(toBody({ ...values, workShiftId: "s" }).workShiftId).toBe("s");
  });
});

describe("the job type shown on the review step", () => {
  it("names the job type with its pay of one công, or only the name when the rate is not readable", () => {
    expect(fieldJobText({ name: "Thu hoạch", shiftRate: 150000 })).toBe("Thu hoạch · 150.000 đ/công");
    expect(fieldJobText({ name: "Thu hoạch" })).toBe("Thu hoạch");
    expect(fieldJobText({ name: "Thu hoạch", shiftRate: null })).toBe("Thu hoạch");
    expect(fieldJobText(undefined)).toContain("Chưa có loại công việc đang dùng");
  });
});
