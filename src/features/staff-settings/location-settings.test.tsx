// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ locationSettings: vi.fn(), saveLocationSettings: vi.fn() }));
vi.mock("@/features/attendance-sheet/repository", async (original) => ({ ...(await original<typeof import("@/features/attendance-sheet/repository")>()), sheetRepository: mocks }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { LocationSettingsSection, locationDraftProblem } from "./location-settings";

const settings = { radiusMeters: 150, gpsAllowanceMeters: 50, sessionMinutes: 15, requireLocation: true, rowVersion: "AAAA" };
const view = () => render(<ToastProvider><LocationSettingsSection /></ToastProvider>);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.locationSettings.mockResolvedValue({ status: "success", data: settings });
  mocks.saveLocationSettings.mockResolvedValue({ status: "success", data: { settings: { ...settings, radiusMeters: 200, rowVersion: "BBBB" }, message: "Saved", messageCode: "MSG-GEN-05" } });
});
afterEach(cleanup);

describe("limits of the location settings", () => {
  it("accepts a radius of 10 to 5000 m, a GPS allowance of 0 to 100 m and 1 to 239 minutes, whole numbers only", () => {
    expect(locationDraftProblem("150", "15")).toBeUndefined();
    expect(locationDraftProblem("10", "1")).toBeUndefined();
    expect(locationDraftProblem("5000", "239", "100")).toBeUndefined();
    expect(locationDraftProblem("150", "15", "0")).toBeUndefined();
    expect(locationDraftProblem("150", "15", "101")).toContain("Sai số GPS");
    expect(locationDraftProblem("150", "15", "")).toContain("Sai số GPS");
    expect(locationDraftProblem("9", "15")).toContain("Bán kính");
    expect(locationDraftProblem("5001", "15")).toContain("Bán kính");
    expect(locationDraftProblem("1.5", "15")).toContain("Bán kính");
    expect(locationDraftProblem("", "15")).toContain("Bán kính");
    expect(locationDraftProblem("150", "0")).toContain("Thời gian phiên");
    expect(locationDraftProblem("150", "240")).toContain("Thời gian phiên");
  });
});

describe("Điểm danh bằng mã QR và vị trí", () => {
  it("shows the radius, the minutes of a session and whether a position is required, with no save bar until something changes", async () => {
    view();
    expect((await screen.findByLabelText("Bán kính điểm danh (m)") as HTMLInputElement).value).toBe("150");
    expect((screen.getByLabelText("Thời gian một phiên (phút)") as HTMLInputElement).value).toBe("15");
    expect((screen.getByLabelText("Cộng sai số GPS (m)") as HTMLInputElement).value).toBe("50");
    expect(screen.getByText("Cộng sai số GPS (phiên mở bằng Zalo)")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Bắt buộc có vị trí" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole("button", { name: "Lưu" })).toBeNull();
  });

  it("saves the changes with the version it read, then reads the settings again", async () => {
    view();
    fireEvent.change(await screen.findByLabelText("Bán kính điểm danh (m)"), { target: { value: "200" } });
    fireEvent.change(screen.getByLabelText("Thời gian một phiên (phút)"), { target: { value: "30" } });
    fireEvent.change(screen.getByLabelText("Cộng sai số GPS (m)"), { target: { value: "80" } });
    fireEvent.click(screen.getByRole("switch", { name: "Bắt buộc có vị trí" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(mocks.saveLocationSettings).toHaveBeenCalledWith({ radiusMeters: 200, gpsAllowanceMeters: 80, sessionMinutes: 30, requireLocation: false, rowVersion: "AAAA" }));
    expect(await screen.findByText("Đã lưu thiết lập điểm danh bằng vị trí.")).toBeTruthy();
    await waitFor(() => expect(mocks.locationSettings).toHaveBeenCalledTimes(2));
  });

  it("refuses a radius out of range before anything is sent", async () => {
    view();
    fireEvent.change(await screen.findByLabelText("Bán kính điểm danh (m)"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Bán kính phải từ 10 đến 5000 m.");
    expect(mocks.saveLocationSettings).not.toHaveBeenCalled();
  });

  it("shows the field the API refused", async () => {
    mocks.saveLocationSettings.mockResolvedValue({ status: "error", httpStatus: 400, uncertain: false, code: "MSG-GEN-01", problem: { field: "Session minutes" } });
    view();
    fireEvent.change(await screen.findByLabelText("Thời gian một phiên (phút)"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Số phút của phiên");
    expect((screen.getByLabelText("Thời gian một phiên (phút)") as HTMLInputElement).value).toBe("20");
  });

  it("drops the changes on Bỏ qua", async () => {
    view();
    fireEvent.change(await screen.findByLabelText("Bán kính điểm danh (m)"), { target: { value: "300" } });
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect((screen.getByLabelText("Bán kính điểm danh (m)") as HTMLInputElement).value).toBe("150");
    expect(screen.queryByRole("button", { name: "Lưu" })).toBeNull();
  });

  it("offers to read the settings again when they cannot be read", async () => {
    mocks.locationSettings.mockResolvedValueOnce({ status: "error", httpStatus: 503, uncertain: false });
    view();
    fireEvent.click(await screen.findByRole("button", { name: "Tải lại thiết lập điểm danh bằng vị trí" }));
    expect(await screen.findByLabelText("Bán kính điểm danh (m)")).toBeTruthy();
  });
});
