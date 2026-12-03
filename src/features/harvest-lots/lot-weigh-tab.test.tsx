// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ sheets: vi.fn(), sheetCages: vi.fn(), addCage: vi.fn(), updateCage: vi.fn(), removeCage: vi.fn(), weigh: vi.fn(), createSheet: vi.fn(), setSheetOrder: vi.fn(), deleteSheet: vi.fn() }));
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
  sheetId: sheetA, sheetNumber: 1, sheetCode: "LTH000007-P1", salesOrderId: orderA, orderCode: "DH000001", customerCode: "KH000001", customerName: "Anh Bảy", orderKg: 2500, weighedByName: "Chủ HTX", invoiced: false, completed: false, canChangeOrder: true, canMoveCages: false,
  lotId, lotCode: "LTH000007", statusId: 2904, status: "AwaitingWeighing", rowVersion: "v1", harvestedCages: 4, estimatedKg: 200, cages: [], products: [{ productId: p1, productCode: "HS", productName: "Hàu sữa", harvestedCages: 4, weighedCages: 0, cagesKg: 0, weighedKg: null }],
  cagesKg: 0, weighedKg: null, weighedAt: null, needsCompleting: false, canEdit: true, orderCodes: ["DH000001"], traderName: null, traderCages: [], traderCagesKg: null, agreement: null, needsAgreement: false, canAgree: false, stage: null, ...patch,
});
type Cage = { id: string; number: number; productId: string; kg: number; weighedAt: string };
const line = (view: ReturnType<typeof sheet> & { cages: Cage[] }, patch: object = {}) => ({ sheetId: view.sheetId, number: view.sheetNumber, code: view.sheetCode, salesOrderId: view.salesOrderId, orderCode: view.orderCode, customerCode: view.customerCode, customerName: view.customerName,
  cageCount: view.cages.length, cagesKg: view.cages.reduce((sum: number, item: Cage) => sum + item.kg, 0), traderCageCount: 0, weighedKg: null, weighedAt: null, needsCompleting: false, completed: false, agreed: false, needsAgreement: false, invoiced: false, stage: null, rowVersion: view.rowVersion, ...patch });
const summary = (sheets: ReturnType<typeof line>[], patch: object = {}) => ({ lotId, lotCode: "LTH000007", statusId: 2904, status: "AwaitingWeighing", harvestedCages: 4, weighedCages: sheets.reduce((sum, item) => sum + item.cageCount, 0),
  cagesDifference: 0, cagesKg: sheets.reduce((sum, item) => sum + item.cagesKg, 0), weighedKg: null, canCreateOrderSheet: true, canWeigh: true, sheets, ...patch });
const ok = (data: unknown) => ({ status: "success", data });
const lot = { id: lotId, lotCode: "LTH000007", raftCode: "B1", harvestedAt: "2026-11-17T08:00:00+07:00", cageCount: 4, estimatedKg: 200, rowVersion: "v1", weighedByName: "Chủ HTX",
  productLines: [{ productId: p1, productCode: "HS", productName: "Hàu sữa", cageCount: 4, kg: 200 }], references: { seedLots: [], salesOrders: [{ id: orderA, code: "DH000001" }] } } as never;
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
const next = () => screen.findByLabelText(/Kg của lồng tiếp theo/) as Promise<HTMLInputElement>;
const type = (input: HTMLInputElement, value: string) => { fireEvent.change(input, { target: { value } }); fireEvent.submit(input.closest("form")!); };
const tiles = () => [...document.querySelectorAll<HTMLElement>("[data-tile]")];

it("a lot with one sheet shows the grid with the next tile, the head of the sheet and a link for cages without an order, but no picker", async () => {
  const view = sheet({ cages: [cage(1, 50), cage(2, 51.2)], needsCompleting: true });
  repo.sheets.mockResolvedValue(ok(summary([line(view)]))); repo.sheetCages.mockResolvedValue(ok(view));
  mount();
  await next();
  expect(tiles().map((tile) => tile.dataset.state)).toEqual(["weighed", "weighed", "next"]);
  expect(screen.queryByRole("group", { name: "Phiếu cân của lô" })).toBeNull();
  expect(screen.getByRole("button", { name: "Cân lồng chưa gắn đơn" })).toBeTruthy();
  expect(screen.getByLabelText("Số lồng của lô").textContent).toBe("Thu 4 lồng · đã cân 2 · tổng 101,2 kg");
  expect(screen.getByRole("link", { name: "DH000001" }).getAttribute("href")).toContain("code=DH000001");
  expect(screen.getByRole("link", { name: "KH000001" })).toBeTruthy();
  expect(await screen.findByText(/Đơn 2\.500 · đã cân 101,2/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Hoàn tất · 101,2 kg" })).toBeTruthy();
});

it("types a kg with a comma into the sheet, empties the field and keeps the focus there, the cage going to the number of its sheet", async () => {
  const view = sheet({ cages: [cage(1, 12.5)], needsCompleting: true });
  repo.addCage.mockResolvedValue(ok(view));
  mount();
  const input = await next();
  type(input, "12,5");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, kg: 12.5, number: 1, clientOperationId: expect.stringMatching(/^[0-9a-f-]{36}$/) }));
  expect(input.value).toBe("");
  await waitFor(() => expect(document.activeElement).toBe(input));
  await waitFor(() => expect(tiles().map((tile) => tile.dataset.state)).toEqual(["weighed", "next"]));
});

it.each([["0", "lớn hơn 0"], ["1,2345", "3 số lẻ"], ["abc", "số kg"]])("sends nothing for %s", async (value, message) => {
  mount();
  type(await next(), value);
  expect((await screen.findByRole("alert")).textContent?.toLowerCase()).toContain(message);
  expect(repo.addCage).not.toHaveBeenCalled();
});

it("marks a kg far from the others amber with one line under the field, and still saves it", async () => {
  const view = sheet({ cages: [cage(1, 50), cage(2, 51), cage(3, 49), cage(4, 50), cage(5, 51)], needsCompleting: true });
  repo.sheets.mockResolvedValue(ok(summary([line(view)]))); repo.sheetCages.mockResolvedValue(ok(view));
  repo.addCage.mockResolvedValue(ok({ ...view, cages: [...view.cages, cage(6, 512)] }));
  mount();
  const input = await next();
  fireEvent.change(input, { target: { value: "512" } });
  expect(await screen.findByText(/khác nhiều so với các lồng khác/)).toBeTruthy();
  fireEvent.submit(input.closest("form")!);
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(document.querySelector('[data-unusual="true"]')?.textContent).toContain("512"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("corrects a tile in place, saves it by its id and gives the focus back to the entry field", async () => {
  const view = sheet({ cages: [cage(1, 12), cage(2, 13)], needsCompleting: true });
  repo.sheets.mockResolvedValue(ok(summary([line(view)]))); repo.sheetCages.mockResolvedValue(ok(view));
  repo.updateCage.mockResolvedValue(ok({ ...view, cages: [cage(1, 12), cage(2, 14)] }));
  mount();
  const input = await next();
  fireEvent.click(await screen.findByRole("button", { name: "Sửa lồng số 2" }));
  const edit = screen.getByLabelText("Kg lồng số 2") as HTMLInputElement;
  fireEvent.change(edit, { target: { value: "14" } });
  fireEvent.keyDown(edit, { key: "Enter" });
  await waitFor(() => expect(repo.updateCage).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, cageId: cageId(2), kg: 14 }));
  await waitFor(() => expect(screen.queryByLabelText("Kg lồng số 2")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(input));
});

it("closes the editor with Esc and sends nothing", async () => {
  const view = sheet({ cages: [cage(1, 12)], needsCompleting: true });
  repo.sheets.mockResolvedValue(ok(summary([line(view)]))); repo.sheetCages.mockResolvedValue(ok(view));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Sửa lồng số 1" }));
  fireEvent.keyDown(screen.getByLabelText("Kg lồng số 1"), { key: "Escape" });
  expect(screen.queryByLabelText("Kg lồng số 1")).toBeNull();
  expect(repo.updateCage).not.toHaveBeenCalled();
});

it("removes a cage only after the confirmation", async () => {
  const view = sheet({ cages: [cage(1, 12)], needsCompleting: true });
  repo.sheets.mockResolvedValue(ok(summary([line(view)]))); repo.sheetCages.mockResolvedValue(ok(view));
  repo.removeCage.mockResolvedValue(ok(sheet()));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Sửa lồng số 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Xóa" }));
  expect(repo.removeCage).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: /Đồng ý/ }));
  await waitFor(() => expect(repo.removeCage).toHaveBeenCalledWith(lotId, "z", sheetA, cageId(1)));
  await waitFor(() => expect(tiles().map((tile) => tile.dataset.state)).toEqual(["next"]));
});

it("a lot with two sheets names the customer first in each pill, adds Chưa gắn đơn, and each sheet numbers its cages from 1", async () => {
  const a = sheet({ cages: [cage(1, 50)], needsCompleting: true }), b = sheet({ sheetId: sheetB, sheetNumber: 2, sheetCode: "LTH000007-P2", salesOrderId: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0c02", orderCode: "DH000002", customerCode: "KH000002", customerName: "Chị Tám", cages: [] });
  repo.sheets.mockResolvedValue(ok(summary([line(a), line(b)])));
  repo.sheetCages.mockImplementation((_lot: string, _zone: string, id: string) => Promise.resolve(ok(id === sheetB ? b : a)));
  repo.addCage.mockResolvedValue(ok({ ...b, cages: [cage(1, 20)] }));
  mount();
  const picker = within(await screen.findByRole("group", { name: "Phiếu cân của lô" }));
  expect(picker.getAllByRole("radio").map((radio) => radio.closest("label")?.querySelector("b")?.textContent)).toEqual(["Anh Bảy", "Chị Tám", "Chưa gắn đơn"]);
  expect(picker.getByText("1 lồng · 50 kg")).toBeTruthy();
  expect(picker.getByText("LTH000007-P2")).toBeTruthy();
  fireEvent.click(picker.getByRole("radio", { name: /Chị Tám/ }));
  type(await next(), "20");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", expect.objectContaining({ sheetId: sheetB, number: 1, kg: 20 })));
});

it("weighing into Chưa gắn đơn makes the sheet first, then puts the cage in it", async () => {
  const a = sheet(), free = sheet({ sheetId: sheetB, sheetNumber: 2, sheetCode: "LTH000007-P2", salesOrderId: null, orderCode: null, customerCode: null, customerName: null, orderCodes: [], cages: [] });
  repo.createSheet.mockResolvedValue(ok(free));
  repo.addCage.mockResolvedValue(ok({ ...free, cages: [cage(1, 30)] }));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Cân lồng chưa gắn đơn" }));
  type(await next(), "30");
  await waitFor(() => expect(repo.createSheet).toHaveBeenCalledWith(lotId, "z", {}));
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", expect.objectContaining({ sheetId: sheetB, number: 1, kg: 30 })));
  expect(a.sheetId).toBe(sheetA);
});

it("uses a list instead of pills when the lot has more than 5 sheets", async () => {
  const views = Array.from({ length: 6 }, (_, index) => sheet({ sheetId: `0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0a${String(index + 10)}`, sheetNumber: index + 1, sheetCode: `LTH000007-P${index + 1}`, customerName: `Khách ${index + 1}` }));
  repo.sheets.mockResolvedValue(ok(summary(views.map((view) => line(view)))));
  repo.sheetCages.mockResolvedValue(ok(views[0]));
  mount();
  expect(await screen.findByRole("combobox", { name: "Phiếu cân" })).toBeTruthy();
  expect(screen.queryByRole("group", { name: "Phiếu cân của lô" })).toBeNull();
});

it("shows the Owner actions of the footer only when the API allows them, and a weigher only weighs", async () => {
  const view = sheet({ canChangeOrder: false });
  repo.sheets.mockResolvedValue(ok(summary([line(view)], { canCreateOrderSheet: false }))); repo.sheetCages.mockResolvedValue(ok(view));
  mount();
  await next();
  for (const name of ["Tạo phiếu cân", "Đổi đơn", "Gỡ đơn", "Xóa phiếu"]) expect(screen.queryByRole("button", { name })).toBeNull();
  cleanup(); clearCageQueues();
  const owner = sheet({ canChangeOrder: true });
  repo.sheets.mockResolvedValue(ok(summary([line(owner)]))); repo.sheetCages.mockResolvedValue(ok(owner));
  mount();
  await next();
  for (const name of ["Tạo phiếu cân", "Đổi đơn", "Gỡ đơn"]) expect(screen.getByRole("button", { name })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Xóa phiếu" })).toBeNull();
});

it("completes with the version of the sheet after the cages typed before it and tells the screen", async () => {
  const view = sheet({ cages: [cage(1, 90), cage(2, 100.5)], needsCompleting: true });
  repo.sheets.mockResolvedValue(ok(summary([line(view)]))); repo.sheetCages.mockResolvedValue(ok(view));
  repo.weigh.mockResolvedValue(ok({ lot: {}, sheet: null }));
  const onSaved = vi.fn();
  mount(onSaved);
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn tất · 190,5 kg" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(repo.weigh).toHaveBeenCalledWith(lotId, "z", { sheetId: sheetA, rowVersion: "v1" });
});

it("keeps a failed cage as a red tile that opens to send it again with the same operation id", async () => {
  repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 0, uncertain: true }).mockResolvedValue(ok(sheet({ cages: [cage(1, 9)] })));
  mount();
  type(await next(), "9");
  await waitFor(() => expect(document.querySelector('[data-state="failed"]')).toBeTruthy());
  fireEvent.click(document.querySelector('[data-state="failed"]') as HTMLElement);
  expect(screen.getByText(/chỉ gửi lại được/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Gửi lại lồng 9 kg/ }));
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
  expect(repo.addCage.mock.calls[0][2].clientOperationId).toBe(repo.addCage.mock.calls[1][2].clientOperationId);
});

it("says why in Vietnamese when the sheet has an invoice, and shows it read only", async () => {
  const view = sheet({ invoiced: true, canEdit: false, cages: [cage(1, 12)], canChangeOrder: false });
  repo.sheets.mockResolvedValue(ok(summary([line(view, { invoiced: true })]))); repo.sheetCages.mockResolvedValue(ok(view));
  mount();
  expect(await screen.findByText("Phiếu cân đã có hóa đơn nên chỉ để xem.")).toBeTruthy();
  expect(screen.queryByLabelText(/Kg của lồng tiếp theo/)).toBeNull();
  expect(screen.queryByRole("button", { name: /Sửa lồng/ })).toBeNull();
});

it("offers a way to retry when the sheets cannot be loaded", async () => {
  repo.sheets.mockResolvedValueOnce({ status: "error", httpStatus: 500, uncertain: false });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Tải lại phiếu cân" }));
  expect(await next()).toBeTruthy();
});
