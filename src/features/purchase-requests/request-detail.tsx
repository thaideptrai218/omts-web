"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { WarningMark } from "@/features/harvest-plans/warning-mark";
import { newPlanHref, planHref } from "@/features/harvest-plans/plan-labels";
import type { PurchaseRequest } from "@/features/operations/new-module-contracts";
import { ReviewDetailFrame } from "@/components/ui/review-dialog-layout";
import { money } from "@/features/operations/ui";
import { viDate, viDateTime } from "@/features/purchase-documents/document-parts";
import { orderHref } from "@/features/sales-orders/order-labels";
import { REQUEST_STATUS_IDS as S } from "@/features/trader-purchases/contracts";
import { formatDate } from "@/features/trader-purchases/presentation";
import { acceptGate, agreementHistory, blockedReason, declineGate, flowSteps, peopleText, planGate, proposeGate, statusLabel, termsOf, type PlanInfo, type PlanState, type StepState } from "./request-flow";
import s from "./purchase-requests.module.css";

export type RequestAction = "accept" | "propose" | "decline" | "cancel";
const stepClass: Record<StepState, string> = { done: s.stepDone, current: s.stepCurrent, blocked: s.stepBlocked, todo: "", closed: s.stepClosed };
const dash = "—";
const kgText = (kg: number) => `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(kg)} kg`;
/** A work day plan made in the mobile app opens in the work schedule by its code. */
export const workDayPlanHref = (code: string) => `/work/schedule?code=${encodeURIComponent(code)}`;
const planLink = (plan: PlanInfo) => plan.source === "harvest-plan" ? planHref(plan.code) : workDayPlanHref(plan.code);

/** A button the status does not allow now stays in place, disabled, and says why in its tooltip (a disabled button shows none by itself, so the reason sits on its wrapper). */
export function Gated({ reason, children }: { reason?: string; children: ReactNode }) {
  return <span title={reason} className="inline-flex">{children}</span>;
}

function Steps({ request, plan }: { request: PurchaseRequest; plan: PlanState }) {
  const steps = flowSteps(request, plan), reason = blockedReason(request, plan);
  return <ol className={s.strip} aria-label="Các bước của yêu cầu mua">{steps.map((step, index) =>
    <li key={step.key} className={`${s.step} ${stepClass[step.state]}`.trim()} aria-current={step.state === "current" || step.state === "blocked" ? "step" : undefined} title={step.state === "blocked" ? reason : undefined}>
      <span className={s.stepLabel}>{`${"①②③④⑤"[index]} ${step.label}`}{step.state === "blocked" && <> <span aria-hidden="true">⚠</span><span className="sr-only"> Bị chặn: {reason}</span></>}</span>
      {step.note && <span className={s.stepNote}>{step.note}</span>}
    </li>)}</ol>;
}

function TermsCard({ request, kgPerCage }: { request: PurchaseRequest; kgPerCage?: number }) {
  const terms = termsOf(request, kgPerCage), proposal = request.statusId === S.awaitingTrader ? request.proposal : undefined;
  return <section className={s.card} aria-label="Điều kiện đang áp dụng"><h4>Điều kiện đang áp dụng</h4>
    <dl className={s.facts}>
      <div><dt>Sản phẩm</dt><dd>{request.productName}</dd></div>
      <div><dt>Số lồng</dt><dd>{terms.cages} lồng{terms.kg !== null ? ` (~${kgText(terms.kg)})` : ""}</dd></div>
      <div><dt>Giá mỗi kg</dt><dd>{terms.pricePerKg ? `${money(terms.pricePerKg)}/kg` : dash}</dd></div>
      <div><dt>~Thành tiền</dt><dd>{terms.amount !== null ? money(terms.amount) : dash}</dd></div>
      <div><dt>Ngày nhận</dt><dd>{formatDate(terms.pickupDate)}</dd></div>
      {request.response && request.response.acceptedCages !== null && <div><dt>Trả sau</dt><dd>{request.response.payLaterAgreed ? "Cho trả sau" : "Không cho trả sau"}</dd></div>}
    </dl>
    {proposal && <p className={s.note}>Đề xuất đang chờ thương lái: {proposal.cages} lồng · {money(proposal.pricePerKg)}/kg · nhận {formatDate(proposal.pickupDate)}.</p>}
  </section>;
}

function PlanCard({ request, plan, canPlan, planAccess }: { request: PurchaseRequest; plan: PlanState; canPlan: boolean; planAccess: boolean }) {
  const router = useRouter(), create = planGate(request, plan);
  const info = typeof plan === "object" ? plan : undefined;
  return <section className={s.card} aria-label="Kế hoạch thu hoạch"><h4>Kế hoạch thu hoạch</h4>
    {plan === "loading" && <p className={s.note} role="status">Đang đọc kế hoạch…</p>}
    {plan === "unknown" && <p className={s.note}>{planAccess ? "Chưa đọc được kế hoạch thu hoạch của đơn." : "Bạn không có quyền xem kế hoạch thu hoạch."}</p>}
    {plan === "none" && <>
      <p className={s.note}>{request.salesOrderId ? "Chưa có kế hoạch thu hoạch (KHT) cho đơn của yêu cầu này." : "Yêu cầu chưa có đơn hàng nên chưa lập được kế hoạch."}</p>
      {canPlan && create.allowed && request.salesOrderId && <div><Button className="w-auto" onClick={() => router.push(newPlanHref([request.salesOrderId as string]))}><InterfaceIcon name="calendar" className="size-4" />Lập kế hoạch thu hoạch</Button></div>}
    </>}
    {info && <>
      <dl className={s.facts}>
        <div><dt>{info.source === "harvest-plan" ? "Kế hoạch (KHT)" : "Kế hoạch ngày làm"}</dt><dd>{info.code}</dd></div>
        {info.rafts.length > 0 && <div><dt>Bè</dt><dd>{info.rafts.join(", ")}</dd></div>}
        <div><dt>Ngày</dt><dd>{viDate(info.date)}</dd></div>
        {info.source === "harvest-plan" && <div><dt>Người phụ trách</dt><dd>{info.responsible.length ? info.responsible.join(", ") : dash}</dd></div>}
        <div><dt>Người</dt><dd>{info.staffed ? <span className={s.ok}>Đủ người {peopleText(info)}</span> : <span className={s.warn}><WarningMark warnings={[`Chưa đủ người${info.required === null ? "" : `: ${peopleText(info)}`}.`]} />Chưa đủ người {peopleText(info)}</span>}</dd></div>
      </dl>
      {info.source === "harvest-plan" ? planAccess && <Link className="text-sm font-medium text-primary underline" href={planLink(info)}>Mở KHT</Link>
        : <><Link className="text-sm font-medium text-primary underline" href={planLink(info)}>Mở kế hoạch ngày làm {info.code}</Link><p className={s.note}>Kế hoạch này được lập từ ứng dụng di động.</p></>}
    </>}
  </section>;
}

function History({ request }: { request: PurchaseRequest }) {
  const events = agreementHistory(request, money, formatDate);
  return <section aria-label="Lịch sử thoả thuận"><h4 className={s.sectionTitle}>Lịch sử thoả thuận</h4>
    <ol className={s.history}>{events.map((event) => <li key={event.key} className={event.tone ? s[event.tone] : undefined}>
      <strong>{event.title}</strong>{event.detail && <span>: {event.detail}</span>}<time dateTime={event.at}>{viDateTime(event.at)}</time></li>)}</ol>
  </section>;
}

/** The right pane for the selected request: the code and status on top, the five steps, who asked, the terms in force, the harvest plan, the history of the agreement, and a footer with the buttons its status allows. */
export function RequestDetail({ request, plan, owner, planAccess, kgPerCage, onAction }: { request: PurchaseRequest; plan: PlanState; owner: boolean; planAccess: boolean; kgPerCage?: number; onAction(action: RequestAction): void }) {
  const accept = acceptGate(request, plan), propose = proposeGate(request), decline = declineGate(request);
  const open = request.statusId === S.awaiting || request.statusId === S.awaitingStaff || request.statusId === S.awaitingTrader;
  const orderCode = request.salesOrderCode;
  const closedNote = request.statusId === S.declined ? `HTX đã từ chối${request.response?.note ? `: ${request.response.note}` : "."}` : request.statusId === S.cancelled ? `Yêu cầu đã hủy${request.cancelReason ? `: ${request.cancelReason}` : "."}` : undefined;
  const who = [request.customer.code, request.customer.phoneNumber].filter(Boolean).join(" · ");
  const footerStart = <>
    {owner && open && request.canCancel && <Button className="w-auto" variant="ghost" onClick={() => onAction("cancel")}><InterfaceIcon name="trash" className="size-4" />Hủy yêu cầu</Button>}
    {owner && open && <Gated reason={decline.reason}><Button className="w-auto" variant="ghost" disabled={!decline.allowed} onClick={() => onAction("decline")}><span aria-hidden="true">⊘</span>Từ chối</Button></Gated>}
    {closedNote && <p className="text-sm text-text-muted">{closedNote}</p>}
  </>;
  const footerEnd = <>
    {request.statusId === S.awaitingTrader && <p className={s.waiting}>Đang chờ thương lái trả lời</p>}
    {owner && open && request.statusId !== S.awaitingTrader && <>
      <Gated reason={propose.reason}><Button className="w-auto" variant="secondary" disabled={!propose.allowed} onClick={() => onAction("propose")}><InterfaceIcon name="pencil" className="size-4" />Gửi điều chỉnh</Button></Gated>
      <Gated reason={accept.reason}><Button className="w-auto" disabled={!accept.allowed} onClick={() => onAction("accept")}><InterfaceIcon name="check" className="size-4" />Nhận đơn</Button></Gated></>}
    {(request.statusId === S.accepted || request.statusId === S.ordered) && orderCode && <Link href={orderHref(orderCode)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-primary bg-primary px-3 py-2 text-[13px] font-medium text-white hover:border-primary-hover hover:bg-primary-hover lg:min-h-0 lg:py-1">Mở đơn {orderCode}</Link>}
  </>;
  return <ReviewDetailFrame label={`Chi tiết yêu cầu ${request.code ?? ""}`.trim()} title={request.code ?? "Yêu cầu mua"} aside={<span className={s.statusChip}>{statusLabel(request)}</span>} footerStart={footerStart} footerEnd={footerEnd}>
    <Steps request={request} plan={plan} />
    <dl className={s.facts}>
      <div><dt>Khách hàng</dt><dd>{request.customer.name}{who ? ` · ${who}` : ""}</dd></div>
      <div><dt>Gửi lúc</dt><dd>{viDateTime(request.sentAt)}</dd></div>
      {request.note && <div><dt>Ghi chú</dt><dd>{request.note}</dd></div>}
    </dl>
    <div className={s.cards}><TermsCard request={request} kgPerCage={kgPerCage} /><PlanCard request={request} plan={plan} canPlan={owner} planAccess={planAccess} /></div>
    <History request={request} />
  </ReviewDetailFrame>;
}
