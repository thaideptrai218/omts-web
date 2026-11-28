// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ harvestRead: vi.fn(), seedRead: vi.fn(), cycleRead: vi.fn(), seedingOptions: vi.fn() }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title: string; children: ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
vi.mock("@/features/cultivation-api/records-shared", () => ({ harvestRepo: { read: mocks.harvestRead }, seedRepo: { read: mocks.seedRead }, cycleRepo: { read: mocks.cycleRead }, useAllowed: () => () => true }));
vi.mock("@/features/cultivation-api/records-harvest-lane-form", () => ({ HarvestLaneForm: ({ raftId, zoneId, data, onSaved, onClose }: { raftId: string; zoneId: string; data: { lanes: unknown[] }; onSaved(): void; onClose(): void }) =>
  <div role="dialog" aria-label="Ghi nhận chuyến thu hoạch"><p>Chọn làn · {data.lanes.length} làn · {zoneId} · {raftId}</p><button type="button" onClick={onSaved}>Lưu</button><button type="button" onClick={onClose}>Bỏ qua</button></div> }));
vi.mock("@/features/cultivation-api/records-seeding-form", () => ({ SeedingForm: ({ cycleId, onSaved }: { cycleId: string; onSaved(): void }) => <div role="dialog" aria-label="Ghi nhận thả giống"><p>cycle {cycleId}</p><button type="button" onClick={onSaved}>Lưu</button></div> }));
// A new seeding is recorded from a work-day plan: the chooser is stood in for by one button that picks a plan.
vi.mock("@/features/work-day-plans/plan-chooser-dialog", () => ({ PlanChooserDialog: ({ onPick }: { onPick(plan: unknown): void }) => <div role="dialog" aria-label="Chọn kế hoạch thả giống"><button type="button" onClick={() => onPick({ id: "plan", workDate: "2026-11-30", zone: { id: "00000000-0000-4000-8000-000000000001", code: "KV01", name: "Khu 1" }, raft: { id: "00000000-0000-4000-8000-0000000000a1", code: "B01" } })}>Chọn kế hoạch</button></div> }));
vi.mock("@/features/work-day-plans/repository", () => ({ planRepository: { seedingOptions: mocks.seedingOptions } }));
vi.mock("@/features/cultivation-api/records-complete-seeding-dialog", () => ({ CompleteSeeding: ({ onSaved }: { onSaved(): void }) => <div role="dialog" aria-label="Hoàn tất thả giống"><button type="button" onClick={onSaved}>Hoàn tất</button></div> }));
import { JourneyRecordDialog } from "./raft-journey-record";

const zoneId = "00000000-0000-4000-8000-000000000001", raftId = "00000000-0000-4000-8000-0000000000a1", cycleId = "00000000-0000-4000-8000-0000000000c1";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const mount = (key: string, screenName: "seeding" | "harvest", over: { onDone?(): void; onClose?(): void } = {}) =>
  render(<JourneyRecordDialog action={{ key, label: "x", screen: screenName }} zoneId={zoneId} raftId={raftId} cycleId={cycleId} onClose={over.onClose ?? vi.fn()} onDone={over.onDone ?? vi.fn()} />);

describe("recording from the journey, in place", () => {
  it("opens the harvest form with lane selection for this raft and tells the tab once it is saved", async () => {
    mocks.harvestRead.mockResolvedValue({ status: "success", data: { lanes: [{ laneNumber: 1 }, { laneNumber: 2 }], lots: [] } });
    const onDone = vi.fn();
    mount("journey-harvest", "harvest", { onDone });
    expect(await screen.findByText(`Chọn làn · 2 làn · ${zoneId} · ${raftId}`)).toBeTruthy();
    expect(mocks.harvestRead).toHaveBeenCalledWith("list", { id: raftId, zoneId }, expect.anything(), expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("closes without reloading when the harvest form is dismissed, and offers a retry when its list cannot be read", async () => {
    mocks.harvestRead.mockResolvedValueOnce({ status: "error", httpStatus: 500, uncertain: false }).mockResolvedValueOnce({ status: "success", data: { lanes: [], lots: [] } });
    const onDone = vi.fn(), onClose = vi.fn();
    mount("journey-harvest", "harvest", { onDone, onClose });
    fireEvent.click(await screen.findByRole("button", { name: "Tải lại" }));
    fireEvent.click(await screen.findByRole("button", { name: "Bỏ qua" }));
    expect(onClose).toHaveBeenCalledTimes(1); expect(onDone).not.toHaveBeenCalled();
  });
  it("opens the seeding form for the open cycle, or the completion dialog for Hoàn tất thả giống", async () => {
    mocks.seedRead.mockResolvedValue({ status: "success", data: { records: [], nurseryBatchId: null } });
    mocks.cycleRead.mockResolvedValue({ status: "success", data: [{ raftId, raftCode: "B01", cycle: { id: cycleId, startDate: "2026-01-01", closeDate: null } }] });
    mocks.seedingOptions.mockResolvedValue({ status: "success", data: { zoneId, hasSeedLots: true, rafts: [{ id: raftId, code: "B01", canSeed: true }] } });
    mount("journey-seeding-record", "seeding");
    fireEvent.click(await screen.findByRole("button", { name: "Chọn kế hoạch" }));
    expect(await screen.findByText(`cycle ${cycleId}`)).toBeTruthy();
    cleanup();
    mount("journey-seeding-complete", "seeding");
    expect(await screen.findByRole("dialog", { name: "Hoàn tất thả giống" })).toBeTruthy();
  });
  it("says why a raft that cannot be seeded cannot be recorded on, instead of opening the form", async () => {
    mocks.cycleRead.mockResolvedValue({ status: "success", data: [{ raftId, raftCode: "B01", cycle: { id: cycleId, startDate: "2026-01-01", closeDate: null } }] });
    mocks.seedRead.mockResolvedValue({ status: "success", data: { records: [], nurseryBatchId: null } });
    mocks.seedingOptions.mockResolvedValue({ status: "success", data: { zoneId, hasSeedLots: true, rafts: [{ id: raftId, code: "B01", canSeed: false, reasonCode: "NO_FREE_LANE", reason: "Bè B01 không còn làn nào để thả giống." }] } });
    mount("journey-seeding-record", "seeding");
    fireEvent.click(await screen.findByRole("button", { name: "Chọn kế hoạch" }));
    expect(await screen.findByText("Bè B01 không còn làn nào để thả giống.")).toBeTruthy();
    expect(screen.queryByText(`cycle ${cycleId}`)).toBeNull();
  });
});
