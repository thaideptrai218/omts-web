// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const kht = vi.hoisted(() => ({ detail: vi.fn(), confirm: vi.fn(), access: { edit: true } }));

const mocks = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/features/cultivation-api/records-shared", () => ({ useAllowed: () => () => true }));
vi.mock("@/features/cultivation-api/seeding-record-dialog", () => ({ SeedingRecordDialog: ({ recordId, cycleId }: { recordId: string; cycleId: string }) => <div role="dialog" aria-label="Lần thả giống">{recordId} / {cycleId}</div> }));
vi.mock("@/features/cultivation-api/seeding-plan-entry", () => ({ SeedingRecordEntry: () => <div role="dialog" aria-label="Ghi nhận thả giống" /> }));
vi.mock("@/features/cultivation-api/harvest-plan-entry", () => ({ HarvestWithPlan: () => null }));
vi.mock("@/features/nursery-api/nursery-batch-dialog", () => ({ NurseryBatchDialog: ({ batchId }: { batchId: string }) => <div role="dialog" aria-label="Mẻ ươm">{batchId}</div> }));
vi.mock("@/features/nursery-api/nursery-start-dialog", () => ({ NurseryStartDialog: () => <div role="dialog" aria-label="Bắt đầu ươm" /> }));
vi.mock("@/features/nursery-api/nursery-complete-from-plan", () => ({ NurseryCompleteFromPlan: () => <div role="dialog" aria-label="Hoàn tất ươm" /> }));
vi.mock("@/features/harvest-plans/plan-access", () => ({ usePlanAccess: () => kht.access }));
vi.mock("@/features/harvest-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/harvest-plans/repository")>()), planRepository: { detail: kht.detail, confirm: kht.confirm } }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: vi.fn() }) }));
import { PlanRecordPanel } from "./plan-record-tab";
import type { WorkDayPlan } from "./contracts";

const zone = { id: "z", code: "KV01", name: "Khu 1" };
const base = { id: "p", code: "KNL000001", status: "Completed", workDate: "2026-11-30", zone, requiredPeople: 1, staffing: { present: 1, required: 1 }, rowVersion: "v1", allowed: { canComplete: false } };
const view = (plan: object) => render(<PlanRecordPanel plan={plan as unknown as WorkDayPlan} onPlan={vi.fn()} />);
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); kht.access.edit = true; });

describe("Ghi nhận of a plan", () => {
  it("lists the seeding session of the plan as a row that opens in a popup, not on another page", () => {
    view({ ...base, kind: "Seeding", raft: { id: "r", code: "B01" }, record: { kind: "SeedingRecord", id: "rec", cycleId: "cyc" } });
    expect(screen.queryByRole("link")).toBeNull();
    expect(within(screen.getByRole("table")).getByText("Thả giống")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xem lần thả giống" }));
    expect(screen.getByRole("dialog", { name: "Lần thả giống" }).textContent).toBe("rec / cyc");
    expect(screen.queryByRole("button", { name: "Ghi nhận thả giống" })).toBeNull();
  });
  it("opens the nursery batch of the plan in a popup", () => {
    view({ ...base, kind: "Nursery", record: { kind: "NurseryBatch", id: "batch-1", code: "NU000001" } });
    fireEvent.click(screen.getByRole("button", { name: "Xem mẻ ươm" }));
    expect(screen.getByRole("dialog", { name: "Mẻ ươm" }).textContent).toBe("batch-1");
  });
  it("offers the record action of the kind in the footer once the plan is Đủ người, and the popup of the plan form opens from it", () => {
    view({ ...base, kind: "Seeding", status: "Ready", raft: { id: "r", code: "B01" } });
    expect(screen.getByText(/Chưa có ghi nhận/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ghi nhận thả giống" }));
    expect(screen.getByRole("dialog", { name: "Ghi nhận thả giống" })).toBeTruthy();
    cleanup();
    view({ ...base, kind: "Nursery", status: "InProgress" });
    expect(screen.getByRole("button", { name: "Bắt đầu mẻ ươm" })).toBeTruthy();
  });
  it("still records while the plan is short of people or only locked (a warning, never a block), and not once it is over", () => {
    view({ ...base, kind: "Seeding", status: "Staffing", staffing: { present: 1, required: 3 }, raft: { id: "r", code: "B01" } });
    expect(screen.getByRole("button", { name: "Ghi nhận thả giống" })).toBeTruthy();
    cleanup();
    view({ ...base, kind: "Seeding", status: "Locked", raft: { id: "r", code: "B01" } });
    expect(screen.getByRole("button", { name: "Ghi nhận thả giống" })).toBeTruthy();
    cleanup();
    view({ ...base, kind: "Seeding", status: "Cancelled", raft: { id: "r", code: "B01" } });
    expect(screen.getByText(/Kế hoạch đã hủy/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ghi nhận thả giống" })).toBeNull();
  });
  it("finishes a nursery care day with Hoàn thành in the footer, not a record", () => {
    view({ ...base, kind: "Nursery", status: "Ready", nurseryBatch: { id: "b", code: "NU000003" }, allowed: { canComplete: true } });
    expect(screen.getByText(/Ngày chăm sóc của mẻ ươm NU000003/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hoàn thành" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bắt đầu mẻ ươm" })).toBeNull();
  });

  it("Hoàn tất ươm: the record action opens the survivor form of the plan, and there is no manual Hoàn thành", () => {
    view({ ...base, kind: "Nursery", nurseryAction: "Complete", status: "Ready", nurseryBatch: { id: "b", code: "NU000003" }, allowManualComplete: false, allowed: { canComplete: false } });
    expect(screen.queryByRole("button", { name: "Hoàn thành" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hoàn tất ươm" }));
    expect(screen.getByRole("dialog", { name: "Hoàn tất ươm" })).toBeTruthy();
  });
  it("Bắt đầu mẻ ươm mới: only the start action, no manual Hoàn thành; Chăm sóc: no record, only Hoàn thành", () => {
    view({ ...base, kind: "Nursery", nurseryAction: "Start", status: "Ready", allowManualComplete: false, allowed: { canComplete: false } });
    expect(screen.getByRole("button", { name: "Bắt đầu mẻ ươm" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Hoàn thành" })).toBeNull();
    cleanup();
    view({ ...base, kind: "Nursery", nurseryAction: "Care", status: "Ready", nurseryBatch: { id: "b", code: "NU000003" }, allowManualComplete: true, allowed: { canComplete: true } });
    expect(screen.getByRole("button", { name: "Hoàn thành" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Bắt đầu mẻ ươm|Hoàn tất ươm/ })).toBeNull();
  });
  it("shows no manual Hoàn thành on a seeding plan even when the API would let the caller finish it", () => {
    view({ ...base, kind: "Seeding", status: "Ready", raft: { id: "r", code: "B01" }, allowed: { canComplete: true } });
    expect(screen.queryByRole("button", { name: "Hoàn thành" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ghi nhận thả giống" })).toBeTruthy();
  });
  it("a harvest plan whose lot is recorded offers Cân lô ngay, which opens the Cân tab of that lot in the lot list", async () => {
    kht.detail.mockResolvedValue({ status: "success", data: { id: "k", code: "KHT000001", statusId: 0, allowedActions: [], lines: [{ id: "line", lot: { id: "lot", lotCode: "LTH000007" } }] } });
    view({ ...base, kind: "Harvest", status: "Completed", harvestPlan: { harvestPlanId: "k", lineId: "line" } });
    fireEvent.click(await screen.findByRole("button", { name: "Cân lô ngay" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/farming/harvest-lots?code=LTH000007&weigh=1"));
  });
  describe("a harvest plan whose KHT is still Phiếu tạm", () => {
    const harvest = { ...base, kind: "Harvest", status: "Ready", raft: { id: "r", code: "B01" }, harvestPlan: { harvestPlanId: "kht-1", lineId: "line-1" } };
    const draft = (patch: object = {}, line: object = {}) => ({ id: "kht-1", code: "KHT000001", statusId: 4201, rowVersion: "k1", allowedActions: ["Edit", "Confirm"], orders: [], lines: [{ id: "line-1", raftCode: "B01", canHarvest: false, lot: null, ...line }], ...patch });
    it("holds the confirm back while a purchase request is not accepted, and links to it", async () => {
      kht.detail.mockResolvedValue({ status: "success", data: draft({ orders: [{ code: "DH000001", unacceptedRequestCode: "YC000009" }] }) });
      view(harvest);
      const button = await screen.findByRole("button", { name: "Chốt kế hoạch thu hoạch" }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(screen.getByRole("link", { name: "YC000009 (đơn DH000001)" })).toBeTruthy();
    });
    it("cannot record yet and offers Chốt kế hoạch thu hoạch, which confirms the KHT with its row version and reads the plan again", async () => {
      kht.detail.mockResolvedValue({ status: "success", data: draft() });
      kht.confirm.mockResolvedValue({ status: "success", data: {} });
      view(harvest);
      const button = await screen.findByRole("button", { name: "Chốt kế hoạch thu hoạch" }) as HTMLButtonElement;
      expect(button.disabled).toBe(false);
      expect(screen.getByText(/KHT000001 chưa chốt/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Ghi nhận thu hoạch" })).toBeNull();
      fireEvent.click(button);
      await waitFor(() => expect(kht.confirm).toHaveBeenCalledWith("kht-1", "k1"));
    });
    it("keeps the confirm pressable while a raft is not locked: the API locks the rafts with the KHT", async () => {
      kht.detail.mockResolvedValue({ status: "success", data: draft({}, { workPlan: { id: "w", code: "KNL000001", status: "Staffing", requiredPeople: 5, present: 3, missing: 2, full: false } }) });
      view(harvest);
      const button = await screen.findByRole("button", { name: "Chốt kế hoạch thu hoạch" }) as HTMLButtonElement;
      expect(button.disabled).toBe(false);
    });
    it("asks about the short rafts when the API answers CONFIRM_SHORT and confirms again with confirmShort", async () => {
      kht.detail.mockResolvedValue({ status: "success", data: draft() });
      kht.confirm.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "CONFIRM_SHORT", plans: [{ planId: "w", planCode: "KNL000001", raftCode: "B01", required: 5, present: 3, missing: 2 }] } })
        .mockResolvedValueOnce({ status: "success", data: {} });
      view(harvest);
      fireEvent.click(await screen.findByRole("button", { name: "Chốt kế hoạch thu hoạch" }));
      expect(await screen.findByText(/Bè B01 còn thiếu 2 người \(3\/5\)\. Chốt kế hoạch và chốt đội các bè này\?/)).toBeTruthy();
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      await waitFor(() => expect(kht.confirm).toHaveBeenLastCalledWith("kht-1", "k1", true));
    });
    it("shows the sentence of the API when the confirm is refused", async () => {
      kht.detail.mockResolvedValue({ status: "success", data: draft() });
      kht.confirm.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-GEN-09", problem: { message: "Bè B01 chưa đủ người." }, uncertain: false });
      view(harvest);
      fireEvent.click(await screen.findByRole("button", { name: "Chốt kế hoạch thu hoạch" }));
      expect(await screen.findByRole("alert")).toBeTruthy();
    });
    it("offers no confirm to someone who may not edit KHTs", async () => {
      kht.access.edit = false;
      kht.detail.mockResolvedValue({ status: "success", data: draft() });
      view(harvest);
      await screen.findByText(/KHT000001 chưa chốt/);
      expect(screen.queryByRole("button", { name: "Chốt kế hoạch thu hoạch" })).toBeNull();
    });
  });
});
