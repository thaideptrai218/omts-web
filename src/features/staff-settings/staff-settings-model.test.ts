import { describe, expect, it } from "vitest";
import {
  addTier, congText, defaultWindow, durationText, exampleText, formatDuration, parseDuration, removeTier, setTierEnd, shiftLength, shiftProblem, shiftRange, shiftsFor, emptyShift, tiersProblem, workedMinutes, zoneText, type Tier,
} from "./staff-settings-model";

/** The table a farm with the old default (3 hours a shift, 15 minutes of tolerance) has after the migration. */
const converted: Tier[] = [
  { fromMinutes: 75, toMinutes: 165, shifts: 0.5 }, { fromMinutes: 165, toMinutes: 255, shifts: 1 }, { fromMinutes: 255, toMinutes: 345, shifts: 1.5 }, { fromMinutes: 345, toMinutes: null, shifts: 2 },
];

describe("hours to công table", () => {
  it("finds the row that holds the minutes: from inclusive, to exclusive, nothing below the first row", () => {
    expect(shiftsFor(converted, 74)).toBe(0);
    expect(shiftsFor(converted, 75)).toBe(0.5);
    expect(shiftsFor(converted, 164)).toBe(0.5);
    expect(shiftsFor(converted, 165)).toBe(1);
    expect(shiftsFor(converted, 1000)).toBe(2);
    expect(shiftsFor(converted, 0)).toBe(0);
  });

  it("works the example of the setup screen: in 05:30, out 11:10 and a 30 minute break is 5 giờ 10 phút and 1,5 công", () => {
    expect(workedMinutes("05:30", "11:10", 30)).toBe(310);
    expect(exampleText(converted, "05:30", "11:10", 30)).toBe("Vào 05:30, ra 11:10, nghỉ 30 phút → làm 5 giờ 10 phút → 1,5 công");
  });

  it("reads an out that is not later than the in as the next day, and never goes below zero", () => {
    expect(workedMinutes("22:00", "06:00", 60)).toBe(420);
    expect(workedMinutes("06:00", "07:00", 90)).toBe(0);
    expect(workedMinutes("", "07:00", 0)).toBe(0);
  });

  it.each([
    [[], "Cần ít nhất một mức quy đổi."],
    [[{ fromMinutes: 0, toMinutes: 60, shifts: 0.5 }], "Mỗi mức"],
    [[{ fromMinutes: 0, toMinutes: 60, shifts: 0.5 }, { fromMinutes: 70, toMinutes: null, shifts: 1 }], "Mỗi mức"],
    [[{ fromMinutes: 0, toMinutes: 60, shifts: 0.5 }, { fromMinutes: 50, toMinutes: null, shifts: 1 }], "Mỗi mức"],
    [[{ fromMinutes: 60, toMinutes: 60, shifts: 0.5 }, { fromMinutes: 60, toMinutes: null, shifts: 1 }], "Mỗi mức"],
    [[{ fromMinutes: 0, toMinutes: 60, shifts: 0.5 }, { fromMinutes: 60, toMinutes: null, shifts: 0.5 }], "Số công"],
    [[{ fromMinutes: 0, toMinutes: 60, shifts: 0.3 }, { fromMinutes: 60, toMinutes: null, shifts: 1 }], "Số công"],
    [[{ fromMinutes: 0, toMinutes: null, shifts: 0 }], "Số công"],
  ] as [Tier[], string][])("refuses a table that is not in order, with gaps, open at the end, in half công and growing (%#)", (tiers, message) => {
    expect(tiersProblem(tiers)).toContain(message);
  });

  it("accepts the converted table and a single open ended row", () => {
    expect(tiersProblem(converted)).toBeUndefined();
    expect(tiersProblem([{ fromMinutes: 0, toMinutes: null, shifts: 1 }])).toBeUndefined();
  });

  it("adds a row after the last one, starting where the open row now ends, and keeps the table valid", () => {
    const more = addTier(converted);

    expect(more).toHaveLength(5);
    expect(more[3]).toEqual({ fromMinutes: 345, toMinutes: 405, shifts: 2 });
    expect(more[4]).toEqual({ fromMinutes: 405, toMinutes: null, shifts: 2.5 });
    expect(tiersProblem(more)).toBeUndefined();
    expect(addTier([])).toEqual([{ fromMinutes: 0, toMinutes: null, shifts: 0.5 }]);
  });

  it("moves the end of a row together with the start of the next so there is no gap", () => {
    const moved = setTierEnd(converted, 0, 180);

    expect(moved[0].toMinutes).toBe(180);
    expect(moved[1].fromMinutes).toBe(180);
    expect(tiersProblem(moved)).toBeUndefined();
  });

  it("takes a row out and lets the one before it carry on, or the next one start where the first did", () => {
    const middle = removeTier(converted, 1);
    expect(middle[0]).toEqual({ fromMinutes: 75, toMinutes: 255, shifts: 0.5 });
    expect(tiersProblem(middle)).toBeUndefined();

    // Without the open ended row, the one before it becomes the open ended one.
    const last = removeTier(converted, 3);
    expect(last[2]).toEqual({ fromMinutes: 255, toMinutes: null, shifts: 1.5 });
    expect(tiersProblem(last)).toBeUndefined();

    const first = removeTier(converted, 0);
    expect(first[0]).toEqual({ fromMinutes: 75, toMinutes: 255, shifts: 1 });
    expect(removeTier([{ fromMinutes: 0, toMinutes: null, shifts: 1 }], 0)).toHaveLength(1);
  });
});

describe("hours typed as h:mm", () => {
  it.each([["5:10", 310], ["1:05", 65], ["12", 720], ["5,5", 330], ["1.25", 75], ["0:30", 30]])("reads %s as %d minutes", (text, minutes) => expect(parseDuration(text)).toBe(minutes));
  it.each(["", "abc", "5:75", "123", "5:"])("does not read %j", (text) => expect(parseDuration(text)).toBeUndefined());
  it("writes minutes back as h:mm and in words", () => {
    expect(formatDuration(310)).toBe("5:10");
    expect(formatDuration(75)).toBe("1:15");
    expect(durationText(310)).toBe("5 giờ 10 phút");
    expect(durationText(360)).toBe("6 giờ");
    expect(durationText(45)).toBe("45 phút");
    expect(congText(1.5)).toBe("1,5 công");
    expect(congText(2)).toBe("2 công");
  });
});

describe("work shifts", () => {
  it("shows the range and marks a shift that ends the next day", () => {
    expect(shiftRange({ start: "06:00:00", end: "12:00:00" })).toBe("06:00 - 12:00");
    expect(shiftRange({ start: "22:00:00", end: "06:00:00" })).toBe("22:00 - 06:00 (hôm sau)");
    expect(shiftLength("22:00", "06:00")).toBe(480);
    expect(shiftLength("06:00", "12:00")).toBe(360);
  });

  it("starts the check-in window an hour before the shift and ends it with the shift", () => {
    expect(defaultWindow("06:00", "12:00")).toEqual({ checkInFrom: "05:00", checkInTo: "12:00" });
    expect(defaultWindow("00:30", "06:00")).toEqual({ checkInFrom: "23:30", checkInTo: "06:00" });
  });

  it("checks the form the way the server does", () => {
    const ok = { ...emptyShift(), name: "Sáng" };
    expect(shiftProblem(ok)).toBeUndefined();
    expect(shiftProblem({ ...ok, name: "  " })).toBe("Nhập tên ca.");
    expect(shiftProblem({ ...ok, end: "06:00" })).toContain("khác giờ bắt đầu");
    expect(shiftProblem({ ...ok, breakMinutes: "360" })).toContain("ngắn hơn");
    expect(shiftProblem({ ...ok, breakMinutes: "500" })).toContain("0 đến 480");
    expect(shiftProblem({ ...ok, breakMinutes: "1.5" })).toContain("0 đến 480");
    expect(shiftProblem({ ...ok, checkInFrom: "" })).toContain("Chọn đủ giờ");
    expect(shiftProblem({ ...ok, start: "22:00", end: "06:00", breakMinutes: "60" })).toBeUndefined();
  });

  it("names the zones of a shift, or all of them", () => {
    expect(zoneText({ zones: [] })).toBe("Tất cả vùng");
    expect(zoneText({ zones: [{ id: "1", code: "KV01", name: "Khu 1" }, { id: "2", code: "", name: "Khu 2" }] })).toBe("KV01, Khu 2");
  });
});
