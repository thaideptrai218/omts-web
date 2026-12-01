// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  sheet: vi.fn(), planPeople: vi.fn(), history: vi.fn(), mark: vi.fn(), markMany: vi.fn(), clear: vi.fn(), move: vi.fn(), requests: vi.fn(), review: vi.fn(),
}));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), sheetRepository: mocks }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("@/features/work-day-plans/plan-dialog", () => ({ WorkDayPlanDialog: () => null }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { businessToday } from "@/features/operations/ui";
import { AttendanceSheetScreen } from "./attendance-sheet-screen";

const ids = { an: "10000000-0000-4000-8000-000000000001", plan: "50000000-0000-4000-8000-000000000001", zone: "30000000-0000-4000-8000-000000000001", scan: "70000000-0000-4000-8000-000000000001", session: "70000000-0000-4000-8000-000000000002" };
const today = businessToday();
const evidence = { scanAttemptId: ids.scan, accepted: true, at: `${today}T06:15:30+07:00`, distanceMeters: 35, locationSource: "Browser", deviceLabel: "#a1b2c3", sessionOpenedBy: "Trần Quản Lý", sessionId: ids.session, reasonCode: null };
const refused = { id: ids.scan, at: `${today}T06:10:00+07:00`, action: "CheckIn", reasonCode: "TOO_FAR", reason: "Quá xa điểm điểm danh", distanceMeters: 820, deviceLabel: "#d4e5f6" };
const card = (patch: object = {}) => ({
  key: `${ids.an}:${today}:plan`, employeeId: ids.an, date: today, planId: ids.plan, planCode: "KNL000001", planKind: "Harvest", job: "Thu hoạch", raftCode: "B03", zoneId: ids.zone, shiftName: null, planNote: null,
  plannedStart: `${today}T06:00:00+07:00`, plannedEnd: `${today}T23:59:00+07:00`, checkInAt: `${today}T06:15:00+07:00`, checkOutAt: null, status: "Missing", cong: 0, minutes: 0, ...patch,
});
const employee = (cards: object[]) => ({ id: ids.an, code: "NV001", name: "Nguyễn Văn An", type: "Staff", phoneNumber: null, photoUrl: null, days: [{ date: today, cards, cong: 0, minutes: 0, status: "Missing" }], cong: 0, minutes: 0, hours: 0 });
const sheet = (cards: object[]) => ({ status: "success", data: { from: today, to: today, employees: [employee(cards)], awaitingRequests: 0 } });
const renderScreen = () => render(<ToastProvider><AttendanceSheetScreen /></ToastProvider>);

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.planPeople.mockResolvedValue({ status: "success", data: [] });
  mocks.history.mockResolvedValue({ status: "success", data: [] });
  mocks.requests.mockResolvedValue({ status: "success", data: [] });
  mocks.mark.mockResolvedValue({ status: "success", data: { message: "Đã lưu.", messageCode: "MSG-GEN-05" } });
});
afterEach(cleanup);

describe("Bảng chấm công: bằng chứng điểm danh QR", () => {
  it("shows how a time was recorded on the card and marks a suspicious card", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ checkInMethod: "QR", checkInEvidence: evidence, suspicious: true, refusedScans: [refused] })]));
    renderScreen();
    const button = await screen.findByRole("button", { name: /Chấm công thiếu: Nguyễn Văn An, KNL000001.*QR, nghi vấn/ });
    expect(within(button).getByText("QR")).toBeTruthy();
    expect(within(button).getByText("Nghi vấn")).toBeTruthy();
  });

  it("shows no marker on a card recorded by hand with nothing refused", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ checkInMethod: "Manual", suspicious: false, refusedScans: [] })]));
    renderScreen();
    const button = await screen.findByRole("button", { name: /Chấm công thiếu: Nguyễn Văn An/ });
    expect(within(button).getByText("Ghi tay")).toBeTruthy();
    expect(within(button).queryByText("Nghi vấn")).toBeNull();
  });

  it("opens the evidence of a suspicious card first: distance, where the position came from, the phone, who opened the session, and the refused scan", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ checkInMethod: "QR", checkInEvidence: evidence, suspicious: true, refusedScans: [refused] })]));
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chấm công thiếu: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    expect(within(dialog).getByRole("tab", { name: "Bằng chứng" }).getAttribute("aria-selected")).toBe("true");
    const entry = within(dialog).getByLabelText("Bằng chứng giờ vào");
    expect(within(entry).getByText("06:15")).toBeTruthy();
    expect(within(entry).getByText("35 m")).toBeTruthy();
    expect(within(entry).getByText(/Trình duyệt \(kém tin cậy/)).toBeTruthy();
    expect(within(entry).getByText("#a1b2c3")).toBeTruthy();
    expect(within(entry).getByText("Trần Quản Lý")).toBeTruthy();
    const scans = within(dialog).getByLabelText("Các lần quét bị từ chối");
    expect(within(scans).getByText("Quá xa điểm điểm danh")).toBeTruthy();
    expect(within(scans).getByText("820 m")).toBeTruthy();
    expect(within(scans).getByText("#d4e5f6")).toBeTruthy();
  });

  it("says a time typed by hand has no scan behind it, and that a request recorded it after a refused scan", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ checkInMethod: "Request", checkInEvidence: { ...evidence, accepted: false, reasonCode: "TOO_FAR" }, checkOutAt: `${today}T11:00:00+07:00`, checkOutMethod: "Manual", suspicious: true, refusedScans: [refused] })]));
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chấm công thiếu: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    expect(within(dialog).getByText(/Yêu cầu của nhân viên sau lần quét bị từ chối \(Quá xa điểm điểm danh\)/)).toBeTruthy();
    expect(within(dialog).getByText("Không có: giờ này không ghi từ lần quét QR.")).toBeTruthy();
  });

  it("needs a reason for a hand record after a refused scan, before anything is sent", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ checkInAt: null, status: "NotChecked", suspicious: true, refusedScans: [refused] })]));
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    fireEvent.click(within(dialog).getByRole("tab", { name: "Chấm công" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect((await within(dialog).findAllByText("Nhập lý do ghi tay vì nhân viên có lần quét bị từ chối.")).length).toBeGreaterThan(0);
    expect(mocks.mark).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText(/Lý do ghi tay/), { target: { value: "Điện thoại hết pin" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(mocks.mark).toHaveBeenCalled());
    expect(mocks.mark.mock.calls[0][0]).toMatchObject({ mark: "Present", reason: "Điện thoại hết pin" });
  });

  it("shows the 400 of the API when it asks for a reason the form did not expect", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ checkInAt: null, status: "NotChecked" })]));
    mocks.mark.mockResolvedValue({ status: "error", httpStatus: 400, uncertain: false, code: "MSG-GEN-01", problem: { field: "Reason" } });
    renderScreen();
    fireEvent.click(await screen.findByRole("button", { name: /Chưa chấm công: Nguyễn Văn An/ }));
    const dialog = await screen.findByRole("dialog", { name: "Chấm công" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(await within(dialog).findByText(/Nhập lý do: giờ khác giờ của kế hoạch, hoặc nhân viên này có lần quét bị từ chối/)).toBeTruthy();
  });

  it("filters to the suspicious people from the filter popover and asks the server for them", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ checkInMethod: "QR", suspicious: true, refusedScans: [refused] })]));
    renderScreen();
    await screen.findByText("Nguyễn Văn An");
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Chỉ có nghi vấn" }));
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(mocks.sheet.mock.calls.at(-1)![0]).toMatchObject({ suspiciousOnly: true }));
    expect(screen.getByRole("button", { name: /Bộ lọc, đang lọc 1 mục/ })).toBeTruthy();
  });

  it("marks a month cell of a suspicious day", async () => {
    mocks.sheet.mockResolvedValue(sheet([card({ status: "Complete", suspicious: true, refusedScans: [refused] })]));
    renderScreen();
    await screen.findByText("Nguyễn Văn An");
    fireEvent.change(screen.getByRole("combobox", { name: "Xem theo" }), { target: { value: "month" } });
    expect((await screen.findByTitle(/nghi vấn/)).getAttribute("data-suspicious")).toBe("true");
  });

  it("reads the scan evidence of a request before it is approved", async () => {
    mocks.sheet.mockResolvedValue(sheet([card()]));
    mocks.requests.mockResolvedValue({ status: "success", data: [{
      id: ids.scan, employeeId: ids.an, employeeCode: "NV001", employeeName: "Nguyễn Văn An", phoneNumber: null, type: "MissedCheckIn", from: today, to: today, requestedTime: "06:15:00", reason: "Tôi có mặt nhưng quét không được",
      statusId: 3801, status: "Chờ duyệt", sentAt: `${today}T06:20:00+07:00`, reviewedAt: null, reviewNote: null, rowVersion: "v1", plans: [],
      scan: { scanAttemptId: ids.scan, planId: ids.plan, planCode: "KNL000001", at: `${today}T06:15:00+07:00`, distanceMeters: 820, reasonCode: "TOO_FAR", reason: "Quá xa điểm điểm danh", locationSource: "Zalo", deviceLabel: "#a1b2c3" },
    }, {
      id: ids.session, employeeId: ids.an, employeeCode: "NV001", employeeName: "Trần Bình", phoneNumber: null, type: "Leave", from: today, to: today, requestedTime: null, reason: "Nghỉ ốm",
      statusId: 3801, status: "Chờ duyệt", sentAt: `${today}T06:21:00+07:00`, reviewedAt: null, reviewNote: null, rowVersion: "v1", plans: [], scan: null,
    }] });
    renderScreen();
    await screen.findByText("Nguyễn Văn An");
    fireEvent.click(screen.getByRole("button", { name: /Duyệt yêu cầu/ }));
    const evidenceRows = await screen.findAllByTestId("request-scan-evidence");
    expect(evidenceRows).toHaveLength(1);
    expect(evidenceRows[0].textContent).toContain("Quá xa điểm điểm danh");
    expect(evidenceRows[0].textContent).toContain("cách điểm điểm danh 820 m");
    expect(evidenceRows[0].textContent).toContain("vị trí: Zalo");
    expect(evidenceRows[0].textContent).toContain("thiết bị #a1b2c3");
  });
});
