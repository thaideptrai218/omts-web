// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/features/cultivation-api/record-crew-attendance", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/features/cultivation-api/record-crew-attendance")>()), useIsCooperativeOwner: () => false }));
const mocks = vi.hoisted(() => ({ lots: vi.fn(), save: vi.fn() }));
vi.mock("./service", async (importOriginal) => {
  const original = await importOriginal<typeof import("./service")>();
  return { ...original, nurseryService: { ...original.nurseryService, lots: mocks.lots, save: mocks.save } };
});
vi.mock("@/components/ui/dialog", () => ({ Dialog: ({ children, title }: { children: ReactNode; title: string }) => <section role="dialog" aria-label={title}>{children}</section> }));
vi.mock("./nursery-photo-field", () => ({ NurseryPhotoField: ({ onChange }: { onChange(value: unknown[]): void }) =>
  <button type="button" onClick={() => onChange([{ file: new File(["photo"], "photo.png", { type: "image/png" }), preview: "" }])}>Thêm ảnh hiện trường</button> }));
import { ToastProvider } from "@/components/ui/toast-provider";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { NurseryCompleteDialog } from "./nursery-complete-dialog";
import { completionBatch } from "./nursery-completion-test-fixtures";
import { NurseryStartDialog } from "./nursery-start-dialog";

const zone = { id: "z", code: "V01", name: "Vùng 1" };
const planPeople = { responsible: { id: "acc", name: "Trần Quản Lý" }, members: [{ id: "m", employeeId: "e", code: "NV01", name: "Nguyễn An", state: "Accepted", assignmentId: "as" }], outsiders: [{ people: 2 }] };
const startPlan = { id: "p1", code: "KNL000031", kind: "Nursery", nurseryAction: "Start", workDate: "2026-11-20", zone, sourceSeedLot: { id: "lot1", code: "PN000004-1", name: "Hàu giống" }, expectedQuantity: 500, ...planPeople } as unknown as WorkDayPlan;
const completePlan = { id: "p2", code: "KNL000032", kind: "Nursery", nurseryAction: "Complete", workDate: "2026-11-25", zone, nurseryBatch: { id: "batch", code: "NU000001" }, ...planPeople } as unknown as WorkDayPlan;
const lot = { id: "lot1", code: "PN000004-1", receiptCode: "PN000004", supplierName: "Trại giống", unit: "mảnh", itemName: "Hàu giống", onHand: 800 };

beforeEach(() => {
  mocks.lots.mockResolvedValue({ status: "success", data: { lots: [lot] } });
  mocks.save.mockResolvedValue({ status: "success", data: completionBatch });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("the nursery forms opened from a plan", () => {
  const openStart = () => render(<ToastProvider><NurseryStartDialog zones={[zone]} initialZone="z" fromPlan={startPlan} onClose={vi.fn()} onSaved={vi.fn()} /></ToastProvider>);

  it("Bắt đầu mẻ ươm shows the zone, the day and the seed lot read-only from the plan: no zone, lot or date field", async () => {
    openStart();
    const facts = await screen.findByLabelText("Thông tin theo kế hoạch");
    expect(facts.textContent).toContain("KNL000031");
    expect(facts.textContent).toContain("V01 · Vùng 1");
    expect(facts.textContent).toContain("20/11/2026");
    await waitFor(() => expect(facts.textContent).toContain("PN000004-1 · Hàu giống"));
    expect(screen.queryByLabelText("Lô giống trong kho")).toBeNull();
    expect(screen.queryByLabelText("Vùng ươm")).toBeNull();
    expect(screen.queryByLabelText(/Ngày bắt đầu ươm/)).toBeNull();
    expect(screen.getByLabelText("Người tham gia").textContent).toContain("Nguyễn An");
    expect((screen.getByRole("textbox", { name: /Số mảnh vào ươm/ }) as HTMLInputElement).value).toBe("500");
  });

  it("sends only the plan and the pieces: the lot, the day and the person in charge are the plan's", async () => {
    openStart();
    await screen.findByLabelText("Thông tin theo kế hoạch");
    await waitFor(() => expect(screen.getByText("Tồn kho của lô: 800 mảnh")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Thêm ảnh hiện trường" }));
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    fireEvent.click(await screen.findByRole("button", { name: "Xác nhận bắt đầu ươm" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    const form = mocks.save.mock.calls[0][2] as FormData;
    expect([...form.keys()].sort()).toEqual(["photos", "quantity", "note", "workDayPlanId"].sort());
    expect(form.get("workDayPlanId")).toBe("p1");
    expect(form.get("quantity")).toBe("500");
  });

  it("Hoàn tất ươm shows the plan's day and crew and sends the plan instead of a date", async () => {
    render(<NurseryCompleteDialog batch={{ ...completionBatch, startDate: "2026-11-01" }} mode="complete" fromPlan={completePlan} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByText("Ngày hoàn tất ươm (theo kế hoạch)")).toBeTruthy();
    expect(screen.getByText("25/11/2026")).toBeTruthy();
    expect(screen.queryByLabelText(/Ngày hoàn tất ươm \*/)).toBeNull();
    expect(screen.getByLabelText("Người tham gia").textContent).toContain("Trần Quản Lý");
    fireEvent.change(screen.getByRole("textbox", { name: "Số sống sót (ước tính)" }), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm ảnh hiện trường" }));
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận hoàn tất ươm" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    const form = mocks.save.mock.calls[0][2] as FormData;
    expect(form.get("workDayPlanId")).toBe("p2");
    expect(form.get("survivors")).toBe("90");
    expect(form.has("completedOn")).toBe(false);
  });

  it("without a plan the day is still picked", () => {
    render(<NurseryCompleteDialog batch={completionBatch} mode="complete" onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getAllByLabelText(/Ngày hoàn tất ươm \*/).length).toBeGreaterThan(0);
  });
});
