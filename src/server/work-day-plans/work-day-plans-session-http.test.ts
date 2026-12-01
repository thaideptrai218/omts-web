import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn(), application: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { resolved, environment } from "../employees/__tests__/employee-fixture";
import { handleWorkDayPlans } from "./work-day-plans-http";

const plan = "122bb318-a72e-49aa-a8d7-a6169f889007", member = "222bb318-a72e-49aa-a8d7-a6169f889008", session = "322bb318-a72e-49aa-a8d7-a6169f889009";
function setup(permissions: [string, string][], subject = "Staff") {
  for (const [key, value] of Object.entries(environment)) vi.stubEnv(key, value);
  gateway.resolve.mockResolvedValue(resolved());
  gateway.application.mockResolvedValue({ status: "ready", context: { identity: { subjectType: subject }, permissions: { functionPermissions: permissions.map(([functionCode, action]) => ({ functionCode, action })) } } });
}
const get = (query: string) => new Request(`https://web.example.test/api/work-day-plans?${query}`);
const post = (body: unknown) => new Request("https://web.example.test/api/work-day-plans", { method: "POST", headers: { Origin: "https://web.example.test", "X-OMTS-Request": "web", "Content-Type": "application/json" }, body: JSON.stringify(body) });
const view = { id: session, planId: plan, planCode: "KNL000123", action: "CheckIn", openedAt: "2026-12-02T06:00:00+07:00", expiresAt: "2026-12-02T06:15:00+07:00", closedAt: null, isOpen: true, openedBy: "Nguyễn Văn A",
  locationSource: "Browser", accuracyMeters: 12, radiusMeters: 150, requireLocation: true, memberCount: 5, scannedCount: 1, secretField: "never" };
const code = { planId: plan, planCode: "KNL000123", action: "CheckIn", code: "OMTS-PLAN.x", expiresAt: "2026-12-02T06:00:30+07:00", lifetimeSeconds: 30, sessionId: session, sessionExpiresAt: view.expiresAt };
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("work-day plans BFF: attendance sessions", () => {
  it("reads the open session of a plan for one action and passes on only the fields the screen knows", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({
      session: view, code, scanned: [{ scanAttemptId: member, employeeId: member, code: "NV001", name: "Lan", at: "2026-12-02T06:01:00+07:00", distanceMeters: 35, deviceHash: "secret" }],
      refused: [{ scanAttemptId: session, employeeId: plan, code: "NV002", name: "Bảo", phoneNumber: "0912", at: "2026-12-02T06:02:00+07:00", reasonCode: "TOO_FAR", reason: "Quá xa điểm điểm danh", distanceMeters: 820 }],
    }));
    const response = await handleWorkDayPlans(get(`action=session-current&id=${plan}&attendanceAction=CheckIn`));
    expect(response.status).toBe(200);
    const data = (await response.json()).data;
    expect(data.session).toMatchObject({ locationSource: "Browser", scannedCount: 1 });
    expect(JSON.stringify(data)).not.toContain("secret");
    expect(data.refused[0]).toMatchObject({ reasonCode: "TOO_FAR", distanceMeters: 820 });
    const url = new URL(String(fetcher.mock.calls[0][0]));
    expect(url.pathname).toBe(`/api/work-day-plans/${plan}/attendance-sessions/current`);
    expect(url.searchParams.get("action")).toBe("CheckIn");
    for (const query of [`action=session-current&id=${plan}`, `action=session-current&id=${plan}&attendanceAction=Evil`, `action=session-current&id=nope&attendanceAction=CheckIn`, `action=session-current&attendanceAction=CheckIn`]) {
      expect((await handleWorkDayPlans(get(query))).status, query).toBe(400);
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("answers a plan with no open session as the API did (404), so the screen offers to open one", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ title: "MSG-GEN-03" }, { status: 404 }));
    expect((await handleWorkDayPlans(get(`action=session-current&id=${plan}&attendanceAction=CheckOut`))).status).toBe(404);
  });

  it("opens a session with the position of the browser and checks the answer", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ session: view, code }, { status: 201 })).mockResolvedValueOnce(Response.json({ nonsense: true }, { status: 201 }));
    const here = { lat: 10.01, lng: 106.2, accuracy: 12.5 };
    expect((await handleWorkDayPlans(post({ action: "session-open", id: plan, body: { action: "CheckIn", browserLocation: here } }))).status).toBe(200);
    const [url, init] = fetcher.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe(`/api/work-day-plans/${plan}/attendance-sessions`);
    expect((init as RequestInit).method).toBe("POST");
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ action: "CheckIn", browserLocation: here });
    expect((await handleWorkDayPlans(post({ action: "session-open", id: plan, body: { action: "CheckIn" } }))).status).toBe(502);
    for (const bad of [{ action: "Evil" }, { action: "CheckIn", browserLocation: { lat: 91, lng: 0 } }, { action: "CheckIn", browserLocation: { lat: 1, lng: 181 } }, { action: "CheckIn", token: "x" },
      { action: "CheckIn", browserLocation: { lat: 1, lng: 1, extra: true } }]) {
      expect((await handleWorkDayPlans(post({ action: "session-open", id: plan, body: bad }))).status, JSON.stringify(bad)).toBe(400);
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("extends and closes a session, and records a person by hand with an optional reason", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const answer = { id: plan, code: "KNL000123", kind: "Other", status: "InProgress", workDate: "2026-12-02", zone: { id: member, code: "KV01", name: "Khu 1" }, responsible: { id: member, name: "A" }, requiredPeople: 2,
      staffing: { required: 2, confirmed: 2, outsiders: 0, present: 2, missing: 0, invited: 0, full: true }, allowed: { canEdit: true, canCancel: true, canComplete: true, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false }, rowVersion: "v2" };
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(view)).mockResolvedValueOnce(Response.json({ ...view, isOpen: false, closedAt: "2026-12-02T06:10:00+07:00" }))
      .mockResolvedValueOnce(Response.json(answer)).mockResolvedValueOnce(Response.json(answer));
    expect((await handleWorkDayPlans(post({ action: "session-extend", id: plan, sessionId: session }))).status).toBe(200);
    expect((await handleWorkDayPlans(post({ action: "session-close", id: plan, sessionId: session }))).status).toBe(200);
    expect((await handleWorkDayPlans(post({ action: "member-check-in", id: plan, memberId: member, body: { reason: "Điện thoại hỏng" } }))).status).toBe(200);
    expect((await handleWorkDayPlans(post({ action: "member-check-out", id: plan, memberId: member, body: {} }))).status).toBe(200);
    expect(fetcher.mock.calls.map((call) => [(call[1] as RequestInit).method, new URL(String(call[0])).pathname])).toEqual([
      ["POST", `/api/work-day-plans/${plan}/attendance-sessions/${session}/extend`], ["POST", `/api/work-day-plans/${plan}/attendance-sessions/${session}/close`],
      ["POST", `/api/work-day-plans/${plan}/members/${member}/check-in`], ["POST", `/api/work-day-plans/${plan}/members/${member}/check-out`],
    ]);
    expect(JSON.parse(String((fetcher.mock.calls[2][1] as RequestInit).body))).toEqual({ reason: "Điện thoại hỏng" });
    expect((await handleWorkDayPlans(post({ action: "session-extend", id: plan, sessionId: "nope" }))).status).toBe(400);
    expect((await handleWorkDayPlans(post({ action: "member-check-in", id: plan, memberId: member, body: { reason: "x".repeat(501) } }))).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("needs WORK_ASSIGNMENTS View for every session call", async () => {
    setup([["ATTENDANCE", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(view));
    expect((await handleWorkDayPlans(get(`action=session-current&id=${plan}&attendanceAction=CheckIn`))).status).toBe(403);
    expect((await handleWorkDayPlans(post({ action: "session-close", id: plan, sessionId: session }))).status).toBe(403);
    expect((await handleWorkDayPlans(post({ action: "member-check-in", id: plan, memberId: member, body: {} }))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("hands the reason of a refusal to the screen: no position, a session already open, and the reason a hand record needs", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ title: "MSG-GEN-09", detail: "Cần có vị trí để mở điểm danh.", reasonCode: "LOCATION_REQUIRED", sessionId: session, hidden: "x" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ title: "MSG-GEN-01", detail: "Nhập lý do.", field: "Reason" }, { status: 400 }));
    const refused = await handleWorkDayPlans(post({ action: "session-open", id: plan, body: { action: "CheckIn" } }));
    expect(refused.status).toBe(409);
    expect((await refused.json()).problem).toEqual({ reasonCode: "LOCATION_REQUIRED", message: "Cần có vị trí để mở điểm danh." });
    const reason = await handleWorkDayPlans(post({ action: "member-check-in", id: plan, memberId: member, body: {} }));
    expect(reason.status).toBe(400);
    expect((await reason.json()).problem).toMatchObject({ field: "Reason" });
  });
});
