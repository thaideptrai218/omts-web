// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { detail as invoiceFixture, listResult, listRow } from "@/features/sales-invoice-list/invoice-list-test-fixtures";

const state = vi.hoisted(() => ({
  context: { identity: { subjectType: "CooperativeOwner", username: "owner" }, permissions: { functionPermissions: [] as { functionCode: string; action: string; dataScope?: string; scope?: unknown }[] } },
  preview: vi.fn(), create: vi.fn(), invoiceRead: vi.fn(), push: vi.fn(), notify: vi.fn(),
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => state.context }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: state.notify }) }));
vi.mock("./repository", () => ({ returnRepository: { preview: state.preview, create: state.create } }));
vi.mock("@/features/sales-invoice-list/use-invoice-list", () => ({ invoiceRepository: { read: state.invoiceRead } }));
vi.mock("@/features/customer-lookup/customer-search", () => ({
  CustomerSearch: ({ value, onSelect }: { value: { name: string } | null; onSelect(customer: { id: string; name: string; phoneNumber: string | null } | null): void }) =>
    value ? <p>Đã chọn {value.name}</p> : <button type="button" onClick={() => onSelect({ id: "7c1d0a8e-3d3a-4f6b-9e57-2a3c7f1d0b0c", name: "Khách Mua", phoneNumber: null })}>Chọn Khách Mua</button>,
}));
import { ReturnEditorPage } from "./return-editor";
import { ids, invoiceLines, preview, saved } from "./return-test-fixtures";

const scrolled = vi.fn();
beforeAll(() => {
  Element.prototype.scrollIntoView = scrolled;
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });

const lotQuestion = { status: "error", httpStatus: 409, uncertain: false, invoiceConfirmation: { field: "thrownAwayLots", harvestLotId: ids.lotB, lotCode: "LTH000008", discardedKg: 20, remainingKg: 40 } };
const base = invoiceFixture().lines[0];
function serveInvoice(lines: unknown[] = invoiceLines(base)) {
  state.invoiceRead.mockImplementation(async (action: string, _query: unknown, schema: { parse(value: unknown): unknown }) => ({
    status: "success", data: schema.parse(action === "list" ? listResult([{ ...listRow, id: ids.invoice }]) : invoiceFixture({ id: ids.invoice, lines })),
  }));
}
beforeEach(() => {
  state.context.identity.subjectType = "CooperativeOwner"; state.context.permissions.functionPermissions = [];
  serveInvoice();
  state.preview.mockResolvedValue({ status: "success", data: preview() });
  state.create.mockResolvedValue({ status: "success", data: saved() });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const mount = (invoice = "HD000123", claim?: string) => render(<ReturnEditorPage invoice={invoice} claim={claim} />);
const loaded = async (invoice?: string, claim?: string) => { mount(invoice, claim); await screen.findByRole("group", { name: "Dòng 1: Hàu sữa" }); };
const outcomeOf = (lot: string) => within(screen.getByRole("radiogroup", { name: `Xử lý lô ${lot}` }));
const choose = (lot: string, outcome: "Nhập lại để bán" | "Hủy bỏ") => fireEvent.click(outcomeOf(lot).getByLabelText(outcome));
const checked = (lot: string, outcome: "Nhập lại để bán" | "Hủy bỏ") => (outcomeOf(lot).getByLabelText(outcome) as HTMLInputElement).checked;
const fillReason = (text = "Hàu chết nhiều") => fireEvent.change(screen.getByLabelText(/Lý do trả/), { target: { value: text } });
const payBy = (method: "Tiền mặt" | "Chuyển khoản") => fireEvent.click(within(screen.getByRole("radiogroup", { name: /Trả lại khách/ })).getByLabelText(method));
const complete = () => fireEvent.click(screen.getByRole("button", { name: "Hoàn thành" }));
const answerConfirm = async (name: "Đồng ý" | "Quay lại") => fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name }));
const asManager = () => { state.context.identity.subjectType = "Staff"; state.context.permissions.functionPermissions = [{ functionCode: "SALES_RETURNS", action: "Create", dataScope: "AssignedZone", scope: { kind: "all-zones" } }]; };
const lineBody = (a: string, b: string) => [{ invoiceLineId: ids.lineA, outcome: a }, { invoiceLineId: ids.lineB, outcome: b }];
const side = () => within(screen.getByRole("complementary", { name: "Thông tin phiếu trả hàng" }));
const row = (label: string) => side().getByText(label).parentElement!.textContent;
/** Reads a reason and the way the refund is paid in, ready to complete. */
const decideRest = () => { for (const lot of ["LTH000007", "LTH000008"]) if (!checked(lot, "Nhập lại để bán") && !checked(lot, "Hủy bỏ")) choose(lot, "Hủy bỏ"); };
const fillAll = (refundBy: "Tiền mặt" | "Chuyển khoản" = "Tiền mặt") => { decideRest(); fillReason(); payBy(refundBy); };

describe("the page of a new return", () => {
  it("has the cards of the invoice with the quantity locked, the lots as read-only chips, a Vietnamese lot state and no outcome preselected", async () => {
    await loaded();
    expect(screen.getByRole("heading", { level: 1, name: "Tạo phiếu trả hàng" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Quay lại danh sách" }).getAttribute("href")).toBe("/operations/sales-invoice-list?code=HD000123");
    expect(screen.getByText(/không trả một phần/)).toBeTruthy();
    const card = within(screen.getByRole("group", { name: "Dòng 1: Hàu sữa" }));
    expect(card.getByText(/^50\/50 lồng/).textContent).toContain("🔒");
    expect(within(screen.getByRole("group", { name: "Dòng 2: Hàu Pacific" })).getByText(/^20\/20 kg/)).toBeTruthy();
    expect(card.getByText("LTH000007 · 30 kg")).toBeTruthy();
    expect(card.getByRole("link", { name: "LTH000007" }).getAttribute("href")).toBe("/farming/harvest-lots?code=LTH000007");
    expect(card.getByText("Đã đóng")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Dòng 2: Hàu Pacific" })).getByText("Đang mở")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /số lượng/i })).toBeNull();
    for (const lot of ["LTH000007", "LTH000008"]) { expect(checked(lot, "Hủy bỏ")).toBe(false); expect(checked(lot, "Nhập lại để bán")).toBe(false); }
    expect(state.preview.mock.calls[0].slice(0, 2)).toEqual([ids.invoice, undefined]);
  });
  it("shows the customer and what he owes, the invoice, the claim it carries out, and how the money is split", async () => {
    await loaded();
    const panel = side();
    expect(panel.getByText("Trần Văn Lái")).toBeTruthy();
    expect(panel.getByRole("link", { name: "KH000004" }).getAttribute("href")).toBe("/workspace/customers?code=KH000004");
    expect(row("Nợ hiện tại")).toBe("Nợ hiện tại1.000.000");
    expect(panel.getByRole("link", { name: "HD000123" }).getAttribute("href")).toBe("/operations/sales-invoice-list?code=HD000123");
    expect(panel.getByRole("link", { name: "KN000001" }).getAttribute("href")).toBe("/operations/sales-invoice-list?claims=open&claim=KN000001");
    expect(row("Mã phiếu trả")).toBe("Mã phiếu trảTự động");
    expect(row("Tổng tiền hàng trả (2 mặt hàng)")).toBe("Tổng tiền hàng trả (2 mặt hàng)4.250.000");
    expect(row("Trừ vào công nợ")).toBe("Trừ vào công nợ1.000.000");
    expect(row("Cần trả lại khách")).toBe("Cần trả lại khách3.250.000");
    expect(row("Nợ sau phiếu trả")).toBe("Nợ sau phiếu trả0");
    expect(panel.getByRole("radiogroup", { name: "Trả lại khách 3.250.000 đ bằng" })).toBeTruthy();
    expect(panel.getByRole("button", { name: "Hoàn thành" })).toBeTruthy();
  });
  it("asks no refund method when everything is taken off the debt", async () => {
    state.preview.mockResolvedValue({ status: "success", data: preview({ customerDebt: 4_250_000, debtPart: 4_250_000, refundPart: 0 }) });
    await loaded();
    expect(row("Cần trả lại khách")).toBe("Cần trả lại khách0");
    expect(screen.queryByRole("radiogroup", { name: /Trả lại khách/ })).toBeNull();
    decideRest(); fillReason(); complete(); await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1].refund).toBeUndefined();
  });
  it("finds the invoice by its code, and takes an id as it is", async () => {
    await loaded();
    expect(state.invoiceRead.mock.calls.find((call) => call[0] === "list")![1]).toMatchObject({ code: "HD000123" });
    cleanup(); state.invoiceRead.mockClear(); state.preview.mockClear();
    await loaded(ids.invoice);
    expect(state.invoiceRead.mock.calls.some((call) => call[0] === "list")).toBe(false);
    expect(state.preview.mock.calls[0][0]).toBe(ids.invoice);
  });
  it("says so when no invoice has that code, and when the preview is refused, with a retry", async () => {
    state.invoiceRead.mockResolvedValue({ status: "success", data: listResult([]) });
    mount("HD999999");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Không tìm thấy/);
    expect(state.preview).not.toHaveBeenCalled();
    cleanup(); serveInvoice();
    state.preview.mockResolvedValueOnce({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false });
    mount();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Trạng thái hiện tại không cho phép/);
    fireEvent.click(screen.getByRole("button", { name: "Tải lại" }));
    expect(await screen.findByRole("group", { name: "Dòng 1: Hàu sữa" })).toBeTruthy();
  });
  it("still opens when the invoice itself may not be read: the cards count in kg", async () => {
    state.invoiceRead.mockImplementation(async (action: string, _query: unknown, schema: { parse(value: unknown): unknown }) =>
      action === "list" ? { status: "success", data: schema.parse(listResult([{ ...listRow, id: ids.invoice }])) } : { status: "error", httpStatus: 403, uncertain: false });
    await loaded();
    expect(within(screen.getByRole("group", { name: "Dòng 1: Hàu sữa" })).getByText(/^30\/30 kg/)).toBeTruthy();
    expect(side().getByRole("link", { name: "HD000123" })).toBeTruthy();
  });
  it("shows nothing and calls nothing to an account that may not create a return", () => {
    state.context.identity.subjectType = "Staff"; state.context.permissions.functionPermissions = [{ functionCode: "SALES_RETURNS", action: "View", dataScope: "AssignedZone", scope: { kind: "all-zones" } }];
    mount();
    expect(screen.getByRole("alert").textContent).toMatch(/không có quyền/);
    expect(state.preview).not.toHaveBeenCalled(); expect(state.invoiceRead).not.toHaveBeenCalled();
  });
  it("searches the cards by product name or lot code", async () => {
    await loaded();
    fireEvent.change(screen.getByLabelText("Tìm dòng hàng"), { target: { value: "pacific" } });
    expect(screen.queryByRole("group", { name: "Dòng 1: Hàu sữa" })).toBeNull(); expect(screen.getByRole("group", { name: "Dòng 1: Hàu Pacific" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tìm dòng hàng"), { target: { value: "LTH000007" } });
    expect(screen.getByRole("group", { name: "Dòng 1: Hàu sữa" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tìm dòng hàng"), { target: { value: "zzz" } });
    expect(screen.getByText("Không có dòng hàng phù hợp")).toBeTruthy();
  });
  it("sets every lot at once with Tất cả nhập lại để bán and Tất cả hủy bỏ", async () => {
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Tất cả nhập lại để bán" }));
    expect(checked("LTH000007", "Nhập lại để bán") && checked("LTH000008", "Nhập lại để bán")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Tất cả hủy bỏ" }));
    expect(checked("LTH000007", "Hủy bỏ") && checked("LTH000008", "Hủy bỏ")).toBe(true);
  });
});

describe("the claim the return carries out", () => {
  it("is named by the address and sent as qualityClaimId", async () => {
    await loaded(undefined, "KN000001"); fillAll(); complete(); await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1]).toMatchObject({ qualityClaimId: ids.claim });
  });
  it("is the only accepted return offer of the invoice when the address names none", async () => {
    await loaded(); fillAll(); complete(); await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1].qualityClaimId).toBe(ids.claim);
  });
  it("is dropped, with a notice, when the claim named is not waiting for its return", async () => {
    state.preview.mockResolvedValue({ status: "success", data: preview({ qualityClaims: [{ id: ids.claim, code: "KN000001", statusId: 3706, status: "Resolved", offer: "ReturnAllGoods" }] }) });
    await loaded(undefined, "KN000001");
    expect(screen.getByRole("status").textContent).toMatch(/KN000001 không còn chờ trả hàng/);
    fillAll(); complete(); await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1].qualityClaimId).toBeUndefined();
  });
});

describe("what the editor checks before it asks anything", () => {
  it("wants every lot decided before anything else, naming the first lot left open", async () => {
    await loaded(); fillReason(); payBy("Tiền mặt"); choose("LTH000007", "Nhập lại để bán"); complete();
    expect((await screen.findByRole("alert")).textContent).toMatch(/cho lô LTH000008/);
    expect(screen.queryByRole("dialog")).toBeNull(); expect(state.create).not.toHaveBeenCalled();
    choose("LTH000008", "Hủy bỏ"); complete(); await answerConfirm("Quay lại");
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("takes the reason into view and focuses it when it is missing", async () => {
    await loaded();
    fillAll(); fillReason(""); complete();
    expect((await screen.findByRole("alert")).textContent).toBe("Nhập lý do trả hàng.");
    expect(document.activeElement).toBe(screen.getByLabelText(/Lý do trả/)); expect(scrolled).toHaveBeenCalled();
  });
  it("wants a reason, then the way the refund is paid, and sends nothing until both are there", async () => {
    await loaded(); decideRest();
    complete();
    expect((await screen.findByRole("alert")).textContent).toBe("Nhập lý do trả hàng.");
    fillReason("x".repeat(1001)); complete();
    expect(screen.getByRole("alert").textContent).toMatch(/tối đa 1000/);
    fillReason(); complete();
    expect(screen.getByRole("alert").textContent).toMatch(/Chọn cách chi trả lại tiền/);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(state.create).not.toHaveBeenCalled();
  });
});

describe("saving the return", () => {
  it("the Owner confirms once, then the return is sent with every lot and its outcome, the claim and the cash refund, the toast names the money paid back, and the invoice opens on its returns", async () => {
    await loaded(); choose("LTH000007", "Nhập lại để bán"); fillAll(); complete();
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/Hoàn thành phiếu trả hàng 4\.250\.000 đ của hóa đơn HD000123\?.*chỉ Chủ hợp tác xã được hủy.*Chi trả lại khách 3\.250\.000 đ bằng phiếu chi/)).toBeTruthy();
    expect(state.create).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(state.push).toHaveBeenCalledWith("/operations/sales-invoice-list?code=HD000123&tab=returns"));
    expect(state.create).toHaveBeenCalledTimes(1);
    expect(state.create).toHaveBeenCalledWith(ids.invoice, { reason: "Hàu chết nhiều", rowVersion: "INV1", lines: lineBody("BackForSale", "ThrownAway"), qualityClaimId: ids.claim, refund: { method: "Cash" } });
    expect(state.notify).toHaveBeenCalledWith({ tone: "success", title: "Đã tạo phiếu trả hàng TL000001.", description: "Đã chi trả lại khách 3.250.000 đ (phiếu chi PT000321)." });
  });
  it("sends the bank reference of a transfer", async () => {
    await loaded(); fillAll("Chuyển khoản");
    fireEvent.change(screen.getByLabelText(/Mã giao dịch ngân hàng/), { target: { value: " FT2611 " } });
    complete(); await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1].refund).toEqual({ method: "OtherTransfer", bankReference: "FT2611" });
  });
  it("does not send when the confirmation is declined", async () => {
    await loaded(); fillAll(); complete();
    await answerConfirm("Quay lại");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(state.create).not.toHaveBeenCalled(); expect(state.notify).not.toHaveBeenCalled(); expect(state.push).not.toHaveBeenCalled();
  });
  it("a Zone Manager is asked whether the Owner agreed (MSG-CLAIM-04) and sends the answer with the return", async () => {
    asManager(); state.preview.mockResolvedValue({ status: "success", data: preview({ ownerMustAgree: true }) });
    await loaded(); fillAll(); complete();
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/Chủ hợp tác xã đã đồng ý nhận lại toàn bộ hàng của hóa đơn HD000123 \(4\.250\.000 đ\) và quyết định lô nào bán lại chưa\?.*phiếu không được lưu/)).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1]).toMatchObject({ ownerAgreed: true });
  });
  it("asks the Owner question when the API asks it although the preview did not, and sends the same return again with the answer", async () => {
    state.create.mockResolvedValueOnce({ status: "error", httpStatus: 409, uncertain: false, invoiceConfirmation: { field: "ownerAgreed", returnValue: 4_250_000 } });
    await loaded(); fillAll(); complete();
    await answerConfirm("Đồng ý");
    await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create).toHaveBeenCalledTimes(2);
    expect(state.create.mock.calls[0][1].ownerAgreed).toBeUndefined(); expect(state.create.mock.calls[1][1]).toMatchObject({ ownerAgreed: true });
  });
  it("answers the question of a lot that is still for sale by closing it with the kg left and why, then sends the same return with the answer", async () => {
    state.create.mockResolvedValueOnce(lotQuestion);
    await loaded(); choose("LTH000007", "Nhập lại để bán"); fillAll(); complete();
    await answerConfirm("Đồng ý");
    const question = within(await screen.findByRole("dialog", { name: "Lô LTH000008 còn đang bán" }));
    expect(question.getByText(/hủy bỏ 20 kg của lô LTH000008, lô còn 40 kg đang để bán/)).toBeTruthy();
    fireEvent.click(question.getByLabelText("Đóng lô ngay"));
    fireEvent.change(question.getByLabelText("Lý do còn lại", { selector: "select" }), { target: { value: "Spoiled" } });
    fireEvent.click(question.getByRole("button", { name: "Tiếp tục" }));
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create).toHaveBeenCalledTimes(2);
    expect(state.create.mock.calls[1][1]).toMatchObject({ lines: lineBody("BackForSale", "ThrownAway"), thrownAwayLots: [{ harvestLotId: ids.lotB, stillForSale: false, leftoverKg: 40, closeReason: "Spoiled" }] });
  });
  it("shows a refusal in the form, not in a toast, and does not leave the page", async () => {
    state.create.mockResolvedValue({ status: "error", httpStatus: 409, code: "MSG-GEN-09", uncertain: false });
    await loaded(); fillAll(); complete();
    await answerConfirm("Đồng ý");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Trạng thái hiện tại không cho phép/);
    expect(state.notify).not.toHaveBeenCalled(); expect(state.push).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Hoàn thành" }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("an invoice sold to a walk-in customer", () => {
  const walkIn = () => state.preview.mockImplementation(async (_id: string, customerId?: string) => ({
    status: "success", data: customerId ? preview({ requiresCustomer: true, customer: null, customerDebt: 0, debtPart: 0, refundPart: 4_250_000 })
      : preview({ requiresCustomer: true, customer: null, customerDebt: null, debtAfter: null, debtPart: null, refundPart: null }),
  }));
  it("needs a customer profile before the return can be saved, and shows the split once one is chosen", async () => {
    walkIn(); await loaded(); decideRest(); fillReason();
    expect(side().getByText("Khách lẻ")).toBeTruthy();
    expect(row("Nợ hiện tại")).toBe("Nợ hiện tại—");
    expect(row("Cần trả lại khách")).toBe("Cần trả lại khách—");
    expect(screen.queryByRole("radiogroup", { name: /Trả lại khách/ })).toBeNull();
    complete();
    expect((await screen.findByRole("alert")).textContent).toMatch(/chọn hồ sơ khách hàng/);
    fireEvent.click(side().getByRole("button", { name: "Chọn Khách Mua" }));
    await waitFor(() => expect(state.preview).toHaveBeenLastCalledWith(ids.invoice, ids.buyer, expect.anything()));
    await waitFor(() => expect(row("Cần trả lại khách")).toBe("Cần trả lại khách4.250.000"));
    payBy("Tiền mặt"); complete(); await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1]).toMatchObject({ customerId: ids.buyer, refund: { method: "Cash" } });
  });
  it("sends no customer for an invoice that has one", async () => {
    await loaded(); fillAll(); complete(); await answerConfirm("Đồng ý");
    await waitFor(() => expect(state.push).toHaveBeenCalled());
    expect(state.create.mock.calls[0][1].customerId).toBeUndefined();
  });
});
