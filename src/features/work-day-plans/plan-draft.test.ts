import { describe, expect, it, vi } from "vitest";
import type { WorkDayPlan } from "./contracts";
import { draftStaffing, emptyPeople, freshProgress, peopleProblem, sendPlan, type PeopleDraft } from "./plan-draft";
import type { Result } from "./repository";

const planId = "122bb318-a72e-49aa-a8d7-a6169f889007", lan = "222bb318-a72e-49aa-a8d7-a6169f889008", minh = "322bb318-a72e-49aa-a8d7-a6169f889009", memberLan = "422bb318-a72e-49aa-a8d7-a6169f889010";
const plan = (extra: Partial<WorkDayPlan> = {}) => ({ id: planId, code: "KNL000001", members: [], ...extra }) as unknown as WorkDayPlan;
const ok = (data: WorkDayPlan): Result<WorkDayPlan> => ({ status: "success", data });
const refused = (message: string): Result<WorkDayPlan> => ({ status: "rejected", httpStatus: 409, code: "MSG-GEN-09", problem: { message } } as unknown as Result<WorkDayPlan>);
const person = (id: string, name: string, behalf = false) => [id, { id, name, code: "", phone: "", behalf }] as const;
const draft = (over: Partial<PeopleDraft> = {}): PeopleDraft => ({ ...emptyPeople, ...over });
const line = (key: string, people = 2) => ({ key, people, ratePerSession: 200000, payeeName: null, note: null });

function calls(over: Partial<Parameters<typeof sendPlan>[1]> = {}) {
  const withMembers = plan({ members: [{ id: memberLan, employeeId: lan }] as never });
  type Call = (...args: unknown[]) => Promise<Result<WorkDayPlan>>;
  const base = {
    create: vi.fn<Call>(async () => ok(plan())), invite: vi.fn<Call>(async () => ok(withMembers)), confirmEmployee: vi.fn<Call>(async () => ok(withMembers)),
    addOutsider: vi.fn<Call>(async () => ok(withMembers)), askMove: vi.fn(async () => true),
  };
  return Object.assign(base, over) as typeof base;
}

describe("people of a plan that is not made yet", () => {
  it("counts the people confirmed on their behalf and the outsiders, not the ones only invited", () => {
    const people = draft({ invites: new Map([person(lan, "Lan", true), person(minh, "Minh")]), outsiders: [line("a", 2)] });
    expect(draftStaffing(5, people)).toMatchObject({ confirmed: 1, outsiders: 2, present: 3, missing: 2, invited: 1, full: false });
    expect(draftStaffing(3, people)).toMatchObject({ missing: 0, full: true });
  });
  it("asks for ONE shared reason as soon as anyone is confirmed on their behalf, and for none when everyone is only invited", () => {
    const two = new Map([person(lan, "Lan", true), person(minh, "Minh", true)]);
    expect(peopleProblem(draft({ invites: two, reason: "  " }))).toContain("lý do");
    expect(peopleProblem(draft({ invites: two, reason: "Gọi điện xác nhận" }))).toBeUndefined();
    expect(peopleProblem(draft({ invites: two, reason: "x".repeat(501) }))).toContain("500");
    expect(peopleProblem(draft({ invites: new Map([person(lan, "Lan"), person(minh, "Minh")]), reason: "" }))).toBeUndefined();
  });
});

describe("sending a plan", () => {
  it("makes the plan, then invites, confirms on behalf and adds outsiders, in that order", async () => {
    const order: string[] = [], c = calls();
    c.create.mockImplementation(async () => { order.push("create"); return ok(plan()); });
    c.invite.mockImplementation(async () => { order.push("invite"); return ok(plan({ members: [{ id: memberLan, employeeId: lan }] as never })); });
    c.confirmEmployee.mockImplementation(async () => { order.push("confirm"); return ok(plan({ members: [{ id: memberLan, employeeId: lan }] as never })); });
    c.addOutsider.mockImplementation(async () => { order.push("outsider"); return ok(plan()); });
    const failures = await sendPlan(draft({ invites: new Map([person(lan, "Lan", true), person(minh, "Minh")]), reason: "gọi điện", outsiders: [line("a")] }), c, freshProgress());
    expect(failures).toEqual([]);
    expect(order).toEqual(["create", "invite", "confirm", "outsider"]);
    expect(c.confirmEmployee).toHaveBeenCalledWith(planId, lan, "gọi điện", false);
  });
  it("confirms a person who is not on the plan on their behalf without inviting them (no message goes out)", async () => {
    const c = calls();
    const failures = await sendPlan(draft({ invites: new Map([person(lan, "Lan", true)]), reason: "gọi điện" }), c, freshProgress());
    expect(failures).toEqual([]);
    expect(c.invite).not.toHaveBeenCalled();
    expect(c.confirmEmployee).toHaveBeenCalledWith(planId, lan, "gọi điện", false);
  });
  it("sends the shared reason with every confirmation on behalf and only invites the people whose switch is off", async () => {
    const nam = "722bb318-a72e-49aa-a8d7-a6169f889013";
    const both = plan({ members: [{ id: memberLan, employeeId: lan }, { id: "522bb318-a72e-49aa-a8d7-a6169f889011", employeeId: minh }, { id: "622bb318-a72e-49aa-a8d7-a6169f889012", employeeId: nam }] as never }), c = calls({ invite: vi.fn(async () => ok(both)), confirmEmployee: vi.fn(async () => ok(both)) });
    const failures = await sendPlan(draft({ invites: new Map([person(lan, "Lan", true), person(minh, "Minh", true), person(nam, "Nam")]), reason: "  Báo trực tiếp " }), c, freshProgress());
    expect(failures).toEqual([]);
    expect(c.invite).toHaveBeenCalledTimes(1);
    expect(c.invite.mock.calls[0][1]).toEqual([nam]);
    expect(c.confirmEmployee.mock.calls.map((call) => [call[1], call[2]])).toEqual([[lan, "Báo trực tiếp"], [minh, "Báo trực tiếp"]]);
  });
  it("keeps the plan when a later call fails and a retry sends only what is left, never a second plan", async () => {
    const c = calls(), progress = freshProgress();
    c.addOutsider.mockResolvedValueOnce(refused("Số người không hợp lệ."));
    const people = draft({ invites: new Map([person(lan, "Lan", true)]), reason: "gọi điện", outsiders: [line("a"), line("b")] });
    const first = await sendPlan(people, c, progress);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ key: "outsider:a", message: "Số người không hợp lệ." });
    expect(progress.plan?.id).toBe(planId);
    const second = await sendPlan(people, c, progress);
    expect(second).toEqual([]);
    expect(c.create).toHaveBeenCalledTimes(1);
    expect(c.invite).not.toHaveBeenCalled();
    expect(c.confirmEmployee).toHaveBeenCalledTimes(1);
    expect(c.addOutsider.mock.calls.map((call) => (call[1] as { people: number }).people)).toEqual([2, 2, 2]);
    // The draft's own key never reaches the API, which refuses a body with anything else in it.
    expect(Object.keys(c.addOutsider.mock.calls[0][1] as object).sort()).toEqual(["note", "payeeName", "people", "ratePerSession"]);
    expect(c.addOutsider).toHaveBeenCalledTimes(3);
  });
  it("makes no plan and reports the refusal when the first call fails", async () => {
    const c = calls({ create: vi.fn(async () => refused("Bè B01 không còn làn nào để thả giống.")) }), progress = freshProgress();
    const failures = await sendPlan(draft({ invites: new Map([person(lan, "Lan")]) }), c, progress);
    expect(failures[0]).toMatchObject({ key: "create", message: "Bè B01 không còn làn nào để thả giống." });
    expect(progress.plan).toBeUndefined();
    expect(c.invite).not.toHaveBeenCalled();
  });
  it("reports a lost connection as a failure, not an unhandled error", async () => {
    const c = calls({ invite: vi.fn(async () => { throw new Error("offline"); }) });
    const failures = await sendPlan(draft({ invites: new Map([person(lan, "Lan")]) }), c, freshProgress());
    expect(failures[0].key).toBe("invite");
    expect(failures[0].message).not.toBe("");
  });
  it("still confirms the people on their behalf when the invitation of the others failed", async () => {
    const c = calls({ invite: vi.fn(async () => refused("Không mời được.")) });
    const failures = await sendPlan(draft({ invites: new Map([person(lan, "Lan", true), person(minh, "Minh")]), reason: "gọi điện" }), c, freshProgress());
    expect(failures.map((item) => item.key)).toEqual(["invite"]);
    expect(c.confirmEmployee).toHaveBeenCalledTimes(1);
  });
});
