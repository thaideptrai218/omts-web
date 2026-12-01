// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ToastProvider } from "@/components/ui/toast-provider";

const mocks = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), options: vi.fn(), subjectType: "CooperativeOwner" }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read: mocks.read, write: mocks.write }) }));
vi.mock("@/features/attendance-sheet/repository", async (original) => ({ ...(await original<typeof import("@/features/attendance-sheet/repository")>()), sheetRepository: { locationSettings: () => Promise.resolve({ status: "success", data: { radiusMeters: 150, gpsAllowanceMeters: 50, sessionMinutes: 15, requireLocation: true, rowVersion: "LLLL" } }) } }));
vi.mock("@/features/operations/lookups", () => ({ loadOptions: (...args: unknown[]) => mocks.options(...args) }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: mocks.subjectType }, permissions: { functionPermissions: [] } }) }));
import { businessToday } from "@/features/operations/ui";
import { StaffSettingsScreen } from "./staff-settings-screen";

const zoneId = "11111111-1111-4111-8111-111111111111";
const shiftId = "22222222-2222-4222-8222-222222222222";
const tiers = [{ fromMinutes: 75, toMinutes: 165, shifts: 0.5 }, { fromMinutes: 165, toMinutes: 255, shifts: 1 }, { fromMinutes: 255, toMinutes: 345, shifts: 1.5 }, { fromMinutes: 345, toMinutes: null, shifts: 2 }];
const version = { effectiveFrom: "2026-08-01", breakStart: "11:30:00", breakEnd: "12:30:00", roundingUnit: "Minutes15", hoursCounted: "Actual", tiers };
const overview = { current: version, versions: [version], rowVersion: "AAAA" };
const shift = { id: shiftId, name: "Sáng", start: "06:00:00", end: "12:00:00", endsNextDay: false, durationMinutes: 360, breakMinutes: 30, checkInFrom: "05:00:00", checkInTo: "07:00:00", zones: [], isActive: true, inUse: false, rowVersion: "SSSS" };
const night = { ...shift, id: "33333333-3333-4333-8333-333333333333", name: "Đêm", start: "22:00:00", end: "06:00:00", endsNextDay: true, durationMinutes: 480, inUse: true };

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.subjectType = "CooperativeOwner";
  mocks.options.mockResolvedValue({ status: "success", data: [{ id: zoneId, code: "KV01", name: "Khu 1", statusId: 101 }] });
  mocks.read.mockImplementation((action: string) => Promise.resolve({ status: "success", data: action === "settings" ? overview : action === "work-shifts" ? [shift, night] : { requirePlan: true } }));
  mocks.write.mockImplementation((action: string) => Promise.resolve({ status: "success", data: action === "settings" ? { settings: { ...overview, rowVersion: "BBBB" }, message: "Saved", messageCode: "MSG-GEN-05" } : action === "shift-delete" ? { done: true } : { workShift: shift, message: "Saved", messageCode: "MSG-GEN-05" } }));
});
afterEach(cleanup);
const open = () => render(<ToastProvider><StaffSettingsScreen /></ToastProvider>);

describe("Thiết lập nhân viên", () => {
  it("lists the attendance rows like the KiotViet page, with no menu of its own beside the settings sidebar", async () => {
    open();
    await screen.findByText("Quy đổi giờ làm ra công");
    expect(screen.queryByRole("navigation", { name: "Thiết lập nhân viên" })).toBeNull();
    expect(screen.getByRole("button", { name: /Ca làm việc/ }).textContent).toContain("2 ca");
    for (const title of ["Cách tính giờ", "Nghỉ giữa giờ (việc không chọn ca)", "Làm tròn giờ làm", "Chấm công không cần KNL"]) expect(screen.getByText(title)).toBeTruthy();
    expect((screen.getByRole("radio", { name: /Giờ làm thực tế/ }) as HTMLInputElement).checked).toBe(true);
    // The server's setting is shown as a state, with no control that looks editable.
    expect(screen.queryByRole("switch", { name: "Chấm công không cần KNL" })).toBeNull();
    // The settings of the attendance by QR and position sit below, with their own save bar.
    expect(await screen.findByText("Điểm danh bằng mã QR và vị trí")).toBeTruthy();
    expect((screen.getByLabelText("Bán kính điểm danh (m)") as HTMLInputElement).value).toBe("150");
  });

  it("works the example box through the table that is on screen", async () => {
    open();
    await screen.findByText("Quy đổi giờ làm ra công");
    // In 05:30, out 11:10, break 30 minutes: 5 giờ 10 phút, which the rows hold at 1,5 công.
    expect(screen.getByText("Vào 05:30, ra 11:10, nghỉ 30 phút → làm 5 giờ 10 phút → 1,5 công")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Mức 3: số công"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Mức 4: số công"), { target: { value: "2.5" } });
    expect(screen.getByText(/→ 2 công$/)).toBeTruthy();
  });

  it("saves the table, how the hours count and the break from the chosen date, after a confirmation", async () => {
    open();
    await screen.findByText("Quy đổi giờ làm ra công");
    expect(screen.queryByRole("button", { name: "Lưu" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Giờ trong ca/ }));
    fireEvent.click(screen.getByRole("button", { name: "Thêm mức quy đổi" }));
    expect(screen.getByLabelText("Mức 5: số công")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalled());
    const [action, body] = mocks.write.mock.calls[0];
    expect(action).toBe("settings");
    expect(body).toMatchObject({ effectiveFrom: businessToday(), breakStart: "11:30:00", breakEnd: "12:30:00", roundingUnit: "Minutes15", hoursCounted: "InsideShift", rowVersion: "AAAA" });
    expect(body.tiers).toHaveLength(5);
    expect(body.tiers[3]).toEqual({ fromMinutes: 345, toMinutes: 405, shifts: 2 });
    expect(body.tiers[4]).toEqual({ fromMinutes: 405, toMinutes: null, shifts: 2.5 });
    expect(mocks.write.mock.calls[0][2].safeParse({ settings: overview, message: "Saved", messageCode: "MSG-GEN-05" }).success).toBe(true);
  });

  it("refuses a table whose công do not grow, without sending anything", async () => {
    open();
    await screen.findByText("Quy đổi giờ làm ra công");
    fireEvent.change(screen.getByLabelText("Mức 2: số công"), { target: { value: "0.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(await screen.findByText(/Số công phải là bội của 0,5/)).toBeTruthy();
    expect(mocks.write).not.toHaveBeenCalled();
  });

  it("opens the list of shifts and deletes only a shift no plan uses", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Ca làm việc/ }));
    const table = await screen.findByRole("table");
    expect(within(table).getByText("06:00 - 12:00")).toBeTruthy();
    expect(within(table).getByText("22:00 - 06:00 (hôm sau)")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Xóa ca Đêm" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Xóa ca Sáng" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalledWith("shift-delete", {}, expect.anything(), shiftId));
  });

  it("turns a shift off with its own version", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Ca làm việc/ }));
    fireEvent.click(await screen.findByRole("switch", { name: "Ca Sáng đang hoạt động" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalled());
    const [action, body, , id] = mocks.write.mock.calls[0];
    expect([action, id]).toEqual(["shift-change", shiftId]);
    expect(body).toMatchObject({ name: "Sáng", start: "06:00", end: "12:00", breakMinutes: 30, checkInFrom: "05:00", checkInTo: "07:00", isActive: false, rowVersion: "SSSS" });
  });

  it("adds a shift with its check-in window following the hours until it is typed", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Ca làm việc/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Thêm ca làm việc" }));
    fireEvent.change(screen.getByLabelText("Tên ca *"), { target: { value: "Chiều" } });
    fireEvent.change(screen.getByLabelText("Giờ bắt đầu ca"), { target: { value: "13:00" } });
    fireEvent.change(screen.getByLabelText("Giờ kết thúc ca"), { target: { value: "17:00" } });
    expect(screen.getByText(/4 giờ/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("checkbox", { name: /KV01/ }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.write).toHaveBeenCalled());
    const [action, body] = mocks.write.mock.calls[0];
    expect(action).toBe("shift-create");
    expect(body).toEqual({ name: "Chiều", start: "13:00", end: "17:00", breakMinutes: 0, checkInFrom: "12:00", checkInTo: "17:00", zoneIds: [zoneId], isActive: true });
  });

  it("is for the Cooperative Owner only", async () => {
    mocks.subjectType = "Staff";
    open();
    expect(await screen.findByText(/Chỉ Chủ hợp tác xã/)).toBeTruthy();
    expect(mocks.read).not.toHaveBeenCalled();
  });
});
