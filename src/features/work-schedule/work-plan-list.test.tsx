// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn(), outsiderHires: vi.fn(), roster: vi.fn(), dayState: vi.fn(), responsibles: vi.fn(), seedingOptions: vi.fn(), cancel: vi.fn() }));
vi.mock("@/features/work-day-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/work-day-plans/repository")>()), planRepository: { list: mocks.list, detail: mocks.detail, outsiderHires: mocks.outsiderHires, responsibles: mocks.responsibles, seedingOptions: mocks.seedingOptions, cancel: mocks.cancel } }));
vi.mock("@/features/work-day-plans/invite-roster", () => ({ loadInviteRoster: mocks.roster, loadDayState: mocks.dayState }));
vi.mock("@/features/cultivation-api/records-shared", () => ({ useAllowed: () => () => true }));
vi.mock("@/features/cultivation-api/seeding-record-dialog", () => ({ SeedingRecordDialog: () => null }));
vi.mock("@/features/cultivation-api/seeding-plan-entry", () => ({ SeedingRecordEntry: () => null }));
vi.mock("@/features/cultivation-api/harvest-plan-entry", () => ({ HarvestWithPlan: () => null }));
vi.mock("@/features/nursery-api/nursery-batch-dialog", () => ({ NurseryBatchDialog: () => null }));
vi.mock("@/features/nursery-api/nursery-start-dialog", () => ({ NurseryStartDialog: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => "/work/schedule", useSearchParams: () => new URLSearchParams("") }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { WorkPlanList } from "./work-plan-list";

const allowed = { canEdit: true, canCancel: true, canComplete: false, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false };
const staffing = (present: number, required: number) => ({ required, confirmed: present, outsiders: 0, present, missing: Math.max(0, required - present), invited: 0, full: present >= required });
const plan = (patch: object) => ({
  id: "50000000-0000-4000-8000-000000000001", code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: "2026-11-30", startsAt: "2026-11-30T07:00:00+07:00", expectedEndAt: null, zone: { id: "z", code: "KV01", name: "Khu 1" },
  raft: { id: "r1", code: "B01" }, nurseryBatch: null, harvestPlan: null, responsible: { id: "a", name: "Trần Quản Lý" }, createdBy: "Hải", requiredPeople: 5, staffing: staffing(3, 5), allowed, rowVersion: "v1", members: [], outsiders: [], ...patch,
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
  window.localStorage.clear();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.list.mockResolvedValue({ status: "success", data: plans });
  mocks.detail.mockImplementation(async (id: string) => ({ status: "success", data: plans.find((item) => item.id === id) }));
  mocks.outsiderHires.mockResolvedValue({ status: "success", data: [] });
  mocks.roster.mockResolvedValue({ status: "success", data: [] });
  mocks.dayState.mockResolvedValue({ availability: new Map(), codes: new Map() });
  mocks.responsibles.mockResolvedValue({ status: "success", data: [] });
  mocks.seedingOptions.mockResolvedValue({ status: "success", data: { zoneId: "z", hasSeedLots: true, rafts: [], batches: [] } });
});
afterEach(cleanup);

describe("Lịch làm việc vùng as a list", () => {
  it("lists the plans newest code first with a checkbox on each row and no action button on a row that is not open", async () => {
    renderList();
    await screen.findByRole("button", { name: "Mở KNL000001" });
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByText(/^KNL\d+$/).textContent)).toEqual(["KNL000005", "KNL000004", "KNL000003", "KNL000002", "KNL000001"]);
    for (const row of rows) {
      expect(within(row).getByRole("checkbox", { name: /^Chọn KNL/ })).toBeTruthy();
      expect(within(row).queryByRole("button", { name: /Mời thêm|Ghi nhận|Hoàn thành|Xem ghi nhận|Bắt đầu/ })).toBeNull();
    }
    expect(screen.getByRole("checkbox", { name: "Chọn tất cả trên trang" })).toBeTruthy();
    expect(screen.getByText("KV01 / NU000003")).toBeTruthy();
  });

  it("selects rows and shows the bulk bar with Hủy kế hoạch only for plans that can be cancelled", async () => {
    mocks.cancel.mockResolvedValue({ status: "success", data: plans[0] });
    renderList();
    await screen.findByRole("button", { name: "Mở KNL000001" });
    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn tất cả trên trang" }));
    const bar = within(screen.getByRole("region", { name: "Thao tác hàng loạt" }));
    expect(bar.getByText("Đã chọn 5")).toBeTruthy();
    fireEvent.click(bar.getByRole("button", { name: "Hủy kế hoạch" }));
    fireEvent.change(await screen.findByLabelText("Lý do"), { target: { value: "Mưa bão" } });
    fireEvent.click(screen.getByRole("button", { name: "Đồng ý" }));
    // The Harvest plan and the plan already Completed cannot be cancelled here.
    await waitFor(() => expect(mocks.cancel).toHaveBeenCalledTimes(3));
    expect(mocks.cancel.mock.calls.map((call) => call[0]).sort()).toEqual(["50000000-0000-4000-8000-000000000001", "50000000-0000-4000-8000-000000000002", "50000000-0000-4000-8000-000000000005"]);
  });

  it("puts the view switch right after the search box, then Thêm kế hoạch, and keeps the filter groups in order", async () => {
    renderList();
    await screen.findByRole("button", { name: "Mở KNL000001" });
    const search = screen.getByLabelText("Tìm kế hoạch ngày làm"), views = screen.getByRole("group", { name: "Cách xem" }), add = screen.getByRole("button", { name: /Thêm kế hoạch/ });
    expect(search.compareDocumentPosition(views) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(views.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(views.querySelectorAll("button")).toHaveLength(2);
    const rail = within(screen.getByRole("complementary", { name: "Bộ lọc kế hoạch ngày làm" }));
    const legends = [...document.querySelectorAll("aside legend")].map((legend) => legend.textContent);
    expect(legends.slice(0, 2)).toEqual(["Loại", "Trạng thái"]);
    expect(legends.indexOf("Thời gian")).toBeGreaterThan(1);
    expect(legends.at(-1)).toBe("Bè");
    expect(rail.getByRole("radio", { name: "Tất cả" })).toBeTruthy();
  });

  it("searches by code and narrows by kind from the filter rail", async () => {
    renderList();
    await screen.findByRole("button", { name: "Mở KNL000001" });
    fireEvent.change(screen.getByLabelText("Tìm kế hoạch ngày làm"), { target: { value: "knl000003" } });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mở KNL000001" })).toBeNull());
    expect(screen.getByRole("button", { name: "Mở KNL000003" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tìm kế hoạch ngày làm"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("radio", { name: "Thu hoạch" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mở KNL000001" })).toBeNull());
    expect(screen.getByRole("button", { name: "Mở KNL000003" })).toBeTruthy();
  });

  it("filters to the plans that still have people hired outside to pay, with their count on the pill", async () => {
    mocks.outsiderHires.mockResolvedValue({ status: "success", data: [{ id: "h1", planId: "50000000-0000-4000-8000-000000000002" }] });
    renderList();
    const pill = await screen.findByRole("checkbox", { name: "Còn thuê ngoài chưa trả (1)" });
    fireEvent.click(pill);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mở KNL000001" })).toBeNull());
    expect(screen.getByRole("button", { name: "Mở KNL000002" })).toBeTruthy();
  });

  it("keeps the clicked row, with its chevron turned, and opens the detail under it with the three tabs and the footer of each", async () => {
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Mở KNL000001" }));
    const toggle = await screen.findByRole("button", { name: "Thu gọn KNL000001" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const row = toggle.closest("tr")!, detail = row.nextElementSibling as HTMLElement;
    expect(row.textContent).toContain("KNL000001");
    for (const name of ["Thông tin", "Người tham gia", "Ghi nhận"]) expect(await within(detail).findByRole("tab", { name })).toBeTruthy();
    expect(within(detail).getByRole("button", { name: "Hủy kế hoạch" })).toBeTruthy();
    expect(within(detail).getByRole("button", { name: "Chỉnh sửa" })).toBeTruthy();
    fireEvent.click(within(detail).getByRole("tab", { name: "Người tham gia" }));
    expect(await within(detail).findByRole("button", { name: "Mời thêm" })).toBeTruthy();
    expect(within(detail).getByRole("button", { name: "Thêm người ngoài" })).toBeTruthy();
    expect(mocks.detail).toHaveBeenCalledWith("50000000-0000-4000-8000-000000000001", expect.anything());
  });

  it("puts the detail in the pane beside the list when the screen is set to split, and the clicked row stays in the list", async () => {
    window.localStorage.setItem("omts-detail-layout-work-day-plans", "split");
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Mở KNL000002" }));
    const pane = await screen.findByRole("complementary", { name: "Chi tiết" });
    expect(await within(pane).findByRole("tab", { name: "Thông tin" })).toBeTruthy();
    expect(within(screen.getAllByRole("table")[0]).getByRole("button", { name: "Thu gọn KNL000002" })).toBeTruthy();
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
