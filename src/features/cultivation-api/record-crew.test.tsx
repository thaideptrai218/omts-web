// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { RecordCrewDetail } from "./record-crew-detail";
import { crewIds, crewSuggestions } from "./record-crew-contracts";
import { harvestCorrection, harvestDetail, harvestValues } from "./records-contracts";
afterEach(cleanup);
const id1 = "00000000-0000-4000-8000-000000000001", id2 = "00000000-0000-4000-8000-000000000002", raft = "00000000-0000-4000-8000-000000000009";

it("validates crew ids and the real crew read shape", () => {
  expect(crewIds.safeParse([id1, id1]).success).toBe(false);
  expect(crewIds.safeParse(Array.from({ length: 101 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`)).success).toBe(false);
  expect(harvestValues.parse({ laneNumbers: [1], finishedLaneNumbers: [], cageCount: 0.5, estimatedKg: null, crew: [id1, id2] }).crew).toEqual([id1, id2]);
  expect(harvestCorrection.safeParse({ laneNumbers: [1], finishedLaneNumbers: [], cageCount: 1, estimatedKg: null, replaceCrew: true, keepPhotoKeys: [], reason: "x", rowVersion: "v" }).success).toBe(true);
  expect(crewSuggestions.parse({ raftId: raft, date: "2026-11-12", employees: [{ id: id1, code: "NV000001", name: "An" }] }).employees[0].name).toBe("An");
  expect(harvestDetail.shape.crew.parse([{ id: id1, code: "NV000001", name: "An" }])).toHaveLength(1);
});
it("links each crew member of a lot to the employee record", () => {
  render(<RecordCrewDetail label="Nhân viên cùng thu" crew={[{ id: id1, code: "NV01", name: "An" }, { id: id2, name: "Bình" }]} />);
  expect(screen.getByRole("link", { name: "An" }).getAttribute("href")).toBe(`/employees?recordId=${id1}`);
  expect(screen.getByRole("link", { name: "Bình" }).getAttribute("href")).toBe(`/employees?recordId=${id2}`);
  cleanup();
  render(<RecordCrewDetail label="Nhân viên cùng thu" crew={[]} />);
  expect(screen.getByText("Chưa ghi nhận nhân viên cùng thu.")).toBeTruthy();
  cleanup();
  expect(render(<RecordCrewDetail />).container.textContent).toBe("");
});
