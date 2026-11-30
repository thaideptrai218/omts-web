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

describe("attendance sheet BFF", () => {
  it("reads the sheet with the zones and search it lists, and refuses anything else", async () => {
    setup([["ATTENDANCE", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ from: "2026-11-23", to: "2026-11-29", employees: [], awaitingRequests: 2 }));
    const response = await handleAttendanceSheet(get(`action=sheet&from=2026-11-23&to=2026-11-29&zoneIds=${id},${other}&search=an`));
    expect(response.status).toBe(200);
    expect((await response.json()).data.awaitingRequests).toBe(2);
    const url = new URL(String(fetcher.mock.calls[0][0]));
    expect(url.pathname).toBe("/api/attendance/sheet");
    expect(url.searchParams.getAll("zoneIds")).toEqual([id, other]);
    for (const query of ["action=sheet&from=2026-11-23", "action=sheet&from=23/11/2026&to=2026-11-29", "action=sheet&from=2026-11-23&to=2026-11-29&zoneIds=nope", "action=sheet&from=2026-11-23&to=2026-11-29&evil=1", "action=other",
      "action=history&employeeId=nope&day=2026-11-23", "action=requests&statusId=1", "action=requests&types=Evil"]) {
      expect((await handleAttendanceSheet(get(query))).status, query).toBe(400);
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("needs ATTENDANCE View to read and ATTENDANCE Edit to write", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json([]));
    expect((await handleAttendanceSheet(get("action=requests"))).status).toBe(403);
    setup([["ATTENDANCE", "View"]]);
    expect((await handleAttendanceSheet(post({ action: "clear", body: { employeeId: id, date: "2026-11-23" } }))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("forwards a marked card as a PUT and the bulk and review calls as POSTs, with the answers checked", async () => {
    setup([["ATTENDANCE", "Edit"]]);
    const fetcher = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ message: "Attendance saved.", messageCode: "MSG-GEN-05" }))
      .mockResolvedValueOnce(Response.json({ message: "Attendance saved.", messageCode: "MSG-GEN-05" }))
      .mockResolvedValueOnce(Response.json([{ id, ok: true, message: "Đã duyệt.", messageCode: null }]))
      .mockResolvedValueOnce(Response.json({ nonsense: true }));
    expect((await handleAttendanceSheet(post({ action: "mark", body: { employeeId: id, date: "2026-11-23", planId: other, mark: "Present", checkIn: "07:00", checkOut: "11:00", reason: null } }))).status).toBe(200);
    expect((await handleAttendanceSheet(post({ action: "mark-bulk", body: { items: [{ employeeId: id, date: "2026-11-23", planId: null }], checkIn: "07:00", checkOut: null } }))).status).toBe(200);
    expect((await handleAttendanceSheet(post({ action: "review", body: { items: [{ id, rowVersion: "v1" }], approved: true } }))).status).toBe(200);
    expect((await handleAttendanceSheet(post({ action: "clear", body: { employeeId: id, date: "2026-11-23" } }))).status).toBe(502);
    expect(fetcher.mock.calls.map((call) => [(call[1] as RequestInit).method, new URL(String(call[0])).pathname])).toEqual([
      ["PUT", "/api/attendance/cards"], ["POST", "/api/attendance/cards/bulk"], ["POST", "/api/attendance/requests/review"], ["POST", "/api/attendance/cards/clear"],
    ]);
    // A time that is not HH:mm, or too many cards, never reaches the API.
    expect((await handleAttendanceSheet(post({ action: "mark", body: { employeeId: id, date: "2026-11-23", mark: "Present", checkIn: "7h" } }))).status).toBe(400);
    expect((await handleAttendanceSheet(post({ action: "mark-bulk", body: { items: [], checkIn: "07:00" } }))).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("hands the API's own words for a refusal to the screen", async () => {
    setup([["ATTENDANCE", "Edit"]]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ code: "MSG-GEN-09", detail: "Nhân viên còn làm kế hoạch khác trong ngày.", reasonCode: "SHARED_WITH_ANOTHER_PLAN" }, { status: 409 }));
    const response = await handleAttendanceSheet(post({ action: "clear", body: { employeeId: id, date: "2026-11-23" } }));
    expect(response.status).toBe(409);
    expect((await response.json()).problem).toMatchObject({ message: "Nhân viên còn làm kế hoạch khác trong ngày." });
  });
});
