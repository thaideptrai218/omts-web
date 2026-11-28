// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/features/cultivation-api/records-shared", () => ({ useAllowed: () => () => true }));
vi.mock("@/features/cultivation-api/seeding-record-dialog", () => ({ SeedingRecordDialog: ({ recordId, cycleId }: { recordId: string; cycleId: string }) => <div role="dialog" aria-label="Lần thả giống">{recordId} / {cycleId}</div> }));
vi.mock("@/features/cultivation-api/seeding-plan-entry", () => ({ SeedingRecordEntry: () => <div role="dialog" aria-label="Ghi nhận thả giống" /> }));
vi.mock("@/features/cultivation-api/harvest-plan-entry", () => ({ HarvestWithPlan: () => null }));
vi.mock("@/features/nursery-api/nursery-batch-dialog", () => ({ NurseryBatchDialog: ({ batchId }: { batchId: string }) => <div role="dialog" aria-label="Mẻ ươm">{batchId}</div> }));
vi.mock("@/features/nursery-api/nursery-start-dialog", () => ({ NurseryStartDialog: () => null }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: vi.fn() }) }));
import { PlanRecordTab } from "./plan-record-tab";
import type { WorkDayPlan } from "./contracts";

const zone = { id: "z", code: "KV01", name: "Khu 1" };
const base = { id: "p", code: "KNL000001", status: "Completed", workDate: "2026-11-30", zone, requiredPeople: 1, rowVersion: "v1", allowed: { canComplete: false } };
afterEach(cleanup);

describe("Ghi nhận of a plan", () => {
  it("opens the seeding session of the plan in a popup, not on another page", () => {
    const plan = { ...base, kind: "Seeding", raft: { id: "r", code: "B01" }, record: { kind: "SeedingRecord", id: "rec", cycleId: "cyc" } } as unknown as WorkDayPlan;
    render(<PlanRecordTab plan={plan} onPlan={vi.fn()} />);
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xem lần thả giống" }));
    expect(screen.getByRole("dialog", { name: "Lần thả giống" }).textContent).toBe("rec / cyc");
  });
  it("opens the nursery batch of the plan in a popup", () => {
    const plan = { ...base, kind: "Nursery", record: { kind: "NurseryBatch", id: "batch-1", code: "NU000001" } } as unknown as WorkDayPlan;
    render(<PlanRecordTab plan={plan} onPlan={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem mẻ ươm" }));
    expect(screen.getByRole("dialog", { name: "Mẻ ươm" }).textContent).toBe("batch-1");
  });
});
