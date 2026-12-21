"use client";
import { CustomerDebt } from "@/features/sales-orders/order-customer-picker";
import { OrderNote } from "@/features/sales-pos/pos-parts";
import { SalesVatRow } from "@/features/sales-pos/line-vat-field";
import { productLineRate } from "@/features/sales-pos/sales-vat";
import { useVatCatalogue } from "@/features/vat-rates/use-vat-catalogue";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { DiscountInput } from "@/components/ui/management-screen/discount-input";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { customerDebtHref, customerHref, invoiceHref } from "@/features/customers/customer-links";
import { useKgPerCage } from "@/features/harvest-settings-lookup/use-kg-per-cage";
import { operationAllowed } from "@/features/operations/permissions";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { IN_USE, type ProductRow } from "@/features/products/contracts";
import { productRepository } from "@/features/products/repository";
import { EditorFrame, ItemFinder, MoneyInput, SideRow, fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { CashChips, PayMethods } from "@/features/sales-pos/pos-parts";
import posStyles from "@/features/sales-pos/pos.module.css";
import type { ItemOption } from "@/features/purchase-documents/types";
import { ORDER, type OrderView } from "@/features/sales-orders/contracts";
import { ORDERS_PATH, orderHref } from "@/features/sales-orders/order-labels";
import { defaultPrice } from "@/features/sales-orders/order-logic";
import { orderRepository } from "@/features/sales-orders/repository";
import type { LotForSale, SalesInvoice, salesInvoiceSaved } from "@/features/sales-invoices/contracts";
import { InvoiceFinishPanel, invoiceOwed } from "@/features/sales-invoices/invoice-finish-panel";
import { InvoiceQuestionDialog } from "@/features/sales-invoices/invoice-question-dialog";
import { VietQrDialog } from "@/features/sales-invoices/vietqr-dialog";
import { VietQrResumeNotice } from "@/features/sales-invoices/vietqr-resume-notice";
import { isPendingSale, type PendingSale } from "@/features/sales-invoices/vietqr-contracts";
import type { z } from "zod";
import type { OrderSheet } from "@/features/harvest-lots/order-sheet-contracts";
import type { InvoiceDraft } from "./contracts";
import { InvoiceEditorLines } from "./invoice-editor-lines";
import { InvoiceTransferPanel } from "./invoice-transfer-panel";
import { lotSurplus, sellWholeLot, withEstimatedKg, withSheetUnit, buildCreateBody, buildUpdateBody, capToLots, discountShare, firstProblem, groupLines, invoiceTotals, lineFromDraft, dropLot, lotKgLeft, prefillFromSheets, savedTakes, takeLot, takeSheet, type EditorLine, type EditorUnit, type Form, type PaymentMode } from "./invoice-editor-logic";
import { invoiceEditorRepository as repository } from "./repository";
import { useInvoiceSubmit } from "./use-invoice-submit";

type Start = { kind: "new"; draft: InvoiceDraft; lots: LotForSale[]; sheets: OrderSheet[]; pickedLotId?: string } | { kind: "edit"; invoice: SalesInvoice; order: OrderView | null; lots: LotForSale[]; sheets: OrderSheet[] };
type Saved = z.infer<typeof salesInvoiceSaved>;
const CANCELLED = 3502, PAYMENT_CANCELLED = 3603;

const unitsOf = (product: ProductRow | undefined): EditorUnit[] => (product?.units ?? []).map((unit) => ({ id: unit.unitId, name: unit.name, factor: unit.factor, salePrice: defaultPrice(unit, product?.unitPrice) }));
const optionOf = (product: ProductRow): ItemOption => ({ id: product.id, code: product.code, name: product.name, unit: "kg", group: "Other", units: [] });

/**
 * The invoice editor: a new invoice made from an order (`orderId`, from "Xử lý đặt hàng") or an existing invoice changed the way a receipt is (`invoiceId`).
 * One page; the source decides the starting values.
 */
/** `lotId`: the lot the invoice was opened from (Lô thu hoạch "Lập hóa đơn"); lines whose product the lot holds start on it. */
export function InvoiceEditorPage({ orderId, invoiceId, lotId }: { orderId?: string; invoiceId?: string; lotId?: string }) {
  const { identity, permissions } = useApiWorkspace();
  const remote = useRemote<Start>(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<Start>> => {
    if (invoiceId) {
      const result = await repository.invoice(invoiceId, signal);
      if (result.status !== "success") return result;
      // The order gives what was ordered and delivered per line; an old invoice has none, and an order that cannot be read only hides those columns.
      const orderRef = result.data.salesOrder?.id;
      const [order, lots] = await Promise.all([orderRef ? orderRepository.detail(orderRef, signal) : undefined, repository.lots(orderRef, signal)]);
      if (lots.status !== "success") return lots;
      return { status: "success", data: { kind: "edit", invoice: result.data, order: order?.status === "success" ? order.data : null, lots: lots.data.lots, sheets: lots.data.orderSheets } };
    }
    if (!orderId) return { status: "error", httpStatus: 400, uncertain: false };
    const [draft, lots] = await Promise.all([repository.draft(orderId, signal), repository.lots(orderId, signal)]);
    if (draft.status !== "success") return draft;
    return lots.status === "success" ? { status: "success", data: { kind: "new", draft: draft.data, lots: lots.data.lots, sheets: lots.data.orderSheets, pickedLotId: lotId } } : lots;
  }, [invoiceId, orderId, lotId]));
  const products = useRemote<ProductRow[]>(useCallback((signal: AbortSignal) => productRepository.all({}, signal), []));
  if (!operationAllowed("sales-invoices", identity, permissions.functionPermissions, invoiceId ? "Edit" : "Create")) return <ListStateMessage>Bạn không có quyền {invoiceId ? "sửa hóa đơn bán" : "lập hóa đơn bán"}.</ListStateMessage>;
  if (remote.loading || products.loading) return <Skeleton />;
  const failure = remote.error ?? products.error;
  if (failure || !remote.data || !products.data) return <ListStateMessage error={failure ?? "Chưa tải được hóa đơn, lô hàng hoặc danh mục sản phẩm. Kiểm tra kết nối rồi bấm Tải lại."} onRetry={() => { remote.reload(); products.reload(); }} retryLabel="Tải lại" />;
  const start = remote.data;
  if (start.kind === "edit" && start.invoice.statusId === CANCELLED) return <ListStateMessage>Hóa đơn {start.invoice.code} đã hủy nên không sửa được.</ListStateMessage>;
  if (start.kind === "new" && start.draft.order.statusId !== ORDER.draft && start.draft.order.statusId !== ORDER.delivering) return <ListStateMessage>Đơn đặt hàng {start.draft.order.code} không còn ở trạng thái xử lý được.</ListStateMessage>;
  return <Editor start={start} products={products.data} />;
}

function initialLines(start: Start, products: readonly ProductRow[]): EditorLine[] {
  const productOf = (id: string) => products.find((row) => row.id === id);
  if (start.kind === "new") {
    const picked = start.lots.find((lot) => lot.id === start.pickedLotId);
    // The sheets of the order that can be invoiced are taken as lines first (their kg are fixed); the weighed kg are the truth for the rest: what the order still asks for is lowered to what each lot holds, so nothing starts above the lot.
    const proposed = start.draft.lines.map((line) => {
      const row = lineFromDraft(line, crypto.randomUUID(), unitsOf(productOf(line.productId)));
      // A lot split per product sells only its products; an old lot without product lines sells any.
      const holds = picked && (!picked.products?.length || picked.products.some((product) => product.productId === line.productId));
      const chosen = holds ? { ...row, lotId: picked.id, lotCode: picked.lotCode } : row;
      // Only a weighed lot with kg of the product left is offered: a suggested lot that has none is not kept.
      return chosen.lotId && !((lotKgLeft(start.lots.find((lot) => lot.id === chosen.lotId), chosen.productId) ?? 0) > 0) ? { ...chosen, lotId: "", lotCode: "" } : chosen;
    });
    return capToLots(prefillFromSheets(proposed, start.sheets, () => crypto.randomUUID()), start.lots).map(withEstimatedKg);
  }
  const orderLines = new Map((start.order?.lines ?? []).map((line) => [line.id, line]));
  // The order counts what this invoice delivered too: what the other invoices delivered is what the "Giao" column adds this invoice's lines to.
  const ownQuantity = (orderLineId: string) => start.invoice.lines.filter((line) => line.salesOrderLineId === orderLineId).reduce((sum, line) => sum + (line.quantity ?? line.kg), 0);
  return start.invoice.lines.map((line) => {
    const product = productOf(line.productId), unit = line.unit, orderLine = line.salesOrderLineId ? orderLines.get(line.salesOrderLineId) : undefined;
    const known = unitsOf(product);
    return {
      key: line.id, lineId: line.id, orderLineId: line.salesOrderLineId ?? null, productId: line.productId, productCode: product?.code ?? "", productName: line.productName,
      units: unit && !known.some((row) => row.id === unit.id) ? [{ id: unit.id, name: unit.name, factor: unit.factor, salePrice: null }, ...known] : known,
      unitId: unit?.id ?? null, unitName: unit?.name ?? "kg", factor: unit?.factor ?? 1, quantity: String(line.quantity ?? line.kg), kg: String(line.kg), lotId: line.harvestLotId, lotCode: line.lotCode,
      // A price already on the invoice is not asked about again; only a price typed now is compared with it.
      unitPrice: line.unitPrice, referencePrice: line.unitPrice, ordered: orderLine?.quantity ?? null, delivered: orderLine ? Math.max(0, orderLine.deliveredQuantity - ownQuantity(orderLine.id)) : null,
      // The line keeps the rate it took when it was made, and the sheet it takes its kg from.
      vatRateId: line.vatRateId ?? null, vatName: line.vatRateName ?? null, vatPercent: line.vatPercent, sheetId: line.weighingSheetId ?? null, sheetCode: line.weighingSheetCode ?? null,
    };
  });
}

function Editor({ start, products }: { start: Start; products: ProductRow[] }) {
  const router = useRouter(), { notify } = useToast(), confirmation = useActionDialog(), { identity, permissions } = useApiWorkspace(), { catalogue } = useVatCatalogue();
  const { kgPerCage } = useKgPerCage(identity.subjectType === "CooperativeOwner" ? identity.accountId : undefined); // Owner-only read: undefined for others, so kg is shown alone.
  const submitter = useInvoiceSubmit();
  const invoice = start.kind === "edit" ? start.invoice : undefined, draft = start.kind === "new" ? start.draft : undefined;
  const customer = draft ? draft.customer ?? null : invoice?.customer ?? null, walkIn = draft ? draft.walkInCustomer : invoice?.walkInCustomer ?? false;
  const zone = draft?.zone ?? invoice?.zone, order = draft?.order ?? (invoice?.salesOrder ?? undefined);
  const lockedCode = !!invoice?.payments.some((payment) => payment.method === "VietQrInvoice" && payment.statusId !== PAYMENT_CANCELLED);

  const [lines, setLines] = useState<EditorLine[]>(() => initialLines(start, products));
  // The answer to "Bán hết?" once it is given: undefined until then.
  const sellAll = useRef<boolean | undefined>(undefined);
  // What the saved invoice already takes from each lot: an edit may take it again.
  const [savedLotTakes] = useState(() => savedTakes(lines));
  // The sheets of the order; the ones the saved invoice stands on stay available to it while it is changed.
  const [ownSheets] = useState<ReadonlySet<string>>(() => new Set(lines.filter((line) => line.lineId !== null && line.sheetId).map((line) => line.sheetId!)));
  const orderSheets = order && start.sheets.length ? { orderCode: order.code, customerName: walkIn ? null : customer?.name, sheets: start.sheets, own: ownSheets } : undefined;
  const [code, setCode] = useState(invoice?.code ?? ""), [note, setNote] = useState(invoice?.note ?? ""), [otherCharges, setOtherCharges] = useState(invoice?.otherCharges ?? 0);
  const [discountValue, setDiscountValue] = useState(invoice?.discount ?? 0), [discountTouched, setDiscountTouched] = useState(!!invoice);
  // How the rest after the cash is paid, as the payment radios of the KiotViet sale screen: all in cash, by VietQR transfer, or later (debt).
  const [cashTyped, setCashTyped] = useState<number | null>(null), [method, setMethod] = useState<"cash" | "transfer" | "later">("cash");
  const payLater = method === "later";
  const [error, setError] = useState<string>(), [pending, setPending] = useState<PendingSale>(), [saved, setSaved] = useState<Saved>();
  const [openedAt] = useState(() => new Date().toISOString());
  const pendingList = useRemote(useCallback((signal: AbortSignal) => draft ? repository.pending(signal) : Promise.resolve<WorkspaceResult<PendingSale[]>>({ status: "success", data: [] }), [draft]));

  const subtotal = invoiceTotals({ lines, discount: 0, otherCharges: 0, advanceLeft: 0, cash: 0 }).subtotal;
  // The share of the order discount follows the goods of this invoice until the seller types another amount.
  const discount = draft && !discountTouched ? discountShare(draft, subtotal) : discountValue;
  // "Khách thanh toán" starts as the balance (the total less what the customer already paid on the order) and stays what the seller typed once changed.
  const balance = invoiceTotals({ lines, discount, otherCharges, advanceLeft: draft?.advanceLeft ?? 0, cash: 0 }).due;
  const cash = cashTyped ?? (method === "cash" ? balance : 0);
  const setCash = (value: number) => setCashTyped(value);
  const totals = invoiceTotals({ lines, discount, otherCharges, advanceLeft: draft?.advanceLeft ?? 0, cash });
  // Price cuts after a claim stay on the invoice when its lines are edited: what the customer owes is the lines total less those cuts, as the saved total is.
  const cutTotal = invoice?.priceCutTotal ?? 0, dueTotal = totals.total - cutTotal;
  const form: Form = { lines, code, note, discount, otherCharges, cash, payLater, walkIn };
  const paid = [...(invoice?.payments ?? []), ...(invoice?.allocatedPayments ?? [])].reduce((sum, payment) => payment.statusId === PAYMENT_CANCELLED ? sum : sum + (payment.kind === "PaidBack" ? -payment.amount : payment.amount), 0);
  const locked = submitter.saving || !!pending;

  // Leaving the page half-way would lose what was typed.
  useEffect(() => {
    if (saved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);

  const change = (key: string, next: (line: EditorLine) => EditorLine) => { setLines((current) => current.map((line) => line.key === key ? next(line) : line)); setError(undefined); };
  function pickUnit(key: string, unitId: string) {
    change(key, (line) => {
      const unit = line.units.find((row) => row.id === unitId);
      return unit ? withSheetUnit({ ...line, unitId: unit.id, unitName: unit.name, factor: unit.factor, unitPrice: unit.salePrice, referencePrice: unit.salePrice, kg: unit.factor === 1 && !line.sheetId ? line.quantity : line.kg }) : line;
    });
  }
  /** Ticks a lot for the goods of a product: its first line without a lot takes it, else another line of the same goods does. */
  function takeLotOf(groupKey: string, lotId: string) {
    const next = takeLot(lines, groupKey, start.lots.find((lot) => lot.id === lotId), crypto.randomUUID());
    setLines(next);
    setError(undefined);
    const taken = groupLines(next).find((group) => group.key === groupKey)?.lines.find((line) => line.lotId === lotId);
    if (taken) void offerWholeLot(next, taken.key);
  }
  /** Ticks a weighing sheet of the order for the goods of a product: the sheet's kg are taken as they are. */
  function takeSheetOf(groupKey: string, sheetId: string) {
    const sheet = start.sheets.find((row) => row.sheetId === sheetId);
    if (!sheet) return;
    setLines((current) => takeSheet(current, groupKey, sheet, crypto.randomUUID()));
    setError(undefined);
  }
  /**
   * A lot that weighed more than the order asks: the line is offered all of it. The question is asked once; the answer then holds for the lots chosen after it (Có: every such line takes the whole lot,
   * Không: the line keeps what the order asks).
   */
  async function offerWholeLot(current: readonly EditorLine[], key: string) {
    const line = current.find((row) => row.key === key), surplus = line && lotSurplus(line, current, start.lots, savedLotTakes);
    if (!line || !surplus) return;
    if (sellAll.current === undefined) sellAll.current = await confirmation.confirm(`Lô cân được ${fmt(surplus.lotKg)} kg, nhiều hơn đơn ${fmt(surplus.orderKg)} kg. Bán hết ${fmt(surplus.lotKg)} kg?`);
    if (sellAll.current) setLines((rows) => rows.map((row) => row.key === key ? sellWholeLot(row, rows, start.lots, savedLotTakes) : row));
  }
  // Opened from a lot (Lô thu hoạch, "Lập hóa đơn"): the lines it holds start on it, and it may hold more than the order asks.
  useEffect(() => {
    const pickedLotId = start.kind === "new" ? start.pickedLotId : undefined;
    if (!pickedLotId) return;
    void (async () => { for (const line of lines.filter((row) => row.lotId === pickedLotId)) await offerWholeLot(lines, line.key); })();
    // Only once, when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function dropLotOf(key: string) { setLines((current) => dropLot(current, key)); setError(undefined); }
  function add(option: ItemOption) {
    const product = products.find((row) => row.id === option.id), unit = product && (product.units.find((row) => row.isBase) ?? product.units[0]);
    if (!product || !unit) return;
    const price = defaultPrice(unit, product.unitPrice);
    setLines((current) => [...current, { key: crypto.randomUUID(), lineId: null, orderLineId: null, productId: product.id, productCode: product.code, productName: product.name, units: unitsOf(product), unitId: unit.unitId, unitName: unit.name, factor: unit.factor,
      quantity: "", kg: "", lotId: "", lotCode: "", unitPrice: price, referencePrice: price, ordered: null, delivered: null, ...productLineRate(product, catalogue) }]);
    setError(undefined);
  }

  function afterSaved(result: Saved) {
    notify({ tone: "success", title: `Đã lập hóa đơn ${result.invoice.code}.` });
    setSaved(result);
  }
  async function submit(mode: PaymentMode) {
    const problem = firstProblem(form, totals, { payment: !invoice, mode: invoice ? undefined : mode, stock: { lots: start.lots, saved: savedLotTakes } });
    if (problem) { setError(problem); return; }
    setError(undefined);
    const signature = JSON.stringify([lines, code, note, discount, otherCharges, cash, payLater, mode]);
    if (invoice) {
      const difference = totals.total - invoice.total;
      const effect = difference > 0 ? `Khách nợ thêm ${fmt(difference)} đ.` : difference < 0 ? `Tổng hóa đơn giảm ${fmt(-difference)} đ: công nợ của khách giảm tương ứng.` : "Công nợ không đổi.";
      if (!(await confirmation.confirm(`Lưu thay đổi hóa đơn ${invoice.code}? ${effect}`))) return;
      const out = await submitter.run(signature, (answers) => repository.update(invoice.id, buildUpdateBody(invoice.rowVersion, form, answers, totals)), { verb: "lưu" });
      if (!out) return;
      if (out.status === "stopped") { setError(out.message); return; }
      const savedCode = out.data.invoice.code, owed = invoiceOwed(out.data.invoice), customerCode = out.data.invoice.customer?.code;
      // A change that leaves the customer owing offers the next step: taking the payment on the customer's "Nợ cần thu".
      const collect = owed > 0 && customerCode && operationAllowed("customer-payments", identity, permissions.functionPermissions, "Create") ? { description: `Khách còn nợ ${fmt(owed)} đ trên hóa đơn này.`, action: { label: "Thu tiền", href: customerDebtHref(customerCode) } } : {};
      notify({ tone: "success", title: `Đã lưu hóa đơn ${savedCode}.`, ...collect });
      router.push(invoiceHref(savedCode));
      return;
    }
    if (!draft) return;
    const out = await submitter.run(signature, (answers, key) => repository.create(buildCreateBody(draft.order.id, form, answers, totals, key, mode)), { vietQr: mode === "vietQr", verb: "lập" });
    if (!out) return;
    if (out.status === "stopped") { setError(out.message); pendingList.reload(); return; }
    if (isPendingSale(out.data)) setPending(out.data); else afterSaved(out.data);
  }
  const backHref = invoice ? invoiceHref(invoice.code) : draft ? orderHref(draft.order.code) : ORDERS_PATH;

  if (saved) return <div className="mx-auto mt-5 w-full max-w-[44rem]">
    <InvoiceFinishPanel invoice={saved.invoice} change={saved.change} subtracted={saved.subtractedFromDebt} onDone={() => router.push(backHref)} doneLabel="Về đơn đặt hàng" skipLabel="Để sau, về đơn đặt hàng" />
  </div>;

  const title = invoice ? `Sửa hóa đơn ${invoice.code}` : draft ? `Hóa đơn bán · đơn ${draft.order.code}` : "Hóa đơn bán";
  const sourceNote = invoice ? "Sửa số lượng, lô, giá hoặc giảm giá: công nợ của khách thay đổi đúng bằng phần chênh lệch; khách và vùng giữ nguyên."
    : draft ? `Lập từ đơn đặt hàng ${draft.order.code}: số lượng còn lại và giá lấy từ đơn; chọn lô, nhập số kg cân. Phiếu cân đã sẵn sàng của đơn được lấy sẵn với kg của phiếu; hàng chưa đủ có thể lấy thêm từ tồn tự do của lô khác. Dòng bỏ trống số lượng sẽ không vào hóa đơn.` : undefined;
  return <EditorFrame title={title} backHref={backHref} source={sourceNote} tools={<ItemFinder placeholder="Thêm hàng ngoài đơn: tìm theo mã hoặc tên" items={products.filter((product) => product.statusId === IN_USE).map(optionOf)} onPick={add} />}>
    {confirmation.dialog}
    {submitter.question && <InvoiceQuestionDialog question={submitter.question} />}
    {pending && <VietQrDialog key={pending.code} sale={pending} ask={submitter.ask} onInvoice={(result) => { setPending(undefined); submitter.renew(); pendingList.reload(); afterSaved(result); }} onLeave={() => { setPending(undefined); submitter.renew(); pendingList.reload(); }} />}
    <div className={purchaseStyles.editorBody}>
      <div className={posStyles.panel}><div className={posStyles.list}>
        {!invoice && !pending && <VietQrResumeNotice sales={pendingList.data ?? []} onResume={setPending} />}
        {lines.length > 0 && <InvoiceEditorLines lines={lines} catalogue={catalogue} lots={start.lots} saved={savedLotTakes} kgPerCage={kgPerCage} orderSheets={orderSheets} onChange={change} onPickUnit={pickUnit} onTakeLot={takeLotOf} onTakeSheet={takeSheetOf} onDropLot={dropLotOf}
          onRemove={(key) => setLines((current) => current.filter((line) => line.key !== key))} />}
        {!lines.length && <div className={purchaseStyles.emptyLines}><InterfaceIcon name="product" /><strong>Chưa có hàng trong hóa đơn</strong><span>Tìm hàng theo mã hoặc tên ở ô phía trên để thêm dòng.</span></div>}
      </div>
      <OrderNote value={note} onChange={setNote} placeholder="Ghi chú hóa đơn" /></div>
      <aside className={purchaseStyles.side} aria-label="Thông tin hóa đơn bán">
        <div className={purchaseStyles.sideScroll}>
          <div className={purchaseStyles.supplierChosen}><InterfaceIcon name="user" /><span><strong>{walkIn || !customer ? "Khách lẻ" : customer.name}</strong>
            {!walkIn && customer && (customer.code || customer.phoneNumber) && <small>{customer.code && <Link className={purchaseStyles.link} href={customerHref(customer.code)} target="_blank">{customer.code}</Link>}{customer.code && customer.phoneNumber && " · "}{customer.phoneNumber}</small>}{!walkIn && customer?.id && <CustomerDebt id={customer.id} />}</span></div>
          <SideRow label="Mã hóa đơn"><input aria-label="Mã hóa đơn" readOnly={lockedCode || method === "transfer"} maxLength={30} placeholder={draft?.nextCode ? `${draft.nextCode} (tự động)` : "Mã hóa đơn tự động"}
            title={lockedCode ? "Hóa đơn đã nhận chuyển khoản VietQR theo mã này nên giữ nguyên mã" : "Để trống để hệ thống tự cấp mã"} value={code} onChange={(event) => setCode(event.target.value.replace(/\s/g, ""))} /></SideRow>
          <SideRow label="Vùng">{zone?.code ?? "—"}</SideRow>
          {order && <SideRow label="Đơn đặt hàng"><Link className={purchaseStyles.code} href={orderHref(order.code)} target="_blank">{order.code}</Link></SideRow>}
          <SideRow label="Thời gian">{viDateTime(invoice?.invoicedAt ?? openedAt)}</SideRow>
          {invoice && <SideRow label="Trạng thái">Hoàn thành</SideRow>}
          <div className={purchaseStyles.divider} />
          <SideRow label={`Tổng tiền hàng (${groupLines(lines.filter((line) => line.quantity.trim() || line.kg.trim())).length})`}>{fmt(totals.subtotal)}</SideRow>
          <SalesVatRow layout="side" vatTotal={totals.vatTotal} lines={lines.filter((line) => line.quantity.trim() || line.kg.trim())} />
          <SideRow label="Giảm giá"><DiscountInput label="Giảm giá hóa đơn" base={totals.subtotal + totals.vatTotal} value={discount} invalid={discount > totals.subtotal + totals.vatTotal + otherCharges}
            onChange={(value) => { setDiscountValue(value); setDiscountTouched(true); setError(undefined); }} /></SideRow>
          <SideRow label="Chi phí khác"><MoneyInput label="Chi phí khác" value={otherCharges || null} onChange={(value) => { setOtherCharges(value); setError(undefined); }} /></SideRow>
          {cutTotal > 0 && <SideRow label="Giảm giá sau khiếu nại">{fmt(cutTotal)}</SideRow>}
          <SideRow label="Khách cần trả" strong>{fmt(dueTotal)}</SideRow>
          {invoice ? <>
            <SideRow label="Đã thanh toán">{fmt(paid)}</SideRow>
            {dueTotal !== invoice.total && <SideRow label="Chênh lệch công nợ">{dueTotal > invoice.total ? "+" : "−"}{fmt(Math.abs(dueTotal - invoice.total))}</SideRow>}
          </> : <>
            <SideRow label="Khách đã trả">{fmt(draft?.advanceLeft ?? 0)}</SideRow>
            <SideRow label="Khách thanh toán (tiền mặt)"><MoneyInput label="Khách thanh toán" value={cash || null} disabled={locked} onChange={(value) => { setCash(value); setError(undefined); }} /></SideRow>
            <PayMethods name="invoice-rest" label="Phần còn lại trả bằng" value={method} disabled={locked} onChange={(next) => { setMethod(next); setCashTyped(null); setError(undefined); }}
              options={walkIn ? [["cash", "Tiền mặt"], ["transfer", "Chuyển khoản"]] : [["cash", "Tiền mặt"], ["transfer", "Chuyển khoản"], ["later", "Trả sau"]]} />
            {method === "cash" && <CashChips due={totals.due} value={cash} disabled={locked} onPick={(amount) => { setCash(amount); setError(undefined); }} />}
            {method === "transfer" && totals.rest > 0 && <SideRow label="Chuyển khoản">{fmt(totals.rest)}</SideRow>}
            {method === "transfer" && totals.rest > 0 && <InvoiceTransferPanel amount={totals.rest} typedCode={code} disabled={locked} onCode={setCode} onEnough={() => void submit("transfer")} />}
            {method === "later" && totals.rest > 0 && <SideRow label="Ghi nợ (cần Chủ HTX đồng ý)">{fmt(totals.rest)}</SideRow>}
            {totals.extra > 0 && <SideRow label="Tiền thừa trả khách">{fmt(totals.extra)}</SideRow>}
            {totals.extra > 0 && !walkIn && <p className={purchaseStyles.sub}>Hệ thống sẽ hỏi trừ tiền thừa vào công nợ hay trả lại khách.</p>}
          </>}
          <ErrorNotice error={error} />
        </div>
        <div className={purchaseStyles.sideActions} style={{ gridTemplateColumns: "1fr" }}>
          <Button isPending={submitter.saving} disabled={locked} onClick={() => void submit(!invoice && method === "transfer" && totals.rest > 0 ? "transfer" : "standard")}>{invoice ? "Lưu" : "Thanh toán"}</Button>
        </div>
      </aside>
    </div>
  </EditorFrame>;
}
