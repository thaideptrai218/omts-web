// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const state = vi.hoisted(() => ({ detail: vi.fn(), confirm: vi.fn(), workDetail: vi.fn(), lock: vi.fn() }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
vi.mock("@/features/work-day-plans/repository", async (original) => ({ ...(await original<typeof import("@/features/work-day-plans/repository")>()), planRepository: { detail: state.workDetail, lock: state.lock } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./repository", async (original) => ({ ...(await original<typeof import("./repository")>()), planRepository: { detail: state.detail, confirm: state.confirm } }));
vi.mock("@/features/products/lot-link", async () => {
  const { lotHref } = await import("@/features/products/product-helpers");
  return { LotLink: ({ code }: { code: string }) => <a href={lotHref(code)}>{code}</a> };
});
import { ToastProvider } from "@/components/ui/toast-provider";
import type { PlanView } from "./contracts";
import type { PlanAccess } from "./plan-access";
import { PlanDetailPanel } from "./plan-detail";

const owner = { create: true, edit: true, remove: true, harvest: true, staff: true } as PlanAccess;
const lane = (laneNumber: number, state: string, lotCode: string | null = null) => ({ laneId: id(60 + laneNumber), laneNumber, state, lotCode });
const view = (patch: object = {}) => ({
  id: id(1), code: "KHT000005", statusId: 4202, status: "Confirmed", zones: [{ id: id(6), code: "DEMO-01", name: "Vùng demo" }], plannedAt: "2026-11-18T06:00:00+07:00", note: "ghi chú kế hoạch",
  createdBy: { id: id(8), name: "Nguyễn Văn Hải" }, assignedAt: "2026-11-18T01:17:00+07:00", completedAt: null, cancelledAt: null, cancelReason: null,
  orders: [{ id: id(9), code: "DH000005" }],
  lines: [{ id: id(2), lineNumber: 1, raftId: id(4), raftCode: "B1-01", zone: { id: id(6), code: "DEMO-01", name: "Vùng demo" }, note: null, lanes: [lane(3, "Harvested", "DEMO-01-B1-01-20261118")], expectedProduct: { id: id(10), code: "SP000001", name: "Hàu sữa" }, expectedCageCount: 2.5, state: "Harvested", canHarvest: false, lot: { id: id(11), lotCode: "DEMO-01-B1-01-20261118" } }],
  progress: { lines: 1, linesDone: 1, lanes: 1, lanesHarvested: 1, lanesSkipped: 0 }, allowedActions: ["Edit", "Cancel"], createdAt: "2026-11-12T08:00:00+07:00", rowVersion: "p1", ...patch,
}) as unknown as PlanView;
const open = async (plan: PlanView, access = owner) => {
  state.detail.mockResolvedValue({ status: "success", data: plan });
  render(<ToastProvider><PlanDetailPanel id={plan.id} access={access} onChanged={vi.fn()} /></ToastProvider>);
  return screen.findByRole("heading", { name: plan.code });
};

// jsdom has no <dialog> modal methods.
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });
beforeEach(() => { state.detail.mockReset(); state.confirm.mockReset(); state.workDetail.mockReset(); state.lock.mockReset(); });
afterEach(cleanup);

it("lays the plan out like the invoice row: facts, linked lines, note and sums", async () => {
  await open(view());
  const facts = screen.getByText("Thời gian dự kiến:").parentElement!.parentElement!;
  expect(within(facts).getByRole("link", { name: "DEMO-01" }).getAttribute("href")).toBe(`/farming/zones?recordId=${id(6)}&search=DEMO-01`);
  expect(within(facts).getByRole("link", { name: "DH000005" }).getAttribute("href")).toContain("DH000005");
  expect(within(facts).getByText("Nguyễn Văn Hải")).toBeTruthy();
  expect(within(facts).getByText("Hoàn thành lúc:")).toBeTruthy();
  const table = screen.getByRole("table", { name: "Dòng của kế hoạch thu hoạch" });
  expect(within(table).getByRole("link", { name: "B1-01" }).getAttribute("href")).toBe(`/farming/rafts?zoneId=${id(6)}&recordId=${id(4)}&search=B1-01`);
  expect(within(table).getByRole("link", { name: "Hàu sữa (SP000001)" }).getAttribute("href")).toBe("/sales/products?code=SP000001");
  expect(within(table).getAllByRole("link", { name: "DEMO-01-B1-01-20261118" })).not.toHaveLength(0);
  expect((screen.getByRole("textbox", { name: "Ghi chú" }) as HTMLTextAreaElement).value).toBe("ghi chú kế hoạch");
  expect((screen.getByRole("textbox", { name: "Ghi chú" }) as HTMLTextAreaElement).readOnly).toBe(true);
  const sums = screen.getByRole("textbox", { name: "Ghi chú" }).nextElementSibling as HTMLElement;
  for (const [label, value] of [["Số bè", "1"], ["Lồng dự kiến", "2,5"], ["Đã thu", "1/1 bè"]]) {
    expect(within(sums).getByText(label).nextElementSibling!.textContent).toBe(value);
  }
});

it("puts Sao chép and Hủy kế hoạch on the left and Chỉnh sửa on the right of a confirmed plan, as the API allows", async () => {
  await open(view());
  const [left, right] = [...document.querySelectorAll("footer > div")];
  expect([...left.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Sao chép", "Hủy kế hoạch"]);
  expect([...right.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Chỉnh sửa"]);
  cleanup();
  await open(view({ allowedActions: [] }), { ...owner, create: false });
  expect(screen.queryByRole("button", { name: "Hủy kế hoạch" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Sao chép" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
});

it("shows when and why a cancelled plan was cancelled instead of the completion time", async () => {
  await open(view({ statusId: 4205, status: "Cancelled", cancelledAt: "2026-11-19T09:30:00+07:00", cancelReason: "Mưa bão", allowedActions: [] }));
  expect(screen.getByText("Hủy lúc:")).toBeTruthy();
  expect(screen.getByText("Mưa bão")).toBeTruthy();
  expect(screen.queryByText("Hoàn thành lúc:")).toBeNull();
});

const zoneAccess = { owner: false, create: false, edit: false, remove: false, harvest: true, staff: true } as PlanAccess;
const ownerAccess = { ...owner, owner: true } as PlanAccess;
const buttons = () => [...document.querySelectorAll("footer button")].map((button) => button.textContent);

it("shows no plan-level button to the zone manager of a confirmed plan, only the hint and the status", async () => {
  await open(view({ allowedActions: ["Harvest", "SkipLane"], lines: [] }), zoneAccess);
  expect(buttons()).toEqual([]);
  expect(screen.getByText("Đã chốt")).toBeTruthy();
  expect(screen.getByTestId("plan-next-step").textContent).toBe("Đã chốt: bấm Ghi nhận thu hoạch ở từng bè khi kế hoạch ngày làm của bè đã chốt lịch.");
});

it("says a plan in progress completes by itself, offers no finish button, and shows nothing once it is over", async () => {
  await open(view({ statusId: 4203, status: "Harvesting", allowedActions: ["Edit", "Harvest"] }), ownerAccess);
  expect(screen.getByText("Đang thu")).toBeTruthy();
  expect(screen.getByTestId("plan-next-step").textContent).toBe("Đang thu: kế hoạch tự hoàn thành khi mọi bè đã thu xong.");
  expect(buttons()).not.toEqual(expect.arrayContaining(["Hoàn thành"]));
  expect(buttons()).not.toEqual(expect.arrayContaining(["Kết thúc"]));
  cleanup();
  await open(view({ statusId: 4204, status: "Completed", completedAt: "2026-11-19T09:30:00+07:00", allowedActions: [] }), ownerAccess);
  expect(screen.getByText("Hoàn thành")).toBeTruthy();
  expect(screen.queryByTestId("plan-next-step")).toBeNull();
  expect(buttons()).toEqual(["Sao chép"]);
});

const draft = (patch: object = {}) => view({ statusId: 4201, status: "Draft", allowedActions: ["Edit", "Confirm", "Cancel"], ...patch });

it("confirms a Phiếu tạm after asking, sending the row version, and offers no choice of who harvests", async () => {
  const user = userEvent.setup();
  state.confirm.mockResolvedValue({ status: "success", data: {} });
  await open(draft(), ownerAccess);
  expect(screen.getByTestId("plan-next-step").textContent).toBe("Phiếu tạm: kiểm tra các dòng và nhân công của từng bè, rồi chốt lịch từng bè và bấm Chốt kế hoạch.");
  expect(buttons()).toEqual(["Sao chép", "Hủy kế hoạch", "Chỉnh sửa", "Chốt kế hoạch"]);
  await user.click(screen.getByRole("button", { name: "Chốt kế hoạch" }));
  expect(screen.queryByRole("radio")).toBeNull();
  expect(state.confirm).not.toHaveBeenCalled();
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.confirm).toHaveBeenCalledWith(id(1), "p1"));
});

it("does not confirm when the question is dismissed", async () => {
  const user = userEvent.setup();
  await open(draft(), ownerAccess);
  await user.click(screen.getByRole("button", { name: "Chốt kế hoạch" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Quay lại" }));
  expect(state.confirm).not.toHaveBeenCalled();
});

it("shows the sentence of the API when the confirm is refused", async () => {
  const user = userEvent.setup();
  state.confirm.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-GEN-09", problem: { message: "Bè B1-01 chưa đủ người." }, uncertain: false });
  await open(draft(), ownerAccess);
  await user.click(screen.getByRole("button", { name: "Chốt kế hoạch" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.confirm).toHaveBeenCalled());
  expect(await screen.findByRole("alert")).toBeTruthy();
});

const shortLine = (workPlan: object) => ({ ...view().lines[0], workPlan });
const staffed = { id: id(70), code: "KNL000003", status: "Ready", requiredPeople: 4, present: 4, missing: 0, full: true };
const unstaffed = { id: id(71), code: "KNL000004", status: "Staffing", requiredPeople: 5, present: 3, missing: 2, full: false };

const knl = (work: { id: string; code: string; status: string; missing: number }) => ({ id: work.id, code: work.code, status: work.status, rowVersion: `rv-${work.id}`,
  staffing: { required: 5, confirmed: 5 - work.missing, outsiders: 0, present: 5 - work.missing, missing: work.missing, invited: 0, full: work.missing === 0 } });

it("warns which rafts are not locked but keeps Chốt kế hoạch pressable; it is plain once every raft is locked, short of people or not", async () => {
  await open(draft({ lines: [shortLine({ ...staffed, status: "Locked" }), { ...shortLine(unstaffed), id: id(3), raftCode: "B1-02" }] }), ownerAccess);
  expect((screen.getByRole("button", { name: "Chốt kế hoạch" }) as HTMLButtonElement).disabled).toBe(false);
  expect(screen.getByTestId("plan-not-locked").textContent).toContain("Bè B1-02 chưa chốt lịch");
  cleanup();
  await open(draft({ lines: [shortLine({ ...unstaffed, status: "Locked" })] }), ownerAccess);
  expect((screen.getByRole("button", { name: "Chốt kế hoạch" }) as HTMLButtonElement).disabled).toBe(false);
  expect(screen.queryByTestId("plan-not-locked")).toBeNull();
});

it("asks once for the rafts not locked, locks them in order (a short raft asks its own question) and then confirms the KHT", async () => {
  const user = userEvent.setup();
  const works: Record<string, ReturnType<typeof knl>> = { [id(71)]: knl({ id: id(71), code: "KNL000004", status: "Staffing", missing: 2 }), [id(70)]: knl({ id: id(70), code: "KNL000003", status: "Ready", missing: 0 }) };
  state.workDetail.mockImplementation(async (workId: string) => ({ status: "success", data: works[workId] }));
  state.lock.mockImplementation(async (workId: string) => ({ status: "success", data: { ...works[workId], status: "Locked" } }));
  state.confirm.mockResolvedValue({ status: "success", data: { warnings: ["Bè B1-01 (KNL000004) còn thiếu 2 người."] } });
  await open(draft({ lines: [shortLine(unstaffed), { ...shortLine(staffed), id: id(3), raftCode: "B1-02" }] }), ownerAccess);
  await user.click(screen.getByRole("button", { name: "Chốt kế hoạch" }));
  expect(await screen.findByText(/Còn 2 bè chưa chốt lịch — chốt lịch các bè rồi chốt kế hoạch\?/)).toBeTruthy();
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  expect(await screen.findByText(/Bè B1-01: Chốt khi còn thiếu 2 người\?/)).toBeTruthy();
  expect(state.lock).not.toHaveBeenCalled();
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.confirm).toHaveBeenCalledTimes(1));
  expect(state.lock.mock.calls.map((call) => [call[0], call[1]])).toEqual([[id(71), true], [id(70), false]]);
  expect(state.confirm).toHaveBeenCalledWith(id(1));
});

it("changes nothing when the person says no to locking the rafts, and stops at the raft whose short question is declined", async () => {
  const user = userEvent.setup();
  const works = { [id(71)]: knl({ id: id(71), code: "KNL000004", status: "Staffing", missing: 2 }) };
  state.workDetail.mockImplementation(async (workId: string) => ({ status: "success", data: works[workId as keyof typeof works] }));
  await open(draft({ lines: [shortLine(unstaffed)] }), ownerAccess);
  await user.click(screen.getByRole("button", { name: "Chốt kế hoạch" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Quay lại" }));
  expect(state.workDetail).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Chốt kế hoạch" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await screen.findByText(/Bè B1-01: Chốt khi còn thiếu 2 người\?/);
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Quay lại" }));
  expect(state.lock).not.toHaveBeenCalled();
  expect(state.confirm).not.toHaveBeenCalled();
});

it("shows the raft and the reason when locking a raft fails, and does not confirm the KHT", async () => {
  const user = userEvent.setup();
  state.workDetail.mockResolvedValue({ status: "success", data: knl({ id: id(70), code: "KNL000003", status: "Ready", missing: 0 }) });
  state.lock.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false, problem: { reasonCode: "PAST_DAY", message: "Ngày làm đã qua nên không chốt lịch được." } });
  await open(draft({ lines: [shortLine(staffed)] }), ownerAccess);
  await user.click(screen.getByRole("button", { name: "Chốt kế hoạch" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Bè B1-01: Ngày làm đã qua nên không chốt lịch được.");
  expect(state.confirm).not.toHaveBeenCalled();
});

it("has a Chốt lịch button on the row of each raft that is still open and one Chốt lịch tất cả bè", async () => {
  const user = userEvent.setup();
  const work = knl({ id: id(70), code: "KNL000003", status: "Ready", missing: 0 });
  state.workDetail.mockResolvedValue({ status: "success", data: work });
  state.lock.mockResolvedValue({ status: "success", data: { ...work, status: "Locked" } });
  await open(draft({ lines: [shortLine(staffed), { ...shortLine({ ...unstaffed, status: "Locked" }), id: id(3), raftCode: "B1-02" }] }), ownerAccess);
  await user.click(screen.getByRole("tab", { name: "Bè và nhân công" }));
  expect(screen.getByRole("button", { name: "Chốt lịch bè B1-01" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Chốt lịch bè B1-02" })).toBeNull();
  expect(screen.getByRole("button", { name: "Chốt lịch tất cả bè (1)" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Chốt lịch bè B1-01" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.lock).toHaveBeenCalledWith(id(70), false, "rv-" + id(70)));
});

it("lists the work-day plan of each raft under Bè và nhân công with people and status, instead of the old crew picker", async () => {
  const user = userEvent.setup();
  await open(view({ lines: [shortLine(unstaffed)] }), ownerAccess);
  await user.click(screen.getByRole("tab", { name: "Bè và nhân công" }));
  const table = screen.getByRole("table", { name: "Bè và nhân công của kế hoạch" });
  const row = within(table).getByRole("row", { name: /B1-01/ });
  expect(within(row).getByText("3/5")).toBeTruthy();
  expect(within(row).getByText("Chưa đủ người")).toBeTruthy();
  expect(within(row).getByText("Thiếu 2 người")).toBeTruthy();
  expect(within(row).getByRole("button", { name: "KNL000004" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
  // Being short of people only warns: the harvest can still be recorded from the row.
  expect(within(row).getByRole("button", { name: /Ghi nhận thu hoạch/ })).toBeTruthy();
});

it("offers Ghi nhận on the row of a raft whose work-day plan is Đủ người, the one way to record its harvest", async () => {
  const user = userEvent.setup();
  await open(view({ lines: [shortLine({ ...unstaffed, status: "Ready", present: 5, requiredPeople: 5, missing: 0, full: true })] }), ownerAccess);
  await user.click(screen.getByRole("tab", { name: "Bè và nhân công" }));
  const row = within(screen.getByRole("table", { name: "Bè và nhân công của kế hoạch" })).getByRole("row", { name: /B1-01/ });
  expect(within(row).getByRole("button", { name: "Ghi nhận thu hoạch B1-01" })).toBeTruthy();
});
