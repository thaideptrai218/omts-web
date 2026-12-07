// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@/components/ui/toast-provider";

const ids = { product: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b01", line: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b07", zone: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a11", raft: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a12", lot: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a14", work: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a15", cycle: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a16" };
const state = vi.hoisted(() => ({ upload: vi.fn(), all: vi.fn(), push: vi.fn(), subjectType: "CooperativeOwner", permissions: [] as unknown[] }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: state.push }) }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: state.subjectType }, permissions: { functionPermissions: state.permissions } }) }));
vi.mock("./records-shared", async (original) => ({ ...(await original<typeof import("./records-shared")>()), harvestRepo: { upload: state.upload, read: vi.fn(async () => ({ status: "error", httpStatus: 404, uncertain: false })), write: vi.fn() } }));
vi.mock("@/features/products/repository", async (original) => ({ ...(await original<typeof import("@/features/products/repository")>()), productRepository: { all: state.all } }));
// jsdom cannot decode images; the picker only needs the file back.
vi.mock("@/components/form/photo-compression", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/components/form/photo-compression")>()), compressPhoto: async (file: File) => file }));
import { attachPhoto, selectLane } from "./record-form-test-helpers";
import { HarvestLaneForm, harvestInvalidFieldText } from "./records-harvest-lane-form";
import { harvestValues } from "./records-contracts";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";

const product = { id: ids.product, code: "SP000001", name: "Hàu sữa", unitPrice: 60000, statusId: 101, status: "In Use", rowVersion: "v", unit: "kg", createdAt: "x", units: [] };
const target = { lineId: ids.line, planCode: "KHT000001", raftCode: "B1", expectedProductId: ids.product, expectedCageCount: 6 };
const lane = (laneNumber: number, patch: object = {}) => ({ laneNumber, canHarvest: true, state: "Growing" as const, ...patch });
const cycle = { id: ids.cycle, startDate: "2026-10-02", closeDate: null, statusId: 1, status: "Open", rowVersion: "v" };
const data = (patch: object = {}) => ({ raftId: ids.raft, raftCode: "B1", cycle, averageKgPerCage: 50, canRecordHarvest: true, orders: [], lots: [], lanes: [lane(1), lane(2, { state: "BeingHarvested", harvestedPercent: 40 }), lane(3, { canHarvest: false, state: "NotSeeded", reasonCode: "NotSeeded" })], ...patch });
const workPlan = { id: ids.work, code: "KNL000007", members: [{ id: ids.line, employeeId: ids.line, code: "NV01", name: "Nguyễn An", state: "Accepted", assignmentId: ids.line }], outsiders: [] } as unknown as WorkDayPlan;
const open = (over: { onClose?(): void; onSaved?(): void; target?: object; data?: object } = {}) => render(<ToastProvider>
  <HarvestLaneForm zoneId={ids.zone} raftId={ids.raft} data={data(over.data) as never} target={{ ...target, ...over.target }} workPlan={workPlan} onClose={over.onClose ?? (() => {})} onSaved={over.onSaved ?? (() => {})} /></ToastProvider>);
const fillCages = async (user: ReturnType<typeof userEvent.setup>, value = "6") => { await user.type(screen.getByLabelText("Số lồng dòng 1"), value); };
const save = async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByRole("button", { name: "Lưu" })); await user.click(await screen.findByRole("button", { name: "Đồng ý" })); };

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });
beforeEach(() => {
  state.all.mockResolvedValue({ status: "success", data: [product] });
  state.upload.mockResolvedValue({ status: "success", data: { lot: { id: ids.lot, lotCode: "B1-LOT1" }, warnings: [] } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); state.subjectType = "CooperativeOwner"; state.permissions = []; });

it("shows the KHT, the work-day plan, the product and the orders read-only, then the lane board, the plan's crew and no whole-raft progress", async () => {
  open({ target: { orders: [{ id: ids.line, code: "DH000006", statusId: 4401, status: "Draft", customer: { id: ids.line, code: "KH01", name: "Khách An" } }] } });
  expect(screen.getByRole("dialog", { name: "Thu hoạch bè B1" })).toBeTruthy();
  const head = screen.getByLabelText("Kế hoạch thu hoạch").textContent;
  expect(head).toContain("KHT000001");
  expect(head).toContain("KNL000007");
  expect(head).toContain("DH000006 · Khách An");
  expect(await screen.findByText("Hàu sữa", { selector: "dd" })).toBeTruthy();
  expect(screen.getByText("Làn thu hoạch")).toBeTruthy();
  expect(screen.getByLabelText("Người tham gia").textContent).toContain("Nguyễn An");
  expect(screen.queryByLabelText("Tiến độ thu hoạch của bè")).toBeNull();
  expect(screen.queryByLabelText("Số lồng thu được")).toBeNull();
  // The cages are counted on the boat: the field starts empty and the plan's figure is only a hint; there is no kg to type, and no percent until a lane is left unfinished.
  expect((screen.getByLabelText("Số lồng dòng 1") as HTMLInputElement).value).toBe("");
  expect(screen.getByText("Kế hoạch dự kiến ~6 lồng.")).toBeTruthy();
  expect(screen.queryByLabelText("Số kg dòng 1")).toBeNull();
  expect(screen.queryByText(/ước tính/i, { selector: "p" })).toBeNull();
  expect(screen.queryByText(/Phần trăm thu thêm trong lần này/)).toBeNull();
  expect(screen.queryByLabelText("Làn 1")).toBeNull();
});

it("sends the lanes picked, the lanes finished, the whole cages, the product line and the plan, with no crew and no kg, and the percent of the unfinished lane", async () => {
  const user = userEvent.setup();
  open();
  await selectLane(1);
  await selectLane(2);
  // A picked lane is harvested to its end by default; lane 1 is taken out of the finished ones.
  expect((screen.getByRole("checkbox", { name: "Làn 1 thu hết" }) as HTMLInputElement).checked).toBe(true);
  expect((screen.getByRole("checkbox", { name: "Làn 2 thu hết" }) as HTMLInputElement).checked).toBe(true);
  await user.click(screen.getByRole("checkbox", { name: "Làn 1 thu hết" }));
  // Only the lane left unfinished asks how much of it was taken.
  await user.type(screen.getByLabelText("Làn 1"), "30");
  expect(screen.queryByLabelText("Làn 2")).toBeNull();
  await attachPhoto();
  await fillCages(user);
  await save(user);
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
  const [action, files, body, , raftId, zoneId] = state.upload.mock.calls[0];
  expect([action, files.length, raftId, zoneId]).toEqual(["harvest-record", 1, ids.raft, ids.zone]);
  expect(body).toEqual({ laneNumbers: [1, 2], finishedLaneNumbers: [2], lanePercents: { "1": 30 }, cageCount: 6, productLines: [{ productId: ids.product, cageCount: 6, kg: null }], harvestPlanLineId: ids.line, workDayPlanId: ids.work });
  expect(harvestValues.safeParse(body).success).toBe(true);
});

it("a lane picked is ticked thu hết by default, the tick can be taken off, and it goes when the lane is unpicked", async () => {
  const user = userEvent.setup();
  open();
  expect(screen.queryByRole("checkbox", { name: "Làn 1 thu hết" })).toBeNull();
  await selectLane(1);
  expect((screen.getByRole("checkbox", { name: "Làn 1 thu hết" }) as HTMLInputElement).checked).toBe(true);
  expect(document.querySelector('[data-lane="1"]')?.getAttribute("data-active")).toBe("true");
  await user.click(screen.getByRole("checkbox", { name: "Làn 1 thu hết" }));
  expect((screen.getByRole("checkbox", { name: "Làn 1 thu hết" }) as HTMLInputElement).checked).toBe(false);
  await selectLane(1);
  expect(screen.queryByRole("checkbox", { name: "Làn 1 thu hết" })).toBeNull();
  expect(screen.getByText("Đã chọn 0 làn")).toBeTruthy();
  await selectLane(1);
  expect((screen.getByRole("checkbox", { name: "Làn 1 thu hết" }) as HTMLInputElement).checked).toBe(true);
});

it("does not save an unfinished lane without its percent, or with more than is left on it", async () => {
  const user = userEvent.setup();
  open();
  await selectLane(2);
  await user.click(screen.getByRole("checkbox", { name: "Làn 2 thu hết" }));
  await fillCages(user);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Nhập % đã thu cho làn chưa thu hết: làn 2.")).toBeTruthy();
  // 40% of lane 2 was taken by earlier lots, so 60% is the most this trip can take.
  await user.type(screen.getByLabelText("Làn 2"), "70");
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect((await screen.findAllByText(/Làn 2 chỉ còn 60% có thể thu\./)).length).toBeGreaterThan(0);
  expect(state.upload).not.toHaveBeenCalled();
});

it("greys the lanes that cannot be harvested with the reason, and a click on one picks nothing", async () => {
  open();
  const blocked = screen.getByRole("checkbox", { name: /^Làn 3:/ }) as HTMLInputElement;
  expect(blocked.disabled).toBe(true);
  expect(blocked.closest("label")?.hasAttribute("data-blocked")).toBe(true);
  expect(blocked.closest("label")?.getAttribute("title")).toMatch(/chưa thả giống/);
  fireEvent.click(blocked);
  expect(screen.getByText("Đã chọn 0 làn")).toBeTruthy();
});

it("refuses a save with no lane picked, and sends nothing", async () => {
  const user = userEvent.setup();
  open();
  await fillCages(user);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText(/Làn thu hoạch: chọn ít nhất một làn/)).toBeTruthy();
  expect(state.upload).not.toHaveBeenCalled();
});

it("after the save the next step is weighing, and Để sau closes the window and tells the screen behind it to reload", async () => {
  const user = userEvent.setup(), onSaved = vi.fn(), onClose = vi.fn();
  open({ onSaved, onClose, target: { orders: [{ id: ids.line, code: "DH000006", statusId: 4401, status: "Draft", customer: null }] } });
  await selectLane(1);
  await fillCages(user);
  await save(user);
  expect(await screen.findByText(/đang chờ cân/)).toBeTruthy();
  expect(screen.getByText(/Lập hóa đơn giao khách/)).toBeTruthy();
  expect(onSaved).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Cân lô ngay" }));
  expect(state.push).toHaveBeenCalledWith("/farming/harvest-lots?code=B1-LOT1&weigh=1");
  await user.click(screen.getByRole("button", { name: "Để sau" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(onClose).not.toHaveBeenCalled();
});

it("says nothing about the invoice to a user who may not invoice", async () => {
  const user = userEvent.setup();
  state.subjectType = "Staff"; state.permissions = [{ functionCode: "HARVESTS", action: "Create" }];
  open({ target: { orders: [{ id: ids.line, code: "DH000006", statusId: 4401, status: "Draft", customer: null }] } });
  await selectLane(1);
  await fillCages(user);
  await save(user);
  expect(await screen.findByText(/đang chờ cân/)).toBeTruthy();
  expect(screen.queryByText(/Lập hóa đơn giao khách/)).toBeNull();
});

it("harvesting before the oysters are mature only asks in the pop-up and still records on Đồng ý", async () => {
  const user = userEvent.setup();
  const future = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  open({ target: { expectedHarvestDate: future } });
  await selectLane(1);
  await fillCages(user);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect((await screen.findByText(/Hàu chưa đủ ngày trưởng thành/)).textContent).toContain("Bạn vẫn muốn thu hoạch?");
  await user.click(screen.getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
});

it("refuses empty cages with the whole-cage sentence, and takes no decimal mark", async () => {
  const user = userEvent.setup();
  open();
  await selectLane(1);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Nhập số lồng nguyên; lồng vơi vẫn tính là 1 lồng.")).toBeTruthy();
  expect(state.upload).not.toHaveBeenCalled();
  // The field takes no decimal mark: a part of a cage cannot even be typed.
  const cages = screen.getByLabelText("Số lồng dòng 1") as HTMLInputElement;
  await user.type(cages, "2,5");
  expect(cages.value).not.toContain(",");
});

it("shows a fractional plan figure as whole cages and compares with it as such", async () => {
  const user = userEvent.setup();
  open({ target: { expectedCageCount: 18.18 } });
  expect(screen.getByText("Kế hoạch dự kiến ~18 lồng.")).toBeTruthy();
  expect((screen.getByLabelText("Số lồng dòng 1") as HTMLInputElement).value).toBe("");
  await user.type(screen.getByLabelText("Số lồng dòng 1"), "18");
  expect(screen.queryByText(/Vượt kế hoạch/)).toBeNull();
});

it("warns, and still records, when the cages pass what the plan line expects", async () => {
  const user = userEvent.setup();
  open();
  await selectLane(1);
  const cages = screen.getByLabelText("Số lồng dòng 1");
  await user.clear(cages);
  await user.type(cages, "7");
  expect(screen.getByText(/Vượt kế hoạch: 7 lồng, kế hoạch dự kiến 6 lồng\. Vẫn lưu được\./)).toBeTruthy();
  await user.clear(cages);
  await user.type(cages, "2");
  expect(screen.queryByText(/Vượt kế hoạch/)).toBeNull();
  await save(user);
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
  expect(state.upload.mock.calls[0][2]).toMatchObject({ cageCount: 2, productLines: [{ cageCount: 2 }] });
});

it("records more cages than the plan line expects after the warning is part of the question", async () => {
  const user = userEvent.setup();
  open();
  await selectLane(1);
  const cages = screen.getByLabelText("Số lồng dòng 1");
  await user.clear(cages);
  await user.type(cages, "7");
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  await screen.findByRole("button", { name: "Đồng ý" });
  expect(screen.getByText(/Ghi nhận 7 lồng/).textContent).toContain("Vượt kế hoạch: 7 lồng");
  await user.click(screen.getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
  expect(state.upload.mock.calls[0][2]).toMatchObject({ cageCount: 7 });
});

it("photos are optional: the section is collapsed, titled optional with the 3 maximum, and the form saves with none", async () => {
  const user = userEvent.setup();
  open();
  expect(screen.getByText("Ảnh thu hoạch (không bắt buộc, tối đa 3)").closest("details")?.hasAttribute("open")).toBe(false);
  await selectLane(1);
  await fillCages(user);
  await save(user);
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
  expect(state.upload.mock.calls[0][1]).toHaveLength(0);
});

it("names the first field the check refused in the words of the screen", () => {
  const refused = (value: object) => { const result = harvestValues.safeParse(value); return result.success ? "" : harvestInvalidFieldText(result.error); };
  const base = { laneNumbers: [1], finishedLaneNumbers: [], cageCount: 1, estimatedKg: null, productLines: [{ productId: ids.product, cageCount: 1, kg: null }] };
  expect(refused({ ...base, laneNumbers: [] })).toMatch(/Làn thu hoạch/);
  expect(refused({ ...base, laneNumbers: [1], finishedLaneNumbers: [2] })).toMatch(/Thông tin chuyến thu hoạch chưa hợp lệ/);
  expect(refused({ ...base, cageCount: 0 })).toMatch(/Số lồng thu hoạch/);
  expect(refused({ ...base, cageCount: 1.5 })).toMatch(/số lồng nguyên/);
});
