// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/features/cultivation-api/record-crew-attendance", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/features/cultivation-api/record-crew-attendance")>()), useIsCooperativeOwner: () => false }));
const mocks = vi.hoisted(() => ({ lots: vi.fn(), save: vi.fn(), detail: vi.fn(), lock: vi.fn() }));
vi.mock("./service", async (importOriginal) => {
  const original = await importOriginal<typeof import("./service")>();
  return { ...original, nurseryService: { ...original.nurseryService, lots: mocks.lots, save: mocks.save } };
});
vi.mock("@/features/work-day-plans/repository", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/features/work-day-plans/repository")>()), planRepository: { detail: mocks.detail, lock: mocks.lock } }));
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ children, title }: { children: ReactNode; title: string }) => <section role="dialog" aria-label={title}>{children}</section> }));
vi.mock("./nursery-photo-field", () => ({ NurseryPhotoField: ({ onChange }: { onChange(value: unknown[]): void }) =>
  <button type="button" onClick={() => onChange([{ file: new File(["photo"], "photo.png", { type: "image/png" }), preview: "" }])}>Thêm ảnh hiện trường</button> }));
import { ToastProvider } from "@/components/ui/toast-provider";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { PlanLockedProvider } from "@/features/work-day-plans/plan-locked-context";
import { completionBatch } from "./nursery-completion-test-fixtures";
import { NurseryCompleteDialog } from "./nursery-complete-dialog";
import { NurseryStartDialog } from "./nursery-start-dialog";

// The plan day is today: a record of a future day is refused by the form itself before it reaches the API.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const planId = "50000000-0000-4000-8000-000000000031";
const zone = { id: "z", code: "V01", name: "Vùng 1" };
const staffing = { required: 2, confirmed: 2, outsiders: 0, present: 2, missing: 0, invited: 0, full: true };
const planOf = (patch: object) => ({ id: planId, code: "KNL000031", kind: "Nursery", workDate: today, status: "Ready", rowVersion: "v1", zone, staffing, members: [], outsiders: [], ...patch }) as unknown as WorkDayPlan;
const startPlan = planOf({ nurseryAction: "Start", sourceSeedLot: { id: "lot1", code: "PN000004-1", name: "Hàu giống" }, expectedQuantity: 500 });
const completePlan = planOf({ nurseryAction: "Complete", nurseryBatch: { id: "batch", code: "NU000001" } });
const lot = { id: "lot1", code: "PN000004-1", receiptCode: "PN000004", supplierName: "Trại giống", unit: "mảnh", itemName: "Hàu giống", onHand: 800 };
const sentence = "Kế hoạch KNL000031 chưa chốt lịch. Hãy chốt lịch trước.";
const refused = { status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, nurseryMessage: sentence, problem: { reasonCode: "PLAN_NOT_LOCKED", planId, planCode: "KNL000031" } };

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.lots.mockResolvedValue({ status: "success", data: { lots: [lot] } });
  mocks.detail.mockResolvedValue({ status: "success", data: startPlan });
  mocks.lock.mockResolvedValue({ status: "success", data: planOf({ status: "Locked", nurseryAction: "Start" }) });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("a nursery record refused because its plan is not locked", () => {
  it("Bắt đầu mẻ ươm shows the sentence with Chốt lịch ngay, locks the plan, and the same form sends again", async () => {
    mocks.save.mockResolvedValueOnce(refused).mockResolvedValueOnce({ status: "success", data: completionBatch });
    const onSaved = vi.fn(), onLocked = vi.fn();
    render(<ToastProvider><PlanLockedProvider planId={planId} onLocked={onLocked}><NurseryStartDialog zones={[zone]} initialZone="z" fromPlan={startPlan} onClose={vi.fn()} onSaved={onSaved} /></PlanLockedProvider></ToastProvider>);
    await waitFor(() => expect(screen.getByText("Tồn kho của lô: 800 mảnh")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Thêm ảnh hiện trường" }));
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    fireEvent.click(await screen.findByRole("button", { name: "Xác nhận bắt đầu ươm" }));
    expect((await screen.findByRole("alert")).textContent).toContain(sentence);
    fireEvent.click(screen.getByRole("button", { name: "Chốt lịch ngay" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.lock).toHaveBeenCalledWith(planId, false, "v1"));
    await waitFor(() => expect(onLocked).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Chốt lịch ngay" })).toBeNull());
    expect(screen.queryByText(sentence)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận bắt đầu ươm" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(mocks.save).toHaveBeenCalledTimes(2);
  });

  it("Hoàn tất ươm offers the same lock, and a refusal that names no plan offers none", async () => {
    mocks.save.mockResolvedValueOnce(refused);
    render(<ToastProvider><NurseryCompleteDialog batch={completionBatch} mode="complete" fromPlan={completePlan} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);
    fireEvent.change(screen.getByRole("textbox", { name: "Số sống sót (ước tính)" }), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm ảnh hiện trường" }));
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận hoàn tất ươm" }));
    expect(await screen.findByRole("button", { name: "Chốt lịch ngay" })).toBeTruthy();
    cleanup();
    mocks.save.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PLAN_CLOSED" } });
    render(<ToastProvider><NurseryCompleteDialog batch={completionBatch} mode="complete" fromPlan={completePlan} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);
    fireEvent.change(screen.getByRole("textbox", { name: "Số sống sót (ước tính)" }), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm ảnh hiện trường" }));
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận hoàn tất ươm" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("button", { name: "Chốt lịch ngay" })).toBeNull();
  });
});
