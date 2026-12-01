import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn(), application: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { resolved, environment } from "../employees/__tests__/employee-fixture";
import { handleAttendanceSheet } from "./attendance-sheet-http";

const id = "122bb318-a72e-49aa-a8d7-a6169f889007", other = "222bb318-a72e-49aa-a8d7-a6169f889008";
function setup(permissions: [string, string][], subject = "Staff") {
  for (const [key, value] of Object.entries(environment)) vi.stubEnv(key, value);
  gateway.resolve.mockResolvedValue(resolved());
  gateway.application.mockResolvedValue({ status: "ready", context: { identity: { subjectType: subject }, permissions: { functionPermissions: permissions.map(([functionCode, action]) => ({ functionCode, action })) } } });
}
const get = (query: string) => new Request(`https://web.example.test/api/attendance-sheet?${query}`);
const post = (body: unknown) => new Request("https://web.example.test/api/attendance-sheet", { method: "POST", headers: { Origin: "https://web.example.test", "X-OMTS-Request": "web", "Content-Type": "application/json" }, body: JSON.stringify(body) });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });

const card = {
  key: "k1", employeeId: id, date: "2026-12-02", planId: other, planCode: "KNL000123", planKind: "Other", job: "Dọn bè", status: "Complete", cong: 1, minutes: 240,
  checkInAt: "2026-12-02T06:15:00+07:00", checkOutAt: null, checkInMethod: "QR", checkOutMethod: null,
  checkInEvidence: { scanAttemptId: id, accepted: true, at: "2026-12-02T06:15:00+07:00", distanceMeters: 35, locationSource: "Browser", deviceLabel: "#a1b2c3", sessionOpenedBy: "Nguyễn Văn A", sessionId: other, reasonCode: null, deviceHash: "secret" },
  checkOutEvidence: null, suspicious: true, refusedScans: [{ id: other, at: "2026-12-02T06:10:00+07:00", action: "CheckIn", reasonCode: "TOO_FAR", reason: "Quá xa nơi điểm danh", distanceMeters: 820, deviceLabel: "#d4e5f6" }],
};

describe("attendance sheet BFF: scan evidence and location settings", () => {
  it("asks for the suspicious people only when the screen says so, and passes on the evidence of each card without anything else", async () => {
    setup([["ATTENDANCE", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ from: "2026-12-01", to: "2026-12-07", awaitingRequests: 0,
      employees: [{ id, code: "NV001", name: "Lan", type: "Staff", days: [{ date: "2026-12-02", cards: [card], cong: 1, minutes: 240, status: "Complete" }], cong: 1, minutes: 240, hours: 4 }] }));
    const response = await handleAttendanceSheet(get("action=sheet&from=2026-12-01&to=2026-12-07&suspiciousOnly=true"));
    expect(response.status).toBe(200);
    const sent = (await response.json()).data.employees[0].days[0].cards[0];
    expect(sent).toMatchObject({ checkInMethod: "QR", suspicious: true, checkInEvidence: { distanceMeters: 35, locationSource: "Browser", deviceLabel: "#a1b2c3" }, refusedScans: [{ reasonCode: "TOO_FAR", distanceMeters: 820 }] });
    expect(JSON.stringify(sent)).not.toContain("secret");
    expect(new URL(String(fetcher.mock.calls[0][0])).searchParams.get("suspiciousOnly")).toBe("true");
    expect((await handleAttendanceSheet(get("action=sheet&from=2026-12-01&to=2026-12-07&suspiciousOnly=yes"))).status).toBe(400);
  });

  it("shows the scan a request was sent from", async () => {
    setup([["ATTENDANCE", "View"]]);
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json([{ id, employeeId: other, employeeName: "Bảo", type: "MissedCheckIn", from: "2026-12-02", to: "2026-12-02", requestedTime: "06:15", reason: "Tôi có mặt", statusId: 3801, status: "Chờ duyệt",
      sentAt: "2026-12-02T06:20:00+07:00", rowVersion: "v1", plans: [], scan: { scanAttemptId: other, planId: id, planCode: "KNL000123", at: "2026-12-02T06:15:00+07:00", distanceMeters: 820, reasonCode: "TOO_FAR", reason: "Quá xa nơi điểm danh", locationSource: "Zalo", deviceLabel: "#a1", deviceHash: "secret" } }]));
    const response = await handleAttendanceSheet(get("action=requests&statusId=3801"));
    const row = (await response.json()).data[0];
    expect(row.scan).toMatchObject({ distanceMeters: 820, reasonCode: "TOO_FAR", locationSource: "Zalo" });
    expect(JSON.stringify(row)).not.toContain("secret");
  });

  it("reads and saves the location settings for the Owner only, within the limits of the API", async () => {
    const settings = { radiusMeters: 150, gpsAllowanceMeters: 50, sessionMinutes: 15, requireLocation: true, rowVersion: "AAAA" };
    setup([["ATTENDANCE", "View"], ["ATTENDANCE", "Edit"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ ...settings, settings, message: "Saved", messageCode: "MSG-GEN-05" }));
    expect((await handleAttendanceSheet(get("action=location-settings"))).status).toBe(403);
    expect((await handleAttendanceSheet(post({ action: "location-settings", body: { ...settings, rowVersion: "AAAA" } }))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();

    setup([], "CooperativeOwner");
    const read = await handleAttendanceSheet(get("action=location-settings"));
    expect(read.status).toBe(200);
    expect((await read.json()).data).toEqual(settings);
    const saved = await handleAttendanceSheet(post({ action: "location-settings", body: { radiusMeters: 200, gpsAllowanceMeters: 80, sessionMinutes: 30, requireLocation: false, rowVersion: "AAAA" } }));
    expect(saved.status).toBe(200);
    expect((await saved.json()).data.settings).toEqual(settings);
    const [url, init] = fetcher.mock.calls[1];
    expect(new URL(String(url)).pathname).toBe("/api/attendance-location-settings");
    expect((init as RequestInit).method).toBe("PUT");
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ radiusMeters: 200, gpsAllowanceMeters: 80, sessionMinutes: 30, requireLocation: false, rowVersion: "AAAA" });
    for (const bad of [{ radiusMeters: 9 }, { radiusMeters: 5001 }, { sessionMinutes: 0 }, { sessionMinutes: 240 }, { gpsAllowanceMeters: -1 }, { gpsAllowanceMeters: 101 }, { radiusMeters: 150.5 }, { extra: 1 }]) {
      expect((await handleAttendanceSheet(post({ action: "location-settings", body: { radiusMeters: 150, gpsAllowanceMeters: 50, sessionMinutes: 15, requireLocation: true, rowVersion: "AAAA", ...bad } }))).status, JSON.stringify(bad)).toBe(400);
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("tells the screen which field of the settings the API refused", async () => {
    setup([], "CooperativeOwner");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ title: "MSG-GEN-01", detail: "Bán kính không hợp lệ.", field: "Radius" }, { status: 400 }));
    const response = await handleAttendanceSheet(post({ action: "location-settings", body: { radiusMeters: 150, gpsAllowanceMeters: 50, sessionMinutes: 15, requireLocation: true, rowVersion: "AAAA" } }));
    expect(response.status).toBe(400);
    expect((await response.json()).problem).toMatchObject({ field: "Radius" });
  });
});
