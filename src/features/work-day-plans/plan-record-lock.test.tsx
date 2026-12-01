// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const kht = vi.hoisted(() => ({ detail: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/cultivation-api/records-shared", () => ({ useAllowed: () => () => true }));
vi.mock("@/features/cultivation-api/seeding-record-dialog", () => ({ SeedingRecordDialog: () => null }));
vi.mock("@/features/cultivation-api/seeding-plan-entry", () => ({ SeedingRecordEntry: () => <div role="dialog" aria-label="Ghi nhận thả giống" /> }));
vi.mock("@/features/cultivation-api/harvest-plan-entry", () => ({ HarvestWithPlan: () => null }));
vi.mock("@/features/nursery-api/nursery-batch-dialog", () => ({ NurseryBatchDialog: () => null }));
vi.mock("@/features/nursery-api/nursery-start-dialog", () => ({ NurseryStartDialog: () => <div role="dialog" aria-label="Bắt đầu ươm" /> }));
vi.mock("@/features/nursery-api/nursery-complete-from-plan", () => ({ NurseryCompleteFromPlan: () => <div role="dialog" aria-label="Hoàn tất ươm" /> }));
vi.mock("@/features/harvest-plans/plan-access", () => ({ usePlanAccess: () => ({ edit: true }) }));
vi.mock("@/features/harvest-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/harvest-plans/repository")>()), planRepository: { detail: kht.detail, confirm: vi.fn() } }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: vi.fn() }) }));
import { PlanRecordPanel } from "./plan-record-tab";
import type { WorkDayPlan } from "./contracts";

const zone = { id: "z", code: "KV01", name: "Khu 1" };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const later = "2999-01-01";
const base = { id: "p", code: "KNL000001", status: "Ready", workDate: later, zone, requiredPeople: 1, staffing: { present: 1, required: 1 }, rowVersion: "v1", allowed: { canComplete: false, canLock: false } };
const view = (plan: object) => render(<PlanRecordPanel plan={plan as unknown as WorkDayPlan} onPlan={vi.fn()} />);
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const seeding = (patch: object) => ({ ...base, kind: "Seeding", raft: { id: "r", code: "B01" }, ...patch });

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("recording from a plan whose schedule is not locked yet", () => {
  it("disables Ghi nhận thả giống and says Chốt lịch trước while the plan of today is Đủ người or Chưa đủ người", () => {
    view(seeding({ workDate: today }));
    expect(button("Ghi nhận thả giống").disabled).toBe(true);
    expect(screen.getByTestId("record-lock-first").textContent).toBe("Chốt lịch trước");
    fireEvent.click(button("Ghi nhận thả giống"));
    expect(screen.queryByRole("dialog", { name: "Ghi nhận thả giống" })).toBeNull();
    cleanup();
    view(seeding({ workDate: today, status: "Staffing", staffing: { present: 1, required: 3 } }));
    expect(button("Ghi nhận thả giống").disabled).toBe(true);
    expect(screen.getByTestId("record-lock-first").textContent).toBe("Chốt lịch trước");
  });

  it("says Chưa đến ngày làm for a plan of a later day, and offers no Chốt lịch there", () => {
    view(seeding({ allowed: { canComplete: false, canLock: true } }));
    expect(button("Ghi nhận thả giống").disabled).toBe(true);
    expect(screen.getByTestId("record-lock-first").textContent).toBe("Chưa đến ngày làm");
    expect(screen.queryByRole("button", { name: "Chốt lịch" })).toBeNull();
  });

  it("disables Bắt đầu mẻ ươm, Hoàn tất ươm and Ghi nhận thu hoạch the same way", async () => {
    view({ ...base, workDate: today, kind: "Nursery", nurseryAction: "Start" });
    expect(button("Bắt đầu mẻ ươm").disabled).toBe(true);
    cleanup();
    view({ ...base, kind: "Nursery", nurseryAction: "Complete", status: "Staffing", workDate: today, nurseryBatch: { id: "b", code: "NU000003" }, allowManualComplete: false });
    expect(button("Hoàn tất ươm").disabled).toBe(true);
    expect(screen.getByTestId("record-lock-first")).toBeTruthy();
    cleanup();
    kht.detail.mockResolvedValue({ status: "success", data: { id: "k", code: "KHT000001", statusId: 4202, rowVersion: "k1", allowedActions: ["Harvest"], lines: [{ id: "line-1", raftId: "r", raftCode: "B01", zone, canHarvest: true, lot: null }] } });
    view({ ...base, workDate: today, kind: "Harvest", raft: { id: "r", code: "B01" }, harvestPlan: { harvestPlanId: "k", lineId: "line-1" } });
    await waitFor(() => expect(screen.queryByTestId("record-lock-first")).toBeTruthy());
    expect(button("Ghi nhận thu hoạch").disabled).toBe(true);
  });

  it("offers Chốt lịch beside the disabled button to someone who may lock, and nothing extra to someone who may not", () => {
    view(seeding({ workDate: today, allowed: { canComplete: false, canLock: true } }));
    expect(button("Chốt lịch")).toBeTruthy();
    expect(screen.queryByTestId("record-ask-to-lock")).toBeNull();
    cleanup();
    view(seeding({ workDate: today, responsible: { id: "a", name: "Trần Quản Lý" } }));
    expect(screen.queryByRole("button", { name: "Chốt lịch" })).toBeNull();
    expect(screen.getByTestId("record-lock-first")).toBeTruthy();
    expect(screen.getByTestId("record-ask-to-lock").textContent).toBe("Nhờ người phụ trách Trần Quản Lý chốt lịch.");
  });

  it("records as before once the plan is locked, and for a plan of a past day", () => {
    view(seeding({ status: "Locked", workDate: today }));
    expect(button("Ghi nhận thả giống").disabled).toBe(false);
    expect(screen.queryByTestId("record-lock-first")).toBeNull();
    fireEvent.click(button("Ghi nhận thả giống"));
    expect(screen.getByRole("dialog", { name: "Ghi nhận thả giống" })).toBeTruthy();
    cleanup();
    view(seeding({ workDate: "2026-11-30" }));
    expect(button("Ghi nhận thả giống").disabled).toBe(false);
  });
});
