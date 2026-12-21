"use client";
import { SalesVatRow } from "@/features/sales-pos/line-vat-field";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useToast } from "@/components/ui/toast-provider";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { CustomerSearch, type PickedCustomer } from "@/features/customer-lookup/customer-search";
import { customerHref, invoiceHref } from "@/features/customers/customer-links";
import { ErrorNotice, Note, Skeleton, operationError, useRemote } from "@/features/operations/ui";
import { operationAllowed } from "@/features/operations/permissions";
import { claimsHref, invoiceReturnsHref } from "@/features/quality-claims/claim-links";
import { EditorFrame, SideRow, fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import styles from "@/features/purchase-documents/purchases.module.css";
import { invoiceDetail, searchResult, type InvoiceDetail } from "@/features/sales-invoice-list/invoice-list-contracts";
import { invoiceRepository } from "@/features/sales-invoice-list/use-invoice-list";
import { orderHref } from "@/features/sales-orders/order-labels";
import pos from "@/features/sales-pos/pos.module.css";
import { MAX_REASON, type CreateReturnBody, type Outcome, type ReturnPreview, type ThrownAwayAnswer } from "./return-contracts";
import { RefundFields, emptyRefund, refundOf, type RefundForm } from "./refund-fields";
import { claimToCarryOut, firstUndecided, groupReturnLines } from "./return-logic";
import { ReturnLines } from "./return-lines";
import { useLotQuestion } from "./return-lot-question";
import { returnRepository } from "./repository";
import s from "./return-lines.module.css";

type Start = { invoiceId: string; preview: ReturnPreview; invoice: InvoiceDetail | null };
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The invoice the address names: by its code (`/sales/invoices/HD000123/return`), or by id. A code that matches no invoice is an error, not an empty editor. */
async function resolveInvoiceId(reference: string, signal: AbortSignal): Promise<WorkspaceResult<string>> {
  if (guid.test(reference)) return { status: "success", data: reference };
  const found = await invoiceRepository.read("list", { code: reference, page: "1", pageSize: "20" }, searchResult, signal);
  if (found.status !== "success") return found;
  const match = found.data.page.items.find((row) => row.code.toLowerCase() === reference.toLowerCase());
  return match ? { status: "success", data: match.id } : { status: "error", httpStatus: 404, uncertain: false };
}

/**
 * The page of a new sales return, laid out like the invoice editor: the goods of the invoice as cards on the left (quantity locked, the whole invoice comes back; each lot of a card put back for sale
 * or thrown away), the invoice, its money split and the refund on the right. `claim` (a claim code from the address) is the claim this return carries out. The save asks what the API asks (MSG-CLAIM-04, MSG-HARVEST-02).
 */
export function ReturnEditorPage({ invoice, claim }: { invoice: string; claim?: string }) {
  const { identity, permissions } = useApiWorkspace();
  if (!operationAllowed("sales-returns", identity, permissions.functionPermissions, "Create")) return <p role="alert" className="rounded-card border border-border bg-surface p-6">Bạn không có quyền tạo phiếu trả hàng bán.</p>;
  return <Loader invoice={invoice} claim={claim} />;
}

function Loader({ invoice, claim }: { invoice: string; claim?: string }) {
  const remote = useRemote(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<Start>> => {
    const resolved = await resolveInvoiceId(invoice, signal);
    if (resolved.status !== "success") return resolved;
    const [preview, detail] = await Promise.all([returnRepository.preview(resolved.data, undefined, signal), invoiceRepository.read("detail", { id: resolved.data }, invoiceDetail, signal)]);
    if (preview.status !== "success") return preview;
    return { status: "success", data: { invoiceId: resolved.data, preview: preview.data, invoice: detail.status === "success" ? detail.data : null } };
  }, [invoice]));
  if (remote.loading) return <Skeleton />;
  if (remote.error || !remote.data) return <ListStateMessage error={remote.error ?? "Không tải được hóa đơn để trả hàng."} onRetry={remote.reload} retryLabel="Tải lại" />;
  return <Editor key={remote.data.invoiceId} start={remote.data} claimCode={claim} />;
}

function Editor({ start, claimCode }: { start: Start; claimCode?: string }) {
  const { preview, invoice, invoiceId } = start, router = useRouter(), { notify } = useToast(), confirmation = useActionDialog(), lotQuestion = useLotQuestion();
  const [choices, setChoices] = useState<Record<string, Outcome>>({}), [reason, setReason] = useState(""), [term, setTerm] = useState(""), [refund, setRefund] = useState<RefundForm>(emptyRefund);
  const [buyer, setBuyer] = useState<PickedCustomer | null>(null), [error, setError] = useState<string>(), [pending, setPending] = useState(false), [openedAt] = useState(() => new Date().toISOString());
  // A walk-in invoice shows the debt and the split only once a customer profile is chosen: the API reads them for that profile.
  const walkIn = preview.requiresCustomer;
  const chosen = useRemote(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<ReturnPreview | null>> => {
    if (!walkIn || !buyer) return { status: "success", data: null };
    return returnRepository.preview(invoiceId, buyer.id, signal);
  }, [walkIn, buyer, invoiceId]));
  const money = chosen.data ?? preview, customer = preview.customer, claim = claimToCarryOut(preview, claimCode);
  const groups = useMemo(() => groupReturnLines(preview.lines, invoice), [preview.lines, invoice]);
  const shown = useMemo(() => { const text = term.trim().toLowerCase(); return groups.filter((group) => !text || group.productName.toLowerCase().includes(text) || group.lines.some((line) => line.lotCode.toLowerCase().includes(text))); }, [groups, term]);
  const debtNow = money.customerDebt ?? null, debtAfter = money.debtAfter ?? null, debtPart = money.debtPart ?? null, refundPart = money.refundPart ?? null, owedBack = money.owedBackAfter;
  const splitLoading = chosen.loading && walkIn && !!buyer;

  const reasonBox = useRef<HTMLDivElement>(null);
  /** The reason sits in the side panel, which scrolls: when it is missing the panel scrolls to it and puts the cursor in it. */
  const showReason = () => { const box = reasonBox.current?.querySelector("textarea"); box?.scrollIntoView({ block: "center" }); box?.focus(); };
  const setAll = (outcome: Outcome) => setChoices(Object.fromEntries(preview.lines.map((line) => [line.invoiceLineId, outcome])));
  const choose = (lineId: string, outcome: Outcome) => { setChoices((current) => ({ ...current, [lineId]: outcome })); setError(undefined); };

  /** Sends the return, answering the questions the API asks one by one and sending the same return again with the answers so far. */
  async function send(body: Omit<CreateReturnBody, "thrownAwayLots" | "ownerAgreed">, ownerAgreed: boolean) {
    const answers: ThrownAwayAnswer[] = [];
    for (let round = 0; round < 60; round += 1) {
      const result = await returnRepository.create(invoiceId, { ...body, ...(ownerAgreed ? { ownerAgreed: true } : {}), ...(answers.length ? { thrownAwayLots: answers } : {}) });
      if (result.status === "success") {
        const saved = result.data, code = saved.return.code, paidBack = saved.return.refundPart ?? 0;
        notify({ tone: "success", title: `Đã tạo phiếu trả hàng ${code}.`, ...(paidBack > 0 ? { description: `Đã chi trả lại khách ${fmt(paidBack)} đ${saved.return.voucherCode ? ` (phiếu chi ${saved.return.voucherCode})` : ""}.` } : saved.owedBack > 0 ? { description: `Hợp tác xã nợ lại khách ${fmt(saved.owedBack)} đ.` } : {}) });
        router.push(invoiceReturnsHref(preview.invoiceCode));
        return;
      }
      const question = result.httpStatus === 409 ? result.invoiceConfirmation : undefined;
      if (question?.field === "ownerAgreed") {
        // The answer was already sent: asking again would loop, so the save stops with a message.
        if (ownerAgreed) { setError("Chủ hợp tác xã chưa được xác nhận đồng ý. Hãy nhờ Chủ hợp tác xã tạo phiếu này."); return; }
        if (!(await confirmation.confirm(`Chủ hợp tác xã đã đồng ý nhận lại toàn bộ hàng của hóa đơn ${preview.invoiceCode} (${fmt(question.returnValue ?? preview.value)} đ) và quyết định lô nào bán lại chưa?`))) return;
        ownerAgreed = true;
      } else if (question?.field === "thrownAwayLots" && question.harvestLotId && question.lotCode) {
        const answer = await lotQuestion.ask({ harvestLotId: question.harvestLotId, lotCode: question.lotCode, discardedKg: question.discardedKg ?? 0, remainingKg: question.remainingKg ?? 0 });
        if (!answer) return;
        answers.push(answer);
      } else { setError(operationError(result)); return; }
    }
    setError("Phiếu có quá nhiều câu hỏi chưa trả lời. Hãy tải lại trang và thử lại.");
  }

  async function complete() {
    const undecided = firstUndecided(groups, choices);
    if (undecided) { setError(`Lô ${undecided.lotCode} chưa chọn cách xử lý hàng trả: bấm Nhập lại để bán hoặc Hủy bỏ.`); document.getElementsByName(`outcome-${undecided.id}`)[0]?.scrollIntoView({ block: "center" }); return; }
    const text = reason.trim();
    if (!text) { setError("Nhập lý do trả hàng."); showReason(); return; }
    if (text.length > MAX_REASON) { setError(`Lý do tối đa ${MAX_REASON} ký tự.`); showReason(); return; }
    if (walkIn && !buyer) { setError("Hóa đơn bán cho khách lẻ: hãy chọn hồ sơ khách hàng nhận lại tiền."); return; }
    if (splitLoading) { setError("Đang tính phần trừ công nợ và phần trả lại khách, hãy thử lại sau giây lát."); return; }
    const paid = refundOf(refund, refundPart);
    if (typeof paid === "string") { setError(paid); return; }
    const owe = owedBack > 0 ? ` Hợp tác xã sẽ nợ lại khách ${fmt(owedBack)} đ.` : "", back = refundPart && refundPart > 0 ? ` Chi trả lại khách ${fmt(refundPart)} đ bằng phiếu chi.` : "";
    const question = preview.ownerMustAgree
      ? `Chủ hợp tác xã đã đồng ý nhận lại toàn bộ hàng của hóa đơn ${preview.invoiceCode} (${fmt(preview.value)} đ) và quyết định lô nào bán lại chưa? Khi chủ hợp tác xã chưa đồng ý, phiếu không được lưu.${back}${owe}`
      : `Hoàn thành phiếu trả hàng ${fmt(preview.value)} đ của hóa đơn ${preview.invoiceCode}? Toàn bộ hàng được trả lại; phiếu không sửa được, chỉ Chủ hợp tác xã được hủy.${back}${owe}`;
    if (!(await confirmation.confirm(question))) return;
    setPending(true); setError(undefined);
    try {
      await send({ reason: text, rowVersion: preview.rowVersion, lines: preview.lines.map((line) => ({ invoiceLineId: line.invoiceLineId, outcome: choices[line.invoiceLineId] as Outcome })),
        ...(walkIn && buyer ? { customerId: buyer.id } : {}), ...(claim ? { qualityClaimId: claim.id } : {}), ...(paid ? { refund: paid } : {}) }, preview.ownerMustAgree);
    } finally { setPending(false); }
  }

  const thrown = preview.lines.filter((line) => choices[line.invoiceLineId] === "ThrownAway").length, back = preview.lines.filter((line) => choices[line.invoiceLineId] === "BackForSale").length;
  return <EditorFrame title="Tạo phiếu trả hàng" backHref={invoiceHref(preview.invoiceCode)} source={`Trả toàn bộ hàng của hóa đơn ${preview.invoiceCode}; không trả một phần.`}
    tools={<div className={styles.finder}><InterfaceIcon name="search" /><input type="search" aria-label="Tìm dòng hàng" placeholder="Tìm theo tên hàng hoặc mã lô" maxLength={100} value={term} onChange={(event) => setTerm(event.target.value)} /></div>}>
    {confirmation.dialog}{lotQuestion.dialog}
    <div className={styles.editorBody}>
      <div className={pos.panel}>
        <div className={s.toolbar}><span>Chọn cách xử lý từng lô sau khi kiểm tra hàu trả lại.</span>
          <span><button type="button" className={styles.link} onClick={() => setAll("BackForSale")}>Tất cả nhập lại để bán</button> · <button type="button" className={styles.link} onClick={() => setAll("ThrownAway")}>Tất cả hủy bỏ</button></span></div>
        <div className={pos.list}>
          <ReturnLines groups={shown} zoneCode={invoice?.zone.code} choices={choices} disabled={pending} onChoose={choose} />
          {!shown.length && <div className={styles.emptyLines}><InterfaceIcon name="product" /><strong>Không có dòng hàng phù hợp</strong></div>}
          <p className={styles.hint}>Nhập lại để bán: hàng trở về kho của lô (lô đã đóng được mở lại). Hủy bỏ: hàng bị mất, không trở về kho.</p>
        </div>
      </div>
      <aside className={styles.side} aria-label="Thông tin phiếu trả hàng">
        <div className={styles.sideScroll}>
          <div className={styles.supplierChosen}><InterfaceIcon name="user" /><span><strong>{customer?.name ?? "Khách lẻ"}</strong>
            {customer && (customer.code || customer.phoneNumber) && <small>{customer.code && <Link className={styles.link} href={customerHref(customer.code)}>{customer.code}</Link>}{customer.code && customer.phoneNumber && " · "}{customer.phoneNumber}</small>}</span></div>
          {walkIn && <div><p className={styles.hint}>Hóa đơn bán cho khách lẻ: chọn hồ sơ khách hàng để ghi nhận công nợ và tiền trả lại.</p><CustomerSearch value={buyer} onSelect={setBuyer} /></div>}
          <SideRow label="Nợ hiện tại">{splitLoading ? "…" : debtNow === null ? "—" : fmt(debtNow)}</SideRow>
          <div className={styles.divider} />
          <SideRow label="Hóa đơn gốc"><Link className={styles.link} href={invoiceHref(preview.invoiceCode)}>{preview.invoiceCode}</Link></SideRow>
          {invoice?.salesOrder && <SideRow label="Đơn đặt hàng"><Link className={styles.link} href={orderHref(invoice.salesOrder.code)}>{invoice.salesOrder.code}</Link></SideRow>}
          <SideRow label="Khiếu nại">{claim ? <Link className={styles.link} href={claimsHref(claim.code)}>{claim.code}</Link> : "—"}</SideRow>
          {claimCode && !claim && <p className={styles.warning} role="status">Khiếu nại {claimCode} không còn chờ trả hàng, phiếu này không gắn với khiếu nại nào.</p>}
          <SideRow label="Mã phiếu trả"><span className="text-text-muted">Tự động</span></SideRow>
          <SideRow label="Thời gian">{viDateTime(openedAt)}</SideRow>
          <div ref={reasonBox}><Note label="Lý do trả *" required aria-required="true" maxLength={MAX_REASON} value={reason} onChange={(event) => { setReason(event.target.value); setError(undefined); }} /></div>
          <div className={styles.divider} />
          {invoice ? <SalesVatRow layout="side" label="Thuế GTGT hoàn lại" vatTotal={invoice.vatTotal} lines={invoice.lines} /> : <SideRow label="Thuế GTGT">Hoàn cùng hóa đơn</SideRow>}
          <SideRow label={`Tổng tiền hàng trả (${groups.length} mặt hàng)`} strong>{fmt(preview.value)}</SideRow>
          <SideRow label="Trừ vào công nợ">{splitLoading ? "…" : debtPart === null ? "—" : fmt(debtPart)}</SideRow>
          <SideRow label="Cần trả lại khách" strong>{splitLoading ? "…" : refundPart === null ? "—" : fmt(refundPart)}</SideRow>
          {refundPart !== null && refundPart > 0 && <RefundFields name="return-refund" refundPart={refundPart} value={refund} disabled={pending} onChange={(next) => { setRefund(next); setError(undefined); }} />}
          {debtAfter !== null && <SideRow label="Nợ sau phiếu trả">{fmt(debtAfter)}</SideRow>}
          {owedBack > 0 && <p className={styles.sub}>Hợp tác xã đang nợ lại khách {fmt(owedBack)} đ từ trước phiếu này (công nợ âm); kế toán trả lại hoặc trừ vào hóa đơn sau.</p>}
          {chosen.error && <ErrorNotice error={chosen.error} />}
          <p className={styles.sub}>{back} lô nhập lại để bán · {thrown} lô hủy bỏ · {preview.lines.length - back - thrown} lô chưa chọn.</p>
          <ErrorNotice error={error} />
        </div>
        <div className={styles.sideActions} style={{ gridTemplateColumns: "1fr" }}><Button disabled={pending} isPending={pending} onClick={() => void complete()}>Hoàn thành</Button></div>
      </aside>
    </div>
  </EditorFrame>;
}
