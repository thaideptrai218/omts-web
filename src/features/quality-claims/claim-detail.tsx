"use client";
import Link from "next/link";
import { useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { ReviewDetailFrame } from "@/components/ui/review-dialog-layout";
import { invoiceHref } from "@/features/customers/customer-links";
import { lotsHref } from "@/features/harvest-lots/lot-labels";
import { ErrorNotice, Skeleton, money, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import s from "@/features/purchase-requests/purchase-requests.module.css";
import { invoiceDetail } from "@/features/sales-invoice-list/invoice-list-contracts";
import { invoiceRepository } from "@/features/sales-invoice-list/use-invoice-list";
import { orderHref } from "@/features/sales-orders/order-labels";
import { returnHref } from "@/features/sales-returns/return-labels";
import { CLAIM_STATUS, type ClaimRow, type StaffClaim } from "./claim-contracts";
import { claimSteps, lineKey, offerText, shortLot, type StepState } from "./claim-flow";
import { claimStatus, claimTone, num } from "./claim-labels";
import { invoiceReturnsHref, voucherHref } from "./claim-links";
import { claimApi } from "./claim-repositories";
import { ClaimPhotos } from "./claim-photos";
import { outcomeNoun, useOutcomeCancel } from "./use-outcome-cancel";
import x from "./claims-dialog.module.css";

type Props = { claim: ClaimRow; owner: boolean; mayReturn: boolean; onChanged(): void; onAction(kind: "reject" | "offer-return" | "offer-cut" | "adjust"): void };
const stepClass: Record<StepState, string> = { done: s.stepDone, current: s.stepCurrent, closed: s.stepClosed, todo: "" };
const dash = "—";

function Steps({ claim }: { claim: StaffClaim }) {
  return <ol className={s.strip} aria-label="Các bước của khiếu nại">{claimSteps(claim).map((step, index) =>
    <li key={step.key} className={`${s.step} ${stepClass[step.state]}`.trim()} aria-current={step.state === "current" ? "step" : undefined}>
      <span className={s.stepLabel}>{`${"①②③④⑤"[index]} ${step.label}`}</span>{step.note && <span className={s.stepNote}>{step.note}</span>}
    </li>)}</ol>;
}

/**
 * The right pane for the selected claim: the code and status on top, the five steps, who and which invoice, the claim with its photos, the goods delivered (one block per line with the lot and the raft), the result when
 * resolved, and a footer with the buttons the status allows. The header comes from the row of the list, so the pane has its title while the claim is read.
 */
export function ClaimDetail({ claim: row, owner, mayReturn, onChanged, onAction }: Props) {
  const remote = useRemote(useCallback((signal: AbortSignal) => claimApi.detail(row.id, signal), [row.id]));
  // The quantity in the unit of the invoice ("44 lồng") is read from the invoice when the account may see it; the claim itself only has the kg.
  const invoice = useRemote(useCallback((signal: AbortSignal) => invoiceRepository.read("detail", { id: row.invoice.id }, invoiceDetail, signal), [row.invoice.id]));
  const quantities = useMemo(() => new Map((invoice.data?.lines ?? []).map((line) => [lineKey(line.productName, line.lotCode), line.unit && line.unit.factor !== 1 && line.quantity != null ? `${num(line.quantity)} ${line.unit.name}` : ""])), [invoice.data]);
  const cancel = useOutcomeCancel();
  const claim = remote.data;
  const label = `Chi tiết khiếu nại ${row.code}`, chip = <span className={x.badgeChip} data-tone={claimTone((claim ?? row).statusId)}>{claimStatus((claim ?? row).statusId)}</span>;
  if (remote.loading && !claim) return <ReviewDetailFrame label={label} title={row.code} aside={chip}><Skeleton /></ReviewDetailFrame>;
  if (remote.error || !claim) return <ReviewDetailFrame label={label} title={row.code} aside={chip}><div role="alert"><ErrorNotice error={remote.error ?? "Chưa tải được chi tiết khiếu nại."} /><Button className="w-auto" variant="secondary" onClick={remote.reload}>Tải lại chi tiết</Button></div></ReviewDetailFrame>;
  const resolution = claim.resolution, offer = offerText(claim), accepted = claim.statusId === CLAIM_STATUS.accepted;
  const order = claim.invoice.salesOrderCode;
  async function undo() {
    if (!resolution || !(await cancel.cancel(resolution.kind, resolution.id, resolution.code))) return;
    remote.refresh(); onChanged();
  }
  const footerStart = <>
    {owner && claim.statusId === CLAIM_STATUS.awaiting && <Button className="w-auto" variant="ghost" onClick={() => onAction("reject")}><span aria-hidden="true">⊘</span>Từ chối</Button>}
    {owner && resolution && <Button className="w-auto" variant="ghost" isPending={cancel.pending} onClick={() => void undo()}><InterfaceIcon name="trash" className="size-4" />Hủy {outcomeNoun[resolution.kind]}</Button>}
    {claim.statusId === CLAIM_STATUS.offerMade && <p className={s.waiting}>Đang chờ khách trả lời đề nghị</p>}
    {accepted && !owner && <p className={s.waiting}>Chờ Chủ hợp tác xã thực hiện đề nghị</p>}
  </>;
  const footerEnd = <>
    {owner && claim.statusId === CLAIM_STATUS.awaiting && <>
      <Button className="w-auto" variant="secondary" onClick={() => onAction("offer-return")}><span aria-hidden="true">↩</span>Đề nghị trả hàng</Button>
      <Button className="w-auto" variant="secondary" onClick={() => onAction("offer-cut")}><span aria-hidden="true">%</span>Đề nghị giảm giá</Button></>}
    {accepted && claim.offer === "ReturnAllGoods" && mayReturn && <Link className={purchaseStyles.primaryLink} href={returnHref(claim.invoice.code, claim.code)}><InterfaceIcon name="upload" />Tạo phiếu trả hàng</Link>}
    {accepted && claim.offer === "PriceCutWholeInvoice" && owner && <Button className="w-auto" onClick={() => onAction("adjust")}><InterfaceIcon name="payment" className="size-4" />Ghi nhận giảm giá</Button>}
  </>;
  return <ReviewDetailFrame label={label} title={claim.code} aside={chip} footerStart={footerStart} footerEnd={footerEnd}>
    <Steps claim={claim} />
    <dl className={s.facts}>
      <div><dt>Gửi lúc</dt><dd>{viDateTime(claim.sentAt)}</dd></div>
      <div><dt>Khách hàng</dt><dd>{claim.customer.name}{claim.customer.phoneNumber ? ` · ${claim.customer.phoneNumber}` : ""}</dd></div>
      <div><dt>Hóa đơn</dt><dd><Link className={purchaseStyles.link} href={invoiceHref(claim.invoice.code)}>{claim.invoice.code}</Link></dd></div>
      <div><dt>Đơn hàng</dt><dd>{order ? <Link className={purchaseStyles.link} href={orderHref(order)}>{order}</Link> : "Không có đơn"}</dd></div>
      {offer && <div><dt>Đề nghị</dt><dd>{offer}</dd></div>}
    </dl>
    <section className={x.section} aria-label="Nội dung khiếu nại"><h4>Nội dung khiếu nại</h4>
      <p className={x.text}>{claim.description}</p>
      <div className={x.detailPhotos}><ClaimPhotos claimId={claim.id} claimCode={claim.code} count={claim.photos.length} /></div>
      {claim.response?.note && <p className={s.note}>HTX phản hồi: {claim.response.note}</p>}
      {claim.answer?.note && <p className={s.note}>Khách trả lời: {claim.answer.note}</p>}
    </section>
    <section className={x.section} aria-label="Hàng đã giao"><h4>Hàng đã giao</h4>
      <ul className={x.goods}>{claim.invoice.lines.map((line, index) => <li key={`${line.lotCode}-${index}`}>
        <span className={x.goodsMain}><strong>{line.productName}</strong><span className={x.goodsQty}>{quantities.get(lineKey(line.productName, line.lotCode)) || dash} · {num(line.kg)} kg</span></span>
        <span className={x.goodsMeta}><span>Lô <Link className={`${purchaseStyles.link} ${x.lotLink}`} href={lotsHref(line.lotCode)} title={line.lotCode} aria-label={line.lotCode}>{shortLot(line.lotCode)}</Link></span><span>Bè {line.raftCode ?? dash}</span></span>
      </li>)}</ul>
      <p className={x.total}>Tổng hóa đơn <strong>{money(claim.invoice.total)}</strong></p>
    </section>
    {resolution && <section className={x.result} aria-label="Kết quả xử lý"><h4>Kết quả xử lý · {resolution.kind === "Return" ? "Trả hàng" : "Giảm giá"}</h4>
      <span>{resolution.kind === "Return" ? "Phiếu trả hàng" : "Phiếu giảm giá"} <Link className={purchaseStyles.link} href={invoiceReturnsHref(claim.invoice.code)}>{resolution.code}</Link> · {viDateTime(resolution.recordedAt)} · {money(resolution.amount)}</span>
      <span>Trừ vào công nợ: <strong>{money(resolution.debtPart)}</strong> · Chi trả lại khách: <strong>{money(resolution.refundPart)}</strong>{resolution.voucherCode && <> · phiếu chi <Link className={purchaseStyles.link} href={voucherHref(resolution.voucherCode)}>{resolution.voucherCode}</Link></>}</span>
    </section>}
    <ErrorNotice error={cancel.error} />{cancel.dialog}
  </ReviewDetailFrame>;
}
