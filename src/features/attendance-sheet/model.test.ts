import { describe, expect, it } from "vitest";
import type { SheetCard, SheetEmployee } from "./contracts";
import { applySheetFilter, cardMethods, daysOf, distanceText, filterCount, hasEvidence, locationSourceText, methodLabel, movableTo, needsReason, needsRefusalReason, rangeLabel, rangeOf, scanReasonLabel, stepAnchor, timeOf, weekdayOf } from "./model";

const card = (patch: Partial<SheetCard> = {}): SheetCard => ({
  key: "k", employeeId: "e", date: "2026-11-20", planId: "p1", planCode: "KNL000001", planKind: "Harvest", job: "Thu hoạch", raftCode: "B01", zoneId: "z", shiftName: null, planNote: null,
  plannedStart: "2026-11-20T07:00:00+07:00", plannedEnd: "2026-11-20T11:00:00+07:00", checkInAt: null, checkOutAt: null, status: "Upcoming", cong: 0, minutes: 0, ...patch,
});
const person = (cards: SheetCard[]): SheetEmployee => ({ id: "e", code: "NV1", name: "An", type: "Staff", days: [{ date: "2026-11-20", cards, cong: 0, minutes: 0, status: null }], cong: 0, minutes: 0, hours: 0 });

describe("periods of the attendance sheet", () => {
  it("shows one day, the week from Monday, or the whole month", () => {
    expect(daysOf("day", "2026-11-20")).toEqual(["2026-11-20"]);
    expect(rangeOf("week", "2026-11-20")).toMatchObject({ from: "2026-11-16", to: "2026-11-22" });
    const month = rangeOf("month", "2026-02-10");
    expect(month).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(month.days).toHaveLength(28);
  });

  it("steps by a day, seven days or a month", () => {
    expect(stepAnchor("day", "2026-11-30", 1)).toBe("2026-12-01");
    expect(stepAnchor("week", "2026-11-20", -1)).toBe("2026-11-13");
    expect(stepAnchor("month", "2026-01-31", 1)).toBe("2026-02-01");
    expect(stepAnchor("month", "2026-01-15", -1)).toBe("2025-12-01");
  });

  it("labels the range and the weekday in Vietnamese", () => {
    expect(rangeLabel("month", "2026-11-20")).toBe("Tháng 11/2026");
    expect(rangeLabel("week", "2026-11-20")).toBe("16/11/2026 – 22/11/2026");
    expect(weekdayOf("2026-11-22")).toBe("Chủ nhật");
  });

  it("reads the time of day in Vietnam from an instant", () => {
    expect(timeOf("2026-11-20T00:15:00Z")).toBe("07:15");
    expect(timeOf(null)).toBe("");
  });
});

describe("what a card asks of the user", () => {
  it("needs a reason only for a time that is neither the plan's nor the recorded one", () => {
    const fresh = card();
    expect(needsReason(fresh, "07:00", "11:00")).toBe(false);
    expect(needsReason(fresh, "07:30", "11:00")).toBe(true);
    const recorded = card({ checkInAt: "2026-11-20T00:20:00Z" });
    expect(needsReason(recorded, "07:20", "11:00")).toBe(false);
    expect(needsReason(card({ planId: null, plannedStart: null, plannedEnd: null }), "07:00", "")).toBe(true);
  });

  it("offers the other plans of the day the person is on, not leave", () => {
    const here = card();
    const other = card({ key: "k2", planId: "p2", planCode: "KNL000002" });
    const away = card({ key: "k3", planId: "p3", status: "ExcusedLeave" });
    expect(movableTo(person([here, other, away]), here).map((item) => item.planId)).toEqual(["p2"]);
  });
});

describe("filter of the attendance sheet", () => {
  const who = (id: string, type: SheetEmployee["type"], statuses: SheetCard["status"][]): SheetEmployee => ({ ...person(statuses.map((status, index) => card({ key: `${id}${index}`, status }))), id, type });
  const people = [who("a", "Staff", ["Complete"]), who("b", "SeasonalWorker", ["Missing"]), who("c", "Staff", ["NotChecked", "ExcusedLeave"]), who("d", "SeasonalWorker", ["UnexcusedLeave"]), who("e", "Staff", ["Upcoming"])];
  const ids = (list: readonly SheetEmployee[]) => list.map((entry) => entry.id);

  it("keeps everybody when nothing is chosen, and counts the choices", () => {
    expect(ids(applySheetFilter(people, { kind: "all", statuses: [] }))).toEqual(["a", "b", "c", "d", "e"]);
    expect(filterCount({ kind: "all", statuses: [] })).toBe(0);
    expect(filterCount({ kind: "Staff", statuses: ["Missing", "Leave"] })).toBe(3);
  });

  it("filters by the kind of employee", () => {
    expect(ids(applySheetFilter(people, { kind: "Staff", statuses: [] }))).toEqual(["a", "c", "e"]);
    expect(ids(applySheetFilter(people, { kind: "SeasonalWorker", statuses: [] }))).toEqual(["b", "d"]);
  });

  it("keeps the people with a card of a ticked status; Nghỉ covers both kinds of leave and Sắp tới is never a match", () => {
    expect(ids(applySheetFilter(people, { kind: "all", statuses: ["Missing"] }))).toEqual(["b"]);
    expect(ids(applySheetFilter(people, { kind: "all", statuses: ["Leave"] }))).toEqual(["c", "d"]);
    expect(ids(applySheetFilter(people, { kind: "all", statuses: ["Complete", "NotChecked"] }))).toEqual(["a", "c"]);
  });

  it("combines the kind and the statuses", () => {
    expect(ids(applySheetFilter(people, { kind: "Staff", statuses: ["Leave"] }))).toEqual(["c"]);
    expect(applySheetFilter(people, { kind: "SeasonalWorker", statuses: ["Complete"] })).toEqual([]);
  });
});

describe("scan evidence of the attendance sheet", () => {
  const refused = { id: "r1", at: "2026-11-20T06:10:00+07:00", action: "CheckIn", reasonCode: "TOO_FAR", reason: "Quá xa điểm điểm danh", distanceMeters: 820, deviceLabel: "#d4e5f6" };

  it("names how a time was recorded, once each, and shows an unknown method as the backend named it", () => {
    expect(methodLabel("QR")).toBe("QR");
    expect(methodLabel("Manual")).toBe("Ghi tay");
    expect(methodLabel("Request")).toBe("Yêu cầu");
    expect(methodLabel("Weird")).toBe("Weird");
    expect(methodLabel(null)).toBe("");
    expect(cardMethods({ checkInMethod: "QR", checkOutMethod: "QR" })).toBe("QR");
    expect(cardMethods({ checkInMethod: "QR", checkOutMethod: "Manual" })).toBe("QR · Ghi tay");
    expect(cardMethods({ checkInMethod: "Request", checkOutMethod: null })).toBe("Yêu cầu");
    expect(cardMethods({ checkInMethod: null, checkOutMethod: null })).toBe("");
  });

  it("keeps the people with a suspicious card when asked, with all their cards", () => {
    const quiet = { ...person([card({ key: "a" })]), id: "quiet" }, odd = { ...person([card({ key: "b", suspicious: true }), card({ key: "c" })]), id: "odd" };
    expect(applySheetFilter([quiet, odd], { kind: "all", statuses: [], suspiciousOnly: true }).map((entry) => entry.id)).toEqual(["odd"]);
    expect(applySheetFilter([quiet, odd], { kind: "all", statuses: [] })).toHaveLength(2);
    expect(filterCount({ kind: "all", statuses: [], suspiciousOnly: true })).toBe(1);
  });

  it("has evidence to show when a scan backs a time or a scan was refused", () => {
    expect(hasEvidence(card())).toBe(false);
    expect(hasEvidence(card({ refusedScans: [refused] }))).toBe(true);
    expect(hasEvidence(card({ checkInEvidence: { scanAttemptId: "s", accepted: true, at: "2026-11-20T06:15:00+07:00" } }))).toBe(true);
  });

  it("words the source of the position and the distance", () => {
    expect(locationSourceText("Zalo")).toBe("Zalo");
    expect(locationSourceText("Browser")).toContain("Trình duyệt");
    expect(locationSourceText(null)).toBe("Không dùng vị trí");
    expect(distanceText(1250)).toBe("1.250 m");
    expect(distanceText(null)).toBe("—");
    expect(scanReasonLabel("TOO_FAR")).toBe("Quá xa điểm điểm danh");
    expect(scanReasonLabel("TOO_FAR", "Câu của API")).toBe("Câu của API");
    expect(scanReasonLabel("NEW_CODE")).toBe("NEW_CODE");
  });

  it("asks for a reason when a time is typed for an action whose scan was refused, and not when the recorded time is left alone", () => {
    const withRefusal = card({ refusedScans: [refused], checkInAt: null });
    expect(needsRefusalReason(withRefusal, "06:30", "")).toBe(true);
    expect(needsRefusalReason(withRefusal, "", "11:00")).toBe(false);
    expect(needsRefusalReason(card({ refusedScans: [refused], checkInAt: "2026-11-20T06:30:00+07:00" }), "06:30", "")).toBe(false);
    expect(needsRefusalReason(card(), "06:30", "11:00")).toBe(false);
    expect(needsRefusalReason(card({ refusedScans: [{ ...refused, action: "CheckOut" }] }), "06:30", "11:00")).toBe(true);
  });
});
