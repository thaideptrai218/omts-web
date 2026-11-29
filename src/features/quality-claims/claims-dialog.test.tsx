// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { detail as invoiceFixture } from "@/features/sales-invoice-list/invoice-list-test-fixtures";
import { ids, row, staff } from "./claim-test-fixtures";

const state = vi.hoisted(() => ({
  context: { identity: { subjectType: "CooperativeOwner", username: "owner" }, permissions: { functionPermissions: [] as { functionCode: string; action: string; dataScope?: string; scope?: unknown }[] } },
  read: vi.fn(), write: vi.fn(), notify: vi.fn(), returnDetail: vi.fn(), returnCancel: vi.fn(),
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => state.context }));
vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ notify: state.notify }) }));
vi.mock("@/features/operations/repository", () => ({ createOperationsRepository: () => ({ read: state.read, write: state.write }) }));
vi.mock("@/features/sales-returns/repository", () => ({ returnRepository: { detail: state.returnDetail, cancel: state.returnCancel } }));
import { ClaimsDialog } from "./claims-dialog";

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });

const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const counts = { total: 6, awaitingResponse: 1, offerMade: 1, accepted: 2, resolved: 1, offerDeclined: 0, rejected: 1 };
const claims = {
  waiting: row({ invoice: { id: ids.invoice, code: "HD000123", salesOrderId: guid(50), salesOrderCode: "DH000045" } }),
  accepted: row({ id: guid(21), code: "KN000002", statusId: 3703, status: "Accepted", offer: "ReturnAllGoods", invoice: { id: ids.invoice, code: "HD000123" } }),
  cut: row({ id: guid(22), code: "KN000003", statusId: 3703, status: "Accepted", offer: "PriceCutWholeInvoice", offerAmount: 500_000, invoice: { id: ids.invoice, code: "HD000123" } }),
  resolved: row({ id: guid(23), code: "KN000004", statusId: 3706, status: "Resolved", offer: "PriceCutWholeInvoice", offerAmount: 500_000, invoice: { id: ids.invoice, code: "HD000123" } }),
};
const lines = [{ productName: "Hàu sữa", lotCode: "LH0001", kg: 120.5, unitPrice: 85_000, amount: 10_242_500, lotId: guid(60), raftId: guid(61), raftCode: "B01" }];
const details: Record<string, unknown> = {
  [ids.claim]: staff({ invoice: { ...staff().invoice, lines, total: 10_242_500, salesOrderCode: "DH000045" } }),
  [guid(21)]: staff({ id: guid(21), code: "KN000002", statusId: 3703, status: "Accepted", offer: "ReturnAllGoods", response: { note: null, respondedAt: "2026-11-08T08:00:00+00:00" }, invoice: { ...staff().invoice, lines } }),
  [guid(22)]: staff({ id: guid(22), code: "KN000003", statusId: 3703, status: "Accepted", offer: "PriceCutWholeInvoice", offerAmount: 500_000, invoice: { ...staff().invoice, lines } }),
  [guid(23)]: staff({ id: guid(23), code: "KN000004", statusId: 3706, status: "Resolved", offer: "PriceCutWholeInvoice", offerAmount: 500_000, invoice: { ...staff().invoice, lines },
    resolution: { kind: "PriceAdjustment", id: guid(70), code: "GG000003", amount: 500_000, debtPart: 200_000, refundPart: 300_000, voucherId: guid(71), voucherCode: "PT000321", recordedAt: "2026-11-30T09:12:00+07:00" } }),
};
const pageOf = (items: unknown[]) => ({ items, page: 1, pageSize: 100, total: items.length, message: null, messageCode: null, counts });
const byStatus: Record<string, unknown[]> = { "3701": [claims.waiting], "3704": [], "3703": [claims.accepted, claims.cut], "3702": [], "3705": [], "3706": [claims.resolved] };
const preview = { claimId: guid(22), claimCode: "KN000003", invoiceId: ids.invoice, invoiceCode: "HD000123", invoiceTotal: 10_242_500, offerAmount: 500_000, amount: 500_000, customerDebt: 200_000, debtPart: 200_000, refundPart: 300_000, debtAfter: 0, owedBackAfter: 0, claimRowVersion: "CLAIM-RV" };
const adjustment = { id: guid(70), code: "GG000003", claimId: guid(22), claimCode: "KN000003", invoiceId: ids.invoice, invoiceCode: "HD000123", salesOrder: null, customer: { id: ids.customer, code: "KH000001", name: "Trần Văn Lái" }, zoneCode: "KV01",
  adjustmentDate: "2026-11-30", reason: "x", amount: 500_000, debtPart: 200_000, refundPart: 300_000, voucherId: guid(71), voucherCode: "PT000321", invoiceTotal: 9_742_500, cancelled: false, cancelledAt: null, cancelReason: null, canCancel: true, rowVersion: "ADJ-RV" };

function serve() {
  state.read.mockImplementation(async (action: string, query: Record<string, string>, schema: { parse(value: unknown): unknown }) => {
    if (action === "counts") return { status: "success", data: schema.parse(counts) };
    if (action === "list") return { status: "success", data: schema.parse(pageOf(byStatus[query.statusId] ?? [])) };
    if (action === "adjustment-preview") return { status: "success", data: schema.parse(preview) };
    if (action === "adjustment") return { status: "success", data: schema.parse(adjustment) };
    if (action === "detail" && query.id === ids.invoice) return { status: "success", data: schema.parse(invoiceFixture({ lines: [{ ...invoiceFixture().lines[0], productName: "Hàu sữa", lotCode: "LH0001", quantity: 44, unit: { id: guid(9), code: "long", name: "lồng", factor: 2.7 } }] })) };
    if (action === "detail" && details[query.id]) return { status: "success", data: schema.parse(details[query.id]) };
    return { status: "error", httpStatus: 404, uncertain: false };
  });
  state.write.mockImplementation(async (action: string, _body: unknown, schema: { parse(value: unknown): unknown }) => ({ status: "success", data: schema.parse(action === "adjust" ? { adjustment, debtAfter: 0, owedBack: 0 } : action === "adjustment-cancel" ? { ...adjustment, cancelled: true } : details[ids.claim]) }));
}
beforeEach(() => {
  state.context.identity.subjectType = "CooperativeOwner"; state.context.permissions.functionPermissions = [];
  serve();
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const onClose = vi.fn(), onChanged = vi.fn();
const open = async (reference?: string) => { render(<ClaimsDialog reference={reference} onClose={onClose} onChanged={onChanged} />); await screen.findByRole("table"); };
const group = (name: string) => fireEvent.click(screen.getByLabelText(new RegExp(`^${name}`)));
const rowOf = (code: string) => screen.getByRole("button", { name: new RegExp(`^(Mở|Thu gọn) khiếu nại ${code}$`) });
const writes = (action: string) => state.write.mock.calls.filter((call) => call[0] === action);

describe("the dialog Khiếu nại chất lượng", () => {
  it("lists the claims waiting for the cooperative with the rail, the codes as links, the photos and the answer icons of the Owner", async () => {
    await open();
    expect(screen.getByRole("dialog", { name: "Khiếu nại chất lượng" })).toBeTruthy();
    const rail = within(screen.getByRole("complementary", { name: "Bộ lọc khiếu nại" }));
    expect(rail.getByLabelText("Chờ phản hồi (1)")).toBeTruthy(); expect(rail.getByLabelText("Chờ khách trả lời (1)")).toBeTruthy(); expect(rail.getByLabelText("Đang xử lý (2)")).toBeTruthy(); expect(rail.getByLabelText("Xong (2)")).toBeTruthy();
    expect(rail.getByLabelText("Tìm khách hàng")).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Mở dòng", "Thời gian", "Khách hàng", "Đơn / Hóa đơn", "Nội dung", "Xác nhận"]);
    const table = within(screen.getByRole("table"));
    expect(table.getByRole("link", { name: "DH000045" }).getAttribute("href")).toBe("/sales/orders?code=DH000045");
    expect(table.getByRole("link", { name: "HD000123" }).getAttribute("href")).toBe("/operations/sales-invoice-list?code=HD000123");
    expect(table.getByText("Hàu chết nhiều, mùi hôi")).toBeTruthy();
    expect(table.getAllByRole("button", { name: /^Xem ảnh \d trong 2 ảnh của KN000001$/ })).toHaveLength(2);
    for (const name of ["Từ chối KN000001", "Đề nghị trả hàng KN000001", "Đề nghị giảm giá KN000001"]) expect(table.getByRole("button", { name })).toBeTruthy();
    expect(state.read.mock.calls.find((call) => call[0] === "list")![1]).toMatchObject({ statusId: "3701" });
  });
  it("shows a Zone Manager the claims without the icons that answer them", async () => {
    state.context.identity.subjectType = "Staff"; state.context.permissions.functionPermissions = [{ functionCode: "QUALITY_CLAIMS", action: "View", dataScope: "AssignedZone", scope: { kind: "all-zones" } }];
    await open();
    expect(screen.queryByRole("button", { name: "Từ chối KN000001" })).toBeNull();
  });
  it("reads the groups: Xong takes rejected, declined and resolved claims", async () => {
    await open(); group("Xong");
    await waitFor(() => expect(screen.getByRole("button", { name: /^Mở khiếu nại KN000004$/ })).toBeTruthy());
    expect(state.read.mock.calls.filter((call) => call[0] === "list").map((call) => call[1].statusId)).toEqual(expect.arrayContaining(["3702", "3705", "3706"]));
  });
  it("opens a claim named by a link on its own group and row", async () => {
    await open("KN000004");
    await waitFor(() => expect(screen.getByRole("region", { name: "Chi tiết khiếu nại KN000004" })).toBeTruthy());
  });
  it("tells when a claim named by a link does not exist", async () => {
    await open("KN999999");
    expect((await screen.findByText("Không tìm thấy khiếu nại KN999999.")).textContent).toBeTruthy();
  });
  it("filters the claims by customer text", async () => {
    await open();
    fireEvent.change(screen.getByLabelText("Tìm khách hàng"), { target: { value: "khong co ai" } });
    expect(screen.getByText("Không có khiếu nại phù hợp bộ lọc.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tìm khách hàng"), { target: { value: "tran van" } });
    expect(screen.getByRole("button", { name: /^Mở khiếu nại KN000001$/ })).toBeTruthy();
  });
});

describe("the detail of a claim", () => {
  it("shows the five steps, the description with photos, and the goods delivered with quantity, kg, lot and raft", async () => {
    await open(); fireEvent.click(rowOf("KN000001"));
    const detail = within(await screen.findByRole("region", { name: "Chi tiết khiếu nại KN000001" }));
    expect(detail.getAllByRole("listitem").filter((item) => item.className.includes("step")).map((item) => item.textContent)).toEqual(["① Khiếu nại", "② HTX phản hồi", "③ Khách trả lời", "④ Xử lý", "⑤ Xong"]);
    expect(detail.getByText("Hàu chết nhiều, mùi hôi")).toBeTruthy();
    const goods = within(detail.getByRole("region", { name: "Hàng đã giao" }));
    await waitFor(() => expect(goods.getByText("44 lồng")).toBeTruthy());
    expect(goods.getByText("120,5")).toBeTruthy();
    expect(goods.getByRole("link", { name: "LH0001" }).getAttribute("href")).toBe("/farming/harvest-lots?code=LH0001");
    expect(goods.getByText("B01")).toBeTruthy();
    expect(detail.getByRole("button", { name: "Đề nghị trả hàng" })).toBeTruthy(); expect(detail.getByRole("button", { name: "Đề nghị giảm giá" })).toBeTruthy();
  });
  it("opens a photo in a larger view with next and previous", async () => {
    await open(); fireEvent.click(screen.getAllByRole("button", { name: /^Xem ảnh 1 trong 2 ảnh của KN000001$/ })[0]);
    const viewer = within(await screen.findByRole("dialog", { name: "Ảnh 1/2 · KN000001" }));
    expect((viewer.getByRole("img") as HTMLImageElement).getAttribute("src")).toBe("/api/operations/quality-claims?action=photo&id=" + ids.claim + "&index=0");
    expect((viewer.getByRole("button", { name: "Ảnh trước" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(viewer.getByRole("button", { name: "Ảnh sau" }));
    expect(await screen.findByRole("dialog", { name: "Ảnh 2/2 · KN000001" })).toBeTruthy();
  });
  it("offers the Owner the return screen of the claim when the trader accepted a return", async () => {
    await open(); group("Đang xử lý");
    fireEvent.click(await screen.findByRole("button", { name: /^Mở khiếu nại KN000002$/ }));
    const detail = within(await screen.findByRole("region", { name: "Chi tiết khiếu nại KN000002" }));
    expect((await detail.findByRole("link", { name: "Tạo phiếu trả hàng" })).getAttribute("href")).toBe("/sales/invoices/HD000123/return?claim=KN000002");
    expect(detail.queryByRole("button", { name: "Ghi nhận giảm giá" })).toBeNull();
  });
  it("shows the result of a resolved claim with its voucher and lets the Owner cancel the adjustment", async () => {
    await open(); group("Xong");
    fireEvent.click(await screen.findByRole("button", { name: /^Mở khiếu nại KN000004$/ }));
    const detail = within(await screen.findByRole("region", { name: "Chi tiết khiếu nại KN000004" }));
    const result = within(await detail.findByRole("region", { name: "Kết quả xử lý" }));
    expect(result.getByRole("link", { name: "GG000003" }).getAttribute("href")).toBe("/operations/sales-invoice-list?code=HD000123&tab=returns");
    expect(result.getByText("200.000 ₫", { exact: false })).toBeTruthy();
    expect(result.getByRole("link", { name: "PT000321" }).getAttribute("href")).toBe("/operations/cash-book?code=PT000321");
    fireEvent.click(detail.getByRole("button", { name: "Hủy phiếu giảm giá" }));
    const prompt = within(await screen.findByRole("dialog", { name: /^Hủy phiếu giảm giá GG000003\?/ }));
    fireEvent.change(prompt.getByLabelText("Lý do"), { target: { value: "Nhập nhầm" } });
    fireEvent.click(prompt.getByRole("button", { name: "Đồng ý" }));
    await waitFor(() => expect(writes("adjustment-cancel")).toHaveLength(1));
    expect(writes("adjustment-cancel")[0].slice(1, 4)).toEqual([{ reason: "Nhập nhầm", rowVersion: "ADJ-RV" }, expect.anything(), guid(70)]);
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith({ tone: "success", title: "Đã hủy phiếu giảm giá GG000003." }));
    expect(onChanged).toHaveBeenCalled();
  });
});

describe("answering a claim", () => {
  it("rejects with a reason, with the row version of the claim", async () => {
    await open(); fireEvent.click(screen.getByRole("button", { name: "Từ chối KN000001" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Từ chối khiếu nại" }));
    fireEvent.click(await dialog.findByRole("button", { name: "Từ chối khiếu nại" }));
    expect(dialog.getByText("Nhập lý do từ chối để gửi cho thương lái.")).toBeTruthy();
    expect(state.write).not.toHaveBeenCalled();
    fireEvent.change(dialog.getByLabelText(/Lý do từ chối/), { target: { value: "Ảnh không rõ" } });
    fireEvent.click(dialog.getByRole("button", { name: "Từ chối khiếu nại" }));
    await waitFor(() => expect(writes("reject")).toHaveLength(1));
    expect(writes("reject")[0][1]).toEqual({ note: "Ảnh không rõ", rowVersion: "AAAAAAAAB9E=" });
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith({ tone: "success", title: "Đã từ chối khiếu nại KN000001." }));
    expect(onChanged).toHaveBeenCalled();
  });
  it("offers a return of the whole invoice", async () => {
    await open(); fireEvent.click(screen.getByRole("button", { name: "Đề nghị trả hàng KN000001" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Đề nghị trả hàng" }));
    fireEvent.click(await dialog.findByRole("button", { name: "Gửi đề nghị" }));
    await waitFor(() => expect(writes("accept")).toHaveLength(1));
    expect(writes("accept")[0][1]).toEqual({ offer: "ReturnAllGoods", note: null, rowVersion: "AAAAAAAAB9E=" });
  });
  it("offers a price cut of an amount up to the invoice total, and refuses a larger one", async () => {
    await open(); fireEvent.click(screen.getByRole("button", { name: "Đề nghị giảm giá KN000001" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Đề nghị giảm giá" }));
    const amount = await dialog.findByLabelText(/Số tiền giảm/);
    fireEvent.change(amount, { target: { value: "20000000" } });
    fireEvent.click(dialog.getByRole("button", { name: "Gửi đề nghị" }));
    expect(dialog.getByText(/Nhập số tiền giảm từ 1 đồng đến tổng hóa đơn/)).toBeTruthy();
    expect(state.write).not.toHaveBeenCalled();
    fireEvent.change(amount, { target: { value: "500000" } });
    fireEvent.click(dialog.getByRole("button", { name: "Gửi đề nghị" }));
    await waitFor(() => expect(writes("accept")).toHaveLength(1));
    expect(writes("accept")[0][1]).toEqual({ offer: "PriceCutWholeInvoice", note: null, rowVersion: "AAAAAAAAB9E=", priceCutAmount: 500_000 });
  });
});

describe("recording the price cut", () => {
  const openAdjust = async () => {
    await open(); group("Đang xử lý");
    fireEvent.click(await screen.findByRole("button", { name: /^Mở khiếu nại KN000003$/ }));
    const detail = within(await screen.findByRole("region", { name: "Chi tiết khiếu nại KN000003" }));
    fireEvent.click(await detail.findByRole("button", { name: "Ghi nhận giảm giá" }));
    return within(await screen.findByRole("dialog", { name: "Ghi nhận giảm giá · KN000003" }));
  };
  it("shows the amount of the offer and how it is split, and asks the way of the refund", async () => {
    const dialog = await openAdjust();
    await dialog.findByText("Số tiền giảm");
    const rowText = (label: string) => dialog.getByText(label).parentElement!.textContent;
    expect(rowText("Số tiền giảm")).toBe("Số tiền giảm500.000 ₫"); expect(rowText("Trừ vào công nợ")).toBe("Trừ vào công nợ200.000 ₫"); expect(rowText("Cần trả lại khách")).toBe("Cần trả lại khách300.000 ₫");
    expect(state.read.mock.calls.find((call) => call[0] === "adjustment-preview")![1]).toEqual({ claimId: guid(22) });
    fireEvent.click(dialog.getByRole("button", { name: "Ghi nhận giảm giá" }));
    expect(dialog.getByText(/Chọn cách chi trả lại tiền/)).toBeTruthy();
    expect(writes("adjust")).toHaveLength(0);
  });
  it("saves with the claim row version, the reason and the refund, then refreshes", async () => {
    const dialog = await openAdjust();
    fireEvent.click(await dialog.findByLabelText("Chuyển khoản"));
    fireEvent.change(dialog.getByLabelText(/Mã giao dịch ngân hàng/), { target: { value: "FT2611" } });
    fireEvent.click(dialog.getByRole("button", { name: "Ghi nhận giảm giá" }));
    await waitFor(() => expect(writes("adjust")).toHaveLength(1));
    expect(writes("adjust")[0][1]).toEqual({ claimId: guid(22), reason: "Giảm giá theo khiếu nại KN000003, thương lái đã đồng ý.", rowVersion: "CLAIM-RV", refund: { method: "OtherTransfer", bankReference: "FT2611" } });
    await waitFor(() => expect(state.notify).toHaveBeenCalledWith({ tone: "success", title: "Đã ghi nhận giảm giá GG000003 cho khiếu nại KN000003.", description: "Đã chi trả lại khách 300.000 ₫." }));
    expect(onChanged).toHaveBeenCalled();
  });
  it("sends no refund when everything is taken off the debt", async () => {
    state.read.mockImplementation(async (action: string, query: Record<string, string>, schema: { parse(value: unknown): unknown }) => action === "adjustment-preview"
      ? { status: "success", data: schema.parse({ ...preview, customerDebt: 500_000, debtPart: 500_000, refundPart: 0 }) } : await serveRead(action, query, schema));
    const dialog = await openAdjust();
    await dialog.findByText("Số tiền giảm");
    expect(dialog.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Ghi nhận giảm giá" }));
    await waitFor(() => expect(writes("adjust")).toHaveLength(1));
    expect(writes("adjust")[0][1].refund).toBeUndefined();
  });
});

/** The default replies, for a test that changes only one. */
async function serveRead(action: string, query: Record<string, string>, schema: { parse(value: unknown): unknown }) {
  if (action === "counts") return { status: "success", data: schema.parse(counts) };
  if (action === "list") return { status: "success", data: schema.parse(pageOf(byStatus[query.statusId] ?? [])) };
  if (action === "detail" && details[query.id]) return { status: "success", data: schema.parse(details[query.id]) };
  return { status: "error", httpStatus: 404, uncertain: false };
}
