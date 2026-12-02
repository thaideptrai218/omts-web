// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const ids = {
  zone: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a11", zone2: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a14", raft: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a12", raft2: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a13", raft3: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a15", raft4: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a16", zone3: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a17", fish: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0b", product: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b01",
  order: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b05", order2: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0a", plan: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b06", line: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b07", line2: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b08", person: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b09",
  work: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b10", work2: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b11", manager: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b12",
};
const state = vi.hoisted(() => ({
  context: { identity: { subjectType: "CooperativeOwner", username: "owner" }, permissions: { functionPermissions: [] as { functionCode: string; action: string }[] } },
  plans: vi.fn(), push: vi.fn(), create: vi.fn(), update: vi.fn(), confirm: vi.fn(), orderDraft: vi.fn(), detail: vi.fn(), eligible: vi.fn(), orders: vi.fn(), orderDetail: vi.fn(),
  workDetail: vi.fn(), lock: vi.fn(), invite: vi.fn(), workConfirm: vi.fn(), addOutsider: vi.fn(), responsibles: vi.fn(), roster: vi.fn(), dayState: vi.fn(),
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => state.context }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./repository", async (original) => ({
  ...(await original<typeof import("./repository")>()),
  planRepository: { create: state.create, update: state.update, confirm: state.confirm, orderDraft: state.orderDraft, detail: state.detail, eligibleRafts: state.eligible, list: state.plans },
}));
vi.mock("@/features/work-day-plans/repository", async (original) => ({
  ...(await original<typeof import("@/features/work-day-plans/repository")>()),
  planRepository: { detail: state.workDetail, lock: state.lock, invite: state.invite, confirmEmployee: state.workConfirm, confirm: state.workConfirm, addOutsider: state.addOutsider, responsibles: state.responsibles },
}));
vi.mock("@/features/work-day-plans/invite-roster", () => ({ loadInviteRoster: state.roster, loadDayState: state.dayState }));
vi.mock("@/features/sales-orders/repository", async (original) => ({ ...(await original<typeof import("@/features/sales-orders/repository")>()), orderRepository: { list: state.orders, detail: state.orderDetail } }));
import { PlanEditorPage } from "./plan-editor";
import { ToastProvider } from "@/components/ui/toast-provider";

const zone = { id: ids.zone, code: "DEMO-01", name: "Vùng 1" }, zone2 = { id: ids.zone2, code: "DEMO-02", name: "Vùng 2" }, zone3 = { id: ids.zone3, code: "DEMO-03", name: "Vùng 3" };
const draft = {
  salesOrder: { id: ids.order, code: "DH000001", statusId: 4401, status: "Draft", customer: null }, plannedAt: "2026-11-14T06:00:00+07:00",
  products: [{ productId: ids.product, productCode: "SP000001", productName: "Hàu sữa", unitId: ids.person, unitCode: "K", unitName: "kg", quantity: 120, expectedCageCount: 8 }],
};
const eligLane = (laneNumber: number, stateName: string, planCode: string | null = null) => ({ laneId: `0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0c0${laneNumber}`, laneNumber, state: stateName, planCode });
const eligible = [
  { raftId: ids.raft, raftCode: "B1", zone, product: { id: ids.product, code: "SP000001", name: "Hàu sữa" }, lanes: [eligLane(1, "Free"), eligLane(2, "Free"), eligLane(3, "Harvested"), eligLane(4, "InAnotherPlan", "KHT000002")] },
  { raftId: ids.raft2, raftCode: "B2", zone: zone2, product: null, lanes: [eligLane(1, "Free")] },
];
// Rafts that the orders linked to a plan must not offer: another product, and a raft that is not ready yet.
const others = [
  { raftId: ids.raft3, raftCode: "B3", zone, product: { id: ids.fish, code: "SP000002", name: "Cá bớp" }, lanes: [eligLane(1, "Free")] },
  { raftId: ids.raft4, raftCode: "B4", zone: zone3, product: { id: ids.product, code: "SP000001", name: "Hàu sữa" }, expectedHarvestDate: "2026-12-31", lanes: [eligLane(1, "Free")] },
];
const workPlan = (extra: object = {}) => ({ id: ids.work, code: "KNL000001", status: "Staffing", requiredPeople: 1, present: 0, missing: 1, full: false, ...extra });
const line = (id: string, raftId: string, raftCode: string, lineZone: object, extra: object = {}) => ({
  id, lineNumber: 1, raftId, raftCode, zone: lineZone, expectedProduct: { id: ids.product, code: "SP000001", name: "Hàu sữa" }, expectedCageCount: 8, note: null, state: "Open", lot: null, canHarvest: true, locked: false, lanes: [], workPlan: workPlan(), ...extra,
});
const saved = (patch: object = {}) => ({
  id: ids.plan, code: "KHT000001", statusId: 4201, status: "Draft", zones: [zone], plannedAt: "2026-11-14T06:00:00+07:00", note: null, createdBy: null, orders: [{ id: ids.order, code: "DH000001", statusId: 4401, status: "Draft", customer: { id: ids.person, code: "KH1", name: "An" } }],
  lines: [line(ids.line, ids.raft, "B1", zone)], progress: { lines: 0, linesDone: 0, lanes: 0, lanesHarvested: 0, lanesSkipped: 0 }, allowedActions: ["Edit", "Confirm"], createdAt: "2026-11-12T08:00:00+07:00", rowVersion: "v1", ...patch,
});
const orderRow = (id: string, code: string, customerName: string) => ({ id, code, statusId: 4401, status: "Draft", orderedAt: "2026-11-12T08:00:00+07:00", pickupAt: null, customerName, walkInCustomer: false, source: "Phone", total: 1, invoicedTotal: 0, customerPaid: 0, invoiceCodes: [], progress: [], rowVersion: "v" });
const knl = (extra: object = {}) => ({ id: ids.work, code: "KNL000001", kind: "Harvest", status: "Staffing", members: [], outsiders: [], rowVersion: "w1", staffing: { required: 1, confirmed: 0, outsiders: 1, present: 1, missing: 0, invited: 0, full: true }, ...extra });

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });

beforeEach(() => {
  state.context.identity.subjectType = "CooperativeOwner";
  state.context.permissions.functionPermissions = [];
  state.orderDraft.mockResolvedValue({ status: "success", data: draft });
  state.eligible.mockResolvedValue({ status: "success", data: [...eligible, ...others] });
  state.orders.mockResolvedValue({ status: "success", data: { items: [orderRow(ids.order, "DH000001", "An"), orderRow(ids.order2, "DH000002", "Bình")], page: 1, pageSize: 20, total: 2 } });
  state.orderDetail.mockResolvedValue({ status: "success", data: { id: ids.order, code: "DH000001", statusId: 4401, lines: [{ productId: ids.product, productName: "Hàu sữa", unitId: ids.person, unitName: "kg", factor: 1, quantity: 120, deliveredQuantity: 20, kgPerCage: 12.5 }] } });
  state.plans.mockResolvedValue({ status: "success", data: { items: [], page: 1, pageSize: 100, total: 0 } });
  state.create.mockResolvedValue({ status: "success", data: saved() });
  state.confirm.mockResolvedValue({ status: "success", data: { done: true } });
  state.workDetail.mockResolvedValue({ status: "success", data: knl() });
  state.lock.mockResolvedValue({ status: "success", data: knl({ status: "Locked" }) });
  state.addOutsider.mockResolvedValue({ status: "success", data: knl({ status: "Ready" }) });
  state.responsibles.mockResolvedValue({ status: "success", data: [{ accountId: ids.person, name: "Chủ hợp tác xã", isCaller: true }, { accountId: ids.manager, name: "QLV Lan", isCaller: false }] });
  state.roster.mockResolvedValue({ status: "success", data: [] });
  state.dayState.mockResolvedValue({ availability: new Map(), codes: new Map() });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const click = async (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) => user.click(await screen.findByRole("button", { name }));
/** The people needed start empty and are required: the owner types the number of the line. */
const needPeople = (line = 1, value = "1") => fireEvent.change(screen.getByLabelText(`người cần dòng ${line}`), { target: { value } });
const optionsOf = (label: string) => [...(screen.getByLabelText(label) as HTMLSelectElement).options].map((option) => ({ text: option.text, disabled: option.disabled }));
const hireOne = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: "Thêm" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Lưu" }));
};

it("starts from an order in four steps: the order and time, the rafts, the people of each raft, then the review", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  expect(await screen.findByText(/Còn lại: Hàu sữa 100 kg/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Bỏ đơn DH000001" })).toBeTruthy();
  // A step is open only once the steps before it are filled in.
  expect((screen.getByRole("button", { name: /Nhân công/ }) as HTMLButtonElement).disabled).toBe(true);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  // Every raft stays listed; the ones that do not farm a product of the orders are disabled with the reason in the list.
  expect(optionsOf("Bè dòng 1")).toEqual([
    { text: "Chọn bè", disabled: false }, { text: "DEMO-01 · B1", disabled: false }, { text: "DEMO-01 · B3 — không nuôi sản phẩm của đơn", disabled: true },
    { text: "DEMO-02 · B2 — không nuôi sản phẩm của đơn", disabled: true }, { text: "DEMO-03 · B4", disabled: false },
  ]);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  // The orders still need 100 kg of the product, 8 cages at 12,5 kg a cage; the people needed start empty and the owner must type them.
  expect((screen.getByLabelText("lồng dự kiến dòng 1") as HTMLInputElement).value).toBe("8");
  expect((screen.getByLabelText("người cần dòng 1") as HTMLInputElement).value).toBe("");
  await click(user, "Tiếp tục");
  expect((await screen.findByRole("alert")).textContent).toContain("Dòng 1: nhập số người cần.");
  needPeople();
  const need = within(screen.getByRole("table", { name: "Đáp ứng đơn đặt hàng" }));
  expect(need.getByText("Đủ")).toBeTruthy();
  expect(need.getAllByText("100 kg (≈ 8 lồng)")).toHaveLength(2);
  await click(user, "Tiếp tục");
  expect(await screen.findByRole("tab", { name: "DEMO-01 · B1 · 0/1" })).toBeTruthy();
  await click(user, "Tiếp tục");
  expect(screen.getByRole("table", { name: "Các bè của kế hoạch thu hoạch" })).toBeTruthy();
  // The raft's work-day plan is not locked yet: Chốt kế hoạch will lock it first (being short of people would only warn), and Lưu nháp saves without locking.
  expect((screen.getByRole("button", { name: "Chốt kế hoạch" }) as HTMLButtonElement).disabled).toBe(false);
  expect(screen.getByTestId("plan-not-locked").textContent).toContain("Bè B1 chưa chốt lịch");
  await click(user, "Lưu nháp");
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(1));
  expect(state.create.mock.calls[0][0]).toEqual({
    code: null, plannedAt: "2026-11-14T06:00:00+07:00", note: null, salesOrderIds: [ids.order],
    lines: [{ raftId: ids.raft, laneNumbers: [], expectedCageCount: 8, note: null, requiredPeople: 1 }],
  });
  expect(state.confirm).not.toHaveBeenCalled();
  await waitFor(() => expect(state.push).toHaveBeenCalledWith("/farming/harvest-plans?code=KHT000001"));
});

it("saves a new plan, sends the people of each raft and confirms it in one call (the API locks the rafts with it)", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await screen.findByText(/Còn lại: Hàu sữa 100 kg/);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  needPeople(1);
  await click(user, "Tiếp tục");
  await hireOne(user);
  expect(await screen.findByRole("tab", { name: "DEMO-01 · B1 · 1/1" })).toBeTruthy();
  await click(user, "Tiếp tục");
  await click(user, "Chốt kế hoạch");
  await waitFor(() => expect(state.confirm).toHaveBeenCalledTimes(1));
  expect(state.confirm.mock.calls[0][0]).toBe(ids.plan);
  expect(state.confirm.mock.calls[0][2]).toBeUndefined();
  // No question about locking the rafts one by one, and no lock call of the web: the API does it.
  expect(state.lock).not.toHaveBeenCalled();
  expect(state.workDetail.mock.calls[0][0]).toBe(ids.work);
  expect(state.addOutsider).toHaveBeenCalledWith(ids.work, { people: 1, ratePerSession: 0, payeeName: null, note: null });
  expect(state.create).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(state.push).toHaveBeenCalledWith("/farming/harvest-plans?code=KHT000001"));
});

const shortRefusal = { status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "CONFIRM_SHORT", plans: [{ planId: ids.work, planCode: "KNL000001", raftCode: "B1", required: 5, present: 4, missing: 1 }] } };
const fillNewPlan = async (user: ReturnType<typeof userEvent.setup>) => {
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await screen.findByText(/Còn lại: Hàu sữa 100 kg/);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  needPeople(1);
  await click(user, "Tiếp tục");
  await click(user, "Tiếp tục");
};

it("lists the short rafts in one dialog after the plan is saved and sends the confirm again with confirmShort", async () => {
  state.confirm.mockResolvedValueOnce(shortRefusal).mockResolvedValueOnce({ status: "success", data: { done: true } });
  const user = userEvent.setup();
  await fillNewPlan(user);
  await click(user, "Chốt kế hoạch");
  expect(await screen.findByText(/Bè B1 còn thiếu 1 người \(4\/5\)\. Chốt kế hoạch và chốt đội các bè này\?/)).toBeTruthy();
  expect(state.confirm).toHaveBeenCalledTimes(1);
  await click(user, "Đồng ý");
  await waitFor(() => expect(state.confirm).toHaveBeenCalledTimes(2));
  expect(state.confirm.mock.calls[1][2]).toBe(true);
  expect(state.create).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(state.push).toHaveBeenCalledWith("/farming/harvest-plans?code=KHT000001"));
});

it("keeps the saved draft and says so when the question about the short rafts is declined", async () => {
  state.confirm.mockResolvedValue(shortRefusal);
  const user = userEvent.setup();
  await fillNewPlan(user);
  await click(user, "Chốt kế hoạch");
  await screen.findByText(/Chốt kế hoạch và chốt đội các bè này\?/);
  await click(user, "Quay lại");
  await waitFor(() => expect(state.push).toHaveBeenCalledWith("/farming/harvest-plans?code=KHT000001"));
  expect(state.create).toHaveBeenCalledTimes(1);
  expect(state.confirm).toHaveBeenCalledTimes(1);
});

it("confirms a draft whose rafts are all locked without locking or asking anything, though a raft is short of people", async () => {
  state.detail.mockResolvedValue({ status: "success", data: saved({ lines: [line(ids.line, ids.raft, "B1", zone, { workPlan: workPlan({ status: "Locked", requiredPeople: 4, present: 3, missing: 1, full: false }) })] }) });
  state.update.mockResolvedValue({ status: "success", data: saved({ lines: [line(ids.line, ids.raft, "B1", zone, { workPlan: workPlan({ status: "Locked", requiredPeople: 4, present: 3, missing: 1, full: false }) })] }) });
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage id={ids.plan} /></ToastProvider>);
  await screen.findByLabelText("Mã kế hoạch");
  await click(user, "Tiếp tục");
  await click(user, "Tiếp tục");
  await click(user, "Tiếp tục");
  expect(screen.queryByTestId("plan-not-locked")).toBeNull();
  await click(user, "Chốt kế hoạch");
  await waitFor(() => expect(state.confirm).toHaveBeenCalledTimes(1));
  expect(state.confirm.mock.calls[0][0]).toBe(ids.plan);
  expect(state.lock).not.toHaveBeenCalled();
});

it("stays on the saved plan when a call to a raft fails and retries only what is left, never a second plan", async () => {
  state.addOutsider.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", problem: { message: "Kế hoạch ngày làm đã đóng." } }).mockResolvedValue({ status: "success", data: knl({ status: "Ready" }) });
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await screen.findByText(/Còn lại: Hàu sữa 100 kg/);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  needPeople(1);
  await click(user, "Tiếp tục");
  await hireOne(user);
  await click(user, "Tiếp tục");
  await click(user, "Lưu nháp");
  const result = await screen.findByRole("status", { name: "Kết quả lưu kế hoạch" });
  expect(result.textContent).toContain("KHT000001");
  expect(within(result).getByRole("alert").textContent).toContain("Kế hoạch ngày làm đã đóng.");
  expect(state.confirm).not.toHaveBeenCalled();
  expect(state.push).not.toHaveBeenCalled();
  await click(user, "Thử lại");
  await waitFor(() => expect(state.addOutsider).toHaveBeenCalledTimes(2));
  expect(state.confirm).not.toHaveBeenCalled();
  expect(state.create).toHaveBeenCalledTimes(1);
  expect(state.addOutsider).toHaveBeenCalledTimes(2);
});

it("names the person in charge of a raft and the people it needs on its line", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await screen.findByText(/Còn lại: Hàu sữa 100 kg/);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  await waitFor(() => expect(optionsOf("Phụ trách dòng 1").map((option) => option.text)).toEqual(["Mặc định", "Chủ hợp tác xã", "QLV Lan"]));
  await user.selectOptions(screen.getByLabelText("Phụ trách dòng 1"), ids.manager);
  const people = screen.getByLabelText("người cần dòng 1");
  await user.clear(people); await user.type(people, "3");
  await click(user, "Tiếp tục");
  await click(user, "Tiếp tục");
  await click(user, "Lưu nháp");
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(1));
  expect(state.create.mock.calls[0][0].lines).toEqual([{ raftId: ids.raft, laneNumbers: [], expectedCageCount: 8, note: null, requiredPeople: 3, responsibleAccountId: ids.manager }]);
});

it("marks a raft that is not ready yet with a ⚠ whose sentence is its tooltip, not with a line of text", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await screen.findByText(/Còn lại: Hàu sữa 100 kg/);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  expect(screen.queryByRole("img", { name: /Cảnh báo/ })).toBeNull();
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft4);
  needPeople(1);
  const mark = screen.getByRole("img", { name: /Cảnh báo/ });
  // Chỉ biểu tượng cho tới khi người dùng trỏ vào; lúc đó câu cảnh báo hiện ngay.
  expect(screen.queryByText(/sớm hơn ngày hàu đủ tuổi/)).toBeNull();
  await user.hover(mark);
  expect(screen.getByRole("tooltip").textContent).toContain("Bè B4: ngày thu hoạch dự kiến sớm hơn ngày hàu đủ tuổi 31/12/2026");
  await user.unhover(mark);
  expect(screen.queryByRole("tooltip")).toBeNull();
});

it("refuses a plan with no order before anything else and keeps the later steps shut", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage /></ToastProvider>);
  await click(user, "Tiếp tục");
  expect((await screen.findByRole("alert")).textContent).toContain("Chọn đơn đặt hàng");
  expect((screen.getByRole("button", { name: /Bè & sản lượng/ }) as HTMLButtonElement).disabled).toBe(true);
  expect(state.create).not.toHaveBeenCalled();
});

it("shows the first problem of an incomplete step: no raft, then a raft not chosen, then the people needed", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await click(user, "Tiếp tục");
  await click(user, "Tiếp tục");
  expect((await screen.findByRole("alert")).textContent).toContain("Thêm ít nhất một dòng bè.");
  await click(user, /Thêm bè/);
  await click(user, "Tiếp tục");
  expect((await screen.findByRole("alert")).textContent).toContain("Dòng 1: chọn bè.");
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  const people = screen.getByLabelText("người cần dòng 1");
  await click(user, "Tiếp tục");
  expect((await screen.findByRole("alert")).textContent).toContain("Dòng 1: nhập số người cần.");
  needPeople(1, "0");
  await click(user, "Tiếp tục");
  expect((await screen.findByRole("alert")).textContent).toContain("Dòng 1: số người cần phải từ 1 đến 500.");
  await user.type(people, "2");
  await click(user, "Tiếp tục");
  expect(await screen.findByRole("tab", { name: "DEMO-01 · B1 · 0/2" })).toBeTruthy();
});

it("shows the sentence of the API when the API refuses the plan and keeps the form", async () => {
  state.create.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-PLAN-02", problem: { message: "Luống 1 của bè B1 đã có trong KHT000002." } });
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  needPeople(1);
  await click(user, "Tiếp tục");
  await click(user, "Tiếp tục");
  await click(user, "Lưu nháp");
  expect((await screen.findByRole("alert")).textContent).toContain("Luống 1 của bè B1 đã có trong KHT000002.");
  expect(state.push).not.toHaveBeenCalled();
  expect((screen.getByRole("button", { name: "Lưu nháp" }) as HTMLButtonElement).disabled).toBe(false);
});

it("lets a plan already given out change only the lines without a lot, keeping the people and the person in charge of each line", async () => {
  state.detail.mockResolvedValue({ status: "success", data: saved({ statusId: 4202, status: "Assigned", allowedActions: ["Edit"], zones: [zone, zone2], lines: [
    line(ids.line, ids.raft, "B1", zone, { expectedCageCount: 8, workPlan: workPlan({ requiredPeople: 4, present: 4, missing: 0, full: true, status: "Ready", responsible: { id: ids.manager, name: "QLV Lan" } }) }),
    line(ids.line2, ids.raft2, "B2", zone2, { state: "Harvested", locked: true, lot: { id: ids.person, lotCode: "B2-LOT1", cageCount: 8, estimatedKg: 400, harvestedAt: "2026-11-14T08:00:00+07:00" }, workPlan: workPlan({ id: ids.work2, requiredPeople: 2 }) }),
  ] }) });
  state.update.mockResolvedValue({ status: "success", data: saved({ statusId: 4202 }) });
  state.workDetail.mockResolvedValue({ status: "success", data: knl({ members: [{ id: ids.person, employeeId: ids.person, name: "Lan", code: "NV01", state: "Accepted" }] }) });
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage id={ids.plan} /></ToastProvider>);
  expect(((await screen.findByLabelText("Mã kế hoạch")) as HTMLInputElement).disabled).toBe(true);
  await click(user, "Tiếp tục");
  const second = await screen.findByLabelText("Bè dòng 2");
  expect((second as HTMLSelectElement).disabled).toBe(true);
  expect((screen.getByLabelText("Bè dòng 1") as HTMLSelectElement).disabled).toBe(false);
  expect((screen.getByLabelText("người cần dòng 1") as HTMLInputElement).value).toBe("4");
  expect((screen.getByLabelText("Phụ trách dòng 1") as HTMLSelectElement).value).toBe(ids.manager);
  expect(screen.getByRole("img", { name: /Đã có lô thu hoạch/ })).toBeTruthy();
  await click(user, "Tiếp tục");
  // The people already on the raft's plan are listed, and the raft is already Đủ người.
  expect(await screen.findByText("Lan")).toBeTruthy();
  expect(screen.getByRole("tab", { name: "DEMO-01 · B1 · 4/4" })).toBeTruthy();
  await click(user, "Tiếp tục");
  expect(screen.queryByRole("button", { name: "Chốt kế hoạch" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Lưu nháp" })).toBeNull();
  await click(user, "Lưu");
  await waitFor(() => expect(state.update).toHaveBeenCalledTimes(1));
  expect(state.update.mock.calls[0][0]).toBe(ids.plan);
  expect(state.update.mock.calls[0][1]).toMatchObject({ rowVersion: "v1", lines: [
    { id: ids.line, raftId: ids.raft, laneNumbers: [], requiredPeople: 4, responsibleAccountId: ids.manager },
    { id: ids.line2, raftId: ids.raft2, laneNumbers: [], requiredPeople: 2 },
  ] });
  expect(state.confirm).not.toHaveBeenCalled();
});

it("asks before saving a plan that is short of what the orders still need", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  const cages = screen.getByLabelText("lồng dự kiến dòng 1") as HTMLInputElement;
  needPeople();
  await user.clear(cages); await user.type(cages, "4");
  expect(within(screen.getByRole("table", { name: "Đáp ứng đơn đặt hàng" })).getByText("Thiếu 50 kg")).toBeTruthy();
  await click(user, "Tiếp tục");
  await click(user, "Tiếp tục");
  await click(user, "Lưu nháp");
  expect(await screen.findByText("KHT còn thiếu 50 kg Hàu sữa so với đơn đặt hàng. Vẫn lưu?")).toBeTruthy();
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Quay lại" }));
  expect(state.create).not.toHaveBeenCalled();
  await click(user, "Lưu nháp");
  await click(user, "Đồng ý");
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(1));
  expect(state.create.mock.calls[0][0].lines[0].expectedCageCount).toBe(4);
});

it("cannot turn kg into cages when the API sends no kg per cage, and starts the cages empty", async () => {
  state.orderDetail.mockResolvedValue({ status: "success", data: { id: ids.order, code: "DH000001", statusId: 4401, lines: [{ productId: ids.product, productName: "Hàu sữa", unitId: ids.person, unitName: "kg", factor: 1, quantity: 120, deliveredQuantity: 20 }] } });
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  expect((screen.getByLabelText("lồng dự kiến dòng 1") as HTMLInputElement).value).toBe("");
  expect(within(screen.getByRole("table", { name: "Đáp ứng đơn đặt hàng" })).getAllByText("—")).toHaveLength(2);
  expect(screen.getByText(/Chưa biết một lồng nặng bao nhiêu kg/)).toBeTruthy();
});

it("starts the next raft from what the first raft leaves short", async () => {
  state.orderDetail.mockResolvedValue({ status: "success", data: { id: ids.order, statusId: 4401, lines: [{ productId: ids.product, productName: "Hàu sữa", unitId: ids.person, unitName: "Lồng", factor: 25, quantity: 80, deliveredQuantity: 0 }] } });
  state.eligible.mockResolvedValue({ status: "success", data: [eligible[0], { ...eligible[0], raftId: ids.raft3, raftCode: "B3" }] });
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await click(user, "Tiếp tục");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 1"), ids.raft);
  expect((screen.getByLabelText("lồng dự kiến dòng 1") as HTMLInputElement).value).toBe("80");
  const first = screen.getByLabelText("lồng dự kiến dòng 1");
  await user.clear(first); await user.type(first, "40");
  await click(user, /Thêm bè/);
  await user.selectOptions(screen.getByLabelText("Bè dòng 2"), ids.raft3);
  needPeople(2);
  expect((screen.getByLabelText("lồng dự kiến dòng 2") as HTMLInputElement).value).toBe("40");
  expect(within(screen.getByRole("table", { name: "Đáp ứng đơn đặt hàng" })).getByText("Đủ")).toBeTruthy();
});

it("refuses an account without the right to create plans", async () => {
  state.context.identity.subjectType = "Staff";
  render(<ToastProvider><PlanEditorPage /></ToastProvider>);
  expect(await screen.findByText(/không có quyền lập hoặc sửa/)).toBeTruthy();
});

it("lists an order that already has an active plan with the code of the plan and does not let it be chosen again", async () => {
  const planRow = (id: string, code: string, statusId: number, orderId: string) => ({ id, code, statusId, status: "", zones: [], plannedAt: "2026-11-14T06:00:00+07:00", note: null, raftCodes: [], orders: [{ id: orderId, code: "DH000002", statusId: 4401, status: "Draft" }], progress: { lines: 0, linesDone: 0, lanes: 0, lanesHarvested: 0, lanesSkipped: 0 }, createdBy: null, rowVersion: "v" });
  state.plans.mockResolvedValue({ status: "success", data: { items: [planRow(ids.line, "KHT000009", 4202, ids.order2), planRow(ids.line2, "KHT000008", 4205, ids.order)], page: 1, pageSize: 100, total: 2 } });
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await user.click(await screen.findByRole("button", { name: "Bỏ đơn DH000001" }));
  await user.click(screen.getByLabelText("Tìm đơn đặt hàng"));
  expect(await screen.findByText("KHT000009")).toBeTruthy();
  expect(screen.getByText(/Đã có kế hoạch/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /DH000002/ })).toBeNull();
});

it("serves one order: the search is open only while no order is chosen, and choosing one saves it alone", async () => {
  const user = userEvent.setup();
  render(<ToastProvider><PlanEditorPage orderIds={[ids.order]} /></ToastProvider>);
  await user.click(await screen.findByRole("button", { name: "Bỏ đơn DH000001" }));
  await user.click(screen.getByLabelText("Tìm đơn đặt hàng"));
  await user.click(await screen.findByRole("button", { name: /DH000002/ }));
  expect(await screen.findByRole("button", { name: "Bỏ đơn DH000002" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Bỏ đơn DH000001" })).toBeNull();
  expect(screen.queryByLabelText("Tìm đơn đặt hàng")).toBeNull();
});

it("keeps the order of a plan that has a lot", async () => {
  const lot = { id: ids.line2, lotCode: "L1", cageCount: 8, estimatedKg: 100, harvestedAt: "2026-11-14T06:00:00+07:00", weighedKg: null };
  state.detail.mockResolvedValue({ status: "success", data: saved({ statusId: 4203, status: "Harvesting", lines: [line(ids.line, ids.raft, "B1", zone, { state: "Harvested", lot, locked: true })] }) });
  render(<ToastProvider><PlanEditorPage id={ids.plan} /></ToastProvider>);
  expect(await screen.findByText(/không đổi được đơn/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Bỏ đơn DH000001" })).toBeNull();
  expect(screen.queryByLabelText("Tìm đơn đặt hàng")).toBeNull();
});
