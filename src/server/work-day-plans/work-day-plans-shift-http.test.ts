import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn(), application: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { resolved, environment } from "../employees/__tests__/employee-fixture";
import { handleWorkDayPlans } from "./work-day-plans-http";

const id = "122bb318-a72e-49aa-a8d7-a6169f889007", other = "222bb318-a72e-49aa-a8d7-a6169f889008";
function setup(permissions: [string, string][]) {
  for (const [key, value] of Object.entries(environment)) vi.stubEnv(key, value);
  gateway.resolve.mockResolvedValue(resolved());
  gateway.application.mockResolvedValue({ status: "ready", context: { identity: { subjectType: "Staff" }, permissions: { functionPermissions: permissions.map(([functionCode, action]) => ({ functionCode, action })) } } });
}
const get = (query: string) => new Request(`https://web.example.test/api/work-day-plans?${query}`);
const post = (body: unknown) => new Request("https://web.example.test/api/work-day-plans", { method: "POST", headers: { Origin: "https://web.example.test", "X-OMTS-Request": "web", "Content-Type": "application/json" }, body: JSON.stringify(body) });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("work-day plans BFF: work shifts and the job type of a kind", () => {
  it("reads the work shifts and the job types of the field kinds for who may create plans, and for no one else", async () => {
    const shift = { id, name: "Sáng", start: "06:00:00", end: "12:00:00", endsNextDay: false, breakMinutes: 30, isActive: true, zones: [] };
    const job = { kind: "Seeding", jobTypeId: other, name: "Treo giống", shiftRate: 150000 };
    setup([["WORK_ASSIGNMENTS", "View"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => Response.json(String(input).includes("field-job-options") ? [job] : [shift]));
    expect((await handleWorkDayPlans(get("action=work-shifts"))).status).toBe(403);
    expect((await handleWorkDayPlans(get("action=field-job-options"))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
    setup([["WORK_ASSIGNMENTS", "Create"]]);
    const shifts = await handleWorkDayPlans(get("action=work-shifts"));
    expect(shifts.status).toBe(200);
    expect((await shifts.json()).data[0]).toMatchObject({ name: "Sáng", endsNextDay: false });
    expect(new URL(String(fetcher.mock.calls[0][0])).pathname).toBe("/api/work-shifts");
    const jobs = await handleWorkDayPlans(get("action=field-job-options"));
    expect((await jobs.json()).data[0]).toMatchObject({ kind: "Seeding", name: "Treo giống", shiftRate: 150000 });
    expect(new URL(String(fetcher.mock.calls[1][0])).pathname).toBe("/api/work-day-plans/field-job-options");
  });

  it("forwards the chosen work shift with a new plan and refuses a shift that is not an id", async () => {
    setup([["WORK_ASSIGNMENTS", "Create"]]);
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ id, code: "KNL000001" }, { status: 201 }));
    const plan = { kind: "Seeding", code: null, workDate: "2026-11-30", startsAt: null, expectedEndAt: null, zoneId: null, raftId: other, nurseryBatchId: null, responsibleAccountId: null, requiredPeople: 5, note: null, clientOperationId: other };
    expect((await handleWorkDayPlans(post({ action: "create", body: { ...plan, workShiftId: "not-an-id" } }))).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
    await handleWorkDayPlans(post({ action: "create", body: { ...plan, workShiftId: id } }));
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toMatchObject({ workShiftId: id });
  });
});
