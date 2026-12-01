// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ sessionCurrent: vi.fn(), extendSession: vi.fn(), closeSession: vi.fn(), recordMember: vi.fn() }));
vi.mock("@/features/work-day-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/work-day-plans/repository")>()), planRepository: mocks }));
import { ToastProvider } from "@/components/ui/toast-provider";
import type { SessionLive, WorkDayPlan } from "@/features/work-day-plans/contracts";
import { AttendanceSessionDialog } from "./attendance-session-dialog";

const ids = { plan: "50000000-0000-4000-8000-000000000001", session: "60000000-0000-4000-8000-000000000001" };
const emp = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;
const NOW = Date.parse("2026-12-02T06:00:00+07:00");
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
const member = (n: number, name: string, patch: object = {}) => ({ id: `20000000-0000-4000-8000-00000000000${n}`, employeeId: emp(n), code: `NV00${n}`, name, state: "Accepted", ...patch });
const plan = (patch: object = {}) => ({ id: ids.plan, code: "KNL000123", status: "Locked", workDate: "2026-12-02", rowVersion: "v1", members: [member(1, "Lan"), member(2, "Bảo"), member(3, "Cúc"), member(4, "Dũng", { state: "Declined" })], ...patch }) as unknown as WorkDayPlan;
const session = (patch: object = {}) => ({ id: ids.session, planId: ids.plan, planCode: "KNL000123", action: "CheckIn", openedAt: iso(0), expiresAt: iso(15 * 60_000), closedAt: null, isOpen: true, openedBy: "Trần Quản Lý",
  locationSource: "Browser", accuracyMeters: 12, radiusMeters: 150, gpsAllowanceMeters: 50, allowedMeters: 162, canExtend: true, requireLocation: true, memberCount: 3, scannedCount: 1, ...patch });
const code = (patch: object = {}) => ({ planId: ids.plan, planCode: "KNL000123", action: "CheckIn", code: "OMTS-PLAN.abc.def.IN.1764630000.mac", expiresAt: iso(30_000), lifetimeSeconds: 30, sessionId: ids.session, sessionExpiresAt: iso(15 * 60_000), ...patch });
const live = (patch: object = {}): SessionLive => ({
  session: session(), code: code(),
  scanned: [{ scanAttemptId: "s1", employeeId: emp(1), code: "NV001", name: "Lan", at: iso(60_000), distanceMeters: 35 }],
  refused: [{ scanAttemptId: "s2", employeeId: emp(2), code: "NV002", name: "Bảo", phoneNumber: null, at: iso(90_000), reasonCode: "TOO_FAR", reason: "Quá xa nơi điểm danh", distanceMeters: 820 }],
  ...patch,
}) as SessionLive;
const answer = (data: unknown) => ({ status: "success", data });
const failure = (httpStatus: number, problem?: object, code = "MSG-GEN-09") => ({ status: "error", httpStatus, code, uncertain: false, ...(problem ? { problem } : {}) });
const onPlan = vi.fn(), onClose = vi.fn();
const view = (first: SessionLive = live(), current: WorkDayPlan = plan()) => render(<ToastProvider><AttendanceSessionDialog plan={current} action="CheckIn" first={first} onPlan={onPlan} onClose={onClose} /></ToastProvider>);
const list = (name: string) => within(screen.getByRole("region", { name }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true, now: NOW });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.sessionCurrent.mockResolvedValue(answer(live()));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("full-screen attendance session", () => {
  it("shows the QR with its ring, the time left, the source of the position, and the three lists", () => {
    view();
    const dialog = screen.getByRole("dialog", { name: /Điểm danh vào · KNL000123/ });
    expect(within(dialog).getByRole("img", { name: "Mã QR điểm danh KNL000123" })).toBeTruthy();
    expect(within(dialog).getByRole("timer").getAttribute("aria-label")).toMatch(/Mã đổi sau \d+ giây/);
    expect(within(dialog).getByText("Vị trí trình duyệt · sai số 12 m")).toBeTruthy();
    expect(within(dialog).getByText("15:00")).toBeTruthy();
    expect(within(dialog).getByText(/quét trong khoảng 162 m/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Đã quét/ }).textContent).toContain("1/3");
    expect(list("Đã quét").getByText("Lan")).toBeTruthy();
    expect(list("Đã quét").getByText(/cách 35 m/)).toBeTruthy();
    expect(list("Bị từ chối").getByText("Bảo")).toBeTruthy();
    expect(list("Bị từ chối").getByText(/Quá xa nơi điểm danh · cách 820 m/)).toBeTruthy();
    // Bảo is listed once, under the refusals; Dũng declined and is not on the screen at all.
    expect(list("Chưa quét").getByText("Cúc")).toBeTruthy();
    expect(list("Chưa quét").queryByText("Bảo")).toBeNull();
    expect(screen.queryByText("Dũng")).toBeNull();
  });

  it("reads the session again every few seconds: a new scan appears and the code is the new one", async () => {
    view();
    mocks.sessionCurrent.mockResolvedValue(answer(live({
      session: session({ scannedCount: 2 }), code: code({ code: "OMTS-PLAN.second", expiresAt: iso(35_000) }),
      scanned: [{ scanAttemptId: "s3", employeeId: emp(3), code: "NV003", name: "Cúc", at: iso(100_000), distanceMeters: 12 }, { scanAttemptId: "s1", employeeId: emp(1), code: "NV001", name: "Lan", at: iso(60_000), distanceMeters: 35 }],
    })));
    await tick(5200);
    expect(mocks.sessionCurrent).toHaveBeenCalledWith(ids.plan, "CheckIn", expect.anything());
    expect(list("Đã quét").getByText("Cúc")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Đã quét/ }).textContent).toContain("2/3");
    expect(list("Chưa quét").queryByText("Cúc")).toBeNull();
  });

  it("warns when the connection is lost and goes on reading", async () => {
    view();
    mocks.sessionCurrent.mockResolvedValue(failure(0));
    await tick(5200);
    expect(screen.getByRole("alert").textContent).toContain("Mất kết nối");
    mocks.sessionCurrent.mockResolvedValue(answer(live()));
    await tick(5200);
    expect(screen.queryByText(/Mất kết nối/)).toBeNull();
  });

  it("says the session is closed when the API no longer has it, and keeps the last lists", async () => {
    view();
    mocks.sessionCurrent.mockResolvedValue(failure(404, undefined, "MSG-GEN-03"));
    await tick(5200);
    expect(screen.getByText("Phiên đã đóng. Mã không còn dùng được.")).toBeTruthy();
    expect(screen.queryByRole("img", { name: /Mã QR/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Gia hạn" })).toBeNull();
    expect(list("Đã quét").getByText("Lan")).toBeTruthy();
    const calls = mocks.sessionCurrent.mock.calls.length;
    await tick(12_000);
    expect(mocks.sessionCurrent).toHaveBeenCalledTimes(calls);
  });

  it("extends the session and reads it at once", async () => {
    view();
    mocks.extendSession.mockResolvedValue(answer(session({ expiresAt: iso(30 * 60_000) })));
    fireEvent.click(screen.getByRole("button", { name: "Gia hạn" }));
    await waitFor(() => expect(mocks.extendSession).toHaveBeenCalledWith(ids.plan, ids.session));
    expect(await screen.findByText("Đã gia hạn phiên điểm danh.")).toBeTruthy();
    await tick(10);
    await waitFor(() => expect(mocks.sessionCurrent).toHaveBeenCalled());
  });

  it("does not offer to extend a session that already ran 4 hours, and shows the API's refusal of an extension", async () => {
    view(live({ session: session({ expiresAt: iso(4 * 3600_000), canExtend: false }) }));
    expect((screen.getByRole("button", { name: "Gia hạn" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/đã đủ 4 giờ/)).toBeTruthy();
    cleanup();
    view();
    mocks.extendSession.mockResolvedValue(failure(409, { reasonCode: "SESSION_TOO_LONG", message: "Phiên điểm danh đã kéo dài tối đa 4 giờ. Hãy đóng phiên rồi mở phiên mới." }));
    fireEvent.click(screen.getByRole("button", { name: "Gia hạn" }));
    expect(await screen.findByText("Phiên điểm danh đã kéo dài tối đa 4 giờ. Hãy đóng phiên rồi mở phiên mới.")).toBeTruthy();
  });

  it("closes the session after a confirmation, and the code is gone", async () => {
    view();
    mocks.closeSession.mockResolvedValue(answer(session({ isOpen: false, closedAt: iso(120_000) })));
    fireEvent.click(screen.getByRole("button", { name: "Đóng phiên" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.closeSession).toHaveBeenCalledWith(ids.plan, ids.session));
    expect(await screen.findByText("Phiên đã đóng. Mã không còn dùng được.")).toBeTruthy();
    expect(screen.queryByRole("img", { name: /Mã QR/ })).toBeNull();
  });

  it("follows the server, not the clock of the browser, on whether the session is open", () => {
    // The end time has passed on this clock, but the API still says the session is open and gives a code: the QR stays.
    view(live({ session: session({ expiresAt: iso(-60_000) }) }));
    expect(screen.getByRole("img", { name: "Mã QR điểm danh KNL000123" })).toBeTruthy();
  });

  it("offers to extend or close a session that ended without being closed", () => {
    view(live({ session: session({ isOpen: false, expiresAt: iso(-1000), canExtend: false }), code: null }));
    expect(screen.getByText("Phiên đã hết hạn. Gia hạn để tiếp tục hoặc đóng phiên.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gia hạn" })).toBeTruthy();
    expect((screen.getByRole("button", { name: "Đóng phiên" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("img", { name: /Mã QR/ })).toBeNull();
  });

  it("records a person who has not scanned by hand after a plain confirmation, and drops them from the list", async () => {
    view();
    const updated = plan({ rowVersion: "v2", members: [member(1, "Lan"), member(2, "Bảo"), member(3, "Cúc", { checkInAt: iso(200_000), checkInMethod: "Manual" })] });
    mocks.recordMember.mockResolvedValue(answer(updated));
    fireEvent.click(screen.getByRole("button", { name: "Ghi tay cho Cúc" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.recordMember).toHaveBeenCalledWith(ids.plan, member(3, "Cúc").id, "CheckIn", undefined));
    expect(await screen.findByText("Đã ghi tay giờ vào cho Cúc.")).toBeTruthy();
    await waitFor(() => expect(list("Chưa quét").queryByText("Cúc")).toBeNull());
    // The screen behind gets the new plan only when the box closes.
    expect(onPlan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Quay lại kế hoạch" }));
    expect(onPlan).toHaveBeenCalledWith(updated);
    expect(onClose).toHaveBeenCalled();
  });

  it("asks for a reason before recording a person whose scan was refused, and sends it", async () => {
    view();
    mocks.recordMember.mockResolvedValue(answer(plan({ members: [member(1, "Lan"), member(2, "Bảo", { checkInAt: iso(300_000) })] })));
    fireEvent.click(screen.getByRole("button", { name: "Ghi tay cho Bảo" }));
    const agree = await screen.findByRole("button", { name: "Đồng ý" });
    expect((agree as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Nhân viên có lần quét bị từ chối \(Quá xa nơi điểm danh\)/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Lý do"), { target: { value: "Điện thoại hết pin" } });
    fireEvent.click(agree);
    await waitFor(() => expect(mocks.recordMember).toHaveBeenCalledWith(ids.plan, member(2, "Bảo").id, "CheckIn", "Điện thoại hết pin"));
    await waitFor(() => expect(list("Bị từ chối").queryByText("Bảo")).toBeNull());
  });

  it("asks for the reason and repeats the call when the API wants one the screen did not know of", async () => {
    view();
    mocks.recordMember.mockResolvedValueOnce(failure(400, { field: "Reason" }, "MSG-GEN-01")).mockResolvedValueOnce(answer(plan({ members: [member(3, "Cúc", { checkInAt: iso(1) })] })));
    fireEvent.click(screen.getByRole("button", { name: "Ghi tay cho Cúc" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    const reason = await screen.findByLabelText("Lý do");
    fireEvent.change(reason, { target: { value: "Quét không được" } });
    fireEvent.click(screen.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.recordMember).toHaveBeenCalledTimes(2));
    expect(mocks.recordMember.mock.calls[0][3]).toBeUndefined();
    expect(mocks.recordMember.mock.calls[1][3]).toBe("Quét không được");
  });

  it("shows why a hand record was refused and leaves the person in the list", async () => {
    view();
    mocks.recordMember.mockResolvedValue(failure(409, { reasonCode: "SESSION_CLOSED", message: "Kế hoạch đã hoàn thành." }));
    fireEvent.click(screen.getByRole("button", { name: "Ghi tay cho Cúc" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect(await screen.findByText("Phiên điểm danh đã đóng. Hãy mở phiên mới.")).toBeTruthy();
    expect(list("Chưa quét").getByText("Cúc")).toBeTruthy();
  });
});
