// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ sessionCurrent: vi.fn(), openSession: vi.fn(), extendSession: vi.fn(), closeSession: vi.fn(), recordMember: vi.fn() }));
vi.mock("@/features/work-day-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/work-day-plans/repository")>()), planRepository: mocks }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { businessToday } from "@/features/operations/ui";
import type { SessionLive, WorkDayPlan } from "@/features/work-day-plans/contracts";
import { useAttendanceLauncher } from "./use-attendance-launcher";

const ids = { plan: "50000000-0000-4000-8000-000000000001", session: "60000000-0000-4000-8000-000000000001" };
const plan = (patch: object = {}) => ({ id: ids.plan, code: "KNL000123", status: "Locked", workDate: businessToday(), responsible: { id: "acc-1", name: "A" }, rowVersion: "v1", members: [], allowed: { canTakeAttendance: true }, ...patch }) as unknown as WorkDayPlan;
const session = { id: ids.session, planId: ids.plan, planCode: "KNL000123", action: "CheckIn", openedAt: "2026-12-02T06:00:00+07:00", expiresAt: "2099-12-02T06:15:00+07:00", closedAt: null, isOpen: true, openedBy: "A",
  locationSource: "Browser", accuracyMeters: 10, radiusMeters: 150, requireLocation: true, memberCount: 0, scannedCount: 0 };
const code = { planId: ids.plan, planCode: "KNL000123", action: "CheckIn", code: "OMTS-PLAN.x", expiresAt: "2099-12-02T06:00:30+07:00", lifetimeSeconds: 30, sessionId: ids.session, sessionExpiresAt: session.expiresAt };
const live = { session, code, scanned: [], refused: [] } as unknown as SessionLive;
const ok = (data: unknown) => ({ status: "success", data });
const failure = (httpStatus: number, problem?: object, code = "MSG-GEN-09") => ({ status: "error", httpStatus, code, uncertain: false, ...(problem ? { problem } : {}) });

function Harness({ value }: { value: WorkDayPlan }) {
  const launcher = useAttendanceLauncher(value, vi.fn());
  return <div>{launcher.buttons}{launcher.dialog}{launcher.error && <p role="alert">{launcher.error}</p>}</div>;
}
const view = (value: WorkDayPlan = plan()) => render(<ToastProvider><Harness value={value} /></ToastProvider>);

type Place = { coords: { latitude: number; longitude: number; accuracy: number } } | { code: number };
function stubGeolocation(place: Place) {
  const getCurrentPosition = vi.fn((success: (position: unknown) => void, failure: (error: unknown) => void) => { if ("coords" in place) success(place); else failure({ ...place, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }); });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition } });
  return getCurrentPosition;
}

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  mocks.sessionCurrent.mockResolvedValue(failure(404, undefined, "MSG-GEN-03"));
});
afterEach(() => { cleanup(); Reflect.deleteProperty(navigator, "geolocation"); });

describe("Điểm danh vào and Điểm danh ra of a plan", () => {
  it("shows both buttons to the person in charge of a locked plan on its day", () => {
    view();
    expect(screen.getByRole("button", { name: "Điểm danh vào" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Điểm danh ra" })).toBeTruthy();
  });

  it("shows them for a plan in progress, and not to someone the API does not allow", () => {
    view(plan({ status: "InProgress" }));
    expect(screen.getByRole("button", { name: "Điểm danh ra" })).toBeTruthy();
    cleanup();
    view(plan({ status: "InProgress", allowed: { canTakeAttendance: false } }));
    expect(screen.queryByRole("button", { name: "Điểm danh vào" })).toBeNull();
  });

  it("hides them before the lock, after the plan ended and on another day", () => {
    for (const patch of [{ status: "Ready" }, { status: "Completed" }, { status: "Cancelled" }, { workDate: "2020-01-01" }]) {
      view(plan(patch));
      expect(screen.queryByRole("button", { name: /Điểm danh/ }), JSON.stringify(patch)).toBeNull();
      cleanup();
    }
  });

  it("shows a session that is already open without asking for the position", async () => {
    const geolocation = stubGeolocation({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
    mocks.sessionCurrent.mockResolvedValue(ok(live));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    expect(await screen.findByRole("dialog", { name: /Điểm danh vào · KNL000123/ })).toBeTruthy();
    expect(mocks.openSession).not.toHaveBeenCalled();
    expect(geolocation).not.toHaveBeenCalled();
    expect(mocks.sessionCurrent).toHaveBeenCalledWith(ids.plan, "CheckIn");
  });

  it("explains why the position is asked, takes it from the browser and opens the session with it", async () => {
    const geolocation = stubGeolocation({ coords: { latitude: 10.01, longitude: 106.2, accuracy: 12.34 } });
    mocks.openSession.mockResolvedValue(ok({ session, code }));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh ra" }));
    expect((await screen.findByText(/Hệ thống lấy vị trí của thiết bị này làm nơi điểm danh/)).textContent).toContain("Trình duyệt sẽ hỏi quyền vị trí");
    expect(geolocation).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(mocks.openSession).toHaveBeenCalledWith(ids.plan, "CheckOut", { lat: 10.01, lng: 106.2, accuracy: 12.3 }));
    expect(await screen.findByRole("img", { name: "Mã QR điểm danh KNL000123" })).toBeTruthy();
  });

  it("opens nothing when the explanation is declined", async () => {
    const geolocation = stubGeolocation({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    fireEvent.click(await screen.findByRole("button", { name: "Quay lại" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Điểm danh vào" }) as HTMLButtonElement).disabled).toBe(false));
    expect(geolocation).not.toHaveBeenCalled();
    expect(mocks.openSession).not.toHaveBeenCalled();
  });

  it("tells a person who refused the position how to allow it, when the cooperative needs one", async () => {
    stubGeolocation({ code: 1 });
    mocks.openSession.mockResolvedValue(failure(409, { reasonCode: "LOCATION_REQUIRED", message: "Cần vị trí." }));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Trình duyệt đã chặn vị trí");
    expect(mocks.openSession).toHaveBeenCalledWith(ids.plan, "CheckIn", undefined);
    expect(screen.queryByRole("img", { name: /Mã QR/ })).toBeNull();
  });

  it("opens without a position when the cooperative asks for none", async () => {
    stubGeolocation({ code: 2 });
    mocks.openSession.mockResolvedValue(ok({ session: { ...session, locationSource: null, accuracyMeters: null, requireLocation: false }, code }));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect(await screen.findByText("Không dùng vị trí")).toBeTruthy();
  });

  it("says so when the browser has no way to give a position", async () => {
    mocks.openSession.mockResolvedValue(failure(409, { reasonCode: "LOCATION_REQUIRED" }));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect((await screen.findByRole("alert")).textContent).toContain("không hỗ trợ lấy vị trí");
  });

  it("shows the session that is already open when the API says another was opened meanwhile", async () => {
    stubGeolocation({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
    mocks.sessionCurrent.mockResolvedValueOnce(failure(404, undefined, "MSG-GEN-03")).mockResolvedValue(ok(live));
    mocks.openSession.mockResolvedValue(failure(409, { reasonCode: "SESSION_ALREADY_OPEN" }));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect(await screen.findByRole("dialog", { name: /Điểm danh vào · KNL000123/ })).toBeTruthy();
  });

  it("tells a person who scanned too often to wait, and that Zalo did not answer, in Vietnamese", async () => {
    mocks.sessionCurrent.mockResolvedValue(failure(429, undefined, "TOO_MANY_REQUESTS"));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    expect((await screen.findByRole("alert")).textContent).toContain("đợi một phút");
    mocks.sessionCurrent.mockResolvedValue(failure(503, undefined, "MSG04"));
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Zalo) chưa trả lời"));
  });

  it("shows the API's own refusal, such as a plan that is not locked yet", async () => {
    mocks.sessionCurrent.mockResolvedValue(failure(409, { reasonCode: "PLAN_NOT_LOCKED", planCode: "KNL000123" }));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Điểm danh vào" }));
    expect((await screen.findByRole("alert")).textContent).toContain("KNL000123 chưa chốt lịch");
    expect(mocks.openSession).not.toHaveBeenCalled();
  });
});
