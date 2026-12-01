import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn(), application: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { resolved, environment } from "../employees/__tests__/employee-fixture";
import { handleWorkDayPlans } from "./work-day-plans-http";

const id = "122bb318-a72e-49aa-a8d7-a6169f889007", other = "222bb318-a72e-49aa-a8d7-a6169f889008", third = "322bb318-a72e-49aa-a8d7-a6169f889009";
function setup(permissions: [string, string][], subject = "Staff") {
  for (const [key, value] of Object.entries(environment)) vi.stubEnv(key, value);
  gateway.resolve.mockResolvedValue(resolved());
  gateway.application.mockResolvedValue({ status: "ready", context: { identity: { subjectType: subject }, permissions: { functionPermissions: permissions.map(([functionCode, action]) => ({ functionCode, action })) } } });
}
const get = (query: string) => new Request(`https://web.example.test/api/work-day-plans?${query}`);
const post = (body: unknown) => new Request("https://web.example.test/api/work-day-plans", { method: "POST", headers: { Origin: "https://web.example.test", "X-OMTS-Request": "web", "Content-Type": "application/json" }, body: JSON.stringify(body) });
const plan = {
  id, code: "KNL000001", kind: "Seeding", status: "Staffing", workDate: "2026-11-30", startsAt: "2026-11-30T07:00:00+07:00", expectedEndAt: null, zone: { id: other, code: "KV01", name: "Khu 1" },
  raft: { id: third, code: "B01" }, nurseryBatch: null, harvestPlan: null, responsible: { id: other, name: "Quản lý" }, createdBy: "Hải", requiredPeople: 5,
  staffing: { required: 5, confirmed: 3, outsiders: 1, present: 4, missing: 1, invited: 2, full: false }, note: null, completedAt: null, cancelledAt: null, cancelReason: null,
  allowed: { canEdit: true, canCancel: true, canComplete: false, canStaff: true, canSetRequiredPeople: true, canPayOutsiders: false }, createdAt: "2026-11-29T01:00:00+07:00", rowVersion: "v1",
};
const body = { kind: "Seeding", code: null, workDate: "2026-11-30", startsAt: "2026-11-30T07:00:00+07:00", expectedEndAt: null, zoneId: null, raftId: third, nurseryBatchId: null, responsibleAccountId: null, requiredPeople: 5, note: null, clientOperationId: other };
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("work-day plans BFF", () => {
  it("lists the plans of a period for the zones of the header, forwarding only the filters it knows", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json([plan]));
    const response = await handleWorkDayPlans(get(`action=plans&from=2026-11-23&to=2026-11-29&zoneIds=${id},${other}&kind=Seeding&status=Staffing`));
    expect(response.status).toBe(200);
    expect((await response.json()).data[0]).toMatchObject({ code: "KNL000001", staffing: { present: 4 }, allowed: { canStaff: true } });
    const url = new URL(String(fetcher.mock.calls[0][0]));
    expect(url.pathname).toBe("/api/work-day-plans");
    expect(url.searchParams.getAll("zoneIds")).toEqual([id, other]);
    expect(url.searchParams.get("kind")).toBe("Seeding");
    for (const query of ["action=plans&from=2026-11-23", "action=plans&from=23/11/2026&to=2026-11-29", `action=plans&from=2026-11-23&to=2026-11-29&zoneIds=nope`,
      "action=plans&from=2026-11-23&to=2026-11-29&kind=Evil", "action=plans&from=2026-11-23&to=2026-11-29&evil=1", "action=plan&id=nope", "action=other"]) {
      expect((await handleWorkDayPlans(get(query))).status, query).toBe(400);
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("reads a plan and refuses an answer that is another plan or has an unknown status", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(plan)).mockResolvedValueOnce(Response.json({ ...plan, id: other })).mockResolvedValueOnce(Response.json({ ...plan, status: "Weird" }));
    expect((await handleWorkDayPlans(get(`action=plan&id=${id}`))).status).toBe(200);
    expect((await handleWorkDayPlans(get(`action=plan&id=${id}`))).status).toBe(502);
    expect((await handleWorkDayPlans(get(`action=plan&id=${id}`))).status).toBe(502);
  });

  it("keeps the picker reads to who may create: the plans of a day, the people in charge and the availability of employees", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json([]));
    expect((await handleWorkDayPlans(get("action=day-options&date=2026-11-30"))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
    setup([["WORK_ASSIGNMENTS", "Create"]]);
    expect((await handleWorkDayPlans(get(`action=day-options&date=2026-11-30&zoneIds=${id}`))).status).toBe(200);
    expect((await handleWorkDayPlans(get(`action=availability&date=2026-11-30&employeeIds=${id},${other}`))).status).toBe(200);
    expect((await handleWorkDayPlans(get(`action=responsibles&zoneId=${id}`))).status).toBe(200);
    expect(String(fetcher.mock.calls[1][0])).toContain("/api/work-day-plans/availability?date=2026-11-30&employeeIds=");
    expect((await handleWorkDayPlans(get("action=availability&date=2026-11-30"))).status).toBe(400);
    expect((await handleWorkDayPlans(get("action=responsibles"))).status).toBe(400);
  });

  it("reads the seeding options of a zone for who may create, forwarding the zone and the day", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const options = { zoneId: id, hasSeedLots: true, rafts: [{ id: third, code: "B01", canSeed: false, reasonCode: "NO_FREE_LANE", reason: "Bè B01 không còn làn nào để thả giống." }] };
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(options));
    expect((await handleWorkDayPlans(get(`action=seeding-options&zoneId=${id}&date=2026-11-30`))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
    setup([["WORK_ASSIGNMENTS", "Create"]]);
    const response = await handleWorkDayPlans(get(`action=seeding-options&zoneId=${id}&date=2026-11-30`));
    expect(response.status).toBe(200);
    expect((await response.json()).data.rafts[0]).toMatchObject({ canSeed: false, reasonCode: "NO_FREE_LANE" });
    expect(String(fetcher.mock.calls[0][0])).toContain(`/api/work-day-plans/seeding-options?zoneId=${id}&date=2026-11-30`);
    expect((await handleWorkDayPlans(get("action=seeding-options&date=2026-11-30"))).status).toBe(400);
    expect((await handleWorkDayPlans(get(`action=seeding-options&zoneId=${id}`))).status).toBe(400);
  });

  it("lets PAYROLL View read the plans and the unpaid outsider lines, and nothing else", async () => {
    setup([["PAYROLL", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => Response.json(String(input).includes("outsider-hires") ? [] : String(input).endsWith(id) ? plan : [plan]));
    expect((await handleWorkDayPlans(get("action=plans&from=2026-11-23&to=2026-11-29"))).status).toBe(200);
    expect((await handleWorkDayPlans(get(`action=plan&id=${id}`))).status).toBe(200);
    expect((await handleWorkDayPlans(get(`action=outsider-hires&paid=false&zoneIds=${id},${other}`))).status).toBe(200);
    const url = new URL(String(fetcher.mock.calls[2][0]));
    expect(url.pathname).toBe("/api/work-day-plans/outsider-hires");
    expect([url.searchParams.get("paid"), url.searchParams.getAll("zoneIds")]).toEqual(["false", [id, other]]);
    expect((await handleWorkDayPlans(get("action=day-options&date=2026-11-30"))).status).toBe(403);
    expect((await handleWorkDayPlans(get("action=outsider-hires&paid=maybe"))).status).toBe(400);
    setup([["WORK_ASSIGNMENTS", "View"]]);
    expect((await handleWorkDayPlans(get("action=outsider-hires&paid=false"))).status).toBe(403);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("passes the writes to their API calls, with the right method and permission", async () => {
    setup([["WORK_ASSIGNMENTS", "Create"], ["WORK_ASSIGNMENTS", "Edit"], ["WORK_ASSIGNMENTS", "Delete"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(plan));
    const calls: [unknown, string, string][] = [
      [{ action: "create", body }, "POST", "/api/work-day-plans"],
      [{ action: "update", id, body: { ...body, kind: "Harvest", rowVersion: "v1", clientOperationId: undefined } }, "PUT", `/api/work-day-plans/${id}`],
      [{ action: "cancel", id, body: { reason: "Mưa bão" } }, "POST", `/api/work-day-plans/${id}/cancel`],
      [{ action: "complete", id, body: {} }, "POST", `/api/work-day-plans/${id}/complete`],
      [{ action: "lock", id, body: { confirmShort: true, rowVersion: "v1" } }, "POST", `/api/work-day-plans/${id}/lock`],
      [{ action: "unlock", id, body: { rowVersion: "v1" } }, "POST", `/api/work-day-plans/${id}/unlock`],
      [{ action: "confirm-employee", id, body: { employeeId: other, reason: "Gọi điện xác nhận" } }, "POST", `/api/work-day-plans/${id}/members/confirm-employee`],
      [{ action: "invite", id, body: { employeeIds: [other], deadlineMinutes: 15 } }, "POST", `/api/work-day-plans/${id}/invite`],
      [{ action: "confirm", id, memberId: other, body: { reason: "Gọi điện xác nhận", moveExisting: true } }, "POST", `/api/work-day-plans/${id}/members/${other}/confirm`],
      [{ action: "remove-member", id, memberId: other, body: {} }, "POST", `/api/work-day-plans/${id}/members/${other}/remove`],
      [{ action: "required-people", id, body: { requiredPeople: 6 } }, "PUT", `/api/work-day-plans/${id}/required-people`],
      [{ action: "outsider-add", id, body: { people: 2, ratePerSession: 300000 } }, "POST", `/api/work-day-plans/${id}/outsiders`],
      [{ action: "outsider-update", id, outsiderId: other, body: { people: 2, ratePerSession: 300000, rowVersion: "v" } }, "PUT", `/api/work-day-plans/${id}/outsiders/${other}`],
      [{ action: "outsider-remove", id, outsiderId: other }, "DELETE", `/api/work-day-plans/${id}/outsiders/${other}`],
    ];
    for (const [request, method, path] of calls) {
      const before = fetcher.mock.calls.length;
      expect((await handleWorkDayPlans(post(request))).status, JSON.stringify(request)).toBe(200);
      expect(fetcher.mock.calls[before][1]).toMatchObject({ method });
      expect(new URL(String(fetcher.mock.calls[before][0])).pathname).toBe(path);
    }
    expect(JSON.parse(String(fetcher.mock.calls[6][1]?.body))).toEqual({ employeeId: other, reason: "Gọi điện xác nhận" });
    expect(JSON.parse(String(fetcher.mock.calls[8][1]?.body))).toEqual({ reason: "Gọi điện xác nhận", moveExisting: true });
  });

  it("lets only the Owner or a payroll account pay an outsider line, never on a staffing right alone", async () => {
    const pay = { action: "outsider-pay", id, outsiderId: other, body: { method: "BankTransfer", cashAccountId: third } };
    setup([["WORK_ASSIGNMENTS", "Create"], ["WORK_ASSIGNMENTS", "Edit"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(plan));
    expect((await handleWorkDayPlans(post(pay))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
    setup([["PAYROLL", "Create"]]);
    expect((await handleWorkDayPlans(post(pay))).status).toBe(200);
    expect(String(fetcher.mock.calls[0][0])).toContain(`/outsiders/${other}/pay`);
    setup([], "CooperativeOwner");
    expect((await handleWorkDayPlans(post({ ...pay, body: { method: "Cash" } }))).status).toBe(200);
  });

  it("refuses a malformed write before the API", async () => {
    setup([], "CooperativeOwner");
    const fetcher = vi.spyOn(globalThis, "fetch");
    for (const request of [
      { action: "create", body: { ...body, kind: "Harvest" } }, { action: "create", body: { ...body, requiredPeople: 0 } }, { action: "create", body: { ...body, requiredPeople: 501 } },
      { action: "create", body: { ...body, workDate: "30/11/2026" } }, { action: "create", body: { ...body, code: "bad code" } }, { action: "create", body: { ...body, clientOperationId: "x" } },
      { action: "create", body: { ...body, evil: 1 } }, { action: "update", id, body: { ...body, kind: "Seeding" } },
      { action: "invite", id, body: { employeeIds: [], deadlineMinutes: 30 } }, { action: "invite", id, body: { employeeIds: [other], deadlineMinutes: 45 } },
      { action: "lock", id, body: { confirmShort: "yes" } }, { action: "lock", id, body: { evil: 1 } }, { action: "unlock", id, body: { confirmShort: true } },
      { action: "confirm-employee", id, body: { employeeId: "nope", reason: "x" } }, { action: "confirm-employee", id, body: { employeeId: other, reason: " " } }, { action: "confirm-employee", id, body: { reason: "x" } },
      { action: "confirm", id, memberId: other, body: { reason: "  " } }, { action: "confirm", id, memberId: "nope", body: { reason: "x" } },
      { action: "outsider-add", id, body: { people: 0, ratePerSession: 1 } }, { action: "outsider-add", id, body: { people: 1, ratePerSession: -1 } }, { action: "outsider-add", id, body: { people: 1, ratePerSession: 1.5 } },
      { action: "outsider-pay", id, outsiderId: other, body: { method: "Other" } }, { action: "remove", id },
    ]) expect((await handleWorkDayPlans(post(request))).status, JSON.stringify(request)).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("passes a refusal on with the Vietnamese sentence of the API as `message` and the allow-listed extras only", async () => {
    setup([["WORK_ASSIGNMENTS", "Create"]]);
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ code: "MSG-LABOR-06", title: "MSG-LABOR-06", detail: "An is already assigned to raft B01 on 30/11/2026. Move An to raft B02?", employeeIds: [other],
      parameters: { employee_name: "An", raft_code: "B01", date: "2026-11-30", new_raft_code: "B02" }, secret: "dropped" }, { status: 409 }));
    const refused = await handleWorkDayPlans(post({ action: "confirm", id, memberId: other, body: { reason: "Gọi điện" } }));
    expect(refused.status).toBe(409);
    const answer = await refused.json();
    expect(answer).toMatchObject({ status: "rejected", code: "MSG-LABOR-06", problem: { employeeIds: [other], parameters: { new_raft_code: "B02" }, message: expect.stringContaining("Move An") } });
    expect(answer.problem).not.toHaveProperty("secret");
    expect(answer.problem).not.toHaveProperty("detail");
  });

  it("reads a locked plan with the account and Zalo facts of its members and the warning of a short team", async () => {
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const locked = { ...plan, status: "Locked", staffing: { ...plan.staffing, warning: "Thiếu 1 người" }, allowed: { ...plan.allowed, canLock: false, canUnlock: true },
      members: [{ id: other, employeeId: third, name: "Lan", state: "Expired", deadline: "2026-11-30T07:00:00+07:00", hasAccount: true, zaloLinked: false, internal: "dropped" }] };
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(locked));
    const answer = (await (await handleWorkDayPlans(get(`action=plan&id=${id}`))).json()).data;
    expect(answer).toMatchObject({ status: "Locked", staffing: { warning: "Thiếu 1 người" }, allowed: { canUnlock: true }, members: [{ hasAccount: true, zaloLinked: false }] });
    expect(answer.members[0]).not.toHaveProperty("internal");
  });

  it("passes the refusal of a short lock on with its counts and nothing else of the body", async () => {
    setup([["WORK_ASSIGNMENTS", "Create"]]);
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ code: "MSG-GEN-09", detail: "Kế hoạch còn thiếu 2 người.", reasonCode: "CONFIRM_SHORT", missing: 2, required: 5, present: 3, workDayPlanId: id, stack: "dropped" }, { status: 409 }));
    const refused = await handleWorkDayPlans(post({ action: "lock", id, body: {} }));
    expect(refused.status).toBe(409);
    const answer = await refused.json();
    expect(answer.problem).toMatchObject({ reasonCode: "CONFIRM_SHORT", missing: 2, required: 5, present: 3, workDayPlanId: id, message: "Kế hoạch còn thiếu 2 người." });
    expect(answer.problem).not.toHaveProperty("stack");
  });

  it("refuses an answer that cannot be read and a body over 64 KB", async () => {
    setup([], "CooperativeOwner");
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ id, code: "KNL1" }));
    expect((await handleWorkDayPlans(post({ action: "complete", id, body: {} }))).status).toBe(502);
    fetcher.mockClear();
    expect((await handleWorkDayPlans(post({ action: "create", body: { ...body, note: "x".repeat(70_000) } }))).status).toBeGreaterThanOrEqual(400);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
