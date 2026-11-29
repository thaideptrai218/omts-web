// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LaneMap, laneMapKind } from "./lane-map";

const lanes = [
  { laneNumber: 1, state: "NotSeeded" }, { laneNumber: 2, state: "Growing", seededPercent: 100 }, { laneNumber: 3, state: "Growing", seededPercent: 100 },
  { laneNumber: 4, state: "BeingHarvested", seededPercent: 100, harvestedPercent: 40 }, { laneNumber: 5, state: "Harvested", seededPercent: 100, harvestedPercent: 100 },
  { laneNumber: 6, isDamaged: true, state: "Growing" },
];
const kindOf = (lane: number) => document.querySelector(`[data-lane="${lane}"]`)?.getAttribute("data-kind");

afterEach(cleanup);

describe("LaneMap", () => {
  it("highlights the lanes of this record and keeps the state colours of the others", () => {
    render(<LaneMap lanes={lanes} highlighted={[2, 3]} />);
    expect([1, 2, 3, 4, 5, 6].map(kindOf)).toEqual(["NotSeeded", "this", "this", "BeingHarvested", "Harvested", "Damaged"]);
    expect(screen.getByLabelText("Làn 2: Lần này")).toBeTruthy();
    expect(screen.getByText("Lần này: làn 2–3")).toBeTruthy();
  });

  it("marks the lanes a harvest finished and lists in the legend only the kinds on the map", () => {
    render(<LaneMap lanes={lanes} highlighted={[4, 5]} finished={[5]} thisLabel="Thu lần này" />);
    expect(kindOf(4)).toBe("this");
    expect(kindOf(5)).toBe("finished");
    const legend = within(screen.getByRole("list", { name: "Chú thích màu làn" }));
    expect(legend.getByText("Thu lần này")).toBeTruthy();
    expect(legend.getByText("Thu hết")).toBeTruthy();
    expect(legend.getByText("Hỏng")).toBeTruthy();
    expect(legend.queryByText("Ngừng hoạt động")).toBeNull();
  });

  it("says so when the raft has no lane facts", () => {
    render(<LaneMap lanes={[]} highlighted={[1]} />);
    expect(screen.getByText("Chưa có thông tin làn của bè.")).toBeTruthy();
  });

  it("reads a lane without progress facts as empty", () => {
    expect(laneMapKind({ laneNumber: 9 }, new Set(), new Set())).toBe("NotSeeded");
  });
});
