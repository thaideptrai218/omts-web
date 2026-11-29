import { describe, expect, it } from "vitest";
import { harvestWindow, inRange, laneText, peopleText, seedingWhen, sortSeeding } from "./raft-history-model";
import { dayWindows } from "./raft-history-plans";

describe("raft history model", () => {
  it("shows a lane's share only when it took less than the whole lane", () => {
    expect(laneText([1, 2, 3, 5], { "1": 100, "2": 100 })).toBe("1–3, 5");
    expect(laneText([4, 1], { "1": 100, "4": 60 })).toBe("1, 4 (60%)");
    expect(laneText([2], undefined)).toBe("2");
  });
  it("names at most two people and counts the rest", () => {
    expect(peopleText(undefined)).toBe("—");
    expect(peopleText([{ name: "An" }, { name: "Bình" }])).toBe("An, Bình");
    expect(peopleText([{ name: "An" }, { name: "Bình" }, { name: "Chi" }, { name: "Dũng" }])).toBe("An, Bình +2");
  });
  it("keeps the day of a session recorded later for an earlier day", () => {
    expect(seedingWhen({ seedingDate: "2026-11-20", recordedAt: "2026-11-20T03:30:00+00:00" })).toBe("20/11/2026 10:30");
    expect(seedingWhen({ seedingDate: "2026-11-18", recordedAt: "2026-11-20T03:30:00+00:00" })).toBe("18/11/2026");
  });
  it("sorts the sessions newest first and flips on request", () => {
    const rows = [{ record: { seedingDate: "2026-11-01", recordedAt: "a" } }, { record: { seedingDate: "2026-11-03", recordedAt: "b" } }, { record: { seedingDate: "2026-11-03", recordedAt: "c" } }];
    expect(sortSeeding(rows).map(row => row.record.recordedAt)).toEqual(["c", "b", "a"]);
    expect(sortSeeding(rows, "asc").map(row => row.record.recordedAt)).toEqual(["a", "b", "c"]);
  });
  it("treats an empty end of the range as open", () => {
    expect(inRange("2026-11-10", { from: "", to: "" })).toBe(true);
    expect(inRange("2026-11-10", { from: "2026-11-11", to: "" })).toBe(false);
    expect(inRange("2026-11-10", { from: "", to: "2026-11-10" })).toBe(true);
  });
  it("narrows the harvest days to the chosen cycle and says when nothing is left", () => {
    const closed = { id: "c", startDate: "2026-03-01", closeDate: "2026-06-30" }, open = { id: "o", startDate: "2026-09-01", closeDate: null };
    expect(harvestWindow({ from: "", to: "" }, closed)).toEqual({ from: "2026-03-01", to: "2026-06-30", empty: false });
    expect(harvestWindow({ from: "2026-05-01", to: "2026-12-31" }, closed)).toEqual({ from: "2026-05-01", to: "2026-06-30", empty: false });
    expect(harvestWindow({ from: "", to: "2026-11-01" }, open)).toEqual({ from: "2026-09-01", to: "2026-11-01", empty: false });
    expect(harvestWindow({ from: "2026-07-01", to: "" }, closed).empty).toBe(true);
    expect(harvestWindow({ from: "2026-02-01", to: "2026-02-28" })).toEqual({ from: "2026-02-01", to: "2026-02-28", empty: false });
  });
  it("cuts the days of the sessions into runs the plan list accepts", () => {
    expect(dayWindows(["2026-11-20", "2026-11-01", "2026-11-20"])).toEqual([{ from: "2026-11-01", to: "2026-11-20" }]);
    expect(dayWindows(["2026-01-01", "2026-04-01", "2026-04-05"])).toEqual([{ from: "2026-01-01", to: "2026-01-01" }, { from: "2026-04-01", to: "2026-04-05" }]);
    expect(dayWindows([])).toEqual([]);
  });
});
