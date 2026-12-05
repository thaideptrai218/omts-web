// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { FunctionPermission } from "@/features/access/domain/function-permission";

const mocks = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn(), dayOptions: vi.fn(), invite: vi.fn(), responsibles: vi.fn(), seedingOptions: vi.fn(), roster: vi.fn(), outsiderHires: vi.fn(), replace: vi.fn(), query: "view=week", subjectType: "Staff", grants: [] as FunctionPermission[] }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }), usePathname: () => "/work/schedule", useSearchParams: () => new URLSearchParams(mocks.query) }));
vi.mock("@/features/work-day-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/work-day-plans/repository")>()), planRepository: { list: mocks.list, detail: mocks.detail, dayOptions: mocks.dayOptions, invite: mocks.invite, responsibles: mocks.responsibles, seedingOptions: mocks.seedingOptions, outsiderHires: mocks.outsiderHires } }));
vi.mock("./schedule-service", () => ({ loadRoster: mocks.roster }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subjectType }, permissions: { functionPermissions: mocks.grants } }) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { businessToday } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { shiftDay, weekDays, weekStart, weekdayLabels } from "./schedule-model";
import { WorkScheduleScreen } from "./work-schedule-screen";

const ids = { zone: "10000000-0000-4000-8000-000000000001", raft: "40000000-0000-4000-8000-000000000001", lan: "20000000-0000-4000-8000-000000000001", minh: "20000000-0000-4000-8000-000000000002", plan: "50000000-0000-4000-8000-000000000001" };
const today = businessToday(), column = weekDays(weekStart(today)).indexOf(today);
const plan = (patch: object = {}) => ({
  id: ids.plan, code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: today, startsAt: `${today}T07:00:00+07:00`, expectedEndAt: null, zone: { id: ids.zone, code: "KV01", name: "Khu 1" }, raft: { id: ids.raft, code: "B01" },
  nurseryBatch: null, harvestPlan: null, responsible: null, createdBy: "Hải", requiredPeople: 5, staffing: { required: 5, confirmed: 3, outsiders: 0, present: 3, missing: 2, invited: 0, full: false },
  note: null, completedAt: null, cancelledAt: null, cancelReason: null, allowed: { canEdit: true, canCancel: true, canComplete: false, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false }, rowVersion: "v1", ...patch,
});
const cellName = (name: string, day = today) => `${name}, ${weekdayLabels[weekDays(weekStart(day)).indexOf(day)]} ${formatVietnameseDate(day)}: chưa có kế hoạch`;
const renderScreen = () => render(<ToastProvider><WorkScheduleScreen /></ToastProvider>);

// jsdom has no <dialog> modal methods.
beforeEach(() => {
  vi.resetAllMocks(); mocks.query = "view=week"; mocks.subjectType = "CooperativeOwner"; mocks.grants = [];
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.list.mockResolvedValue({ status: "success", data: [plan()] });
  mocks.detail.mockResolvedValue({ status: "success", data: { ...plan(), members: [] , outsiders: [] } });
  mocks.dayOptions.mockResolvedValue({ status: "success", data: [plan(), plan({ id: "50000000-0000-4000-8000-000000000002", code: "KNL000002", staffing: { required: 1, confirmed: 1, outsiders: 0, present: 1, missing: 0, invited: 0, full: true } })] });
  mocks.roster.mockResolvedValue({ status: "success", data: [{ id: ids.lan, name: "Lan", code: "NV01", kind: "Staff", zoneIds: [ids.zone] }, { id: ids.minh, name: "Minh", code: "NV02", kind: "Staff", zoneIds: [ids.zone] }] });
  mocks.invite.mockResolvedValue({ status: "success", data: plan() });
  mocks.responsibles.mockResolvedValue({ status: "success", data: [] });
  mocks.seedingOptions.mockResolvedValue({ status: "success", data: { zoneId: "z", hasSeedLots: true, rafts: [] } });
  mocks.outsiderHires.mockResolvedValue({ status: "success", data: [] });
});
afterEach(cleanup);

const hire = { id: "60000000-0000-4000-8000-000000000001", planId: ids.plan, planCode: "KNL000001", kind: "Seeding", planStatus: "Ready", workDate: today, zone: { id: ids.zone, code: "KV01", name: "Khu 1" }, raft: { id: ids.raft, code: "B01" },
  people: 3, ratePerSession: 300000, amount: 900000, payeeName: "Tổ anh Ba", note: null, paid: false, cashVoucherId: null, cashVoucherCode: null, paidAt: null, paidBy: null, rowVersion: "v1" };

describe("Lịch làm việc vùng", () => {
  it("opens the list by default and keeps the week calendar behind ?view=week, switched by the two icon buttons", async () => {
    mocks.query = "";
    renderScreen();
    expect(await screen.findByRole("heading", { name: "Lịch làm việc vùng" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Danh sách" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Lịch tuần" }));
    expect(mocks.replace).toHaveBeenCalledWith("/work/schedule?view=week", { scroll: false });
    cleanup();
    mocks.query = "view=week";
    renderScreen();
    expect(await screen.findByRole("button", { name: /KNL000001, Thả giống/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Danh sách" }));
    expect(mocks.replace).toHaveBeenLastCalledWith("/work/schedule", { scroll: false });
  });

  it("lets the Accountant (PAYROLL View) read the calendar and the unpaid outsider lines, with no way to add a plan", async () => {
    mocks.subjectType = "Staff";
    mocks.grants = [{ functionCode: "PAYROLL", action: "View", dataScope: "AssignedZone", scope: { kind: "all-zones" } }, { functionCode: "PAYROLL", action: "Create", dataScope: "AssignedZone", scope: { kind: "all-zones" } }] as FunctionPermission[];
    mocks.outsiderHires.mockResolvedValue({ status: "success", data: [hire] });
    renderScreen();
    expect(await screen.findByRole("button", { name: /KNL000001, Thả giống/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Thêm kế hoạch ngày ${formatVietnameseDate(today)}` })).toBeNull();
    expect(mocks.outsiderHires).toHaveBeenCalledWith({ paid: false, zoneIds: undefined }, expect.anything());
    fireEvent.click(await screen.findByRole("button", { name: "Thuê ngoài chưa trả (1)" }));
    const dialog = await screen.findByRole("dialog", { name: "Thuê ngoài chưa trả" });
    expect(within(dialog).getByText("3 × 300.000")).toBeTruthy();
    expect(within(dialog).getByText("Tổ anh Ba")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Thanh toán" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "KNL000001" })).toBeTruthy();
  });

  it("denies access without WORK_ASSIGNMENTS View and reads nothing", () => {
    mocks.subjectType = "Staff";
    renderScreen();
    expect(screen.getByRole("alert").textContent).toContain("chưa được cấp quyền");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("shows the plans of the week by day as cards with people, status and a + on days that are not past", async () => {
    renderScreen();
    const card = await screen.findByRole("button", { name: /KNL000001, Thả giống, B01, 07:00, 3\/5 người, Chưa đủ người/ });
    expect(within(card).getByText("3/5")).toBeTruthy();
    expect(mocks.list.mock.calls[0][0]).toMatchObject({ from: weekStart(today), to: shiftDay(weekStart(today), 6) });
    expect(screen.getByRole("button", { name: `Thêm kế hoạch ngày ${formatVietnameseDate(today)}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Phân công" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Chép từ tuần trước" })).toBeNull();
  });

  it("opens the plans of the day at one click on an empty cell and invites the person into the plan clicked", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Theo nhân viên" }));
    fireEvent.click(await screen.findByRole("button", { name: cellName("Lan") }));
    await waitFor(() => expect(mocks.dayOptions).toHaveBeenCalledWith(today, [], expect.anything()));
    expect((await screen.findByRole("button", { name: /KNL000002/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "+ Tạo kế hoạch" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /KNL000001/ }));
    await waitFor(() => expect(mocks.invite).toHaveBeenCalledWith(ids.plan, [ids.lan], 30));
  });

  it("selects cells instead of opening the plans while Chọn nhiều ô is on, and offers the invitation for all of them", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Theo nhân viên" }));
    fireEvent.click(await screen.findByRole("button", { name: "Chọn nhiều ô" }));
    fireEvent.click(await screen.findByRole("button", { name: cellName("Lan") }));
    fireEvent.click(screen.getByRole("button", { name: cellName("Minh") }));
    expect(screen.getByText("Đã chọn 2 ô")).toBeTruthy();
    expect(mocks.dayOptions).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Mời vào kế hoạch (2)" }));
    expect(await screen.findByRole("dialog", { name: "Mời vào kế hoạch" })).toBeTruthy();
    await waitFor(() => expect(mocks.dayOptions).toHaveBeenCalledTimes(1));
  });

  it("keeps nội bộ first and flips the name order from the Nhân viên header", async () => {
    mocks.roster.mockResolvedValue({ status: "success", data: [{ id: "s", name: "An", kind: "SeasonalWorker", zoneIds: [] }, { id: ids.lan, name: "Lan", kind: "Staff", zoneIds: [ids.zone] }, { id: ids.minh, name: "Minh", kind: "Staff", zoneIds: [ids.zone] }] });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Theo nhân viên" }));
    const sort = await screen.findByRole("button", { name: /Nhân viên, tên đang xếp A đến Z/ });
    const names = () => screen.getAllByRole("rowheader").map((cell) => cell.textContent?.replace(/Thời vụ|Nội bộ/, ""));
    expect(names()).toEqual(["Lan", "Minh", "An"]);
    expect(sort.closest("th")!.getAttribute("aria-sort")).toBe("ascending");
    fireEvent.click(sort);
    expect(names()).toEqual(["Minh", "Lan", "An"]);
    expect(sort.closest("th")!.getAttribute("aria-sort")).toBe("descending");
  });

  it("selects a cell with Ctrl+click without the toggle", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Theo nhân viên" }));
    fireEvent.click(await screen.findByRole("button", { name: cellName("Lan") }), { ctrlKey: true });
    expect(screen.getByText("Đã chọn 1 ô")).toBeTruthy();
    expect(mocks.dayOptions).not.toHaveBeenCalled();
  });

  it("shows a person on the plans they are invited to or confirmed on, and opens the plan from the chip", async () => {
    mocks.detail.mockResolvedValue({ status: "success", data: { ...plan(), outsiders: [], members: [{ id: "m1", employeeId: ids.lan, name: "Lan", code: "NV01", state: "Invited" }] } });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: "Theo nhân viên" }));
    const chip = await screen.findByRole("button", { name: `Lan, ${weekdayLabels[column]} ${formatVietnameseDate(today)}: KNL000001, Thả giống, đã mời` });
    fireEvent.click(chip);
    await waitFor(() => expect(mocks.detail).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("dialog", { name: "Kế hoạch KNL000001" })).toBeTruthy();
  });
});
