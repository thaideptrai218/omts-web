// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ cycles: vi.fn(), seed: vi.fn(), lots: vi.fn(), lotDetail: vi.fn(), plans: vi.fn(), planDetail: vi.fn(), harvestPlan: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("@/features/cycles-api/repository", () => ({ readCycles: mocks.cycles }));
vi.mock("@/features/cultivation-api/records-shared", () => ({ seedRepo: { read: mocks.seed } }));
vi.mock("@/features/harvest-lots/repository", () => ({ lotRepository: { list: mocks.lots, detail: mocks.lotDetail } }));
vi.mock("@/features/work-day-plans/repository", () => ({ planRepository: { list: mocks.plans, detail: mocks.planDetail } }));
vi.mock("@/features/harvest-plans/repository", () => ({ planRepository: { detail: mocks.harvestPlan } }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title: string; children: ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
vi.mock("@/features/cultivation-api/seeding-record-dialog", () => ({ SeedingRecordDialog: ({ recordId, cycleId }: { recordId: string; cycleId: string }) => <div role="dialog" aria-label="Lần thả giống">{recordId} · {cycleId}</div> }));
vi.mock("@/features/cultivation-api/harvest-lot-dialog", () => ({ HarvestLotDialog: ({ id }: { id: string }) => <div role="dialog" aria-label="Lô thu hoạch LTH000007">Xem lô {id}</div> }));
vi.mock("@/features/work-day-plans/plan-dialog", () => ({ WorkDayPlanDialog: ({ planId }: { planId: string }) => <div role="dialog" aria-label="Kế hoạch ngày làm">{planId}</div> }));
import { RaftHistoryTab } from "./raft-history-tab";

const id = (n: number) => `5a92b32d-2901-4560-9237-350be750cb${String(n).padStart(2, "0")}`;
const zone = id(10), raftId = id(13), cycle = id(20), older = id(21), session = id(30), lot = id(40), plan = id(50), harvestPlanId = id(60);
const raft = { id: raftId, code: "QA-RAFT" } as never;
const cycleRow = (patch: object) => ({ id: cycle, startDate: "2026-11-12", closeDate: null, statusId: 601, status: "Open", rowVersion: "A", ...patch });
const record = { id: session, cycleId: cycle, raftId, raftCode: "QA-RAFT", seedingDate: "2026-11-20", seedLot: { code: "PN000013-1", unit: "con" }, quantity: 12000, laneNumbers: [1, 2, 3], lanePercents: { "1": 100, "2": 100, "3": 40 },
  recordedAt: "2026-11-20T03:30:00+00:00", crew: [{ id: id(70), name: "Lan" }, { id: id(71), name: "Minh" }, { id: id(72), name: "Hà" }] };
const lotRow = { id: lot, lotCode: "LTH000007", harvestedAt: "2026-11-25T02:00:00+00:00", harvestDate: "2026-11-25", zoneId: zone, zoneCode: "QA01", raftId, raftCode: "QA-RAFT", cycleId: cycle, products: [], cageCount: 12, estimatedKg: 600,
  weighedKg: 590, figures: { invoicedKg: 0, returnedKg: 0, soldKg: 300, remainingKg: 290, lostKg: 0 }, statusId: 2901, status: "Open", harvestPlan: { id: harvestPlanId, code: "KHT000003" } };
const zeroTotals = { cageCount: 0, estimatedKg: 0, weighedKg: 0, soldKg: 0, remainingKg: 0, lostKg: 0 };

beforeEach(() => {
  mocks.cycles.mockResolvedValue({ status: "success", data: [cycleRow({}), cycleRow({ id: older, startDate: "2026-03-01", closeDate: "2026-06-30" })] });
  mocks.seed.mockImplementation(async (_action: string, query: { id: string }) => ({ status: "success", data: { nurseryBatchId: null, nurseryCode: null, records: query.id === cycle ? [record] : [] } }));
  mocks.plans.mockResolvedValue({ status: "success", data: [{ id: plan, code: "KNL000009", kind: "Seeding", status: "Completed", workDate: "2026-11-20", raft: { id: raftId, code: "QA-RAFT" } }] });
  mocks.planDetail.mockResolvedValue({ status: "success", data: { id: plan, code: "KNL000009", record: { kind: "SeedingRecord", id: session } } });
  mocks.lots.mockResolvedValue({ status: "success", data: { items: [lotRow], total: 1, page: 1, pageSize: 10, totals: zeroTotals } });
  mocks.lotDetail.mockResolvedValue({ status: "success", data: { laneNumbers: [4, 5], lanePercents: null } });
  mocks.harvestPlan.mockResolvedValue({ status: "success", data: { lines: [{ lot: { id: lot }, workPlan: { id: id(51), code: "KNL000012" } }] } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("raft history tab", () => {
  it("opens on the running cycle and lists its seeding sessions with lanes, people, plan and a summary line, and opens the session and the plan", async () => {
    render(<RaftHistoryTab raft={raft} zoneId={zone} kind="seeding" />);
    const row = (await screen.findByRole("button", { name: "Xem lần thả giống ngày 20/11/2026" })).closest("tr")!;
    expect(mocks.seed).toHaveBeenCalledTimes(1);
    expect(mocks.seed.mock.calls[0][1]).toMatchObject({ id: cycle });
    expect(screen.getByText("1 lần thả · 12.000 con")).toBeTruthy();
    expect(within(row).getByText("20/11/2026 10:30")).toBeTruthy();
    expect(row.textContent).toContain("Từ 12/11/2026"); expect(row.textContent).toContain("PN000013-1"); expect(row.textContent).toContain("12.000 con");
    expect(row.textContent).toContain("1, 2, 3 (40%)"); expect(row.textContent).toContain("Lan, Minh +1");
    fireEvent.click(await within(row).findByRole("button", { name: "Mở kế hoạch KNL000009" }));
    expect((await screen.findByRole("dialog", { name: "Kế hoạch ngày làm" })).textContent).toBe(plan);
    fireEvent.click(within(row).getByRole("button", { name: "Xem lần thả giống ngày 20/11/2026" }));
    expect((await screen.findByRole("dialog", { name: "Lần thả giống" })).textContent).toBe(`${session} · ${cycle}`);
  });
  it("reads every cycle when asked, one cycle once it is chosen, and says when it has no session", async () => {
    render(<RaftHistoryTab raft={raft} zoneId={zone} kind="seeding" />);
    await screen.findByRole("button", { name: "Xem lần thả giống ngày 20/11/2026" });
    mocks.seed.mockClear();
    fireEvent.change(screen.getByLabelText("Lọc theo chu kỳ"), { target: { value: "" } });
    await screen.findByRole("button", { name: "Xem lần thả giống ngày 20/11/2026" });
    mocks.seed.mockClear();
    fireEvent.change(screen.getByLabelText("Lọc theo chu kỳ"), { target: { value: older } });
    expect(await screen.findByText("Không có lần thả giống trong bộ lọc này.")).toBeTruthy();
    expect(mocks.seed).toHaveBeenCalledTimes(1);
    expect(mocks.seed.mock.calls[0][1]).toMatchObject({ id: older, zoneId: zone });
  });
  it("shows the harvest lots of the raft with lanes, sold kg and both plan codes, and opens the lot", async () => {
    render(<RaftHistoryTab raft={raft} zoneId={zone} kind="harvest" />);
    const row = (await screen.findByRole("button", { name: "Xem lô thu hoạch LTH000007" })).closest("tr")!;
    expect(mocks.lots).toHaveBeenCalledWith(expect.objectContaining({ raftId, from: "2026-11-12", sort: "harvestedAt", desc: "true", page: "1", pageSize: "10" }), expect.anything());
    await waitFor(() => expect(row.textContent).toContain("4–5"));
    await waitFor(() => expect(within(row).getByRole("button", { name: "Mở kế hoạch KNL000012" })).toBeTruthy());
    expect(row.textContent).toContain("KHT000003"); expect(row.textContent).toContain("12 lồng / 590 kg"); expect(row.textContent).toContain("300");
    fireEvent.click(within(row).getByRole("button", { name: "Xem lô thu hoạch LTH000007" }));
    expect((await screen.findByRole("dialog", { name: "Lô thu hoạch LTH000007" })).textContent).toBe(`Xem lô ${lot}`);
  });
  it("narrows the harvest list to the days of the chosen cycle and to a lot state, and shows the empty state", async () => {
    mocks.lots.mockResolvedValue({ status: "success", data: { items: [], total: 0, page: 1, pageSize: 10, totals: zeroTotals } });
    render(<RaftHistoryTab raft={raft} zoneId={zone} kind="harvest" />);
    expect(await screen.findByText("Không có lô thu hoạch trong bộ lọc này.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Lọc theo chu kỳ"), { target: { value: "" } });
    expect(await screen.findByText("Bè chưa có lô thu hoạch.")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Đã đóng"));
    await waitFor(() => expect(mocks.lots).toHaveBeenLastCalledWith(expect.objectContaining({ statusId: "2903" }), expect.anything()));
    fireEvent.change(screen.getByLabelText("Lọc theo chu kỳ"), { target: { value: older } });
    expect(await screen.findByText("Không có lô thu hoạch trong bộ lọc này.")).toBeTruthy();
    expect(mocks.lots).toHaveBeenLastCalledWith(expect.objectContaining({ from: "2026-03-01", to: "2026-06-30" }), expect.anything());
  });
  it("offers a retry when the cycles cannot be read", async () => {
    mocks.cycles.mockResolvedValueOnce({ status: "error", httpStatus: 500, uncertain: false });
    render(<RaftHistoryTab raft={raft} zoneId={zone} kind="seeding" />);
    fireEvent.click(await screen.findByRole("button", { name: "Tải lại" }));
    expect(await screen.findByRole("button", { name: "Xem lần thả giống ngày 20/11/2026" })).toBeTruthy();
  });
});
