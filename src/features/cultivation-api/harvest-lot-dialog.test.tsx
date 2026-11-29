// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read }) }));
vi.mock("@/features/employee-api/use-employee-types", () => ({ useEmployeeKinds: () => () => "Staff" }));
vi.mock("@/features/harvest-plans/plan-ref-link", () => ({ PlanRefLink: ({ code }: { code: string }) => <span>{code}</span> }));
import { harvestDetail, harvestList } from "./records-contracts";
import { HarvestLotView } from "./harvest-lot-dialog";

afterEach(cleanup);
const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lot = harvestDetail.parse({ id: guid(1), lotCode: "LOT01", cycleId: guid(2), raftId: guid(3), raftCode: "B1", zoneId: guid(4), zoneCode: "KV1", harvestedAt: "2026-11-29T08:00:00+07:00", harvestDate: "2026-11-29",
  laneNumbers: [1, 2], finishedLaneNumbers: [2], cageCount: 8, kgPerCage: 50, estimatedKg: 400, figures: { invoicedKg: 0, returnedKg: 0, soldKg: 0, remainingKg: 400, lostKg: 0, differenceKg: 0, notFinal: false },
  closeDate: null, leftoverKg: null, lanePercents: {}, photos: [], recordedByName: "Lan", canCorrect: true, rowVersion: "v", statusId: 2901, status: "Open", workDayPlanId: guid(9), workDayPlanCode: "KNL000020",
  harvestPlan: { id: guid(8), code: "KHT01" }, references: { seedLots: [], salesOrders: [{ id: guid(7), code: "DH01" }], closedByInvoice: { id: guid(6), code: "HD01" } }, crew: [{ id: guid(5), name: "An" }] });
const list = harvestList.parse({ raftId: guid(3), raftCode: "B1", cycle: { id: guid(2), startDate: "2026-10-01", closeDate: null, statusId: 1, status: "Open", rowVersion: "c" }, averageKgPerCage: 50, canRecordHarvest: true, orders: [], lots: [],
  lanes: [{ laneNumber: 1, canHarvest: true, state: "BeingHarvested", seededPercent: 100, harvestedPercent: 50 }, { laneNumber: 2, canHarvest: false, state: "Harvested", seededPercent: 100, harvestedPercent: 100 }, { laneNumber: 3, canHarvest: true, state: "Growing", seededPercent: 100 }] });

it("shows the lot tiles, the lanes harvested and finished on the map, and KHT, order and invoice as the source", async () => {
  read.mockResolvedValue({ status: "success", data: list });
  render(<HarvestLotView lot={lot} zoneId="z" canWeigh canEdit onWeigh={vi.fn()} onEdit={vi.fn()} onClose={vi.fn()} />);
  expect([...screen.getByLabelText("Số liệu chính").querySelectorAll("dt")].map(term => term.textContent)).toEqual(["Lồng", "Kg cân", "Còn lại", "Người làm"]);
  const map = await screen.findByRole("region", { name: "Sơ đồ làn" });
  expect([...map.querySelectorAll("[data-lane]")].map(cell => cell.getAttribute("data-kind"))).toEqual(["this", "finished", "Growing"]);
  const source = screen.getByRole("region", { name: "Nguồn" });
  for (const code of ["KHT01", "DH01", "HD01"]) expect(source.textContent).toContain(code);
  expect(screen.getByRole("button", { name: "Chỉnh sửa" })).toBeTruthy();
});

it("falls back to the lanes as text when the lot belongs to an older cycle than the raft screen reads", async () => {
  read.mockResolvedValue({ status: "success", data: { ...list, cycle: { ...list.cycle!, id: guid(99) } } });
  render(<HarvestLotView lot={lot} zoneId="z" canWeigh canEdit={false} onWeigh={vi.fn()} onEdit={vi.fn()} onClose={vi.fn()} />);
  expect(await screen.findByText(/Làn thu hoạch: 1–2 · đã thu hết: 2/)).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Sơ đồ làn" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
});
