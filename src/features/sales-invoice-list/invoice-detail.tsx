"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ListStateMessage, Subtabs } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { customerDebtHref } from "@/features/customers/customer-links";
import { operationAllowed } from "@/features/operations/permissions";
import { fmt } from "@/features/purchase-documents/document-parts";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { returnHref } from "@/features/sales-returns/return-labels";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { InvoiceCancelDialog } from "./invoice-cancel-dialog";
import { InvoiceCorrectionDialog } from "./invoice-correction-dialog";
import { InvoiceInfoTab, safeUrl } from "./invoice-info-tab";
import { InvoiceOriginQrDialog } from "./invoice-origin-qr-dialog";
import { InvoiceReturnsTab } from "./invoice-returns-tab";
import { InvoiceHistoryTab, InvoicePaymentsTab, InvoiceSendingTab } from "./invoice-payments-sending-tabs";
import { invoiceDetail, type InvoiceAction, type InvoiceDetail } from "./invoice-list-contracts";
import { allowedSet } from "./invoice-labels";
import { INVOICE } from "./invoice-status";
import { useInvoiceActions } from "./use-invoice-actions";
import { invoiceRepository } from "./use-invoice-list";

export type InvoiceTab = "info" | "payments" | "sending" | "history" | "returns";
type Tab = InvoiceTab;
type Props = { id: string; canExport: boolean; onChanged(): void; /** The tab to open on (a link to the returns of the invoice). */ initialTab?: InvoiceTab };
const tabs = [{ key: "info" as const, label: "Thông tin" }, { key: "payments" as const, label: "Lịch sử thanh toán" }, { key: "sending" as const, label: "Gửi hóa đơn" }, { key: "history" as const, label: "Lịch sử chỉnh sửa" }, { key: "returns" as const, label: "Trả hàng & khiếu nại" }];

/** The row opened under the list, laid out like the purchase receipt row: tabs, then the invoice with its lines and money, then the buttons the API allows on this invoice now. */
export function InvoiceDetailPanel({ id, canExport, onChanged, initialTab }: Props) {
  const remote = useRemote(useCallback((signal: AbortSignal) => invoiceRepository.read("detail", { id }, invoiceDetail, signal), [id]));
  const [tab, setTab] = useState<Tab>(initialTab ?? "info"), [fresh, setFresh] = useState<InvoiceDetail>(), [qrShown, setQrShown] = useState(false);
  const invoice = fresh ?? remote.data;
  // Hóa đơn mới đổi phiên bản làm khung nút dựng lại; showQr giữ ý "mở mã QR" qua lần dựng lại đó.
  const apply = useCallback((next: InvoiceDetail, showQr?: boolean) => { setFresh(next); setQrShown(showQr === true); onChanged(); }, [onChanged]);
  if (remote.loading && !invoice) return <div className={listStyles.detail}><Skeleton /></div>;
  if (remote.error || !invoice) return <ListStateMessage error={remote.error ?? "Chưa tải được chi tiết hóa đơn."} onRetry={remote.reload} retryLabel="Tải lại chi tiết" />;
  const reload = () => { setFresh(undefined); remote.reload(); onChanged(); };
  return <section className={listStyles.detail} aria-label={`Chi tiết ${invoice.code}`}>
    <Subtabs<Tab> label={`Hóa đơn ${invoice.code}`} tabs={tabs} value={tab} onChange={setTab} />
    <Body key={invoice.rowVersion} invoice={invoice} tab={tab} canExport={canExport} showQr={qrShown} onChanged={apply} onReload={reload} />
  </section>;
}

type Changed = (invoice: InvoiceDetail, showQr?: boolean) => void;

function Body({ invoice, tab, canExport, showQr, onChanged, onReload }: { invoice: InvoiceDetail; tab: Tab; canExport: boolean; showQr: boolean; onChanged: Changed; onReload(): void }) {
  return <div className={listStyles.tabBody}>
    {tab === "info" && <InvoiceInfoTab invoice={invoice} />}
    {tab === "payments" && <InvoicePaymentsTab invoice={invoice} />}
    {tab === "sending" && <InvoiceSendingTab invoice={invoice} />}
    {tab === "history" && <InvoiceHistoryTab invoice={invoice} />}
    {tab === "returns" && <InvoiceReturnsTab invoice={invoice} onChanged={onReload} />}
    <Actions invoice={invoice} tab={tab} canExport={canExport} showQr={showQr} onChanged={onChanged} onReload={onReload} />
  </div>;
}

function Actions({ invoice, tab, canExport, showQr, onChanged, onReload }: { invoice: InvoiceDetail; tab: Tab; canExport: boolean; showQr: boolean; onChanged: Changed; onReload(): void }) {
  const router = useRouter(), { notify } = useToast(), actions = useInvoiceActions(invoice.id, onChanged), { identity, permissions } = useApiWorkspace();
  const mayReturn = operationAllowed("sales-returns", identity, permissions.functionPermissions, "Create");
  // A completed invoice the customer still owes on leads to taking the payment, on the customer's "Nợ cần thu".
  const unpaid = invoice.debtEffect?.unpaid ?? 0, customerCode = invoice.customer?.code;
  const collectHref = invoice.statusId === INVOICE.completed && unpaid > 0 && customerCode && operationAllowed("customer-payments", identity, permissions.functionPermissions, "Create") ? customerDebtHref(customerCode) : undefined;
  const [cancelling, setCancelling] = useState(false), [cutting, setCutting] = useState(false), [showingQr, setShowingQr] = useState(showQr);
  const originUrl = safeUrl(invoice.qrUrl);
  const allowed = allowedSet(invoice.allowedActions), completed = invoice.statusId === INVOICE.completed;
  const can = (action: InvoiceAction) => allowed.has(action), mayChange = completed && (can("Edit") || can("Correct"));
  return <><ErrorNotice error={actions.error} /><footer className={listStyles.tabFooter}>
    <div>
      {completed && can("Cancel") && <Button className="w-auto" variant="ghost" onClick={() => setCancelling(true)}><InterfaceIcon name="trash" className="size-4" />Hủy hóa đơn</Button>}
      {can("Print") && canExport && <Button className="w-auto" variant="ghost" isPending={actions.printing} disabled={actions.printing} onClick={actions.print}><InterfaceIcon name="download" className="size-4" />In</Button>}
    </div>
    <div>
      {mayChange && <Button className="w-auto" onClick={() => router.push(`/sales/invoices/${invoice.id}/edit`)}><InterfaceIcon name="pencil" className="size-4" />Chỉnh sửa</Button>}
      {originUrl && <Button className="w-auto" variant="secondary" onClick={() => setShowingQr(true)}><InterfaceIcon name="grid" className="size-4" />Mã QR nguồn gốc</Button>}
      {!originUrl && completed && can("PublishOrigin") && <Button className="w-auto" variant="secondary" isPending={actions.publishing} disabled={actions.publishing} onClick={() => void actions.publishOrigin()}><InterfaceIcon name="grid" className="size-4" />Công khai nguồn gốc</Button>}
      {can("Resend") && <Button className="w-auto" variant="secondary" isPending={actions.resending} disabled={actions.blocked || actions.resending} onClick={() => void actions.resend()}><InterfaceIcon name="refresh" className="size-4" />Gửi lại</Button>}
      {mayChange && tab === "history" && <Button className="w-auto" variant="secondary" onClick={() => setCutting(true)}><InterfaceIcon name="payment" className="size-4" />Giảm giá sau khiếu nại</Button>}
      {collectHref && <Button className="w-auto" title={`Khách còn nợ ${fmt(unpaid)} đ trên hóa đơn này`} onClick={() => router.push(collectHref)}><InterfaceIcon name="payment" className="size-4" />Thu tiền</Button>}
      {can("CreateReturn") && completed && mayReturn && <Button className="w-auto" variant="secondary" onClick={() => router.push(returnHref(invoice.code))}><InterfaceIcon name="upload" className="size-4" />Trả hàng</Button>}
    </div>
    {showingQr && originUrl && <InvoiceOriginQrDialog code={invoice.code} url={originUrl} onClose={() => setShowingQr(false)} />}
    {cancelling && <InvoiceCancelDialog invoice={invoice} onClose={() => setCancelling(false)} onDone={(next) => { setCancelling(false); notify({ tone: "success", title: `Đã hủy hóa đơn ${next.code}.` }); onChanged(next); }} onReload={() => { setCancelling(false); onReload(); }} />}
    {cutting && <InvoiceCorrectionDialog invoice={invoice} onClose={() => setCutting(false)} onDone={(next) => { setCutting(false); notify({ tone: "success", title: `Đã ghi giảm giá sau khiếu nại cho hóa đơn ${next.code}.` }); onChanged(next); }} onReload={() => { setCutting(false); onReload(); }} />}
  </footer></>;
}
