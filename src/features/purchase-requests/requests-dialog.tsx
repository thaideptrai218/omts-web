"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { allTime, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { Button } from "@/components/ui/button";
import { ReviewDialogLayout, reviewStyles as card } from "@/components/ui/review-dialog-layout";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { useKgPerCage } from "@/features/harvest-settings-lookup/use-kg-per-cage";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import type { PurchaseRequest } from "@/features/operations/new-module-contracts";
import { ErrorNotice, Skeleton, money, useMutation, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import { formatDate } from "@/features/trader-purchases/presentation";
import { AcceptDialog, PlaceDialog, ProposeDialog } from "./request-action-dialogs";
import { RequestDetail, type RequestAction } from "./request-detail";
import { GROUP_STATUSES, groupLabel, groupOf, inTimeRange, matchesCustomer, peopleText, statusLabel, termsOf, type ChosenLots, type PlanState, type RequestGroup } from "./request-flow";
import { findRequest, loadRequests, requestRepository } from "./request-repository";
import { useRequestPlans } from "./use-request-plans";
import s from "./purchase-requests.module.css";

const groups = Object.keys(GROUP_STATUSES) as RequestGroup[];
const dayMonth = (iso: string) => formatDate(iso).slice(0, 5);
const kgText = (kg: number) => `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(kg)} kg`;
const stillOpen = (request: PurchaseRequest) => groupOf(request.statusId) !== "done";
/** The plans of this many cards of the list are read ahead; the one selected is always read. */
const PLAN_READ_AHEAD = 30;

/** Who harvests a request, in one line of its card: the plan and whether it has enough people. */
function PlanLine({ plan }: { plan: PlanState }) {
  if (plan === "loading") return <span className={card.cardMuted} aria-label="Đang đọc kế hoạch">…</span>;
  if (typeof plan !== "object") return null;
  return <span className={card.cardMuted}><strong>{plan.code}</strong> · {plan.staffed ? <span className={s.ok}>Đủ người {peopleText(plan)}</span> : <span className={s.warn}><span aria-hidden="true">⚠</span> Chưa đủ người {peopleText(plan)}</span>}</span>;
}

/** A request in the list: code and time, customer, what is asked, the plan and the status. */
function RequestCard({ request, plan, kgPerCage }: { request: PurchaseRequest; plan: PlanState; kgPerCage?: number }) {
  const terms = termsOf(request, kgPerCage);
  const extra = request.statusId === 3207 && request.proposal ? `Đã đề xuất ${request.proposal.cages} lồng · ${money(request.proposal.pricePerKg)}/kg · nhận ${dayMonth(request.proposal.pickupDate)}` : request.counter ? "Thương lái đã gửi lại điều kiện" : undefined;
  const note = [extra, request.note].filter(Boolean).join(" — ");
  return <>
    <span className={card.cardTop}><strong>{request.code ?? "Yêu cầu mua"}</strong><time dateTime={request.sentAt}>{viDateTime(request.sentAt)}</time></span>
    <span className={card.cardLine}>{request.customer.name}</span>
    <span className={card.cardMuted}>{[request.customer.code, request.customer.phoneNumber].filter(Boolean).join(" · ") || "Chưa có số điện thoại"}</span>
    <span className={card.cardDescription}><strong>{request.productName}</strong> · {terms.cages} lồng{terms.kg !== null ? ` (~${kgText(terms.kg)})` : ""}{terms.pricePerKg ? ` · ${money(terms.pricePerKg)}/kg` : ""} · nhận {dayMonth(terms.pickupDate)}</span>
    {note && <span className={card.cardMuted}>{note}</span>}
    <span className={card.cardBottom}><span className={s.statusChip}>{statusLabel(request)}</span><PlanLine plan={plan} /></span>
  </>;
}

/**
 * "Yêu cầu mua chờ duyệt": the requests of traders and of customers the Owner recorded, answered here, as a master-detail dialog with the same frame as the quality claims. The toolbar holds the status groups, the
 * customer search and the time filter; the requests are compact cards on the left and the selected one fills the right pane with its steps, terms, plan, history and the buttons its status allows. Every write
 * refreshes the list and calls `onChanged`, so the badge and the orders behind it stay in step. `reference` (a request code or id from a link) opens the dialog on that request.
 */
export function PurchaseRequestsDialog({ reference, onClose, onChanged }: { reference?: string; onClose(): void; onChanged(): void }) {
  const { identity } = useApiWorkspace(), planAccess = usePlanAccess(), { notify } = useToast();
  const owner = identity.subjectType === "CooperativeOwner";
  const { kgPerCage } = useKgPerCage(owner ? identity.accountId : undefined);
  const [group, setGroup] = useState<RequestGroup>("waiting"), [term, setTerm] = useState(""), [time, setTime] = useState<TimeRangeValue>(allTime);
  const [selected, setSelected] = useState<string>();
  const [action, setAction] = useState<{ kind: "accept" | "propose"; request: PurchaseRequest; lots?: ChosenLots }>(), [placing, setPlacing] = useState(false);
  const [linked, setLinked] = useState<PurchaseRequest>(), [linkError, setLinkError] = useState<string>();
  const confirmation = useActionDialog(), mutation = useMutation();

  const list = useRemote(useCallback((signal: AbortSignal) => loadRequests(group, signal), [group]));
  // A request named by a link opens on its own group and card (and is added to the cards when it is older than those read).
  useEffect(() => {
    if (!reference) return;
    const controller = new AbortController();
    void findRequest(reference, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status !== "success") { setLinkError("Chưa tải được yêu cầu mua trong liên kết."); return; }
      if (!result.data) { setLinkError(`Không tìm thấy yêu cầu mua ${reference}.`); return; }
      setLinked(result.data); setGroup(groupOf(result.data.statusId)); setSelected(result.data.id);
    });
    return () => controller.abort();
  }, [reference]);

  const rows = useMemo(() => {
    const read = list.data?.items ?? [];
    const truncated = !!list.data && list.data.total > list.data.items.length;
    const withLinked = truncated && linked && groupOf(linked.statusId) === group && !read.some((item) => item.id === linked.id) ? [linked, ...read] : read;
    return withLinked.filter((item) => matchesCustomer(item, term) && inTimeRange(item, time.from, time.to));
  }, [list.data, linked, group, term, time]);
  const byId = useMemo(() => new Map(rows.map((request) => [request.id, request])), [rows]);
  // The harvest plans are read for the first cards that are still open, and for the card selected (the first one while none is chosen).
  const shownId = selected && byId.has(selected) ? selected : rows[0]?.id;
  const wanted = useMemo(() => rows.filter((item, index) => item.id === shownId || index < PLAN_READ_AHEAD && stillOpen(item)), [rows, shownId]);
  const plans = useRequestPlans(wanted);
  const hasFilter = !!term.trim() || time.from !== "" || time.to !== "";

  const refresh = useCallback(() => { list.refresh(); plans.reload(); onChanged(); }, [list, plans, onChanged]);

  async function reasoned(kind: "decline" | "cancel", request: PurchaseRequest) {
    const name = request.code || "yêu cầu mua";
    const reason = await confirmation.prompt(kind === "decline" ? `Từ chối yêu cầu ${name}? Nhập lý do từ chối; thương lái sẽ nhận được lý do này.` : `Hủy yêu cầu ${name}? Khách đã báo không mua nữa. Nhập lý do hủy.`);
    if (!reason) return;
    const body = kind === "decline" ? { note: reason, rowVersion: request.rowVersion } : { reason, rowVersion: request.rowVersion };
    const saved = await mutation.run(() => kind === "decline" ? requestRepository.decline(request.id, body) : requestRepository.cancel(request.id, body));
    if (!saved) return;
    notify({ tone: "success", title: kind === "decline" ? `Đã từ chối yêu cầu mua ${name}.` : `Đã hủy yêu cầu mua ${name}.` });
    refresh();
  }
  const run = (kind: RequestAction, request: PurchaseRequest, lots?: ChosenLots) => { if (kind === "accept" || kind === "propose") setAction({ kind, request, lots }); else void reasoned(kind, request); };

  const listState = list.error ? <ListStateMessage error={list.error} onRetry={list.reload} retryLabel="Tải lại" />
    : list.loading && !list.data ? <Skeleton />
    : !rows.length ? <div className={card.empty}>{hasFilter ? "Không có yêu cầu mua phù hợp bộ lọc." : group === "waiting" ? "Không có yêu cầu nào đang chờ HTX phản hồi." : group === "trader" ? "Không có yêu cầu nào đang chờ thương lái." : "Chưa có yêu cầu mua nào đã xử lý."}</div> : undefined;

  return <ReviewDialogLayout title="Yêu cầu mua chờ duyệt" onClose={onClose}
    tabs={groups.map((key) => ({ key, label: groupLabel[key] }))} tab={group} onTab={(key) => { setGroup(key as RequestGroup); setSelected(undefined); }}
    search={{ label: "Tìm khách hàng", placeholder: "Tên, mã hoặc SĐT", value: term, onChange: (value) => { setTerm(value); setSelected(undefined); } }}
    time={time} onTime={(next) => { setTime(next); setSelected(undefined); }}
    listLabel="Danh sách yêu cầu mua" cards={rows.map((request) => ({ id: request.id, content: <RequestCard request={request} plan={plans.planOf(request)} kgPerCage={kgPerCage} /> }))} listState={listState}
    listNote={list.data && list.data.total > list.data.items.length ? `Đang hiện ${list.data.items.length} yêu cầu mới nhất trong ${list.data.total}. Dùng bộ lọc thời gian để thu hẹp.` : undefined}
    notice={<ErrorNotice error={linkError ?? mutation.error} />} selectedId={selected} onSelect={setSelected}
    renderDetail={(id) => { const request = byId.get(id); return request ? <RequestDetail key={request.id} request={request} plan={plans.planOf(request)} owner={owner} planAccess={planAccess.view} kgPerCage={kgPerCage} onAction={(kind, lots) => run(kind, request, lots)} /> : null; }}
    footerStart={owner ? <Button className="w-auto" variant="ghost" onClick={() => setPlacing(true)}><InterfaceIcon name="add" className="size-4" />Lập yêu cầu thay khách</Button> : undefined}>
    {confirmation.dialog}
    {action?.kind === "accept" && <AcceptDialog request={action.request} lots={action.lots} plan={plans.planOf(action.request)} planAccess={planAccess} onClose={() => setAction(undefined)} onChanged={refresh} />}
    {action?.kind === "propose" && <ProposeDialog request={action.request} kgPerCage={kgPerCage} onClose={() => setAction(undefined)} onChanged={refresh} />}
    {placing && <PlaceDialog onClose={() => setPlacing(false)} onPlaced={(request) => { setGroup("waiting"); setSelected(request.id); refresh(); }} />}
  </ReviewDialogLayout>;
}
