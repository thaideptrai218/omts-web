// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { FunctionPermission } from "@/features/access/domain/function-permission";

const mocks = vi.hoisted(() => ({
  sheet: vi.fn(), planPeople: vi.fn(), history: vi.fn(), mark: vi.fn(), markMany: vi.fn(), clear: vi.fn(), move: vi.fn(), requests: vi.fn(), review: vi.fn(),
  subjectType: "CooperativeOwner", grants: [] as FunctionPermission[],
}));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), sheetRepository: mocks }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subjectType }, permissions: { functionPermissions: mocks.grants } }) }));
vi.mock("@/features/work-day-plans/plan-dialog", () => ({ WorkDayPlanDialog: ({ planId, onClose }: { planId?: string; onClose(): void }) => <div role="dialog" aria-label="Kế hoạch mở"><span>plan {planId}</span><button type="button" onClick={onClose}>Đóng kế hoạch</button></div> }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { businessToday } from "@/features/operations/ui";
import { AttendanceSheetScreen } from "./attendance-sheet-screen";

const ids = { an: "10000000-0000-4000-8000-000000000001", binh: "10000000-0000-4000-8000-000000000002", plan: "50000000-0000-4000-8000-000000000001", plan2: "50000000-0000-4000-8000-000000000002", zone: "30000000-0000-4000-8000-000000000001", request: "70000000-0000-4000-8000-000000000001" };
const today = businessToday();
const card = (patch: object = {}) => ({
  key: `${ids.an}:${today}:plan`, employeeId: ids.an, date: today, planId: ids.plan, planCode: "KNL000001", planKind: "Harvest", job: "Thu hoạch", raftCode: "B03", zoneId: ids.zone, shiftName: "Sáng", planNote: "Mang găng tay",
  plannedStart: `${today}T07:00:00+07:00`, plannedEnd: `${today}T23:59:00+07:00`, checkInAt: null, checkOutAt: null, status: "NotChecked", cong: 0, minutes: 0, ...patch,
});
const employee = (cards: object[], patch: object = {}) => ({
  id: ids.an, code: "NV001", name: "Nguyễn Văn An", type: "Staff", phoneNumber: null, photoUrl: null, days: [{ date: today, cards, cong: 1.5, minutes: 360, status: "NotChecked" }], cong: 1.5, minutes: 360, hours: 6, ...patch,
});
const sheet = (people: object[], awaiting = 0) => ({ status: "success", data: { from: today, to: today, employees: people, awaitingRequests: awaiting } });
const renderScreen = () => render(<ToastProvider><AttendanceSheetScreen /></ToastProvider>);
const saved = { status: "success", data: { message: "Đã lưu.", messageCode: "MSG-GEN-05" } };

beforeEach(() => {
  vi.resetAllMocks(); mocks.subjectType = "CooperativeOwner"; mocks.grants = [];
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.sheet.mockResolvedValue(sheet([employee([card()])], 3));
  mocks.planPeople.mockResolvedValue({ status: "success", data: [{ employeeId: ids.an, code: "NV001", name: "Nguyễn Văn An", state: "Accepted" }, { employeeId: ids.binh, code: "NV002", name: "Trần Bình", state: "Accepted" }] });
  mocks.history.mockResolvedValue({ status: "success", data: [{ id: ids.request, at: `${today}T01:00:00Z`, action: "Attendance.CheckedIn", actionLabel: "Chấm công vào", method: "QrCode", methodLabel: "QR", by: "Quản lý", role: "Quản lý vùng", content: "Vào 08:00" }] });
  mocks.mark.mockResolvedValue(saved); mocks.markMany.mockResolvedValue(saved); mocks.clear.mockResolvedValue(saved); mocks.move.mockResolvedValue(saved);
  mocks.requests.mockResolvedValue({ status: "success", data: [] });
  mocks.review.mockResolvedValue({ status: "success", data: [{ id: ids.request, ok: true, message: "Đã duyệt.", messageCode: null }] });
});
afterEach(cleanup);

describe("Bảng chấm công", () => {
  it("lists the people with a card per plan, its status, and the total and the legend", async () => {
    renderScreen();
    expect(await screen.findByText("Nguyễn Văn An")).toBeTruthy();
    expect(screen.getByRole("button", { name: "KNL000001" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Chưa chấm công: Nguyễn Văn An, KNL000001/ })).toBeTruthy();
    expect(screen.getByText("1,5 công")).toBeTruthy();
    expect(screen.getByText("Nghỉ có phép / không phép")).toBeTruthy();
    expect(screen.getByLabelText("3 yêu cầu chờ duyệt").textContent).toBe("3");
    const query = mocks.sheet.mock.calls[0][0] as { from: string; to: string };
    expect(query.from <= today && today <= query.to).toBe(true);
  });

  it("shows only the công of the day in the month view", async () => {
    const done = employee([card({ status: "Complete", cong: 1.5 })]);
    mocks.sheet.mockResolvedValue(sheet([{ ...done, days: [{ ...done.days[0], status: "Complete" }] }]));
    renderScreen();
    await screen.findByText("Nguyễn Văn An");
    fireEvent.change(screen.getByRole("combobox", { name: "Xem theo" }), { target: { value: "month" } });
    expect(await screen.findByRole("button", { name: /Đủ vào-ra/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Đủ vào-ra/ }).textContent).toBe("1,5");
    expect((mocks.sheet.mock.calls.at(-1)![0] as { from: string }).from.endsWith("-01")).toBe(true);
  });

  it("opens a card, prefilled from the plan, and saves worked with its times", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    expect(within(dialog).getByText("Mang găng tay")).toBeTruthy();
    expect(within(dialog).getByText("Sáng (07:00 – 23:59)")).toBeTruthy();
    expect((within(dialog).getByLabelText("Vào") as HTMLInputElement).value).toBe("07:00");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(mocks.mark).toHaveBeenCalled());
    expect(mocks.mark.mock.calls[0][0]).toMatchObject({ employeeId: ids.an, date: today, planId: ids.plan, mark: "Present", checkIn: "07:00", reason: null });
  });

  it("asks for a reason when a time differs from the plan's, then saves with it", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    fireEvent.change(within(dialog).getByLabelText("Vào"), { target: { value: "0730" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(await within(dialog).findByText(/Nhập lý do/)).toBeTruthy();
    expect(mocks.mark).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByRole("textbox", { name: /Lý do sửa giờ/ }), { target: { value: "Xe trễ" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(mocks.mark).toHaveBeenCalled());
    expect(mocks.mark.mock.calls[0][0]).toMatchObject({ checkIn: "07:30", reason: "Xe trễ" });
  });

  it("marks leave with a substitute from the plan and no hours", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "Nghỉ có phép" }));
    await waitFor(() => expect(mocks.planPeople).toHaveBeenCalledWith(ids.plan, expect.anything()));
    expect(within(dialog).queryByLabelText("Vào")).toBeNull();
    const choice = await waitFor(() => { const element = within(dialog).getByRole("combobox", { name: /Người làm thay/ }) as HTMLSelectElement; expect([...element.options].some((option) => option.value === ids.binh)).toBe(true); return element; });
    fireEvent.change(choice, { target: { value: ids.binh } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(mocks.mark).toHaveBeenCalled());
    expect(mocks.mark.mock.calls[0][0]).toMatchObject({ mark: "ExcusedLeave", checkIn: null, checkOut: null, substituteEmployeeId: ids.binh });
  });

  it("shows the history of the day on its tab", async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    fireEvent.click(within(dialog).getByRole("tab", { name: "Lịch sử chấm công" }));
    expect(await within(dialog).findByText("Chấm công vào")).toBeTruthy();
    expect(within(dialog).getByText("QR")).toBeTruthy();
    expect(within(dialog).getByText("Vào 08:00")).toBeTruthy();
  });

  it("moves the rest of the day to another plan of the same day", async () => {
    const first = card({ checkInAt: `${today}T00:00:00Z`, status: "Missing" });
    const second = card({ key: `${ids.an}:${today}:plan2`, planId: ids.plan2, planCode: "KNL000002", job: "Ươm giống", raftCode: null, status: "Upcoming" });
    mocks.sheet.mockResolvedValue(sheet([employee([first, second])]));
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chấm công thiếu: Nguyễn Văn An, KNL000001/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Chuyển sang KNL khác" }));
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Kế hoạch" }), { target: { value: ids.plan2 } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Chuyển" }));
    await waitFor(() => expect(mocks.move).toHaveBeenCalled());
    expect(mocks.move.mock.calls[0][0]).toMatchObject({ employeeId: ids.an, date: today, toPlanId: ids.plan2 });
  });

  it("ticks cards in Chọn mode and marks them together, with a remove icon for each in the list", async () => {
    renderScreen();
    await screen.findByText("Nguyễn Văn An");
    fireEvent.click(screen.getByRole("button", { name: "Chọn" }));
    fireEvent.click(screen.getByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    fireEvent.click(screen.getByRole("button", { name: /Chấm công hàng loạt \(1\)/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công hàng loạt" });
    expect(within(dialog).getByText("KNL000001 · Thu hoạch · B03")).toBeTruthy();
    expect((within(dialog).getByLabelText("Vào") as HTMLInputElement).value).toBe("07:00");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Lưu/ }));
    await waitFor(() => expect(mocks.markMany).toHaveBeenCalled());
    expect(mocks.markMany.mock.calls[0][0]).toMatchObject({ items: [{ employeeId: ids.an, date: today, planId: ids.plan }], checkIn: "07:00" });
  });

  it("reviews a request: approve asks first, then sends the row version", async () => {
    mocks.requests.mockResolvedValue({ status: "success", data: [{
      id: ids.request, employeeId: ids.an, employeeCode: "NV001", employeeName: "Nguyễn Văn An", phoneNumber: "0901", type: "MissedCheckIn", from: today, to: today, requestedTime: "07:15:00", reason: "Quên điện thoại",
      statusId: 3801, status: "Chờ duyệt", sentAt: `${today}T01:00:00Z`, reviewedAt: null, reviewNote: null, rowVersion: "v7", plans: [{ planId: ids.plan, code: "KNL000001", job: "Thu hoạch", raftCode: "B03" }],
    }] });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Duyệt yêu cầu/ }));
    const dialog = await screen.findByRole("dialog", { name: "Duyệt yêu cầu" });
    expect(await within(dialog).findByText("Chấm công vào")).toBeTruthy();
    expect(within(dialog).getByText(/Quên điện thoại/)).toBeTruthy();
    expect(within(dialog).getByText(/KNL000001 · Thu hoạch · B03/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Duyệt yêu cầu của Nguyễn Văn An" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.review).toHaveBeenCalled());
    expect(mocks.review.mock.calls[0][0]).toMatchObject({ items: [{ id: ids.request, rowVersion: "v7" }], approved: true });
  });

  it("refuses a rejection without a reason", async () => {
    mocks.requests.mockResolvedValue({ status: "success", data: [{
      id: ids.request, employeeId: ids.an, employeeCode: "NV001", employeeName: "Nguyễn Văn An", phoneNumber: null, type: "Leave", from: today, to: today, requestedTime: null, reason: "Việc nhà",
      statusId: 3801, status: "Chờ duyệt", sentAt: `${today}T01:00:00Z`, reviewedAt: null, reviewNote: null, rowVersion: "v1", plans: [],
    }] });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Duyệt yêu cầu/ }));
    const dialog = await screen.findByRole("dialog", { name: "Duyệt yêu cầu" });
    fireEvent.click(await within(dialog).findByRole("button", { name: "Từ chối yêu cầu của Nguyễn Văn An" }));
    expect((await screen.findByRole("button", { name: "Đồng ý" }) as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.review).not.toHaveBeenCalled();
  });

  it("is read only for a holder of ATTENDANCE View: no select mode and no save", async () => {
    mocks.subjectType = "Staff";
    mocks.grants = [{ functionCode: "ATTENDANCE", action: "View", dataScope: "AssignedZone", scope: { kind: "zones", zoneIds: [ids.zone] } }];
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    expect(screen.queryByRole("button", { name: "Chọn" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Lưu" })).toBeNull();
  });

  it("says so when the account has no ATTENDANCE permission", () => {
    mocks.subjectType = "Staff";
    renderScreen();
    expect(screen.getByRole("alert").textContent).toContain("chưa được cấp quyền");
    expect(mocks.sheet).not.toHaveBeenCalled();
  });
  describe("filter in the search box", () => {
    const people = () => [
      employee([card()]),
      employee([card({ key: `${ids.binh}:${today}:plan`, employeeId: ids.binh, status: "Missing" })], { id: ids.binh, code: "NV002", name: "Trần Bình", type: "SeasonalWorker" }),
    ];
    const openFilter = () => fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));

    it("puts the filter button inside the search box and shows no count while nothing is chosen", async () => {
      mocks.sheet.mockResolvedValue(sheet(people()));
      renderScreen();
      await screen.findByText("Trần Bình");
      const search = screen.getByRole("searchbox", { name: "Tìm nhân viên" });
      expect(search.parentElement?.contains(screen.getByRole("button", { name: "Bộ lọc" }))).toBe(true);
      openFilter();
      const panel = await screen.findByRole("dialog", { name: "Bộ lọc bảng chấm công" });
      expect(within(panel).getByRole("button", { name: "Thời vụ" })).toBeTruthy();
      expect(within(panel).getByRole("checkbox", { name: "Nghỉ" })).toBeTruthy();
      expect((within(panel).getByRole("checkbox", { name: "Chỉ có nghi vấn" }) as HTMLInputElement).checked).toBe(false);
    });

    it("applies the kind and the statuses, shows the count on the button, and resets", async () => {
      mocks.sheet.mockResolvedValue(sheet(people()));
      renderScreen();
      await screen.findByText("Trần Bình");
      openFilter();
      let panel = await screen.findByRole("dialog", { name: "Bộ lọc bảng chấm công" });
      fireEvent.click(within(panel).getByRole("button", { name: "Thời vụ" }));
      fireEvent.click(within(panel).getByRole("checkbox", { name: "Chấm công thiếu" }));
      expect(screen.getByText("Nguyễn Văn An")).toBeTruthy(); // nothing changes before Áp dụng
      fireEvent.click(within(panel).getByRole("button", { name: "Áp dụng" }));
      await waitFor(() => expect(screen.queryByText("Nguyễn Văn An")).toBeNull());
      expect(screen.getByText("Trần Bình")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Bộ lọc, đang lọc 2 mục" })).toBeTruthy();
      expect(mocks.sheet).toHaveBeenCalledTimes(1); // filtered on the loaded sheet, no new call

      fireEvent.click(screen.getByRole("button", { name: /Bộ lọc, đang lọc 2 mục/ }));
      panel = await screen.findByRole("dialog", { name: "Bộ lọc bảng chấm công" });
      fireEvent.click(within(panel).getByRole("button", { name: "Đặt lại" }));
      await waitFor(() => expect(screen.getByText("Nguyễn Văn An")).toBeTruthy());
      expect(screen.getByRole("button", { name: "Bộ lọc" })).toBeTruthy();
    });

    it("says nobody matches when the filter hides everyone", async () => {
      mocks.sheet.mockResolvedValue(sheet(people()));
      renderScreen();
      await screen.findByText("Trần Bình");
      openFilter();
      const panel = await screen.findByRole("dialog", { name: "Bộ lọc bảng chấm công" });
      fireEvent.click(within(panel).getByRole("checkbox", { name: "Đủ vào-ra" }));
      fireEvent.click(within(panel).getByRole("button", { name: "Áp dụng" }));
      expect(await screen.findByText("Không tìm thấy nhân viên phù hợp.")).toBeTruthy();
    });
  });
});
