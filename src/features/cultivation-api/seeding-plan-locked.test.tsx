// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ToastProvider } from "@/components/ui/toast-provider";

const { read, write, upload } = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), upload: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("./records-shared", async (importOriginal) => {
  const original = await importOriginal<typeof import("./records-shared")>();
  return { ...original, seedRepo: { read, write, upload }, useAllowed: () => () => true };
});
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title: string; children: import("react").ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
vi.mock("@/components/form/photo-compression", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/components/form/photo-compression")>()), compressPhoto: async (file: File) => file }));
import { attachPhoto, selectLane } from "./record-form-test-helpers";
import { SeedingForm } from "./records-seeding-form";
import { seedPlanValues, seedingList } from "./records-contracts";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const raftId = "00000000-0000-4000-8000-000000000033", planId = "00000000-0000-4000-8000-000000000044";
// A raft with no cycle yet (the save opens the cycle of the batch's kind): every lane is free.
const fresh = seedingList.parse({ cycleId: "00000000-0000-4000-8000-000000000022", raftId, raftCode: "B1", laneCount: 3, seededCount: 0, notSeededLanes: [1, 2, 3], canRecord: true, canMarkComplete: false, lanes: [{ laneNumber: 1 }, { laneNumber: 2 }, { laneNumber: 3 }], cycleRowVersion: "" });
const plan = {
  id: planId, code: "KNL000040", kind: "Seeding", workDate: "2026-11-20", sourceNurseryBatch: { id: "b", code: "NU000008" }, expectedQuantity: 450, product: { id: "k", name: "Hàu sữa" },
  responsible: { id: "a", name: "Trần Quản Lý" }, members: [{ id: "m", employeeId: "e", code: "NV01", name: "Nguyễn An", state: "Accepted", assignmentId: "as" }], outsiders: [],
} as unknown as WorkDayPlan;
const source = { batchCode: "NU000008", kindName: "Hàu sữa", available: 600 };
const open = () => render(<ToastProvider><SeedingForm zoneId="z" raftId={raftId} data={fresh} record={null} fromPlan={plan} source={source} allowed={() => true} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);

describe("a seeding recorded from its plan", () => {
  it("shows the day, the source batch with its oyster kind, the person in charge and the crew read-only: no lot, no batch and no date field", () => {
    open();
    const facts = screen.getByLabelText("Thông tin theo kế hoạch").textContent ?? "";
    for (const text of ["KNL000040", "20/11/2026", "B1", "NU000008", "Hàu sữa", "450 mảnh", "600 mảnh"]) expect(facts, text).toContain(text);
    expect(screen.queryByLabelText(/Lô giống/)).toBeNull();
    expect(screen.queryByLabelText(/Đợt ươm/)).toBeNull();
    expect(screen.queryByLabelText(/Ngày thả giống/)).toBeNull();
    const crew = screen.getByLabelText("Người tham gia").textContent ?? "";
    expect(crew).toContain("Trần Quản Lý");
    expect(crew).toContain("Nguyễn An");
    expect((screen.getByLabelText("Số mảnh lấy hôm nay *") as HTMLInputElement).value).toBe("450");
  });

  it("sends the plan, the pieces and the lanes only, to the raft, with no lot, batch, day or person in charge", async () => {
    upload.mockResolvedValue({ status: "success", data: { record: { id: planId }, cycleStarted: true } });
    open();
    await selectLane(1);
    await attachPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    const [action, , body, , id] = upload.mock.calls[0];
    expect([action, id]).toEqual(["seeding-plan-record", raftId]);
    expect(body).toEqual({ workDayPlanId: planId, quantity: 450, laneNumbers: [1], lanePercents: { 1: 100 } });
    expect(seedPlanValues.safeParse(body).success).toBe(true);
  });

  it("refuses more pieces than the batch has free for the plan, before sending", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Số mảnh lấy hôm nay *"), { target: { value: "700" } });
    await selectLane(1);
    await attachPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect((await screen.findAllByText(/Chỉ còn 600 mảnh trong kho ươm/)).length).toBeGreaterThan(0);
    expect(upload).not.toHaveBeenCalled();
  });
});
