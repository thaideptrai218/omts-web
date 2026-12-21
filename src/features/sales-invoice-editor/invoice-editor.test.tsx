// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const ids = {
  zone: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a11", customer: "5b0e2f6e-6c5b-4c75-a0a3-0c7a1e3e1a12", order: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b05", invoice: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b06",
  kgProduct: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b01", cageProduct: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b02", kgUnit: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b11", cageUnit: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b12",
  kgOrderLine: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b21", cageOrderLine: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b22", lotA: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b31", lotB: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b32", line: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b41",
};
const state = vi.hoisted(() => ({
  context: { identity: { subjectType: "CooperativeOwner", username: "owner", accountId: "x" }, permissions: { functionPermissions: [] as { functionCode: string; action: string; scope: { kind: string }; dataScope: string }[] } },
  push: vi.fn(), draft: vi.fn(), lots: vi.fn(), invoice: vi.fn(), pending: vi.fn(), create: vi.fn(), update: vi.fn(), orderDetail: vi.fn(), finish: vi.fn(), products: vi.fn(),
  transferQr: vi.fn(), transferReceived: vi.fn(),
}));
vi.mock("@/features/api-workspace/api-workspace-shell", () => ({ useApiWorkspace: () => state.context }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/harvest-settings-lookup/use-kg-per-cage", () => ({ useKgPerCage: () => ({ kgPerCage: undefined, loading: false }) }));
vi.mock("./repository", async (original) => ({
  ...(await original<typeof import("./repository")>()),
  invoiceEditorRepository: {
    draft: state.draft, lots: state.lots, invoice: state.invoice, pending: state.pending, create: state.create, update: state.update, transferQr: state.transferQr, transferReceived: state.transferReceived,
  },
}));
vi.mock("@/features/sales-orders/repository", async (original) => ({ ...(await original<typeof import("@/features/sales-orders/repository")>()), orderRepository: { detail: state.orderDetail, finish: state.finish } }));
vi.mock("@/features/products/repository", async (original) => ({ ...(await original<typeof import("@/features/products/repository")>()), productRepository: { all: state.products } }));
// The QR / SMS step makes its own calls; only its being reached matters here.
vi.mock("@/features/sales-invoices/invoice-finish-panel", () => ({ InvoiceFinishPanel: ({ invoice }: { invoice: { code: string } }) => <p>Đã lập hóa đơn {invoice.code}</p> }));
import { InvoiceEditorPage } from "./invoice-editor";
import { ToastProvider } from "@/components/ui/toast-provider";

const lot = (id: string, code: string, plan?: string) => ({ id, lotCode: code, raftId: ids.zone, raftCode: "B0", zoneId: ids.zone, zoneCode: "VP01", zoneName: "Vùng", harvestDate: "2026-11-01", remainingKg: 100, statusId: 1, status: "Open", originState: "NotPublished", withdrawnAt: null,
  ...(plan ? { harvestPlanCode: plan, suggested: true } : {}) });
const unit = (unitId: string, name: string, factor: number, isBase: boolean, salePrice: number) => ({ id: unitId, unitId, name, factor, code: name, isBase, salePrice });
const product = (id: string, code: string, name: string, units: ReturnType<typeof unit>[]) => ({ id, code, name, unitPrice: 50_000, statusId: 101, status: "In Use", rowVersion: "v", unit: "kg", createdAt: "x", units });
const draft = {
  order: { id: ids.order, code: "DH000001", statusId: 4401, status: "Draft", canFinish: false }, zone: { id: ids.zone, code: "VP01", name: "Vùng" },
  customer: { id: ids.customer, code: "KH000001", name: "Thương lái An", phoneNumber: null }, walkInCustomer: false,
  lines: [
    { salesOrderLineId: ids.kgOrderLine, lineNumber: 1, productId: ids.kgProduct, productCode: "SP000001", productName: "Hàu sữa", unitId: ids.kgUnit, unitCode: "K", unitName: "kg", factor: 1, orderedQuantity: 100, deliveredQuantity: 40, quantity: 60,
      unitPrice: 50_000, listPrice: 52_000, amount: 3_000_000, suggestedLotId: ids.lotA, suggestedLotCode: "B01-1", suggestedByPlan: true },
    { salesOrderLineId: ids.cageOrderLine, lineNumber: 2, productId: ids.cageProduct, productCode: "SP000002", productName: "Hàu lồng", unitId: ids.cageUnit, unitCode: "L", unitName: "Lồng", factor: 15, orderedQuantity: 2, deliveredQuantity: 0, quantity: 2,
      unitPrice: 1_200_000, listPrice: 1_200_000, amount: 2_400_000, suggestedLotId: ids.lotB, suggestedLotCode: "B02-1", suggestedByPlan: false },
  ],
  subtotal: 5_400_000, orderDiscount: 100_000, discountShare: 72_973, total: 5_327_027, advanceLeft: 500_000, advanceUse: 500_000, nextCode: "HD000002",
};
const saved = () => ({ invoice: { id: ids.invoice, code: "HD000001" }, change: 0, subtractedFromDebt: 0, message: "ok", messageCode: "MSG-GEN-05", order: { id: ids.order, code: "DH000001", statusId: 4403, canFinish: false } });
const invoice = {
  id: ids.invoice, code: "HD000001", invoicedAt: "2026-11-12T09:00:00+07:00", invoiceDate: "2026-11-12", zone: { id: ids.zone, code: "VP01", name: "Vùng" }, customer: { id: ids.customer, name: "Thương lái An", phoneNumber: null, code: "KH000001" },
  walkInCustomer: false, salesOrder: { id: ids.order, code: "DH000001" }, note: "cũ", purchaseRequestId: null, takesRequestInFull: false, totalKg: 60, subtotal: 3_000_000, discount: 40_541, discountDecidedByOwner: false, otherCharges: 0, priceCutTotal: 0, total: 2_959_459,
  paymentTerm: "PayLater", statusId: 3501, status: "Completed", payments: [], createdBy: { id: ids.customer, name: "Chủ" }, qrToken: null, qrUrl: null, qrDecidedAt: null, deliveryStatusId: 1602, deliveryStatus: "Sent", sendings: [], rowVersion: "AAAA",
  lines: [{ id: ids.line, lineNumber: 1, productId: ids.kgProduct, productName: "Hàu sữa", harvestLotId: ids.lotA, lotCode: "B01-1", kg: 60, unitPrice: 50_000, listPrice: 52_000, priceSource: "OrderPrice", amount: 3_000_000, soldWholeLot: true,
    unit: { id: ids.kgUnit, code: "kg", name: "kg", factor: 1 }, quantity: 60, salesOrderLineId: ids.kgOrderLine }],
};

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterAll(() => { Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal"); Reflect.deleteProperty(HTMLDialogElement.prototype, "close"); });
beforeEach(() => {
  state.context.identity.subjectType = "CooperativeOwner";
  state.draft.mockResolvedValue({ status: "success", data: draft });
  state.lots.mockResolvedValue({ status: "success", data: { lots: [lot(ids.lotB, "B02-1"), lot(ids.lotA, "B01-1", "KHT000001")], message: null, messageCode: null, orderSheets: [] } });
  state.products.mockResolvedValue({ status: "success", data: [
    product(ids.kgProduct, "SP000001", "Hàu sữa", [unit(ids.kgUnit, "kg", 1, true, 52_000)]),
    product(ids.cageProduct, "SP000002", "Hàu lồng", [unit("u-base", "kg", 1, true, 80_000), unit(ids.cageUnit, "Lồng", 15, false, 1_200_000)]),
  ] });
  state.pending.mockResolvedValue({ status: "success", data: [] });
  state.create.mockResolvedValue({ status: "success", data: saved() });
  state.finish.mockResolvedValue({ status: "success", data: { order: {}, creditLeft: 0 } });
  state.invoice.mockResolvedValue({ status: "success", data: invoice });
  state.orderDetail.mockResolvedValue({ status: "success", data: { id: ids.order, lines: [{ id: ids.kgOrderLine, quantity: 100, deliveredQuantity: 100, unitPrice: 50_000 }] } });
  state.update.mockResolvedValue({ status: "success", data: { invoice, deliveryStatusId: 1602, deliveryStatus: "Sent", qrUrl: null, lots: [], message: null, messageCode: null } });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const mount = (props: { orderId?: string; invoiceId?: string; lotId?: string }) => render(<ToastProvider><InvoiceEditorPage {...props} /></ToastProvider>);

it("opens the order with its remaining lines, the lot of the plan chosen, the discount share and the advance set against the invoice", async () => {
  const user = userEvent.setup();
  mount({ orderId: ids.order });
  expect(await screen.findByText("Hóa đơn bán · đơn DH000001")).toBeTruthy();
  expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).value).toBe("60");
  // The lot of the plan is a chip under the product: short label, harvest date, what is taken from it; the full code is its tooltip.
  const chip = screen.getByRole("button", { name: "Lô B01-1: sửa lô của Hàu sữa" });
  expect(chip.textContent).toBe("B01-1 · 01/11 · 60 kg"); expect(chip.getAttribute("title")).toBe("Lô B01-1");
  expect(screen.queryByText("Chưa chọn lô")).toBeNull();
  expect((screen.getByLabelText("Mã hóa đơn") as HTMLInputElement).placeholder).toBe("HD000002 (tự động)");
  // "+ Chọn lô" opens the table of the weighed lots with kg left: the lot of the plan that serves the order first (tagged KHT) even though the API listed it second.
  await user.click(screen.getByRole("button", { name: "Chọn lô cho Hàu sữa" }));
  const table = within(screen.getByRole("dialog", { name: "Chọn lô cho Hàu sữa" }));
  expect(table.getAllByRole("checkbox", { name: /^Chọn lô / }).map((box) => box.getAttribute("aria-label"))).toEqual(["Chọn lô B01-1", "Chọn lô B02-1"]);
  expect(table.getByText("KHT").getAttribute("title")).toBe("Kế hoạch thu hoạch KHT000001");
  expect(table.getByText("Còn (kg)")).toBeTruthy();
  expect(table.getByText("Đã lấy", { exact: false }).textContent).toBe("Đã lấy 60 / cần 60 kg");
  await user.click(table.getByRole("button", { name: "Xong" }));
  expect(screen.queryByRole("dialog", { name: "Chọn lô cho Hàu sữa" })).toBeNull();
  expect((screen.getByLabelText("Đơn giá dòng 2") as HTMLInputElement).value).toBe("1.200.000");
  // One card per product with the quantity beside delivered/ordered: 40 delivered before + 60 now = 100/100 (told in the facts, as the typed 60 is only this delivery); the cages 2/2 in the stepper − 2/2 Lồng +.
  expect(screen.getByText("Giao 100/100 kg")).toBeTruthy();
  expect(screen.getByText("/2")).toBeTruthy();
  const unitOfLine2 = screen.getByLabelText("Đơn vị tính dòng 2") as HTMLSelectElement;
  expect(unitOfLine2.disabled).toBe(true); expect(unitOfLine2.value).toBe(ids.cageUnit);
  expect(screen.getByText("Thương lái An", { exact: false })).toBeTruthy();
  // 60 kg × 50.000 + 2 Lồng × 1.200.000 = 5.400.000; share of the 100.000 discount = 72.973; advance 500.000.
  expect(screen.getByText("Khách cần trả").nextElementSibling?.textContent).toBe("5.327.027");
  // Lines of the order without an output VAT rate are untaxed: the Thuế GTGT row right under the goods reads KCT, no money changed.
  expect(screen.getByText("Thuế GTGT").nextElementSibling?.textContent).toBe("KCT");
  expect(screen.getByText("Thuế GTGT").parentElement!.previousElementSibling).toBe(screen.getByText(/^Tổng tiền hàng/).parentElement);
  // The deposit is read-only; what the customer pays now starts as the balance.
  expect(screen.getByText("Khách đã trả").nextElementSibling?.textContent).toBe("500.000");
  expect((screen.getByLabelText("Khách thanh toán") as HTMLInputElement).value).toBe("4.827.027");
  expect(screen.getByPlaceholderText("Ghi chú hóa đơn")).toBeTruthy();
});

it("marks the delivery red when it is short and offers another lot for the rest, filling only what the order still asks", async () => {
  const user = userEvent.setup();
  state.lots.mockResolvedValue({ status: "success", data: { lots: [{ ...lot(ids.lotB, "B02-1"), remainingKg: 100 }, { ...lot(ids.lotA, "B01-1", "KHT000001"), remainingKg: 30 }], message: null, messageCode: null, orderSheets: [] } });
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  // The suggested lot holds 30 kg only: 40 delivered before + 30 = 70 of 100.
  expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).value).toBe("30");
  expect(screen.getByText("Giao 70/100 kg").getAttribute("title")).toBe("Giao chưa đủ số lượng đặt");
  // The lot already used stays ticked; the other lot, ticked, takes the 30 kg the order still asks.
  await user.click(screen.getByRole("button", { name: "Chọn lô cho Hàu sữa" }));
  const table = within(screen.getByRole("dialog", { name: "Chọn lô cho Hàu sữa" }));
  expect((table.getByRole("checkbox", { name: "Chọn lô B01-1" }) as HTMLInputElement).checked).toBe(true);
  await user.click(table.getByRole("checkbox", { name: "Chọn lô B02-1" }));
  expect((table.getByLabelText("Lấy từ lô B02-1") as HTMLInputElement).value).toBe("30");
  expect(table.getByText("Đã lấy", { exact: false }).textContent).toBe("Đã lấy 60 / cần 60 kg");
  await user.click(table.getByRole("button", { name: "Xong" }));
  // With two lots the quantity of the card is their total and cannot be typed; each lot has its own chip.
  const total = screen.getByLabelText("tổng số lượng dòng 1") as HTMLInputElement;
  expect(total.value).toBe("60"); expect(total.readOnly).toBe(true);
  expect(screen.getByRole("button", { name: "Lô B02-1: sửa lô của Hàu sữa" }).textContent).toBe("B02-1 · 01/11 · 30 kg");
  expect(screen.getByText("Giao 100/100 kg").getAttribute("title")).toBeNull();
  // Dropping a chip takes the lot off the product; the quantity of the other lot stays.
  await user.click(screen.getByRole("button", { name: "Bỏ lô B02-1 của Hàu sữa" }));
  expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).value).toBe("30");
  expect(screen.getByText("Giao 70/100 kg")).toBeTruthy();
});

it("starts a product without a lot as 'Chưa chọn lô' and fills the quantity from the lot ticked in the popover; unticking the only lot clears it", async () => {
  const user = userEvent.setup();
  state.draft.mockResolvedValue({ status: "success", data: { ...draft, lines: draft.lines.map((line) => ({ ...line, suggestedLotId: null, suggestedLotCode: null })) } });
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  expect(screen.getAllByText("Chưa chọn lô")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "Chọn lô cho Hàu sữa" }));
  const table = within(screen.getByRole("dialog", { name: "Chọn lô cho Hàu sữa" }));
  await user.click(table.getByRole("checkbox", { name: "Chọn lô B01-1" }));
  expect((table.getByLabelText("Lấy từ lô B01-1") as HTMLInputElement).value).toBe("60");
  await user.click(table.getByRole("checkbox", { name: "Chọn lô B01-1" }));
  expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).value).toBe("");
  expect(screen.getAllByText("Chưa chọn lô")).toHaveLength(2);
});

it("adds the output VAT of each line to the goods: 8% on 3.000.000 and 2.400.000 makes 432.000, and the discount does not change it", async () => {
  const vat = { vatRateId: "0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b21", vatRateName: "8%", vatPercent: 8, vatAmount: 0 };
  state.draft.mockResolvedValue({ status: "success", data: { ...draft, lines: draft.lines.map((line) => ({ ...line, ...vat })) } });
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  expect((screen.getByLabelText("Thuế GTGT dòng 1") as HTMLSelectElement).value).toBe(vat.vatRateId);
  const aside = screen.getByRole("complementary", { name: "Thông tin hóa đơn bán" });
  expect(within(aside).getByText("Thuế GTGT").nextElementSibling?.textContent).toBe("432.000");
  // 5.400.000 + 432.000 - 72.973 (share of the order discount) = 5.759.027, less the advance in the amount to pay.
  expect(within(aside).getByText("Khách cần trả").nextElementSibling?.textContent).toBe("5.759.027");
});

it("sends the invoice of the order with the unit quantity and the weighed kg, the balance as cash, and never asks to end the order", async () => {
  const user = userEvent.setup();
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  // The cage line opens with the kg its 2 cages weigh by the unit, never empty; the scale's figure replaces it.
  const weighed = screen.getByLabelText("Kg bán dòng 2") as HTMLInputElement;
  expect(weighed.value).not.toBe("");
  await user.clear(weighed);
  await user.type(weighed, "28,5");
  await user.click(screen.getByRole("button", { name: "Thanh toán" }));
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(1));
  expect(state.create.mock.calls[0][0]).toMatchObject({
    salesOrderId: ids.order, discount: 72_973, payment: { cashAmount: 4_827_027, rest: "None" },
    lines: [
      { productId: ids.kgProduct, harvestLotId: ids.lotA, kg: 60, salesOrderLineId: ids.kgOrderLine, unitId: ids.kgUnit, unitPrice: 50_000 },
      { productId: ids.cageProduct, harvestLotId: ids.lotB, kg: 28.5, salesOrderLineId: ids.cageOrderLine, unitId: ids.cageUnit, quantity: 2, unitPrice: 1_200_000 },
    ],
  });
  expect(state.create.mock.calls[0][0]).not.toHaveProperty("customerId");
  expect(await screen.findByText("Đã lập hóa đơn HD000001")).toBeTruthy();
  expect(screen.queryByText("Kết thúc đơn đặt hàng?")).toBeNull();
  expect(state.finish).not.toHaveBeenCalled();
});

it("answers the question of pay later and sends the same save again with the agreement and the same key", async () => {
  const user = userEvent.setup();
  state.create.mockResolvedValueOnce({ status: "error", httpStatus: 409, uncertain: false, code: "MSG-SALE-12", invoiceConfirmation: { field: "payment.payLaterOwnerAgreed", laterAmount: 4_827_027, debtAmount: 0 } });
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  await user.clear(screen.getByLabelText("Kg bán dòng 2"));
  await user.type(screen.getByLabelText("Kg bán dòng 2"), "28,5");
  await user.click(screen.getByRole("radio", { name: "Trả sau" }));
  await user.click(screen.getByRole("button", { name: "Thanh toán" }));
  await user.click(await screen.findByRole("button", { name: "Chủ HTX đã đồng ý" }));
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(2));
  expect(state.create.mock.calls[0][0].payment).toMatchObject({ rest: "PayLater", payLaterOwnerAgreed: false });
  expect(state.create.mock.calls[1][0].payment).toMatchObject({ rest: "PayLater", payLaterOwnerAgreed: true });
  expect(state.create.mock.calls[1][0].deduplicationKey).toBe(state.create.mock.calls[0][0].deduplicationKey);
});

it("Chuyển khoản: shows the VietQR code of the rest before saving and saves the sale by itself once the money arrived with the invoice code", async () => {
  const user = userEvent.setup();
  const qr = { payload: "000201", bankBin: "970436", bankName: "Vietcombank", accountNumber: "0541000123456", accountHolderName: "HTX TRUNG NAM", amount: 4_827_027, content: "HD000002" };
  state.transferQr.mockResolvedValue({ status: "success", data: { code: "HD000002", qr, receivedAmount: 0 } });
  state.transferReceived.mockResolvedValueOnce({ status: "success", data: { code: "HD000002", receivedAmount: 0, invoiceSaved: false } })
    .mockResolvedValue({ status: "success", data: { code: "HD000002", receivedAmount: 4_827_027, invoiceSaved: false } });
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  await user.clear(screen.getByLabelText("Kg bán dòng 2"));
  await user.type(screen.getByLabelText("Kg bán dòng 2"), "28,5");
  await user.click(screen.getByRole("radio", { name: "Chuyển khoản" }));
  // The code of the rest (total less the advance) shows in the payment panel, with the invoice code as the transfer content; the code field follows the kept code.
  await waitFor(() => expect(state.transferQr).toHaveBeenCalledWith(4_827_027, undefined));
  expect(await screen.findByText("Đang chờ khách chuyển khoản…")).toBeTruthy();
  expect(screen.getByText("HD000002", { selector: "b" })).toBeTruthy();
  expect((screen.getByLabelText("Mã hóa đơn") as HTMLInputElement).value).toBe("HD000002");
  // No click: once the money arrived the sale is saved, paid by transfer, with the kept code.
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(1), { timeout: 8000 });
  expect(state.create.mock.calls[0][0]).toMatchObject({ code: "HD000002", payment: { cashAmount: 0, rest: "Transfer", subtractExtraFromDebt: null, payLaterOwnerAgreed: false } });
}, 12_000);

it("changes an invoice like a receipt: prefilled, customer and zone locked, a change saved whole with the row version after the user confirms", async () => {
  const user = userEvent.setup();
  mount({ invoiceId: ids.invoice });
  expect(await screen.findByText("Sửa hóa đơn HD000001")).toBeTruthy();
  expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).value).toBe("60");
  expect((screen.getByLabelText("Ghi chú") as HTMLTextAreaElement).value).toBe("cũ");
  expect(screen.getByText("Thương lái An")).toBeTruthy(); expect(screen.getByRole("link", { name: "KH000001" }).getAttribute("href")).toBe("/workspace/customers?code=KH000001");
  expect(screen.queryByLabelText("Khách thanh toán")).toBeNull();
  const quantity = screen.getByLabelText("số lượng dòng 1");
  await user.clear(quantity); await user.type(quantity, "70");
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  const confirm = await screen.findByRole("dialog");
  expect(within(confirm).getByText(/Khách nợ thêm 500\.000 đ/)).toBeTruthy();
  await user.click(within(confirm).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.update).toHaveBeenCalledTimes(1));
  expect(state.update.mock.calls[0][0]).toBe(ids.invoice);
  expect(state.update.mock.calls[0][1]).toEqual({
    code: "HD000001", note: "cũ", rowVersion: "AAAA", discount: 40_541, discountDecidedByOwner: false, otherCharges: 0,
    lines: [{ productId: ids.kgProduct, harvestLotId: ids.lotA, kg: 70, salesOrderLineId: ids.kgOrderLine, unitId: ids.kgUnit, unitPrice: 50_000 }],
  });
  await waitFor(() => expect(state.push).toHaveBeenCalledWith("/operations/sales-invoice-list?code=HD000001"));
});

it("counts what other receipts of the customer paid on the invoice in Đã thanh toán", async () => {
  state.invoice.mockResolvedValue({ status: "success", data: { ...invoice, payments: [], allocatedPayments: [{ id: ids.line, code: "PT000010", kind: "Payment", method: "Cash", amount: 120_000, paymentDate: "2026-11-12", statusId: 3601, status: "Completed", collectedBy: null }] } });
  mount({ invoiceId: ids.invoice });
  await screen.findByText("Sửa hóa đơn HD000001");
  expect(screen.getByText("Đã thanh toán").parentElement?.textContent).toContain("120.000");
});

it("keeps the price cuts after a claim: Khách cần trả is the lines less the cuts and an untouched invoice shows no debt difference", async () => {
  state.invoice.mockResolvedValue({ status: "success", data: { ...invoice, priceCutTotal: 50_000, total: invoice.total - 50_000 } });
  mount({ invoiceId: ids.invoice });
  await screen.findByText("Sửa hóa đơn HD000001");
  expect(screen.getByText("Giảm giá sau khiếu nại").parentElement?.textContent).toContain("50.000");
  expect(screen.getByText("Khách cần trả").parentElement?.textContent).toContain("2.909.459");
  expect(screen.queryByText("Chênh lệch công nợ")).toBeNull();
});

it("asks whether the cooperative may owe the customer when the change lowers the invoice below what was paid", async () => {
  const user = userEvent.setup();
  state.update.mockResolvedValueOnce({ status: "error", httpStatus: 409, uncertain: false, invoiceConfirmation: { field: "confirmOwedBack", owedBackAmount: 120_000 } });
  mount({ invoiceId: ids.invoice });
  await screen.findByText("Sửa hóa đơn HD000001");
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  const owed = await screen.findByText("Hợp tác xã sẽ nợ lại khách");
  expect(owed).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Vẫn lưu hóa đơn" }));
  await waitFor(() => expect(state.update).toHaveBeenCalledTimes(2));
  expect(state.update.mock.calls[0][1]).not.toHaveProperty("confirmOwedBack");
  expect(state.update.mock.calls[1][1]).toMatchObject({ confirmOwedBack: true, rowVersion: "AAAA" });
});

it("refuses an invoice that was cancelled and a caller without the right to change invoices", async () => {
  state.invoice.mockResolvedValue({ status: "success", data: { ...invoice, statusId: 3502 } });
  mount({ invoiceId: ids.invoice });
  expect(await screen.findByText("Hóa đơn HD000001 đã hủy nên không sửa được.")).toBeTruthy();
  cleanup();
  state.context.identity.subjectType = "Staff";
  state.context.permissions.functionPermissions = [{ functionCode: "SALES_INVOICES", action: "Create", scope: { kind: "all-zones" }, dataScope: "AssignedZone" }];
  mount({ invoiceId: ids.invoice });
  expect(await screen.findByText("Bạn không có quyền sửa hóa đơn bán.")).toBeTruthy();
});

it("opened from a lot that weighed more than the order asks, offers all of it once: Có takes the whole lot", async () => {
  const user = userEvent.setup();
  mount({ orderId: ids.order, lotId: ids.lotA });
  expect(await screen.findByText("Lô cân được 100 kg, nhiều hơn đơn 60 kg. Bán hết 100 kg?")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).value).toBe("100"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps the figure of the order when the offer to sell the whole lot is declined", async () => {
  const user = userEvent.setup();
  mount({ orderId: ids.order, lotId: ids.lotA });
  await screen.findByText("Lô cân được 100 kg, nhiều hơn đơn 60 kg. Bán hết 100 kg?");
  await user.click(screen.getByRole("button", { name: "Quay lại" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).value).toBe("60");
});

const sheetOf = (n: number, lotId: string, lotCode: string, kg: number, over: object = {}) => ({
  sheetId: `0f1c0a8e-3d3a-4f6b-9e57-2a3c7f1d0b4${n}`, sheetCode: `${lotCode}-P${n}`, lotId, lotCode, zoneId: ids.zone, zoneCode: "VP01", harvestedAt: "2026-11-01T06:00:00+07:00", weighedAt: "2026-11-01T09:30:00+07:00",
  cageCount: 3, weighedKg: kg, products: [{ productId: ids.kgProduct, productCode: "SP000001", productName: "Hàu sữa", kg }], stage: "Agreed", invoiceCode: null, canInvoice: true, ...over,
});
const ready = sheetOf(1, ids.lotA, "B01-1", 55), waiting = sheetOf(2, ids.lotB, "B02-1", 30, { stage: "AwaitingTrader", canInvoice: false });

it("takes the ready sheet of the order as a locked line, shows the waiting one that cannot be ticked, and sends the sheet", async () => {
  const user = userEvent.setup();
  state.lots.mockResolvedValue({ status: "success", data: { lots: [lot(ids.lotB, "B02-1"), lot(ids.lotA, "B01-1", "KHT000001")], message: null, messageCode: null, orderSheets: [ready, waiting] } });
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  const chip = screen.getByRole("button", { name: "Phiếu cân B01-1-P1: sửa lô của Hàu sữa" });
  expect(chip.textContent).toBe("B01-1 · 01/11 · P1 · 55 kg");
  const quantity = screen.getByLabelText("số lượng dòng 1") as HTMLInputElement;
  expect(quantity.value).toBe("55"); expect(quantity.readOnly).toBe(true);
  await user.click(screen.getByRole("button", { name: "Chọn lô cho Hàu sữa" }));
  const popover = within(screen.getByRole("dialog", { name: "Chọn lô cho Hàu sữa" }));
  const sheets = within(popover.getByRole("region", { name: "Phiếu cân của đơn DH000001" }));
  expect((sheets.getByRole("checkbox", { name: "Chọn phiếu cân B01-1-P1" }) as HTMLInputElement).checked).toBe(true);
  const waitingBox = sheets.getByRole("checkbox", { name: "Chọn phiếu cân B02-1-P2" }) as HTMLInputElement;
  expect(waitingBox.disabled).toBe(true); expect(waitingBox.classList.contains("omts-check")).toBe(true);
  expect(sheets.getByText("Chờ thương lái đồng ý")).toBeTruthy();
  expect(sheets.getAllByText("01/11/2026 09:30")).toHaveLength(2);
  expect(popover.getByRole("region", { name: "Hàng tồn chưa gắn đơn" })).toBeTruthy();
  // The sheet leaves the invoice when unticked and comes back when ticked.
  await user.click(sheets.getByRole("checkbox", { name: "Chọn phiếu cân B01-1-P1" }));
  expect(screen.getByText("Chưa chọn lô")).toBeTruthy();
  await user.click(sheets.getByRole("checkbox", { name: "Chọn phiếu cân B01-1-P1" }));
  expect(screen.getByRole("button", { name: "Phiếu cân B01-1-P1: sửa lô của Hàu sữa" })).toBeTruthy();
  await user.click(popover.getByRole("button", { name: "Xong" }));
  await user.click(screen.getByRole("button", { name: "Thanh toán" }));
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(1));
  expect(state.create.mock.calls[0][0].lines[0]).toMatchObject({ productId: ids.kgProduct, harvestLotId: ids.lotA, kg: 55, weighingSheetId: ready.sheetId });
});

it("shows no sheet section when the order has no sheet", async () => {
  const user = userEvent.setup();
  mount({ orderId: ids.order });
  await screen.findByText("Hóa đơn bán · đơn DH000001");
  await user.click(screen.getByRole("button", { name: "Chọn lô cho Hàu sữa" }));
  expect(screen.queryByRole("region", { name: /Phiếu cân của đơn/ })).toBeNull();
});

it("changing an invoice keeps its own sheet line selected and available to it", async () => {
  const user = userEvent.setup();
  state.invoice.mockResolvedValue({ status: "success", data: { ...invoice, lines: [{ ...invoice.lines[0], kg: 55, quantity: 55, weighingSheetId: ready.sheetId, weighingSheetCode: "B01-1-P1" }] } });
  state.lots.mockResolvedValue({ status: "success", data: { lots: [lot(ids.lotB, "B02-1")], message: null, messageCode: null, orderSheets: [{ ...ready, invoiceCode: "HD000001", canInvoice: false }] } });
  mount({ invoiceId: ids.invoice });
  expect(await screen.findByText("Sửa hóa đơn HD000001")).toBeTruthy();
  expect((screen.getByLabelText("số lượng dòng 1") as HTMLInputElement).readOnly).toBe(true);
  await user.click(screen.getByRole("button", { name: "Chọn lô cho Hàu sữa" }));
  const box = within(screen.getByRole("dialog", { name: "Chọn lô cho Hàu sữa" })).getByRole("checkbox", { name: "Chọn phiếu cân B01-1-P1" }) as HTMLInputElement;
  expect(box.checked).toBe(true); expect(box.disabled).toBe(false);
  await user.click(box); await user.click(box);
  expect(box.checked).toBe(true);
  await user.click(within(screen.getByRole("dialog", { name: "Chọn lô cho Hàu sữa" })).getByRole("button", { name: "Xong" }));
  await user.click(screen.getByRole("button", { name: "Lưu" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Đồng ý" }));
  await waitFor(() => expect(state.update).toHaveBeenCalledTimes(1));
  expect(state.update.mock.calls[0][1].lines).toEqual([expect.objectContaining({ harvestLotId: ids.lotA, kg: 55, weighingSheetId: ready.sheetId })]);
});
