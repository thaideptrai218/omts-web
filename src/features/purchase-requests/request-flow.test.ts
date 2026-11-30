import { describe, expect, it } from "vitest";
import { request } from "./__tests__/request-fixture";
import { acceptGate, agreementHistory, declineGate, estimateOf, flowSteps, groupOf, harvestPlanInfo, inTimeRange, matchesCustomer, planGate, proposeGate, termsOf, type PlanInfo } from "./request-flow";

const staffed: PlanInfo = { source: "harvest-plan", id: "p", code: "KHT000005", date: "2999-12-12", rafts: ["B01"], present: 5, required: 5, staffed: true, responsible: [] };
const short: PlanInfo = { ...staffed, present: 2, staffed: false };
const money = (value: number) => `${value} đ`, date = (iso: string) => iso;
const line = (status: string | null) => ({ raftCode: "B01", workPlan: status ? { status, requiredPeople: 5, present: 5, responsible: { name: "Chủ HTX" } } : null });
const plan = (lines: ReturnType<typeof line>[], staffing?: { requiredPeople: number; confirmed: number }) => ({ id: "p", code: "KHT1", plannedAt: "x", lines, staffing });

describe("groups and terms", () => {
  it("puts 3201 and the older 3205 together as what the cooperative must answer", () => {
    expect([3201, 3205, 3207, 3202, 3203, 3204, 3206].map(groupOf)).toEqual(["waiting", "waiting", "trader", "done", "done", "done", "done"]);
  });
  it("shows the agreed terms with the API estimate, and what was accepted once the request is accepted", () => {
    expect(termsOf(request())).toMatchObject({ cages: 12, pricePerKg: 50000, pickupDate: "2999-12-12", kg: 300, amount: 15000000 });
    expect(termsOf(request({ agreedCages: 8, agreedPricePerKg: 48000, agreedPickupDate: "2999-12-14", estimate: { kgPerCage: 25, kg: 200, amount: 9600000 } }))).toMatchObject({ cages: 8, pricePerKg: 48000, pickupDate: "2999-12-14", kg: 200 });
    const accepted = request({ statusId: 3202, response: { acceptedCages: 7, pickupDate: "2999-12-15", payLaterAgreed: true, note: null, respondedAt: "2026-11-29T09:00:00+07:00" } });
    expect(termsOf(accepted)).toMatchObject({ cages: 7, pickupDate: "2999-12-15" });
  });
  it("falls back to the kg per cage of the cooperative on a request without an estimate, and to no amount without a price", () => {
    expect(termsOf(request({ estimate: null }), 20)).toMatchObject({ kg: 240, amount: 12000000 });
    expect(termsOf(request({ estimate: null, agreedPricePerKg: null, pricePerKg: null }), 20)).toMatchObject({ kg: 240, amount: null });
    expect(termsOf(request({ estimate: null }))).toMatchObject({ kg: null, amount: null });
  });
  it("works out the live kg and amount of the adjustment form", () => {
    expect(estimateOf(8, 48000, 25)).toEqual({ kg: 200, amount: 9600000 });
    expect(estimateOf(0, 48000, 25)).toBeNull();
    expect(estimateOf(8, 48000, null)).toBeNull();
    expect(estimateOf(8, null, 25)).toEqual({ kg: 200, amount: null });
  });
});

describe("the harvest plan of a request", () => {
  it("is staffed only when it has lines and the work day plan of every line is Ready or later", () => {
    expect(harvestPlanInfo(plan([line("Ready"), line("InProgress")])).staffed).toBe(true);
    expect(harvestPlanInfo(plan([line("Ready"), line("Staffing")])).staffed).toBe(false);
    expect(harvestPlanInfo(plan([line("Ready"), line(null)])).staffed).toBe(false);
    expect(harvestPlanInfo(plan([])).staffed).toBe(false);
  });
  it("counts the people of the plan and names who is in charge", () => {
    expect(harvestPlanInfo(plan([line("Ready")], { requiredPeople: 6, confirmed: 4 }))).toMatchObject({ required: 6, present: 4, responsible: ["Chủ HTX"], rafts: ["B01"] });
    expect(harvestPlanInfo(plan([line("Ready"), line("Staffing")]))).toMatchObject({ required: 10, present: 10 });
  });
});

describe("what the buttons may do", () => {
  it("accepts only a waiting request whose plan is staffed, and says why not otherwise", () => {
    expect(acceptGate(request(), staffed).allowed).toBe(true);
    expect(acceptGate(request({ statusId: 3205 }), staffed).allowed).toBe(true);
    expect(acceptGate(request(), short).reason).toContain("chưa đủ người (2/5)");
    expect(acceptGate(request(), "none").reason).toContain("Chưa có kế hoạch thu hoạch");
    expect(acceptGate(request({ salesOrderId: null }), "none").reason).toContain("chưa có đơn hàng");
    expect(acceptGate(request(), "loading").allowed).toBe(false);
    expect(acceptGate(request({ statusId: 3207 }), staffed).reason).toContain("chờ thương lái");
    expect(acceptGate(request({ statusId: 3202 }), staffed).reason).toContain("đã được xử lý");
  });
  it("leaves the API to judge when the plan cannot be read", () => {
    expect(acceptGate(request(), "unknown").allowed).toBe(true);
  });
  it("names the work day plan of the request itself when that is the one short of people", () => {
    expect(acceptGate(request(), { ...short, source: "work-day", code: "KN1" }).reason).toContain("KN1");
  });
  it("proposes only on 3201, declines while open, and plans only a request with an order and no plan yet", () => {
    expect(proposeGate(request()).allowed).toBe(true);
    expect(proposeGate(request({ statusId: 3205 })).allowed).toBe(false);
    expect(proposeGate(request({ statusId: 3207 })).reason).toContain("Đang chờ thương lái");
    expect([3201, 3205, 3207].map((statusId) => declineGate(request({ statusId })).allowed)).toEqual([true, true, true]);
    expect([3202, 3203, 3204, 3206].map((statusId) => declineGate(request({ statusId })).allowed)).toEqual([false, false, false, false]);
    expect(planGate(request(), "none").allowed).toBe(true);
    expect(planGate(request(), staffed).reason).toContain("đã có kế hoạch");
    expect(planGate(request({ salesOrderId: null }), "none").allowed).toBe(false);
    expect(planGate(request({ statusId: 3202 }), "none").allowed).toBe(false);
  });
});

describe("the five steps", () => {
  const states = (r: ReturnType<typeof request>, planState: Parameters<typeof flowSteps>[1]) => flowSteps(r, planState).map((step) => `${step.key}:${step.state}`);
  it("blocks the plan step while there is no plan or it is short of people, and moves to acceptance once staffed", () => {
    expect(states(request(), "none")).toEqual(["request:done", "plan:blocked", "agreement:todo", "accept:todo", "order:todo"]);
    expect(states(request(), short)).toEqual(["request:done", "plan:blocked", "agreement:todo", "accept:todo", "order:todo"]);
    expect(flowSteps(request(), short)[1].note).toBe("Chưa đủ người 2/5");
    expect(states(request(), staffed)).toEqual(["request:done", "plan:done", "agreement:todo", "accept:current", "order:todo"]);
    expect(flowSteps(request(), staffed)[1].note).toBe("Đủ người 5/5");
    expect(states(request(), "loading")[1]).toBe("plan:current");
  });
  it("makes the agreement the step in hand while the trader has to answer", () => {
    expect(states(request({ statusId: 3207 }), "none")).toEqual(["request:done", "plan:todo", "agreement:current", "accept:todo", "order:todo"]);
  });
  it("ends at the order once accepted, and closes the acceptance step on a decline or a cancel", () => {
    expect(states(request({ statusId: 3202 }), staffed)).toEqual(["request:done", "plan:done", "agreement:done", "accept:done", "order:current"]);
    expect(states(request({ statusId: 3206 }), staffed).at(-1)).toBe("order:done");
    expect(flowSteps(request({ statusId: 3203 }), "none")[3]).toMatchObject({ state: "closed", note: "HTX đã từ chối" });
    expect(flowSteps(request({ statusId: 3204 }), "none")[3]).toMatchObject({ state: "closed", note: "Đã hủy" });
  });
});

describe("the history of the agreement", () => {
  it("starts with the request and its original terms while nothing changed them", () => {
    const events = agreementHistory(request(), money, date);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ title: "Thương lái gửi yêu cầu", detail: "12 lồng · 50000 đ/kg · nhận 2999-12-12 — Giao sáng" });
  });
  it("lists the proposal, the agreement of the trader and the response in time order, without the first terms once they were replaced", () => {
    const events = agreementHistory(request({ placedByCooperative: true, proposal: { cages: 8, pricePerKg: 48000, pickupDate: "2999-12-13", note: "Đủ người thu 8 lồng", proposedAt: "2026-11-29T09:00:00+07:00", agreedAt: "2026-11-29T10:00:00+07:00" },
      statusId: 3202, response: { acceptedCages: 8, pickupDate: "2999-12-13", payLaterAgreed: true, note: null, respondedAt: "2026-11-29T11:00:00+07:00" } }), money, date);
    expect(events.map((event) => event.title)).toEqual(["HTX lập yêu cầu thay khách", "HTX đề xuất điều kiện khác", "Thương lái đồng ý đề xuất", "HTX nhận đơn"]);
    expect(events[0].detail).toBe("Giao sáng");
    expect(events[3].detail).toBe("8 lồng · giao 2999-12-13 · cho trả sau");
  });
  it("shows a counter, and a decline or a cancel with their reasons", () => {
    expect(agreementHistory(request({ counter: { note: "Cần thêm 2 lồng", counteredAt: "2026-11-29T12:00:00+07:00" } }), money, date).map((event) => event.title)).toEqual(["Thương lái gửi yêu cầu", "Thương lái gửi lại điều kiện"]);
    const declined = agreementHistory(request({ statusId: 3203, response: { acceptedCages: null, pickupDate: null, payLaterAgreed: null, note: "Hết hàng", respondedAt: "2026-11-29T12:00:00+07:00" } }), money, date);
    expect(declined.at(-1)).toMatchObject({ title: "HTX từ chối", detail: "Hết hàng", tone: "danger" });
    expect(agreementHistory(request({ statusId: 3204, cancelledAt: "2026-11-29T13:00:00+07:00", cancelReason: "Khách đổi ý" }), money, date).at(-1)).toMatchObject({ title: "Yêu cầu đã hủy", detail: "Khách đổi ý" });
  });
});

describe("the filters of the rail", () => {
  it("finds the customer by name, code or phone without regard to case or accents", () => {
    for (const term of ["an", "AN", "thuong lai", "kh000007", "0900000001", ""]) expect(matchesCustomer(request(), term)).toBe(true);
    expect(matchesCustomer(request(), "bình")).toBe(false);
    expect(matchesCustomer(request({ customer: { ...request().customer, name: "Đặng Văn Bình" } }), "dang van")).toBe(true);
  });
  it("keeps the requests sent on the days chosen, in Vietnam time", () => {
    const sent = request({ sentAt: "2026-11-29T23:30:00+07:00" });
    expect(inTimeRange(sent, "2026-11-29", "2026-11-29")).toBe(true);
    expect(inTimeRange(sent, "2026-11-30", "")).toBe(false);
    expect(inTimeRange(sent, "", "2026-11-28")).toBe(false);
    expect(inTimeRange(sent, "", "")).toBe(true);
  });
});
