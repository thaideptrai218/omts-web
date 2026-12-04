// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ closeSheet: vi.fn(), reopenSheet: vi.fn(), sheets: vi.fn(), sheetCages: vi.fn(), addCage: vi.fn(), updateCage: vi.fn(), removeCage: vi.fn(), weigh: vi.fn(), createSheet: vi.fn(), setSheetOrder: vi.fn(), deleteSheet: vi.fn() }));
vi.mock("./repository", () => ({ lotRepository: repo }));
vi.mock("@/features/sales-orders/repository", () => ({ orderRepository: { list: vi.fn().mockResolvedValue({ status: "success", data: { items: [] } }) } }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { LotWeighTab } from "./lot-weigh-tab";
import { clearCageQueues } from "./cage-write-queue";

const p1 = "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b01", lotId = "122bb318-a72e-49aa-a8d7-a6169f889007";
const sheetA = "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0a01", sheetB = "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0a02", orderA = "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0c01";
const cageId = (n: number) => `0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d1b${String(n).padStart(2, "0")}`;
const cage = (n: number, kg: number) => ({ id: cageId(n), number: n, productId: p1, kg, weighedAt: "2026-11-17T09:00:00+07:00" });
const sheet = (patch: object = {}): Record<string, unknown> & { sheetId: string; cages: Cage[]; salesOrderId: unknown; orderCode: unknown; customerCode: unknown; customerName: unknown; sheetNumber: number; sheetCode: string; rowVersion: string } => ({
  sheetId: sheetA, sheetNumber: 1, sheetCode: "LTH000007-P1", salesOrderId: orderA, orderCode: "DH000001", customerCode: "KH000001", customerName: "Anh Bảy", orderKg: 500, weighedByName: "Chủ HTX", invoiced: false, completed: false, canChangeOrder: true, canMoveCages: false,
  lotId, lotCode: "LTH000007", statusId: 2904, status: "AwaitingWeighing", rowVersion: "v1", harvestedCages: 12, estimatedKg: 600, cages: [], products: [{ productId: p1, productCode: "HS", productName: "Hàu sữa", harvestedCages: 12, weighedCages: 0, cagesKg: 0, weighedKg: null }],
  cagesKg: 0, weighedKg: null, weighedAt: null, needsCompleting: false, canEdit: true, orderCodes: ["DH000001"], traderName: null, traderCages: [], traderCagesKg: null, agreement: null, needsAgreement: false, canAgree: false, stage: null, mismatchedCages: [], closure: null, canClose: false, canCloseOnBehalf: false, canReopen: false, ...patch,
});
type Cage = { id: string; number: number; productId: string; kg: number; weighedAt: string };
const line = (view: ReturnType<typeof sheet> & { cages: Cage[] }, patch: object = {}) => ({ sheetId: view.sheetId, number: view.sheetNumber, code: view.sheetCode, salesOrderId: view.salesOrderId, orderCode: view.orderCode, customerCode: view.customerCode, customerName: view.customerName, orderKg: view.orderKg,
  cageCount: view.cages.length, cagesKg: view.cages.reduce((sum: number, item: Cage) => sum + item.kg, 0), traderCageCount: 0, weighedKg: null, weighedAt: null, needsCompleting: false, completed: false, agreed: false, needsAgreement: false, invoiced: false, stage: null, rowVersion: view.rowVersion, ...patch });
const summary = (sheets: ReturnType<typeof line>[], patch: object = {}) => ({ lotId, lotCode: "LTH000007", statusId: 2904, status: "AwaitingWeighing", harvestedCages: 12, weighedCages: sheets.reduce((sum, item) => sum + item.cageCount, 0),
  cagesDifference: 0, cagesKg: sheets.reduce((sum, item) => sum + item.cagesKg, 0), weighedKg: null, canCreateOrderSheet: true, canWeigh: true, sheets, ...patch });
const ok = (data: unknown) => ({ status: "success", data });
const lot = { id: lotId, lotCode: "LTH000007", raftCode: "B1", harvestedAt: "2026-11-17T08:00:00+07:00", cageCount: 12, kgPerCage: 50, estimatedKg: 600, rowVersion: "v1", weighedByName: "Chủ HTX",
  productLines: [{ productId: p1, productCode: "HS", productName: "Hàu sữa", cageCount: 12, kg: 600 }], references: { seedLots: [], salesOrders: [{ id: orderA, code: "DH000001" }] } } as never;
const mount = (onSaved = vi.fn()) => render(<ToastProvider><LotWeighTab lot={lot} zoneId="z" onSaved={onSaved} /></ToastProvider>);

beforeAll(() => {
  // jsdom has no <dialog> modal API; the confirmation dialog only needs it to open and close.
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
beforeEach(() => {
  const view = sheet();
  repo.sheets.mockResolvedValue(ok(summary([line(view)])));
  repo.sheetCages.mockResolvedValue(ok(view));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); clearCageQueues(); });
type View = ReturnType<typeof sheet>;
/** The API as a lot with these sheets answers it: the list, and each sheet by its id. */
const serve = (views: View[], patch: object = {}) => {
  repo.sheets.mockResolvedValue(ok(summary(views.map((view) => line(view)), patch)));
  repo.sheetCages.mockImplementation((_lot: string, _zone: string, id: string) => Promise.resolve(ok(views.find((view) => view.sheetId === id) ?? views[0])));
};
const sheetB2 = (patch: object = {}) => sheet({ sheetId: sheetB, sheetNumber: 2, sheetCode: "LTH000007-P2", salesOrderId: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0c02", orderCode: "DH000002", customerCode: "KH000002", customerName: "Chị Tám", orderCodes: ["DH000002"], ...patch });
const freeSheet = (patch: object = {}) => sheet({ sheetId: sheetB, sheetNumber: 2, sheetCode: "LTH000007-P2", salesOrderId: null, orderCode: null, customerCode: null, customerName: null, orderKg: null, orderCodes: [], ...patch });
const row = (name: RegExp) => screen.findByRole("button", { name });
const openRow = async (name: RegExp) => { fireEvent.click(await row(name)); return within(await screen.findByRole("dialog")); };
const grid = () => [...document.querySelectorAll<HTMLElement>('[aria-label="Các lồng của phiếu cân"] [data-state]')];
const states = () => grid().map((tile) => tile.dataset.state);
const field = (number: number) => screen.getByLabelText(`Kg lồng số ${number}`) as HTMLInputElement;
const typeInto = (number: number, value: string, key = "Enter") => { const input = field(number); fireEvent.change(input, { target: { value } }); if (key) fireEvent.keyDown(input, { key }); return input; };
const statusTexts = () => screen.getAllByRole("status").map((node) => node.textContent ?? "");

it("lists one row per sheet with the customer, the order, the cages asked and weighed and where it stands, then Chưa gắn đơn when no free sheet exists", async () => {
  const a = sheet({ cages: [cage(1, 50), cage(2, 51.2)], needsCompleting: true }), b = sheetB2({ orderKg: 120 });
  serve([a, b]);
  mount();
  const table = within(await screen.findByRole("table", { name: "Các phiếu cân của lô" }));
  expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Khách", "Đơn", "Đặt", "Đã cân", "Kg", "Trạng thái"]);
  const rows = table.getAllByRole("button");
  expect(rows).toHaveLength(3);
  const anh = within(rows[0]), chi = within(rows[1]), free = within(rows[2]);
  expect([anh.getByText("Anh Bảy"), anh.getByText("DH000001"), anh.getByText("10 lồng"), anh.getByText("2/10 lồng"), anh.getByText("101,2"), anh.getByText("Đang cân")].every(Boolean)).toBe(true);
  // 120 kg at 50 kg a cage is 3 cages: a part of a cage counts as one more.
  expect([chi.getByText("Chị Tám"), chi.getByText("DH000002"), chi.getByText("3 lồng"), chi.getByText("0/3 lồng"), chi.getByText("Chưa cân")].every(Boolean)).toBe(true);
  expect(free.getByText("Chưa gắn đơn")).toBeTruthy();
  expect(free.getByText("Chưa cân")).toBeTruthy();
  expect(screen.getByLabelText("Số lồng của lô").textContent).toBe("Thu 12 lồng · đã cân 2 · còn 10 lồng chưa cân · tổng 101,2 kg");
});

it("adds no second Chưa gắn đơn row when the lot already has a free sheet, and none when the account cannot weigh", async () => {
  serve([sheet(), freeSheet({ cages: [cage(1, 30)] })]);
  mount();
  await screen.findByRole("table", { name: "Các phiếu cân của lô" });
  expect(screen.getAllByRole("button", { name: /Mở phiếu cân của Chưa gắn đơn/ })).toHaveLength(1);
  expect(within(screen.getByRole("button", { name: /Mở phiếu cân của Chưa gắn đơn/ })).getByText("1 lồng")).toBeTruthy();
  cleanup(); clearCageQueues();
  serve([sheet()], { canWeigh: false });
  mount();
  await screen.findByRole("table", { name: "Các phiếu cân của lô" });
  expect(screen.queryByRole("button", { name: /Mở phiếu cân của Chưa gắn đơn/ })).toBeNull();
});

it.each([
  ["has an invoice", { invoiced: true }, "Đã có hóa đơn"], ["is completed", { completed: true }, "Đã hoàn tất"], ["is completed and changed after", { completed: true, needsCompleting: true }, "Cần hoàn tất lại"],
  ["is completed and waits for the trader", { completed: true, needsAgreement: true }, "Chờ thương lái đồng ý"], ["is completed and agreed by the trader", { completed: true, agreed: true }, "Thương lái đã đồng ý"],
])("shows the stage of a sheet that %s", async (_name, patch, label) => {
  const view = sheet({ cages: [cage(1, 50)] });
  repo.sheets.mockResolvedValue(ok(summary([line(view, patch)])));
  mount();
  expect(within(await row(/Mở phiếu cân của Anh Bảy/)).getByText(label)).toBeTruthy();
});

it("opens the sheet of a row in a dialog titled with the customer and the order, with the cages left of the lot", async () => {
  serve([sheet({ cages: [cage(1, 50), cage(2, 51.2)], needsCompleting: true })]);
  mount();
  fireEvent.click(await row(/Mở phiếu cân của Anh Bảy, đơn DH000001/));
  const dialog = await screen.findByRole("dialog", { name: "Cân cho Anh Bảy · DH000001" });
  const panel = within(dialog);
  await panel.findByLabelText("Kg lồng số 3");
  expect(statusTexts()).toContain("Lô thu 12 lồng · còn 10 lồng chưa cân");
  expect(panel.getByRole("link", { name: "DH000001" }).getAttribute("href")).toContain("code=DH000001");
  expect(panel.getByRole("link", { name: "KH000001" })).toBeTruthy();
  expect(panel.getByRole("button", { name: "Hoàn tất · 101,2 kg" })).toBeTruthy();
});

it("opens a row with the keyboard too", async () => {
  serve([sheet()]);
  mount();
  fireEvent.keyDown(await row(/Mở phiếu cân của Anh Bảy/), { key: "Enter" });
  expect(await screen.findByRole("dialog", { name: "Cân cho Anh Bảy · DH000001" })).toBeTruthy();
});

it("lists as many tiles as the order asks for: the weighed ones with their kg, the rest as fields to type into", async () => {
  serve([sheet({ cages: [cage(1, 50), cage(2, 51.2), cage(4, 49)], needsCompleting: true })]);
  mount();
  const panel = await openRow(/Anh Bảy/);
  await panel.findByLabelText("Kg lồng số 3");
  // 500 kg at 50 kg a cage: ten tiles, numbers 1 to 10, in order.
  expect(grid()).toHaveLength(10);
  expect(states()).toEqual(["weighed", "weighed", "empty", "weighed", "empty", "empty", "empty", "empty", "empty", "empty"]);
  expect(panel.getByRole("button", { name: "Sửa lồng số 2" }).textContent).toContain("51,2");
  expect([3, 5, 6, 7, 8, 9, 10].map((number) => field(number).dataset.empty)).toEqual(["3", "5", "6", "7", "8", "9", "10"]);
  expect(panel.queryByLabelText("Kg của lồng tiếp theo")).toBeNull();
});

it("lists at least the highest cage number the sheet has, and what the lot has left for the sheet without an order", async () => {
  serve([sheet({ orderKg: 100, cages: [cage(1, 50), cage(2, 50), cage(3, 50)], needsCompleting: true })]);
  mount();
  const panel = await openRow(/Anh Bảy/);
  await panel.findByRole("button", { name: "Sửa lồng số 3" });
  expect(states()).toEqual(["weighed", "weighed", "weighed"]);
  cleanup(); clearCageQueues();
  // The lot harvested 12 cages and the order takes 2: Chưa gắn đơn lists the 10 left.
  serve([sheet({ orderKg: 100 })]);
  mount();
  await openRow(/Chưa gắn đơn/);
  await screen.findByLabelText("Kg lồng số 10");
  expect(states()).toEqual(Array(10).fill("empty"));
});

it("types a kg with a comma into an empty tile, Enter queues the cage with the number of that tile and the focus moves to the next empty tile", async () => {
  const view = sheet({ cages: [cage(3, 12.5)], needsCompleting: true });
  serve([sheet({ cages: [cage(1, 50), cage(2, 51)], needsCompleting: true })]);
  repo.addCage.mockResolvedValue(ok({ ...view, cages: [cage(1, 50), cage(2, 51), cage(3, 12.5)] }));
  mount();
  await openRow(/Anh Bảy/);
  await screen.findByLabelText("Kg lồng số 3");
  typeInto(3, "12,5");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, kg: 12.5, number: 3, clientOperationId: expect.stringMatching(/^[0-9a-f-]{36}$/) }));
  await waitFor(() => expect(document.activeElement).toBe(field(4)));
  await waitFor(() => expect(screen.getByRole("button", { name: "Sửa lồng số 3" }).textContent).toContain("12,5"));
  expect(states().slice(0, 4)).toEqual(["weighed", "weighed", "weighed", "empty"]);
});

it("saves a cage when the field is left with a valid kg, and only once", async () => {
  serve([sheet()]);
  repo.addCage.mockResolvedValue(ok(sheet({ cages: [cage(1, 20)] })));
  mount();
  await openRow(/Anh Bảy/);
  await screen.findByLabelText("Kg lồng số 1");
  const input = typeInto(1, "20", "");
  fireEvent.blur(input);
  fireEvent.blur(input);
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", expect.objectContaining({ number: 1, kg: 20 }));
});

it.each([["0", "lớn hơn 0"], ["1,2345", "3 số lẻ"], ["abc", "số kg"]])("sends nothing for %s and marks the tile", async (value, message) => {
  serve([sheet()]);
  mount();
  await openRow(/Anh Bảy/);
  await screen.findByLabelText("Kg lồng số 1");
  const input = typeInto(1, value);
  fireEvent.blur(input);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(input.closest("label")?.getAttribute("title")?.toLowerCase()).toContain(message);
  expect(repo.addCage).not.toHaveBeenCalled();
});

it("saves a kg far from the others without asking and marks the tile amber afterwards", async () => {
  const base = [cage(1, 50), cage(2, 51), cage(3, 49), cage(4, 50), cage(5, 51)];
  serve([sheet({ cages: base, needsCompleting: true })]);
  repo.addCage.mockResolvedValue(ok(sheet({ cages: [...base, cage(6, 512)] })));
  mount();
  await openRow(/Anh Bảy/);
  await screen.findByLabelText("Kg lồng số 6");
  typeInto(6, "512");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(document.querySelector('[data-unusual="true"]')?.textContent).toContain("512"));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
});

it("a lot whose sheets already hold every harvested cage shows no field and says it is fully weighed", async () => {
  const a = sheet({ cages: [cage(1, 50), cage(2, 51)], needsCompleting: true }), b = sheetB2({ cages: [cage(1, 20), cage(2, 21)], needsCompleting: true });
  serve([a, b], { harvestedCages: 4 });
  mount();
  expect((await screen.findByLabelText("Số lồng của lô")).textContent).toBe("Thu 4 lồng · đã cân 4 · đã cân đủ · tổng 142 kg");
  const panel = await openRow(/Anh Bảy/);
  await panel.findByRole("button", { name: "Sửa lồng số 2" });
  expect(statusTexts()).toContain("Lô đã cân đủ 4 lồng đã thu, không cân thêm được.");
  expect(document.querySelector("input[data-empty]")).toBeNull();
  expect(panel.queryByRole("button", { name: "Thêm lồng" })).toBeNull();
  // The ten cages the order asks for are still listed, the eight not weighed as plain tiles that take nothing.
  expect(states()).toEqual(["weighed", "weighed", ...Array(8).fill("empty")]);
  expect(grid().slice(2).every((tile) => tile.dataset.locked === "true" && tile.tagName !== "LABEL")).toBe(true);
  // The cages already weighed can still be corrected.
  expect(panel.getByRole("button", { name: "Sửa lồng số 1" })).toBeTruthy();
});

it("Thêm lồng adds one more empty tile", async () => {
  serve([sheet({ cages: [cage(1, 50)], needsCompleting: true })]);
  mount();
  const panel = await openRow(/Anh Bảy/);
  await panel.findByLabelText("Kg lồng số 10");
  expect(grid()).toHaveLength(10);
  fireEvent.click(panel.getByRole("button", { name: "Thêm lồng" }));
  expect(await screen.findByLabelText("Kg lồng số 11")).toBeTruthy();
  expect(grid()).toHaveLength(11);
  expect(states().at(-1)).toBe("empty");
});

it("a sheet without cages and without slots says so and lets the cages be added by hand", async () => {
  serve([sheet({ orderKg: null })]);
  mount();
  const panel = await openRow(/Anh Bảy/);
  expect(await panel.findByText(/Bấm "Thêm lồng" để cân/)).toBeTruthy();
  expect(grid()).toHaveLength(0);
  fireEvent.click(panel.getByRole("button", { name: "Thêm lồng" }));
  expect(await screen.findByLabelText("Kg lồng số 1")).toBeTruthy();
});

it("a weighed tile opens the editor with the kg and Xóa, and no sheet select when the account may not move cages", async () => {
  serve([sheet({ cages: [cage(1, 12), cage(2, 13)], needsCompleting: true }), sheetB2()]);
  mount();
  const panel = await openRow(/Anh Bảy/);
  fireEvent.click(await panel.findByRole("button", { name: "Sửa lồng số 2" }));
  expect(field(2).value).toBe("13");
  expect(panel.getByRole("button", { name: "Xóa" })).toBeTruthy();
  expect(panel.getByRole("button", { name: "Lưu" })).toBeTruthy();
  expect(screen.queryByLabelText("Phiếu cân của lồng số 2")).toBeNull();
});

it("corrects a tile in place and saves it by its id", async () => {
  const view = sheet({ cages: [cage(1, 12), cage(2, 13)], needsCompleting: true });
  serve([view]);
  repo.updateCage.mockResolvedValue(ok({ ...view, cages: [cage(1, 12), cage(2, 14)] }));
  mount();
  const panel = await openRow(/Anh Bảy/);
  fireEvent.click(await panel.findByRole("button", { name: "Sửa lồng số 2" }));
  typeInto(2, "14");
  await waitFor(() => expect(repo.updateCage).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, cageId: cageId(2), kg: 14 }));
  await waitFor(() => expect(screen.queryByRole("group", { name: "Sửa lồng số 2" })).toBeNull());
  await waitFor(() => expect(screen.getByRole("button", { name: "Sửa lồng số 2" }).textContent).toContain("14"));
});

it("moves a cage to another sheet of the lot when the API allows it", async () => {
  const view = sheet({ cages: [cage(1, 12)], needsCompleting: true, canMoveCages: true });
  serve([view, sheetB2()]);
  repo.updateCage.mockResolvedValue(ok({ ...view, cages: [] }));
  mount();
  const panel = await openRow(/Anh Bảy/);
  fireEvent.click(await panel.findByRole("button", { name: "Sửa lồng số 1" }));
  const select = screen.getByLabelText("Phiếu cân của lồng số 1") as HTMLSelectElement;
  expect([...select.options].map((option) => option.textContent)).toEqual(["Giữ ở phiếu này", "Chị Tám · DH000002"]);
  fireEvent.change(select, { target: { value: sheetB } });
  fireEvent.click(panel.getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(repo.updateCage).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, cageId: cageId(1), moveToSheetId: sheetB }));
});

it("closes the editor with Esc and sends nothing", async () => {
  serve([sheet({ cages: [cage(1, 12)], needsCompleting: true })]);
  mount();
  const panel = await openRow(/Anh Bảy/);
  fireEvent.click(await panel.findByRole("button", { name: "Sửa lồng số 1" }));
  fireEvent.keyDown(field(1), { key: "Escape" });
  expect(screen.queryByRole("group", { name: "Sửa lồng số 1" })).toBeNull();
  expect(repo.updateCage).not.toHaveBeenCalled();
});

it("removes a cage only after the confirmation, and its number is an empty tile again", async () => {
  serve([sheet({ cages: [cage(1, 12)], needsCompleting: true })]);
  repo.removeCage.mockResolvedValue(ok(sheet()));
  mount();
  const panel = await openRow(/Anh Bảy/);
  fireEvent.click(await panel.findByRole("button", { name: "Sửa lồng số 1" }));
  fireEvent.click(panel.getByRole("button", { name: "Xóa" }));
  expect(repo.removeCage).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: /Đồng ý/ }));
  await waitFor(() => expect(repo.removeCage).toHaveBeenCalledWith(lotId, "z", sheetA, cageId(1)));
  await waitFor(() => expect(states()[0]).toBe("empty"));
  expect(field(1).value).toBe("");
});

it("each sheet numbers its cages from 1", async () => {
  serve([sheet({ cages: [cage(1, 50)], needsCompleting: true }), sheetB2()]);
  repo.addCage.mockResolvedValue(ok(sheetB2({ cages: [cage(1, 20)] })));
  mount();
  await openRow(/Chị Tám/);
  await screen.findByLabelText("Kg lồng số 1");
  expect(states()[0]).toBe("empty");
  typeInto(1, "20");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", expect.objectContaining({ sheetId: sheetB, number: 1, kg: 20 })));
});

it("typing into the Chưa gắn đơn row makes the sheet first, then puts the cage in it with the number of the tile", async () => {
  const free = freeSheet();
  serve([sheet({ orderKg: 100 })]);
  repo.sheetCages.mockImplementation((_lot: string, _zone: string, id: string) => Promise.resolve(ok(id === sheetB ? free : sheet({ orderKg: 100 }))));
  repo.createSheet.mockResolvedValue(ok(free));
  repo.addCage.mockResolvedValue(ok({ ...free, cages: [cage(2, 30)] }));
  mount();
  const panel = await openRow(/Chưa gắn đơn/);
  expect(screen.getByRole("dialog", { name: "Cân cho Chưa gắn đơn" })).toBeTruthy();
  await panel.findByLabelText("Kg lồng số 2");
  typeInto(2, "30");
  await waitFor(() => expect(repo.createSheet).toHaveBeenCalledWith(lotId, "z", {}));
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", expect.objectContaining({ sheetId: sheetB, kg: 30 })));
  expect(repo.createSheet).toHaveBeenCalledTimes(1);
});

it("keeps the cage typed into Chưa gắn đơn and offers to try again when the sheet cannot be made", async () => {
  serve([sheet({ orderKg: 100 })]);
  repo.createSheet.mockResolvedValueOnce({ status: "error", httpStatus: 500, uncertain: false });
  mount();
  const panel = await openRow(/Chưa gắn đơn/);
  await panel.findByLabelText("Kg lồng số 1");
  typeInto(1, "30");
  fireEvent.click(await panel.findByRole("button", { name: "Thử lại" }));
  await waitFor(() => expect(repo.createSheet).toHaveBeenCalledTimes(2));
});

it("shows the Owner actions of the footer only when the API allows them", async () => {
  serve([sheet({ canChangeOrder: false })], { canCreateOrderSheet: false });
  mount();
  const panel = await openRow(/Anh Bảy/);
  await panel.findByLabelText("Kg lồng số 1");
  for (const name of ["Tạo phiếu cân", "Đổi đơn", "Gỡ đơn", "Xóa phiếu"]) expect(screen.queryByRole("button", { name })).toBeNull();
  cleanup(); clearCageQueues();
  serve([sheet({ cages: [cage(1, 50)], needsCompleting: true }), sheetB2()]);
  mount();
  expect(await screen.findByRole("button", { name: "Tạo phiếu cân" })).toBeTruthy();
  const owner = await openRow(/Anh Bảy/);
  for (const name of ["Đổi đơn", "Gỡ đơn"]) expect(await owner.findByRole("button", { name })).toBeTruthy();
  // Only a sheet without cages can be deleted, and the lot keeps at least one sheet.
  expect(owner.queryByRole("button", { name: "Xóa phiếu" })).toBeNull();
});

it("offers Xóa phiếu for an empty sheet when the lot has another one", async () => {
  serve([sheet({ cages: [cage(1, 50)] }), sheetB2()]);
  mount();
  const panel = await openRow(/Chị Tám/);
  expect(await panel.findByRole("button", { name: "Xóa phiếu" })).toBeTruthy();
});

it("a weigher without the right to change orders only weighs", async () => {
  serve([sheet({ canChangeOrder: false, cages: [cage(1, 12)], needsCompleting: true })], { canCreateOrderSheet: false });
  mount();
  const panel = await openRow(/Anh Bảy/);
  await panel.findByRole("button", { name: "Sửa lồng số 1" });
  expect(panel.getByRole("button", { name: "Hoàn tất · 12 kg" })).toBeTruthy();
  for (const name of ["Đổi đơn", "Gỡ đơn", "Xóa phiếu"]) expect(screen.queryByRole("button", { name })).toBeNull();
});

it("shows the trader beside the sheet: his kg on a tile not weighed yet, and his cage above the listed ones", async () => {
  serve([sheet({ orderKg: 100, traderName: "Anh Chín", cages: [cage(1, 50)], traderCages: [{ id: cageId(21), number: 1, kg: 49, weighedAt: "2026-11-17T09:00:00+07:00" }, { id: cageId(22), number: 2, kg: 48 }, { id: cageId(29), number: 5, kg: 47 }] as never, needsCompleting: true })]);
  mount();
  const panel = await openRow(/Anh Bảy/);
  await panel.findByText(/Thương lái cân/);
  expect(states()).toEqual(["weighed", "empty", "trader"]);
  expect(field(2).closest("label")?.textContent).toContain("TL 48");
  expect(grid()[0].textContent).toContain("TL 49");
  expect(grid()[2].getAttribute("aria-label")).toBe("lồng số 5 chỉ thương lái cân");
});

it("completes with the version of the sheet after the cages typed before it and tells the screen", async () => {
  serve([sheet({ cages: [cage(1, 90), cage(2, 100.5)], needsCompleting: true })]);
  repo.weigh.mockResolvedValue(ok({ lot: {}, sheet: null }));
  const onSaved = vi.fn();
  mount(onSaved);
  const panel = await openRow(/Anh Bảy/);
  fireEvent.click(await panel.findByRole("button", { name: "Hoàn tất · 190,5 kg" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(repo.weigh).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, rowVersion: "v1" });
});

it("keeps a failed cage as a red tile that opens to send it again with the same operation id", async () => {
  serve([sheet()]);
  repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 0, uncertain: true }).mockResolvedValue(ok(sheet({ cages: [cage(1, 9)] })));
  mount();
  await openRow(/Anh Bảy/);
  await screen.findByLabelText("Kg lồng số 1");
  typeInto(1, "9");
  await waitFor(() => expect(document.querySelector('[data-state="failed"]')).toBeTruthy());
  fireEvent.click(document.querySelector('[data-state="failed"]') as HTMLElement);
  expect(screen.getByText(/chỉ gửi lại được/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Gửi lại lồng 9 kg/ }));
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
  expect(repo.addCage.mock.calls[0][2].clientOperationId).toBe(repo.addCage.mock.calls[1][2].clientOperationId);
});

it("says why in Vietnamese when the sheet has an invoice, and shows it read only with no field to type into", async () => {
  const view = sheet({ invoiced: true, canEdit: false, cages: [cage(1, 12)], canChangeOrder: false });
  repo.sheets.mockResolvedValue(ok(summary([line(view, { invoiced: true })]))); repo.sheetCages.mockResolvedValue(ok(view));
  mount();
  const panel = await openRow(/Anh Bảy/);
  expect(await panel.findByText("Phiếu cân đã có hóa đơn nên chỉ để xem.")).toBeTruthy();
  expect(document.querySelector("input[data-empty]")).toBeNull();
  expect(screen.queryByRole("button", { name: /Sửa lồng/ })).toBeNull();
  expect(panel.queryByRole("button", { name: "Thêm lồng" })).toBeNull();
});

it("offers a way to retry when the sheets cannot be loaded", async () => {
  repo.sheets.mockResolvedValueOnce({ status: "error", httpStatus: 500, uncertain: false });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Tải lại phiếu cân" }));
  expect(await screen.findByRole("table", { name: "Các phiếu cân của lô" })).toBeTruthy();
});

it("names the cages that differ, and closes the sheet once the API offers it", async () => {
  const waiting = sheet({ traderName: "An", mismatchedCages: [2], canCloseOnBehalf: true, weighedKg: 23, cages: [cage(1, 12), cage(2, 11)] });
  serve([waiting]);
  mount();
  let panel = await openRow(/Anh Bảy/);
  expect(await panel.findByText(/Lồng chưa khớp giữa hai bên: 2/)).toBeTruthy();
  expect(panel.getByRole("button", { name: "Chốt hộ thương lái" })).toBeTruthy();
  expect(panel.queryByRole("button", { name: "Chốt phiếu cân" })).toBeNull();
  cleanup(); clearCageQueues();
  const agreed = sheet({ traderName: "An", canClose: true, canCloseOnBehalf: true, weighedKg: 23, cages: [cage(1, 12), cage(2, 11)] });
  serve([agreed]);
  repo.closeSheet.mockResolvedValue(ok(sheet({ traderName: "An", closure: { closedAt: "2026-12-03T10:00:00+07:00" }, canEdit: false, canReopen: true })));
  mount();
  panel = await openRow(/Anh Bảy/);
  fireEvent.click(await panel.findByRole("button", { name: "Chốt phiếu cân" }));
  expect(panel.queryByRole("button", { name: "Chốt hộ thương lái" })).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(repo.closeSheet).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, rowVersion: "v1" }));
  expect(await panel.findByText("Phiếu cân đã chốt, hai bên không sửa được nữa.")).toBeTruthy();
});

it("locks a closed sheet and reopens it with a reason", async () => {
  const closed = sheet({ traderName: "An", closure: { closedAt: "2026-12-03T10:00:00+07:00", onBehalfReason: "Hết pin" }, canEdit: false, canReopen: true, canChangeOrder: false, cages: [cage(1, 12)] });
  repo.sheets.mockResolvedValue(ok(summary([line(closed, { completed: true, agreed: true, closed: true })]))); repo.sheetCages.mockResolvedValue(ok(closed));
  repo.reopenSheet.mockResolvedValue(ok(sheet({ traderName: "An", rowVersion: "v2" })));
  mount();
  expect(within(await row(/Mở phiếu cân của Anh Bảy/)).getByText("Đã chốt")).toBeTruthy();
  const panel = await openRow(/Anh Bảy/);
  expect(await panel.findByText(/chốt hộ thương lái: Hết pin/)).toBeTruthy();
  expect(document.querySelector("input[data-empty]")).toBeNull();
  fireEvent.click(panel.getByRole("button", { name: "Mở lại phiếu cân" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "Lý do" }), { target: { value: "Cân nhầm" } });
  fireEvent.click(screen.getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(repo.reopenSheet).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, rowVersion: "v1", reason: "Cân nhầm" }));
});

it("reads an open sheet of a trader again without losing a kg being typed, and keeps the sheet when a read fails", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const first = sheet({ traderName: "An", cages: [cage(1, 12)] });
    serve([first]);
    mount();
    const panel = await openRow(/Anh Bảy/);
    await panel.findByLabelText("Kg lồng số 2");
    typeInto(2, "11", "");
    repo.sheetCages.mockResolvedValue(ok(sheet({ traderName: "An", cages: [cage(1, 12)], mismatchedCages: [1] })));
    await vi.advanceTimersByTimeAsync(5100);
    expect(await panel.findByText(/Lồng chưa khớp giữa hai bên: 1/)).toBeTruthy();
    expect(field(2).value).toBe("11");
    const reads = repo.sheetCages.mock.calls.length;
    repo.sheetCages.mockResolvedValue({ status: "error", httpStatus: 0, uncertain: false });
    await vi.advanceTimersByTimeAsync(5100);
    expect(repo.sheetCages.mock.calls.length).toBeGreaterThan(reads);
    expect(field(2).value).toBe("11");
    expect(panel.queryByRole("button", { name: "Tải lại phiếu cân" })).toBeNull();
    expect(repo.addCage).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});
