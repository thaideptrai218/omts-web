// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ToastProvider } from "@/components/ui/toast-provider";

const { read, write, upload, detail, lock } = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), upload: vi.fn(), detail: vi.fn(), lock: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("./records-shared", async (importOriginal) => {
  const original = await importOriginal<typeof import("./records-shared")>();
  return { ...original, seedRepo: { read, write, upload }, useAllowed: () => () => true };
});
vi.mock("@/features/work-day-plans/repository", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/features/work-day-plans/repository")>()), planRepository: { detail, lock } }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ title, children }: { title: string; children: import("react").ReactNode }) => <div role="dialog" aria-label={title}>{children}</div> }));
vi.mock("@/components/form/photo-compression", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/components/form/photo-compression")>()), compressPhoto: async (file: File) => file }));
import { attachPhoto, selectLane } from "./record-form-test-helpers";
import { SeedingForm } from "./records-seeding-form";
import { seedingList } from "./records-contracts";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";

const raftId = "00000000-0000-4000-8000-000000000033", planId = "00000000-0000-4000-8000-000000000044";
const fresh = seedingList.parse({ cycleId: "00000000-0000-4000-8000-000000000022", raftId, raftCode: "B1", laneCount: 3, seededCount: 0, notSeededLanes: [1, 2, 3], canRecord: true, canMarkComplete: false, lanes: [{ laneNumber: 1 }, { laneNumber: 2 }, { laneNumber: 3 }], cycleRowVersion: "" });
const staffing = { required: 2, confirmed: 2, outsiders: 0, present: 2, missing: 0, invited: 0, full: true };
const plan = {
  id: planId, code: "KNL000040", kind: "Seeding", status: "Ready", rowVersion: "v1", staffing, workDate: "2999-01-01", sourceNurseryBatch: { id: "b", code: "NU000008" }, expectedQuantity: 450, product: { id: "k", name: "Hàu sữa" },
  responsible: { id: "a", name: "Trần Quản Lý" }, members: [], outsiders: [],
} as unknown as WorkDayPlan;
const source = { batchCode: "NU000008", kindName: "Hàu sữa", available: 600 };
const sentence = "Kế hoạch KNL000040 chưa chốt lịch. Hãy chốt lịch trước.";

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  detail.mockResolvedValue({ status: "success", data: plan });
  lock.mockResolvedValue({ status: "success", data: { ...plan, status: "Locked" } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("a seeding refused because its plan is not locked", () => {
  it("shows the sentence of the API with Chốt lịch ngay, locks the plan, and the same form saves on the next try", async () => {
    upload.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000040" } })
      .mockResolvedValueOnce({ status: "success", data: { record: { id: planId }, cycleStarted: false } });
    const onSaved = vi.fn();
    render(<ToastProvider><SeedingForm zoneId="z" raftId={raftId} data={fresh} record={null} fromPlan={plan} source={source} allowed={() => true} onClose={vi.fn()} onSaved={onSaved} /></ToastProvider>);
    await selectLane(1);
    await attachPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect((await screen.findAllByText(sentence)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Chốt lịch ngay" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Chốt lịch ngay" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await vi.waitFor(() => expect(lock).toHaveBeenCalledWith(planId, false, "v1"));
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Chốt lịch ngay" })).toBeNull());
    expect(screen.queryByText(sentence)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it("shows no success toast for a refused save", async () => {
    upload.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000040" } });
    render(<ToastProvider><SeedingForm zoneId="z" raftId={raftId} data={fresh} record={null} fromPlan={plan} source={source} allowed={() => true} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);
    await selectLane(1);
    await attachPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await screen.findAllByText(sentence);
    expect(screen.queryByText(/Đã lưu lần thả giống/)).toBeNull();
  });

  it("offers the lock when the refusal names another plan than the form's, whatever the form's plan allows", async () => {
    upload.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_NOT_LOCKED", planId: "00000000-0000-4000-8000-000000000055", planCode: "KNL000099" } });
    const limited = { ...plan, allowed: { canLock: false } } as unknown as WorkDayPlan;
    render(<ToastProvider><SeedingForm zoneId="z" raftId={raftId} data={fresh} record={null} fromPlan={limited} source={source} allowed={() => true} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);
    await selectLane(1);
    await attachPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect(await screen.findByRole("button", { name: "Chốt lịch ngay" })).toBeTruthy();
    expect(screen.queryByTestId("ask-to-lock")).toBeNull();
  });

  it("does not offer the lock to someone who may not lock the plan: it says whom to ask", async () => {
    upload.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000040" } });
    const limited = { ...plan, allowed: { canLock: false } } as unknown as WorkDayPlan;
    render(<ToastProvider><SeedingForm zoneId="z" raftId={raftId} data={fresh} record={null} fromPlan={limited} source={source} allowed={() => true} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);
    await selectLane(1);
    await attachPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect((await screen.findByTestId("ask-to-lock")).textContent).toBe("Nhờ người phụ trách Trần Quản Lý chốt lịch.");
    expect(screen.queryByRole("button", { name: "Chốt lịch ngay" })).toBeNull();
  });

  it("offers no lock for another refusal, such as the plan being short of its batch", async () => {
    upload.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_CLOSED" } });
    render(<ToastProvider><SeedingForm zoneId="z" raftId={raftId} data={fresh} record={null} fromPlan={plan} source={source} allowed={() => true} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);
    await selectLane(1);
    await attachPhoto();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect((await screen.findAllByText(/đã hoàn thành hoặc đã hủy/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Chốt lịch ngay" })).toBeNull();
  });
});
