// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ cages: vi.fn(), addCage: vi.fn(), updateCage: vi.fn(), removeCage: vi.fn(), weigh: vi.fn(), closeWeighing: vi.fn(), reopenWeighing: vi.fn() }));
vi.mock("./repository", () => ({ lotRepository: repo }));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => ({ identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } }) }));
import { ToastProvider } from "@/components/ui/toast-provider";
import { LotWeighTab } from "./lot-weigh-tab";
import { clearCageQueues } from "./cage-write-queue";

const p1 = "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b01", p2 = "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b02", lotId = "122bb318-a72e-49aa-a8d7-a6169f889007";
const cageId = (n: number) => `0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d1b0${n}`;
const product = (id: string, name: string) => ({ productId: id, productCode: name.slice(0, 3), productName: name, harvestedCages: 4, weighedCages: 0, cagesKg: 0, weighedKg: null });
const cage = (n: number, kg: number, productId = p1) => ({ id: cageId(n), number: n, productId, kg, weighedAt: "2026-11-17T09:00:00+07:00" });
const sheet = (patch: object = {}) => ({ lotId, lotCode: "LTH000007", statusId: 2904, status: "AwaitingWeighing", rowVersion: "v1", harvestedCages: 4, estimatedKg: 200, cageSlots: 4, cages: [], products: [product(p1, "Hàu sữa")],
  cagesKg: 0, weighedKg: null, weighedAt: null, needsCompleting: false, canEdit: true, orderCodes: [], traderName: null, traderCages: [], traderCagesKg: null, agreement: null, needsAgreement: false, canAgree: false, ...patch });
const ok = (data: unknown) => ({ status: "success", data });
const lot = { id: lotId, lotCode: "LTH000007", raftCode: "B1", harvestedAt: "2026-11-17T08:00:00+07:00", cageCount: 4, estimatedKg: 200, rowVersion: "v1", productLines: [{ productId: p1, productName: "Hàu sữa" }] } as never;
const mount = (onSaved = vi.fn()) => render(<ToastProvider><LotWeighTab lot={lot} zoneId="z" onSaved={onSaved} /></ToastProvider>);

beforeAll(() => {
  // jsdom has no <dialog> modal API; the confirmation dialog only needs it to open and close.
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
beforeEach(() => { repo.cages.mockResolvedValue(ok(sheet())); });
afterEach(() => { cleanup(); vi.clearAllMocks(); clearCageQueues(); });
const next = () => screen.findByLabelText(/Kg của lồng tiếp theo/) as Promise<HTMLInputElement>;
const type = (input: HTMLInputElement, value: string) => { fireEvent.change(input, { target: { value } }); fireEvent.submit(input.closest("form")!); };

it("lists the four slots of the lot, none weighed yet, the first highlighted, with the quick-entry field ready", async () => {
  mount();
  const table = within(await screen.findByRole("table"));
  expect(table.getAllByRole("row")).toHaveLength(5);
  expect(table.getByText("Lồng tiếp theo")).toBeTruthy();
  expect(document.querySelector("tr[data-target]")?.textContent).toContain("1");
  expect(screen.getByText(/lồng số 1\)/)).toBeTruthy();
  expect((await next()).inputMode).toBe("decimal");
  expect((screen.getByRole("button", { name: /^Hoàn tất/ }) as HTMLButtonElement).disabled).toBe(true);
});

it("adds a cage typed with a comma, empties the field and keeps the focus there", async () => {
  repo.addCage.mockResolvedValue(ok(sheet({ cages: [cage(1, 12.5)], needsCompleting: true })));
  mount();
  const input = await next();
  type(input, "12,5");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", { kg: 12.5, number: 1, clientOperationId: expect.stringMatching(/^[0-9a-f-]{36}$/) }));
  expect(input.value).toBe("");
  await waitFor(() => expect(document.activeElement).toBe(input));
  expect(screen.getAllByText("12,5").length).toBeGreaterThan(0);
  expect((screen.getByRole("button", { name: /^Hoàn tất/ }) as HTMLButtonElement).disabled).toBe(false);
});

it.each([["0", "lớn hơn 0"], ["1,2345", "3 số lẻ"], ["abc", "số kg"], ["-4", "số kg"]])("sends nothing for %s", async (value, message) => {
  mount();
  type(await next(), value);
  expect((await screen.findByRole("alert")).textContent?.toLowerCase()).toContain(message);
  expect(repo.addCage).not.toHaveBeenCalled();
});

it("keeps a cage whose save failed with its error, sends it again with the same operation id, and a new one for another weight", async () => {
  repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 0, uncertain: true }).mockResolvedValueOnce({ status: "error", httpStatus: 0, uncertain: true }).mockResolvedValue(ok(sheet({ cages: [cage(1, 9)] })));
  mount();
  const input = await next();
  type(input, "9");
  expect((await screen.findByRole("alert")).textContent).toContain("mạng đang chập chờn");
  expect(input.value).toBe("");
  const again = screen.getByRole("button", { name: "Gửi lại lồng số 1 (9 kg)" });
  expect(again.textContent).toBe("Lỗi · Gửi lại");
  fireEvent.click(again);
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
  fireEvent.click(await screen.findByRole("button", { name: "Gửi lại lồng số 1 (9 kg)" }));
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(3));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  type(input, "8");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(4));
  const ids = repo.addCage.mock.calls.map((call) => call[2].clientOperationId);
  expect(ids[0]).toBe(ids[1]); expect(ids[1]).toBe(ids[2]);
  expect(ids[3]).not.toBe(ids[0]);
});

it("takes 20 cages typed one after the other without waiting: the field stays enabled, the saves go one at a time, each with its own slot and operation id", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 20, cageSlots: 20 })));
  const resolvers: (() => void)[] = [];
  let inFlight = 0, overlap = false;
  repo.addCage.mockImplementation((_lot: string, _zone: string, body: { number: number }) => new Promise((resolve) => {
    inFlight += 1; overlap ||= inFlight > 1;
    resolvers.push(() => { inFlight -= 1; resolve(ok(sheet({ harvestedCages: 20, cageSlots: 20, cages: Array.from({ length: body.number }, (_, index) => cage(index + 1, 10 + index)) }))); });
  }));
  mount();
  const input = await next();
  for (let n = 1; n <= 20; n += 1) { type(input, String(10 + n - 1)); expect(input.disabled).toBe(false); if (n < 20) expect(input.value).toBe(""); }
  // Every cage shows at once, the first one saving and the rest waiting; nothing is lost while the first call is still open.
  expect(screen.getAllByText("đang lưu…")).toHaveLength(20);
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  for (let n = 1; n <= 20; n += 1) { await waitFor(() => expect(resolvers).toHaveLength(n)); resolvers[n - 1](); }
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(20));
  expect(overlap).toBe(false);
  expect(repo.addCage.mock.calls.map((call) => call[2].number)).toEqual(Array.from({ length: 20 }, (_, index) => index + 1));
  expect(repo.addCage.mock.calls.map((call) => call[2].kg)).toEqual(Array.from({ length: 20 }, (_, index) => 10 + index));
  expect(new Set(repo.addCage.mock.calls.map((call) => call[2].clientOperationId)).size).toBe(20);
  await waitFor(() => expect(screen.queryAllByText("đang lưu…")).toHaveLength(0));
  expect(screen.getByText("Đã cân đủ 20 lồng.")).toBeTruthy();
  expect(screen.queryByLabelText(/Kg của lồng tiếp theo/)).toBeNull();
});

it("sends the cage again without its slot, same operation id, when the API says the slot is taken", async () => {
  repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 400, code: "MSG-GEN-01", problem: { field: "Number" }, uncertain: false }).mockResolvedValue(ok(sheet({ cages: [cage(2, 7)] })));
  mount();
  type(await next(), "7");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(2));
  const [first, second] = repo.addCage.mock.calls.map((call) => call[2]);
  expect(first.number).toBe(1);
  expect(second).not.toHaveProperty("number");
  expect(second.clientOperationId).toBe(first.clientOperationId);
  await waitFor(() => expect(screen.queryByText("đang lưu…")).toBeNull());
});

it("offers only Gửi lại for a cage whose save may have gone through, and Bỏ only for a certain failure", async () => {
  repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 0, uncertain: true }).mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false });
  mount();
  const input = await next();
  type(input, "9");
  expect(await screen.findByText(/chỉ gửi lại được/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Bỏ lồng/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Gửi lại lồng số 1 (9 kg)" }));
  const discard = await screen.findByRole("button", { name: "Bỏ lồng 9 kg chưa lưu" });
  fireEvent.click(discard);
  await waitFor(() => expect(screen.queryByRole("button", { name: /Gửi lại/ })).toBeNull());
});

it("tells the user where a cage went when its slot was taken and it landed in another one", async () => {
  repo.addCage.mockResolvedValueOnce({ status: "error", httpStatus: 400, code: "MSG-GEN-01", problem: { field: "Number" }, uncertain: false }).mockResolvedValue(ok(sheet({ cages: [cage(1, 5), cage(3, 7)] })));
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 5)], needsCompleting: true })));
  mount();
  type(await next(), "7");
  expect(await screen.findByText("Lồng 2 đã có người cân, đã lưu vào lồng 3.")).toBeTruthy();
});

it("takes the fresh read when it is newer than the sheet the queue kept, so a cage that is gone disappears", async () => {
  repo.cages.mockResolvedValueOnce(ok(sheet({ cages: [cage(1, 12), cage(2, 13)], needsCompleting: true }))).mockResolvedValue(ok(sheet({ cages: [cage(1, 12)], needsCompleting: true })));
  repo.addCage.mockResolvedValue(ok(sheet({ cages: [cage(1, 12), cage(2, 13), cage(3, 4)], needsCompleting: true })));
  repo.removeCage.mockResolvedValue({ status: "error", httpStatus: 404, uncertain: false });
  mount();
  type(await next(), "4");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole("button", { name: "Sửa lồng số 3" })).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Xóa lồng số 2" }));
  fireEvent.click(await screen.findByRole("button", { name: /Xác nhận|Đồng ý|Xóa$/ }));
  await waitFor(() => expect(repo.cages).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Sửa lồng số 2" })).toBeNull());
  expect(screen.queryByRole("button", { name: "Sửa lồng số 3" })).toBeNull();
});

it("completes after the cages typed before it and keeps Hoàn tất off while a write is running", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12)], needsCompleting: true })));
  let release: () => void = () => {};
  repo.addCage.mockImplementation(() => new Promise((resolve) => { release = () => resolve(ok(sheet({ cages: [cage(1, 12), cage(2, 5)], needsCompleting: true }))); }));
  repo.weigh.mockResolvedValue(ok({ lot: {} }));
  mount();
  type(await next(), "5");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  expect((screen.getByRole("button", { name: /^Hoàn tất/ }) as HTMLButtonElement).disabled).toBe(true);
  expect(repo.weigh).not.toHaveBeenCalled();
  release();
  await waitFor(() => expect((screen.getByRole("button", { name: /^Hoàn tất/ }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: /^Hoàn tất/ }));
  await waitFor(() => expect(repo.weigh).toHaveBeenCalledTimes(1));
});

it("says a lot with no slots cannot be weighed, instead of claiming it is fully weighed", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 0, cageSlots: 0 })));
  mount();
  expect(await screen.findByText("Lô chưa có số lồng nên chưa cân được.")).toBeTruthy();
  expect(screen.queryByText(/Đã cân đủ/)).toBeNull();
  expect(screen.queryByLabelText(/Kg của lồng tiếp theo/)).toBeNull();
});

it("keeps the queue when the tab is closed and opened again, and shows the cage that is still waiting", async () => {
  let release: () => void = () => {};
  repo.addCage.mockImplementation(() => new Promise((resolve) => { release = () => resolve(ok(sheet({ cages: [cage(1, 12)] }))); }));
  const first = mount();
  type(await next(), "12");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  first.unmount();
  mount();
  expect(await screen.findByText("đang lưu…")).toBeTruthy();
  release();
  await waitFor(() => expect(screen.queryByText("đang lưu…")).toBeNull());
  expect(repo.addCage).toHaveBeenCalledTimes(1);
});

it("runs a correction after the cages typed before it, never alongside them", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12)], needsCompleting: true })));
  let release: () => void = () => {};
  repo.addCage.mockImplementation(() => new Promise((resolve) => { release = () => resolve(ok(sheet({ cages: [cage(1, 12), cage(2, 5)] }))); }));
  repo.updateCage.mockResolvedValue(ok(sheet({ cages: [cage(1, 13), cage(2, 5)] })));
  mount();
  type(await next(), "5");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Sửa lồng số 1" }));
  const edit = screen.getByLabelText("Kg lồng số 1");
  fireEvent.change(edit, { target: { value: "13" } });
  fireEvent.keyDown(edit, { key: "Enter" });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(repo.updateCage).not.toHaveBeenCalled();
  release();
  await waitFor(() => expect(repo.updateCage).toHaveBeenCalledTimes(1));
});

it("pairs the trader's cages by cage number: only the row of a cage he has not weighed says so", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12), cage(2, 13), cage(3, 14)], traderName: "Anh Bảy", traderCages: [{ id: cageId(5), number: 2, kg: 13 }, { id: cageId(6), number: 3, kg: 14.5 }], traderCagesKg: 27.5, needsAgreement: true })));
  mount();
  const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
  expect(rows[0].textContent).toContain("thương lái chưa cân");
  expect(rows[1].textContent).toContain("Khớp");
  expect(rows[1].textContent).not.toContain("thương lái chưa cân");
  expect(rows[2].textContent).toContain("lệch +0,5 kg");
  expect(rows[3].textContent).not.toContain("thương lái chưa cân");
});

it("lists every cage number that exists, even one above the slots of the lot, and counts it in the totals", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 2, cageSlots: 2, cages: [cage(1, 10), cage(2, 11), cage(5, 12)], traderName: "Anh Bảy", traderCages: [{ id: cageId(7), number: 7, kg: 9 }], needsCompleting: true })));
  mount();
  const rows = within(await screen.findByRole("table")).getAllByRole("row").slice(1);
  expect(rows.map((row) => row.firstChild?.textContent)).toEqual(["1", "2", "5", "7"]);
  expect(screen.getByLabelText("Tổng đã cân 33 kg")).toBeTruthy();
});

it("says every slot is entered but not saved while a cage is still waiting, and does not offer Hoàn tất yet", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 1, cageSlots: 1, needsCompleting: true, cages: [] })));
  repo.addCage.mockResolvedValue({ status: "error", httpStatus: 0, uncertain: true });
  mount();
  type(await next(), "10");
  expect(await screen.findByText("Đã nhập đủ 1 lồng, còn 1 lồng chưa lưu.")).toBeTruthy();
  expect(screen.queryByText(/Đã cân đủ/)).toBeNull();
});

it("asks which product when the lot has several, and sends it", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ products: [product(p1, "Hàu sữa"), product(p2, "Hàu cồn")] })));
  repo.addCage.mockResolvedValue(ok(sheet({ products: [product(p1, "Hàu sữa"), product(p2, "Hàu cồn")], cages: [cage(1, 5, p2)] })));
  mount();
  const input = await next();
  fireEvent.change(screen.getByLabelText("Sản phẩm của lồng"), { target: { value: p2 } });
  type(input, "5");
  await waitFor(() => expect(repo.addCage).toHaveBeenCalledWith(lotId, "z", expect.objectContaining({ kg: 5, productId: p2 })));
});

it("shows the running total on top and the sum per product, without any estimate", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ products: [product(p1, "Hàu sữa"), product(p2, "Hàu cồn")], cages: [cage(1, 90), cage(2, 100.5, p2)], needsCompleting: true })));
  mount();
  expect(await screen.findByLabelText("Tổng đã cân 190,5 kg")).toBeTruthy();
  const per = within(screen.getByRole("list", { name: "Tổng theo sản phẩm" }));
  expect(per.getByText(/Hàu sữa: 1/).parentElement?.textContent).toContain("90 kg");
  expect(per.getByText(/Hàu cồn: 1/).parentElement?.textContent).toContain("100,5 kg");
  expect(screen.queryByLabelText("So sánh với số mang lên")).toBeNull();
  expect(screen.queryByText(/So với số mang lên/)).toBeNull();
});

it("corrects a cage in place and saves it by its id", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12), cage(2, 13)], needsCompleting: true })));
  repo.updateCage.mockResolvedValue(ok(sheet({ cages: [cage(1, 12), cage(2, 14)], needsCompleting: true })));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Sửa lồng số 2" }));
  const input = screen.getByLabelText("Kg lồng số 2") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "14" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(repo.updateCage).toHaveBeenCalledWith(lotId, "z", { cageId: cageId(2), kg: 14 }));
  await waitFor(() => expect(screen.queryByLabelText("Kg lồng số 2")).toBeNull());
});

it("removes a cage only after the confirmation", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12)], needsCompleting: true })));
  repo.removeCage.mockResolvedValue(ok(sheet()));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Xóa lồng số 1" }));
  expect(repo.removeCage).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: /Xác nhận|Đồng ý|Xóa$/ }));
  await waitFor(() => expect(repo.removeCage).toHaveBeenCalledWith(lotId, "z", cageId(1)));
  // The slot is free again and is the next one to weigh.
  await waitFor(() => expect(document.querySelector("tr[data-target]")?.textContent).toContain("1"));
  expect(screen.queryByRole("button", { name: "Sửa lồng số 1" })).toBeNull();
});

it("completes from the cages with the version of the sheet and tells the screen", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 2, cages: [cage(1, 90), cage(2, 100.5)], needsCompleting: true })));
  repo.weigh.mockResolvedValue(ok({ lot: {} }));
  const onSaved = vi.fn();
  mount(onSaved);
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn tất · 190,5 kg" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(repo.weigh).toHaveBeenCalledWith(lotId, "z", { rowVersion: "v1" });
});

it("completes with fewer cages than slots without a blocking question, and says how many are weighed", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 4, cages: [cage(1, 90)], needsCompleting: true })));
  repo.weigh.mockResolvedValue(ok({ lot: {} }));
  const onSaved = vi.fn();
  mount(onSaved);
  expect(await screen.findByText(/Mới cân 1\/4 lồng/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Hoàn tất/ }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(repo.weigh).toHaveBeenCalledWith(lotId, "z", { rowVersion: "v1" });
});

it("keeps the sheet and says why in Vietnamese when the lot is closed meanwhile", async () => {
  repo.addCage.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false });
  mount();
  type(await next(), "10");
  expect((await screen.findByRole("alert")).textContent).toContain("Lô đã đóng");
  expect(screen.getByRole("button", { name: "Gửi lại lồng số 1 (10 kg)" })).toBeTruthy();
});

it("shows the sheet read only when the API says the caller cannot edit, or the lot is closed", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ canEdit: false, cages: [cage(1, 12)], weighedKg: 12, weighedAt: "2026-11-17T09:00:00+07:00" })));
  mount();
  expect(await screen.findByText("Bạn chỉ xem được phiếu cân của lô này.")).toBeTruthy();
  expect(screen.queryByLabelText(/Kg của lồng tiếp theo/)).toBeNull();
  expect(screen.queryByRole("button", { name: /Sửa lồng|Xóa lồng|^Hoàn tất/ })).toBeNull();
  cleanup();
  repo.cages.mockResolvedValue(ok(sheet({ statusId: 2903, status: "Closed", cages: [cage(1, 12)] })));
  mount();
  expect(await screen.findByText("Lô đã đóng, phiếu cân chỉ để xem.")).toBeTruthy();
  expect(screen.queryByLabelText(/Kg của lồng tiếp theo/)).toBeNull();
});

it("shows the trader's cages beside ours, highlights the difference and waits for the agreement", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12), cage(2, 13)], traderName: "Anh Bảy", traderCages: [{ id: cageId(5), number: 1, kg: 12 }, { id: cageId(6), number: 2, kg: 12.5 }], traderCagesKg: 24.5, needsAgreement: true, weighedKg: 25, weighedAt: "2026-11-17T09:30:00+07:00" })));
  mount();
  expect(await screen.findByRole("columnheader", { name: "Thương lái cân" })).toBeTruthy();
  expect(within(screen.getByRole("table")).getByText("Khớp")).toBeTruthy();
  expect(within(screen.getByRole("table")).getByText("lệch −0,5 kg").className).toContain("text-danger");
  expect(screen.getByText("Chờ thương lái đồng ý")).toBeTruthy();
});

it("shows when the trader agreed", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12)], traderName: "Anh Bảy", traderCages: [{ id: cageId(5), number: 1, kg: 12 }], traderCagesKg: 12, agreement: { agreedAt: "2026-11-17T10:00:00+07:00", agreedKg: 12 }, weighedKg: 12, weighedAt: "2026-11-17T09:30:00+07:00" })));
  mount();
  expect((await screen.findByText(/Thương lái đã đồng ý lúc 17\/11\/2026 10:00/)).textContent).toContain("12 kg");
});

it("lists the cages in the inner table with the footer on the right and the totals beside it", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ cages: [cage(1, 12), cage(2, 13)], needsCompleting: true })));
  mount();
  const table = within(await screen.findByRole("table"));
  expect(table.getAllByRole("columnheader").map((head) => head.textContent)).toEqual(["Lồng", "Kg", "Giờ cân", "Thao tác"]);
  expect(table.getAllByRole("row")).toHaveLength(5);
  expect(screen.getByLabelText("Tổng đã cân 25 kg")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Hoàn tất · 25 kg" })).toBeTruthy();
});

it("offers a way to retry when the sheet cannot be loaded", async () => {
  repo.cages.mockResolvedValueOnce({ status: "error", httpStatus: 500, uncertain: false });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Tải lại phiếu cân" }));
  expect(await next()).toBeTruthy();
});

it("hides the field once every slot is weighed, and says so", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 2, cageSlots: 2, cages: [cage(1, 10), cage(2, 11)], needsCompleting: true })));
  mount();
  expect(await screen.findByText("Đã cân đủ 2 lồng.")).toBeTruthy();
  expect(screen.queryByLabelText(/Kg của lồng tiếp theo/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Thêm lồng" })).toBeNull();
  expect(screen.queryByText(/sửa số lồng/i)).toBeNull();
  expect(screen.getByRole("button", { name: "Sửa lồng số 2" })).toBeTruthy();
});

it("falls back to the cages harvested, rounded up, when an older API sends no slot count", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ harvestedCages: 2.5, cageSlots: null })));
  mount();
  expect(within(await screen.findByRole("table")).getAllByRole("row")).toHaveLength(4);
});

it("counts a removal as done and reads the sheet again when the API no longer knows the cage", async () => {
  repo.cages.mockResolvedValueOnce(ok(sheet({ cages: [cage(1, 12)], needsCompleting: true }))).mockResolvedValue(ok(sheet()));
  repo.removeCage.mockResolvedValue({ status: "error", httpStatus: 404, uncertain: false });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Xóa lồng số 1" }));
  fireEvent.click(await screen.findByRole("button", { name: /Xác nhận|Đồng ý|Xóa$/ }));
  await waitFor(() => expect(repo.cages).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole("button", { name: "Sửa lồng số 1" })).toBeNull());
  expect(screen.queryByRole("alert")).toBeNull();
});

it("names the cages that differ, and closes the weighing once the API offers it", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ traderName: "An", mismatchedCages: [2], canCloseOnBehalf: true, weighedKg: 23, cages: [cage(1, 12), cage(2, 11)] })));
  mount();
  expect(await screen.findByText(/Lồng chưa khớp giữa hai bên: 2/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Chốt hộ thương lái" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Chốt phiếu cân" })).toBeNull();
  cleanup(); clearCageQueues();
  repo.cages.mockResolvedValue(ok(sheet({ traderName: "An", canClose: true, canCloseOnBehalf: true, weighedKg: 23, cages: [cage(1, 12), cage(2, 11)] })));
  repo.closeWeighing.mockResolvedValue(ok(sheet({ traderName: "An", closure: { closedAt: "2026-12-03T10:00:00+07:00" }, canEdit: false, canReopen: true })));
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Chốt phiếu cân" }));
  expect(screen.queryByRole("button", { name: "Chốt hộ thương lái" })).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(repo.closeWeighing).toHaveBeenCalledWith(lotId, "z", { rowVersion: "v1" }));
});

it("locks a closed weighing and reopens it with a reason", async () => {
  repo.cages.mockResolvedValue(ok(sheet({ traderName: "An", closure: { closedAt: "2026-12-03T10:00:00+07:00", onBehalfReason: "Hết pin" }, canEdit: false, canReopen: true, cages: [cage(1, 12)] })));
  repo.reopenWeighing.mockResolvedValue(ok(sheet()));
  mount();
  expect(await screen.findByText(/chốt hộ thương lái: Hết pin/)).toBeTruthy();
  expect(screen.queryByLabelText(/Kg của lồng tiếp theo/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Mở lại phiếu cân" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "Lý do" }), { target: { value: "Cân nhầm" } });
  fireEvent.click(screen.getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(repo.reopenWeighing).toHaveBeenCalledWith(lotId, "z", { rowVersion: "v1", reason: "Cân nhầm" }));
});
