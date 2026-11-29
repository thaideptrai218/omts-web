// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn(), outsiderHires: vi.fn(), roster: vi.fn(), dayState: vi.fn(), responsibles: vi.fn(), seedingOptions: vi.fn() }));
vi.mock("@/features/work-day-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/work-day-plans/repository")>()), planRepository: { list: mocks.list, detail: mocks.detail, outsiderHires: mocks.outsiderHires, responsibles: mocks.responsibles, seedingOptions: mocks.seedingOptions } }));
vi.mock("@/features/work-day-plans/invite-roster", () => ({ loadInviteRoster: mocks.roster, loadDayState: mocks.dayState }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => "/work/schedule", useSearchParams: () => new URLSearchParams("") }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { WorkPlanList } from "./work-plan-list";

const allowed = { canEdit: true, canCancel: true, canComplete: false, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false };
const staffing = (present: number, required: number) => ({ required, confirmed: present, outsiders: 0, present, missing: Math.max(0, required - present), invited: 0, full: present >= required });
const plan = (patch: object) => ({
  id: "50000000-0000-4000-8000-000000000001", code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: "2026-11-30", startsAt: "2026-11-30T07:00:00+07:00", expectedEndAt: null, zone: { id: "z", code: "KV01", name: "Khu 1" },
  raft: { id: "r1", code: "B01" }, nurseryBatch: null, harvestPlan: null, responsible: { id: "a", name: "Trần Quản Lý" }, requiredPeople: 5, staffing: staffing(3, 5), allowed, rowVersion: "v1", members: [], outsiders: [], ...patch,
});
const plans = [
  plan({ id: "50000000-0000-4000-8000-000000000001", code: "KNL000001", status: "Staffing" }),
  plan({ id: "50000000-0000-4000-8000-000000000002", code: "KNL000002", status: "Ready", kind: "Seeding", staffing: staffing(5, 5) }),
  plan({ id: "50000000-0000-4000-8000-000000000003", code: "KNL000003", status: "InProgress", kind: "Harvest", raft: { id: "r2", code: "B02" }, staffing: staffing(5, 5) }),
  plan({ id: "50000000-0000-4000-8000-000000000004", code: "KNL000004", status: "Completed", kind: "Seeding", staffing: staffing(5, 5) }),
  plan({ id: "50000000-0000-4000-8000-000000000005", code: "KNL000005", status: "Ready", kind: "Nursery", raft: null, nurseryBatch: { id: "b", code: "NU000003" }, staffing: staffing(5, 5) }),
];
const renderList = () => render(<ToastProvider><WorkPlanList view="list" onView={vi.fn()} /></ToastProvider>);

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.list.mockResolvedValue({ status: "success", data: plans });
  mocks.detail.mockImplementation(async (id: string) => ({ status: "success", data: plans.find((item) => item.id === id) }));
  mocks.outsiderHires.mockResolvedValue({ status: "success", data: [] });
  mocks.roster.mockResolvedValue({ status: "success", data: [] });
  mocks.responsibles.mockResolvedValue({ status: "success", data: [] });
  mocks.seedingOptions.mockResolvedValue({ status: "success", data: { zoneId: "z", hasSeedLots: true, rafts: [] } });
  mocks.dayState.mockResolvedValue({ availability: new Map(), codes: new Map() });
});
afterEach(cleanup);

describe("Lịch làm việc vùng as a list", () => {
  it("lists the plans newest code first with the one action each status needs", async () => {
    renderList();
    await screen.findByRole("button", { name: "Mở KNL000001" });
    const codes = screen.getAllByRole("row").slice(1).map((row) => within(row).getByText(/^KNL\d+$/).textContent);
    expect(codes).toEqual(["KNL000005", "KNL000004", "KNL000003", "KNL000002", "KNL000001"]);
    expect(screen.getByRole("button", { name: "Mời thêm KNL000001" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ghi nhận thả giống KNL000002" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ghi nhận thu hoạch KNL000003" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xem ghi nhận KNL000004" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hoàn thành KNL000005" })).toBeTruthy();
    expect(screen.getByText("KV01 / NU000003")).toBeTruthy();
  });

  it("searches by code and narrows by kind from the filter rail", async () => {
    renderList();
    await screen.findByRole("button", { name: "Mở KNL000001" });
    fireEvent.change(screen.getByLabelText("Tìm kế hoạch ngày làm"), { target: { value: "knl000003" } });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mở KNL000001" })).toBeNull());
    expect(screen.getByRole("button", { name: "Mở KNL000003" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tìm kế hoạch ngày làm"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Thu hoạch" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mở KNL000001" })).toBeNull());
    expect(screen.getByRole("button", { name: "Mở KNL000003" })).toBeTruthy();
  });

  it("opens the plan dialog on the tab of the action", async () => {
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Mời thêm KNL000001" }));
    const dialog = await screen.findByRole("dialog", { name: "Kế hoạch KNL000001" });
    expect(await within(dialog).findByRole("heading", { name: "Mời nhân viên" })).toBeTruthy();
  });

  it("opens a row into the three tabs of the plan", async () => {
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Mở KNL000002" }));
    for (const name of ["Thông tin", "Người tham gia", "Ghi nhận"]) expect(await screen.findByRole("tab", { name })).toBeTruthy();
    expect(mocks.detail).toHaveBeenCalledWith("50000000-0000-4000-8000-000000000002", expect.anything());
  });

  it("says so when the period has no plan, and offers a retry when the read fails", async () => {
    mocks.list.mockResolvedValue({ status: "success", data: [] });
    renderList();
    expect(await screen.findByText(/Chưa có kế hoạch ngày làm trong khoảng này/)).toBeTruthy();
    cleanup();
    mocks.list.mockResolvedValue({ status: "error", httpStatus: 500, uncertain: false });
    renderList();
    expect(await screen.findByRole("button", { name: "Tải lại" })).toBeTruthy();
  });
});
