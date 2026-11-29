// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  expect(screen.getByLabelText("Nhân viên cùng thu").textContent).toContain("Nguyễn An");
  expect(screen.queryByLabelText("Tiến độ thu hoạch của bè")).toBeNull();
  expect(screen.queryByLabelText("Số lồng thu được")).toBeNull();
  expect((screen.getByLabelText("Số lồng dòng 1") as HTMLInputElement).value).toBe("6");
});

it("sends the lanes picked, the lanes finished, the percent of each lane, the product line and the plan, with no crew", async () => {
  const user = userEvent.setup();
  open();
  await selectLane(1);
  await selectLane(2);
  await user.click(screen.getByRole("checkbox", { name: "Làn 2" }));
  await attachPhoto();
  await save(user);
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
  const [action, files, body, , raftId, zoneId] = state.upload.mock.calls[0];
  expect([action, files.length, raftId, zoneId]).toEqual(["harvest-record", 1, ids.raft, ids.zone]);
  expect(body).toEqual({ lanePercents: { 1: 100, 2: 60 }, laneNumbers: [1, 2], finishedLaneNumbers: [2], cageCount: 6, estimatedKg: null, productLines: [{ productId: ids.product, cageCount: 6, kg: null }], harvestPlanLineId: ids.line, workDayPlanId: ids.work });
  expect(harvestValues.safeParse(body).success).toBe(true);
});

it("the lanes finished are chosen among the lanes picked and drop out with them", async () => {
  open();
  expect(screen.getByText(/Chọn làn thu hoạch ở trên/)).toBeTruthy();
  await selectLane(1);
  const finished = screen.getByRole("group", { name: "Làn đã thu hết hàu trong chuyến này" });
  fireEvent.click(within(finished).getByRole("checkbox", { name: "Làn 1" }));
  expect((within(finished).getByRole("checkbox", { name: "Làn 1" }) as HTMLInputElement).checked).toBe(true);
  await selectLane(1);
  expect(screen.queryByRole("group", { name: "Làn đã thu hết hàu trong chuyến này" })).toBeNull();
});

it("refuses a save with no lane picked, and sends nothing", async () => {
  const user = userEvent.setup();
  open();
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText(/Làn thu hoạch: chọn ít nhất một làn/)).toBeTruthy();
  expect(state.upload).not.toHaveBeenCalled();
});

it("after the save the next step is weighing, and Để sau closes the window and tells the screen behind it to reload", async () => {
  const user = userEvent.setup(), onSaved = vi.fn(), onClose = vi.fn();
  open({ onSaved, onClose, target: { orders: [{ id: ids.line, code: "DH000006", statusId: 4401, status: "Draft", customer: null }] } });
  await selectLane(1);
  await save(user);
  expect(await screen.findByText(/đang chờ cân/)).toBeTruthy();
  expect(screen.getByText(/Lập hóa đơn giao khách/)).toBeTruthy();
  expect(onSaved).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Cân từng lồng ngay" }));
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
  await save(user);
  expect(await screen.findByText(/đang chờ cân/)).toBeTruthy();
  expect(screen.queryByText(/Lập hóa đơn giao khách/)).toBeNull();
});

it("harvesting before the oysters are mature only asks in the pop-up and still records on Đồng ý", async () => {
  const user = userEvent.setup();
  const future = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  open({ target: { expectedHarvestDate: future } });
  await selectLane(1);
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect((await screen.findByText(/Hàu chưa đủ ngày trưởng thành/)).textContent).toContain("Bạn vẫn muốn thu hoạch?");
  await user.click(screen.getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
});

it("refuses more cages than the plan line expects and takes half a cage", async () => {
  const user = userEvent.setup();
  open();
  await selectLane(1);
  const cages = screen.getByLabelText("Số lồng dòng 1");
  await user.clear(cages);
  await user.type(cages, "7");
  expect(screen.getByText("Không thu quá 6 lồng của kế hoạch.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  expect(state.upload).not.toHaveBeenCalled();
  await user.clear(cages);
  await user.type(cages, "2,5");
  await save(user);
  await waitFor(() => expect(state.upload).toHaveBeenCalledTimes(1));
  expect(state.upload.mock.calls[0][2]).toMatchObject({ cageCount: 2.5, productLines: [{ cageCount: 2.5 }] });
});

it("photos are optional: the section is collapsed, titled optional with the 3 maximum, and the form saves with none", async () => {
  const user = userEvent.setup();
  open();
  expect(screen.getByText("Ảnh thu hoạch (không bắt buộc, tối đa 3)").closest("details")?.hasAttribute("open")).toBe(false);
  await selectLane(1);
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
});
