// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ sessionCurrent: vi.fn(), update: vi.fn(), cancel: vi.fn(), complete: vi.fn(), lock: vi.fn(), unlock: vi.fn(), seedingOptions: vi.fn(), responsibles: vi.fn(), zones: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/cultivation-api/records-shared", () => ({ useAllowed: () => () => true }));
vi.mock("@/features/cultivation-api/seeding-record-dialog", () => ({ SeedingRecordDialog: () => null }));
vi.mock("@/features/cultivation-api/seeding-plan-entry", () => ({ SeedingRecordEntry: () => <div role="dialog" aria-label="Ghi nhận thả giống" /> }));
vi.mock("@/features/cultivation-api/harvest-plan-entry", () => ({ HarvestWithPlan: () => null }));
vi.mock("@/features/nursery-api/nursery-batch-dialog", () => ({ NurseryBatchDialog: () => null }));
vi.mock("@/features/nursery-api/nursery-start-dialog", () => ({ NurseryStartDialog: () => null }));
vi.mock("@/features/harvest-plans/plan-access", () => ({ usePlanAccess: () => ({ edit: true, create: true }) }));
vi.mock("@/features/zones-api/in-use-zones", () => ({ loadInUseZones: mocks.zones }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { sessionCurrent: mocks.sessionCurrent, update: mocks.update, cancel: mocks.cancel, complete: mocks.complete, lock: mocks.lock, unlock: mocks.unlock, seedingOptions: mocks.seedingOptions, responsibles: mocks.responsibles } }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { businessToday } from "@/features/operations/ui";
import type { WorkDayPlan } from "./contracts";
import { PlanInfoPanel } from "./plan-info-tab";
import type { PlanRights } from "./use-plan-rights";

const rights: PlanRights = { owner: true, can: () => true, canReadPeople: () => true, canPay: true, canReadHires: true };
const allowed = { canEdit: true, canCancel: true, canComplete: true, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false };
const plan = (patch: object = {}) => ({
  id: "50000000-0000-4000-8000-000000000001", code: "KNL000020", kind: "Seeding", status: "Ready", workDate: "2026-11-30", startsAt: "2026-11-30T07:00:00+07:00", expectedEndAt: null,
  zone: { id: "z", code: "KV01", name: "Khu 1" }, raft: { id: "r", code: "B01" }, nurseryBatch: null, sourceNurseryBatch: { id: "b", code: "NU000004" }, expectedQuantity: 300, harvestPlan: null,
  responsible: { id: "a", name: "Trần Quản Lý" }, createdBy: "Hải", requiredPeople: 5, staffing: { required: 5, confirmed: 5, outsiders: 0, present: 5, missing: 0, invited: 0, full: true }, note: "Mang găng tay",
  allowed, rowVersion: "v1", members: [], outsiders: [], ...patch,
}) as unknown as WorkDayPlan;
const view = (value: WorkDayPlan, access: PlanRights = rights) => render(<ToastProvider><PlanInfoPanel plan={value} rights={access} onPlan={vi.fn()} /></ToastProvider>);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.zones.mockResolvedValue({ status: "success", data: [{ id: "z", code: "KV01", name: "Khu 1" }] });
  mocks.responsibles.mockResolvedValue({ status: "success", data: [] });
  mocks.seedingOptions.mockResolvedValue({ status: "success", data: { zoneId: "z", hasSeedLots: true, rafts: [{ id: "r", code: "B01", canSeed: true }], batches: [{ id: "b", code: "NU000004", readyOn: "2026-11-20", piecesLeft: 400, reservedByPlans: 100, available: 300 }] } });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(cleanup);

describe("Thông tin of an opened plan", () => {
  it("reads like the opened KHT: code, status and kind, one sentence, the facts, and no form sections or read-only banner", () => {
    view(plan());
    expect(screen.getByRole("heading", { name: "KNL000020" })).toBeTruthy();
    expect(screen.getByText("Đủ người")).toBeTruthy();
    expect(screen.getByText("Thả giống")).toBeTruthy();
    expect(screen.getByTestId("plan-status-sentence").textContent).toContain("Đủ người");
    for (const label of ["Ngày làm:", "Giờ:", "Vùng:", "Bè:", "Phụ trách:", "Người cần:", "Đợt ươm nguồn:", "Số lượng dự kiến:", "Người tạo:", "Ghi chú:"]) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText("300 mảnh")).toBeTruthy();
    expect(screen.getByText("Mang găng tay")).toBeTruthy();
    expect(document.querySelector("details")).toBeNull();
    expect(screen.queryByText(/chỉ xem được/)).toBeNull();
  });

  it("puts Hủy kế hoạch at the left of the footer and Chỉnh sửa and the record action at the right: a seeding plan completes with its record, so it has no Hoàn thành", () => {
    view(plan());
    const buttons = [...document.querySelectorAll("footer button")].map((button) => button.textContent);
    expect(buttons).toEqual(["Hủy kế hoạch", "Chỉnh sửa", "Ghi nhận thả giống"]);
    expect(document.querySelectorAll("footer > div")[0].textContent).toBe("Hủy kế hoạch");
  });

  const nursery = (patch: object = {}) => plan({ kind: "Nursery", raft: null, sourceNurseryBatch: null, expectedQuantity: null, ...patch });
  const footer = () => [...document.querySelectorAll("footer button")].map((button) => button.textContent);

  it("offers the manual Hoàn thành only on a nursery Care day, and every other plan shows its record action instead", () => {
    view(nursery({ nurseryAction: "Care", nurseryBatch: { id: "nb", code: "NU000009" }, allowManualComplete: true }));
    expect(footer()).toEqual(["Hủy kế hoạch", "Chỉnh sửa", "Hoàn thành"]);
    expect(screen.getByText("Chăm sóc đợt ươm")).toBeTruthy();
    cleanup();
    view(nursery({ nurseryAction: "Start", nurseryBatch: null, allowManualComplete: false, sourceSeedLot: { id: "lot", code: "LG000001", name: "Hàu sữa giống" }, expectedQuantity: 500 }));
    expect(footer()).toEqual(["Hủy kế hoạch", "Chỉnh sửa", "Bắt đầu mẻ ươm"]);
    expect(screen.getByText("Bắt đầu mẻ ươm mới")).toBeTruthy();
    expect(screen.getByText("LG000001 · Hàu sữa giống")).toBeTruthy();
    expect(screen.getByText("500 mảnh")).toBeTruthy();
    cleanup();
    view(nursery({ nurseryAction: "Complete", nurseryBatch: { id: "nb", code: "NU000009" }, allowManualComplete: false }));
    expect(footer()).toEqual(["Hủy kế hoạch", "Chỉnh sửa", "Hoàn tất ươm"]);
  });

  it("decides the manual Hoàn thành from the kind and the action while the plan does not say, and hides it when the plan says no", () => {
    view(nursery({ nurseryAction: "Care", nurseryBatch: { id: "nb", code: "NU000009" } }));
    expect(footer()).toContain("Hoàn thành");
    cleanup();
    view(nursery({ nurseryAction: null, nurseryBatch: { id: "nb", code: "NU000009" } }));
    expect(footer()).toContain("Hoàn thành");
    cleanup();
    view(plan({ allowManualComplete: false }));
    expect(footer()).not.toContain("Hoàn thành");
  });

  it("offers no buttons to someone who may only read, and none once the plan is over", () => {
    view(plan({ allowed: { ...allowed, canEdit: false, canCancel: false, canComplete: false, canStaff: false } }));
    expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Hủy kế hoạch" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Hoàn thành" })).toBeNull();
    cleanup();
    view(plan({ status: "Completed" }));
    expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Hủy kế hoạch" })).toBeNull();
  });

  it("says how many people are missing while Staffing (a warning only: the record action stays)", () => {
    view(plan({ status: "Staffing", staffing: { required: 5, confirmed: 3, outsiders: 0, present: 3, missing: 2, invited: 0, full: false } }));
    expect(screen.getByTestId("plan-status-sentence").textContent).toContain("Còn thiếu 2 người");
    expect(screen.getByRole("button", { name: "Ghi nhận thả giống" })).toBeTruthy();
  });

  it("switches this tab to the edit form in place with Bỏ qua and Lưu, and back on Bỏ qua", () => {
    view(plan());
    fireEvent.click(screen.getByRole("button", { name: "Chỉnh sửa" }));
    expect(screen.getByLabelText("Số người cần *")).toBeTruthy();
    const footer = within(document.querySelector("footer")!);
    expect(footer.getByRole("button", { name: "Bỏ qua" })).toBeTruthy();
    expect(footer.getByRole("button", { name: "Lưu" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(footer.getByRole("button", { name: "Bỏ qua" }));
    expect(screen.getByRole("button", { name: "Chỉnh sửa" })).toBeTruthy();
  });

  describe("Chốt lịch", () => {
    const lockable = { ...allowed, canLock: true, canUnlock: true };
    const short = { required: 5, confirmed: 3, outsiders: 0, present: 3, missing: 2, invited: 0, full: false, warning: "Thiếu 2 người" };
    const id = "50000000-0000-4000-8000-000000000001";

    it("shows Đã chốt and Mở lại lịch on a locked plan, and Chốt lịch only while the team is still open", () => {
      view(plan({ status: "Locked", allowed: lockable }));
      expect(screen.getByText("Đã chốt")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Mở lại lịch" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Chốt lịch" })).toBeNull();
      cleanup();
      view(plan({ status: "Ready", allowed: lockable }));
      expect(screen.getByRole("button", { name: "Chốt lịch" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Mở lại lịch" })).toBeNull();
      cleanup();
      view(plan({ status: "InProgress", allowed: lockable }));
      expect(screen.queryByRole("button", { name: "Chốt lịch" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Mở lại lịch" })).toBeNull();
    });

    it("hides both buttons from someone the API does not allow (and from an API that has no lock step)", () => {
      view(plan({ status: "Ready", allowed: { ...allowed, canLock: false } }));
      expect(screen.queryByRole("button", { name: "Chốt lịch" })).toBeNull();
      cleanup();
      view(plan({ status: "Ready" }));
      expect(screen.queryByRole("button", { name: "Chốt lịch" })).toBeNull();
    });

    it("locks a full plan after a plain question, without confirmShort", async () => {
      mocks.lock.mockResolvedValue({ status: "success", data: plan({ status: "Locked" }) });
      view(plan({ status: "Ready", allowed: lockable }));
      fireEvent.click(screen.getByRole("button", { name: "Chốt lịch" }));
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      await waitFor(() => expect(mocks.lock).toHaveBeenCalledWith(id, false, "v1"));
    });

    it("asks Chốt khi còn thiếu n người? for a short plan and then sends confirmShort", async () => {
      mocks.lock.mockResolvedValue({ status: "success", data: plan({ status: "Locked" }) });
      view(plan({ status: "Staffing", staffing: short, allowed: lockable }));
      fireEvent.click(screen.getByRole("button", { name: "Chốt lịch" }));
      expect(await screen.findByText(/Chốt khi còn thiếu 2 người\?/)).toBeTruthy();
      expect(mocks.lock).not.toHaveBeenCalled();
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      await waitFor(() => expect(mocks.lock).toHaveBeenCalledWith(id, true, "v1"));
    });

    it("asks the question the API raises when the plan turned short meanwhile (409 CONFIRM_SHORT) and sends it again with confirmShort", async () => {
      mocks.lock.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "CONFIRM_SHORT", missing: 1, required: 5, present: 4 } })
        .mockResolvedValueOnce({ status: "success", data: plan({ status: "Locked" }) });
      view(plan({ status: "Ready", allowed: lockable }));
      fireEvent.click(screen.getByRole("button", { name: "Chốt lịch" }));
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      expect(await screen.findByText("Chốt khi còn thiếu 1 người?")).toBeTruthy();
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      await waitFor(() => expect(mocks.lock).toHaveBeenLastCalledWith(id, true, "v1"));
    });

    it("reopens a locked plan after a question", async () => {
      mocks.unlock.mockResolvedValue({ status: "success", data: plan({ status: "Ready" }) });
      view(plan({ status: "Locked", allowed: lockable }));
      fireEvent.click(screen.getByRole("button", { name: "Mở lại lịch" }));
      fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
      await waitFor(() => expect(mocks.unlock).toHaveBeenCalledWith(id, "v1"));
    });

    it("puts Điểm danh vào and Điểm danh ra in the footer of a locked plan on its day, before Chỉnh sửa", () => {
      view(plan({ status: "Locked", workDate: businessToday(), allowed: { ...lockable, canTakeAttendance: true } }));
      const buttons = [...document.querySelectorAll("footer button")].map((button) => button.textContent);
      expect(buttons.slice(0, 3)).toEqual(["Hủy kế hoạch", "Điểm danh vào", "Điểm danh ra"]);
      expect(buttons).toContain("Chỉnh sửa");
    });

    it("has no attendance buttons on a locked plan of another day, or when the API does not allow them", () => {
      view(plan({ status: "Locked", workDate: "2020-01-01", allowed: { ...lockable, canTakeAttendance: true } }));
      expect(screen.queryByRole("button", { name: "Điểm danh vào" })).toBeNull();
      cleanup();
      view(plan({ status: "Locked", workDate: businessToday(), allowed: { ...lockable, canTakeAttendance: false } }));
      expect(screen.queryByRole("button", { name: "Điểm danh vào" })).toBeNull();
    });

    it("warns about the missing people on a locked plan without blocking anything", () => {
      view(plan({ status: "Locked", staffing: short, allowed: lockable }));
      expect(screen.getByTestId("plan-short-warning").textContent).toContain("Thiếu 2 người");
      expect(screen.getByTestId("plan-status-sentence").textContent).toContain("Đã chốt lịch");
    });
  });
});
