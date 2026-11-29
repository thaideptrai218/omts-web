// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ seedRead: vi.fn() }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title: string; children: ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
vi.mock("@/features/cultivation-api/records-shared", () => ({ seedRepo: { read: mocks.seedRead } }));
vi.mock("@/features/cultivation-api/records-complete-seeding-dialog", () => ({ CompleteSeeding: ({ hasRecords, onSaved }: { hasRecords: boolean; onSaved(): void }) => <div role="dialog" aria-label="Hoàn tất thả giống"><p>{hasRecords ? "có lần thả" : "chưa thả"}</p><button type="button" onClick={onSaved}>Hoàn tất</button></div> }));
import { CompleteSeedingJourneyDialog } from "./raft-journey-record";

const zoneId = "00000000-0000-4000-8000-000000000001", cycleId = "00000000-0000-4000-8000-0000000000c1";
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Hoàn tất thả giống from the journey", () => {
  it("reads the seeding of the cycle, opens the completion dialog and tells the tab when it is done", async () => {
    mocks.seedRead.mockResolvedValue({ status: "success", data: { records: [{ crew: [] }], nurseryBatchId: null } });
    const onDone = vi.fn();
    render(<CompleteSeedingJourneyDialog zoneId={zoneId} cycleId={cycleId} onClose={vi.fn()} onDone={onDone} />);
    expect(await screen.findByText("có lần thả")).toBeTruthy();
    expect(mocks.seedRead).toHaveBeenCalledWith("list", { id: cycleId, zoneId }, expect.anything(), expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "Hoàn tất" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("offers a retry when the seeding of the cycle cannot be read", async () => {
    mocks.seedRead.mockResolvedValueOnce({ status: "error", httpStatus: 500, uncertain: false }).mockResolvedValueOnce({ status: "success", data: { records: [], nurseryBatchId: null } });
    render(<CompleteSeedingJourneyDialog zoneId={zoneId} cycleId={cycleId} onClose={vi.fn()} onDone={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Tải lại" }));
    expect(await screen.findByText("chưa thả")).toBeTruthy();
  });
});
