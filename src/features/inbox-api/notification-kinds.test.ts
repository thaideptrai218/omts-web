import { describe, expect, it } from "vitest";
import { dayKey, dayLabel, groupByDay, relativeTime } from "./notification-kinds";

const now = new Date("2026-11-30T09:00:00+07:00");

describe("days of notifications", () => {
  it("works out the Vietnam day, not the UTC day", () => {
    expect(dayKey("2026-11-29T20:00:00Z")).toBe("2026-11-30");
    expect(dayKey("2026-11-30T16:59:00Z")).toBe("2026-11-30");
  });
  it("labels today, yesterday and older days", () => {
    expect(dayLabel("2026-11-30", now)).toBe("Hôm nay");
    expect(dayLabel("2026-11-29", now)).toBe("Hôm qua");
    expect(dayLabel("2026-10-31", now)).toBe("31/10/2026");
    expect(dayLabel("2026-11-30", new Date("2026-12-01T00:30:00+07:00"))).toBe("Hôm qua");
  });
  it("groups rows by day in the order given", () => {
    const rows = [{ id: 1, createdAt: "2026-11-30T08:00:00+07:00" }, { id: 2, createdAt: "2026-11-30T01:00:00+07:00" }, { id: 3, createdAt: "2026-11-29T23:00:00+07:00" }, { id: 4, createdAt: "2026-11-20T10:00:00+07:00" }];
    expect(groupByDay(rows, now).map((group) => [group.label, group.items.map((row) => row.id)])).toEqual([["Hôm nay", [1, 2]], ["Hôm qua", [3]], ["20/11/2026", [4]]]);
  });
});

describe("relative time", () => {
  it.each([
    ["2026-11-30T08:59:40+07:00", "Vừa xong"], ["2026-11-30T08:55:00+07:00", "5 phút trước"], ["2026-11-30T06:00:00+07:00", "3 giờ trước"],
    ["2026-11-28T09:00:00+07:00", "2 ngày trước"], ["2026-11-10T09:00:00+07:00", "10/11/2026"], ["2026-11-30T09:05:00+07:00", "Vừa xong"],
  ])("shows %s as %s", (value, text) => { expect(relativeTime(value, now)).toBe(text); });
});
