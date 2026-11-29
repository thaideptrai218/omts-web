"use client";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { DetailPaneTarget, DetailRow } from "@/components/ui/management-screen/detail-pane";
import { FilterGroup } from "@/components/ui/management-screen/management-layout";
import { ListStateMessage, ManagementPagination, managementStyles } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import { allTime, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { useKgPerCage } from "@/features/harvest-settings-lookup/use-kg-per-cage";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import { WarningMark } from "@/features/harvest-plans/warning-mark";
import type { PurchaseRequest } from "@/features/operations/new-module-contracts";
import { ErrorNotice, Skeleton, money, useMutation, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { formatDate } from "@/features/trader-purchases/presentation";
import { AcceptDialog, PlaceDialog, ProposeDialog } from "./request-action-dialogs";
import { RequestDetail, Gated, type RequestAction } from "./request-detail";
import { GROUP_STATUSES, acceptGate, declineGate, groupLabel, groupOf, inTimeRange, matchesCustomer, peopleText, proposeGate, statusLabel, termsOf, type PlanState, type RequestGroup } from "./request-flow";
import { findRequest, loadRequests, requestRepository } from "./request-repository";
import { useRequestPlans } from "./use-request-plans";
import s from "./purchase-requests.module.css";

const groups = Object.keys(GROUP_STATUSES) as RequestGroup[];
const dayMonth = (iso: string) => formatDate(iso).slice(0, 5);
const kgText = (kg: number) => `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(kg)} kg`;
const stillOpen = (request: PurchaseRequest) => groupOf(request.statusId) !== "done";

function PlanCell({ plan }: { plan: PlanState }) {
  if (plan === "loading") return <span className={s.note} aria-label="Đang đọc kế hoạch">…</span>;
  if (typeof plan !== "object") return <>—</>;
  return <div className={s.planCell}><strong>{plan.code}</strong>
    {plan.staffed ? <span className={s.ok}>Đủ người {peopleText(plan)}</span> : <span className={s.warn}><WarningMark warnings={[`Chưa đủ người${plan.required === null ? "" : `: ${peopleText(plan)}`}.`]} />Chưa đủ người {peopleText(plan)}</span>}</div>;
}

/**
 * "Yêu cầu mua chờ duyệt": the requests of traders and of customers the Owner recorded, answered here. A filter rail (status group, customer, time) beside a table; the detail of
 * a request opens under its row. Every write refreshes the list and calls `onChanged`, so the badge and the orders behind it stay in step.
 * `reference` (a request code or id from a link) opens the dialog on that request.
 */
export function PurchaseRequestsDialog({ reference, onClose, onChanged }: { reference?: string; onClose(): void; onChanged(): void }) {
  const { identity } = useApiWorkspace(), planAccess = usePlanAccess(), { notify } = useToast();
  const owner = identity.subjectType === "CooperativeOwner";
  const { kgPerCage } = useKgPerCage(owner ? identity.accountId : undefined);
  const [group, setGroup] = useState<RequestGroup>("waiting"), [term, setTerm] = useState(""), [time, setTime] = useState<TimeRangeValue>(allTime);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [expanded, setExpanded] = useState<string>();
  const [action, setAction] = useState<{ kind: "accept" | "propose"; request: PurchaseRequest }>(), [placing, setPlacing] = useState(false);
  const [linked, setLinked] = useState<PurchaseRequest>(), [linkError, setLinkError] = useState<string>();
  const confirmation = useActionDialog(), mutation = useMutation();

  const list = useRemote(useCallback((signal: AbortSignal) => loadRequests(group, signal), [group]));
  // A request named by a link opens on its own group and row (and is added to the rows when it is older than those read).
  useEffect(() => {
    if (!reference) return;
    const controller = new AbortController();
    void findRequest(reference, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status !== "success") { setLinkError("Chưa tải được yêu cầu mua trong liên kết."); return; }
      if (!result.data) { setLinkError(`Không tìm thấy yêu cầu mua ${reference}.`); return; }
      setLinked(result.data); setGroup(groupOf(result.data.statusId)); setExpanded(result.data.id);
    });
    return () => controller.abort();
  }, [reference]);

  const rows = useMemo(() => {
    const read = list.data?.items ?? [];
    const truncated = !!list.data && list.data.total > list.data.items.length;
    const withLinked = truncated && linked && groupOf(linked.statusId) === group && !read.some((item) => item.id === linked.id) ? [linked, ...read] : read;
    return withLinked.filter((item) => matchesCustomer(item, term) && inTimeRange(item, time.from, time.to));
  }, [list.data, linked, group, term, time]);
  const last = Math.max(1, Math.ceil(rows.length / pageSize)), current = Math.min(page, last);
  const visible = useMemo(() => rows.slice((current - 1) * pageSize, current * pageSize), [rows, current, pageSize]);
  // The harvest plans are read for the rows in view that are still open, and for the row opened.
  const wanted = useMemo(() => visible.filter((item) => stillOpen(item) || item.id === expanded), [visible, expanded]);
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
  const run = (kind: RequestAction, request: PurchaseRequest) => { if (kind === "accept" || kind === "propose") setAction({ kind, request }); else void reasoned(kind, request); };
  const toggle = (id: string) => setExpanded((value) => value === id ? undefined : id);
  const reset = () => { setTerm(""); setTime(allTime); setPage(1); setExpanded(undefined); };

  return <Dialog open size="xl" title="Yêu cầu mua chờ duyệt" onOpenChange={(next) => { if (!next) onClose(); }}>
    {/* The rows open inside this dialog, not in the detail pane of the screen behind it. */}
    <DetailPaneTarget.Provider value={null}>
      <div className={s.body}>
        <aside className={s.rail} aria-label="Bộ lọc yêu cầu mua">
          <div className="flex items-center justify-between"><strong className="text-sm">Bộ lọc</strong><button type="button" className={managementStyles.linkButton} disabled={!hasFilter} onClick={reset}>Đặt lại</button></div>
          <FilterGroup legend="Trạng thái"><div className={s.radios}>{groups.map((key) =>
            <label key={key}><input type="radio" name="request-group" checked={group === key} onChange={() => { setGroup(key); setPage(1); setExpanded(undefined); }} />{groupLabel[key]}</label>)}</div></FilterGroup>
          <FilterGroup legend="Khách hàng"><div className={s.search}><InterfaceIcon name="search" className="size-4" /><input type="search" aria-label="Tìm khách hàng" placeholder="Tên, mã hoặc SĐT" maxLength={100} value={term} onChange={(event) => { setTerm(event.target.value); setPage(1); setExpanded(undefined); }} /></div></FilterGroup>
          <TimeRangeFilter legend="Thời gian" value={time} onChange={(next) => { setTime(next); setPage(1); setExpanded(undefined); }} />
        </aside>
        <section className={s.main} aria-label="Danh sách yêu cầu mua">
          <ErrorNotice error={linkError ?? mutation.error} />
          <div className={s.scroller}>
            {list.error ? <ListStateMessage error={list.error} onRetry={list.reload} retryLabel="Tải lại" />
              : list.loading && !list.data ? <Skeleton />
              : !rows.length ? <div className={s.empty}>{hasFilter ? "Không có yêu cầu mua phù hợp bộ lọc." : group === "waiting" ? "Không có yêu cầu nào đang chờ HTX phản hồi." : group === "trader" ? "Không có yêu cầu nào đang chờ thương lái." : "Chưa có yêu cầu mua nào đã xử lý."}</div>
              : <table className={`${listStyles.table} ${s.table}`}><thead><tr>
                <th scope="col" className={listStyles.expandCell}><span className="sr-only">Mở dòng</span></th><th scope="col">Thời gian</th><th scope="col">Khách hàng</th><th scope="col">Nội dung</th><th scope="col">Kế hoạch</th><th scope="col">Xác nhận</th></tr></thead>
                <tbody>{visible.map((request) => {
                  const plan = plans.planOf(request), terms = termsOf(request, kgPerCage), isOpen = expanded === request.id;
                  const accept = acceptGate(request, plan), propose = proposeGate(request), decline = declineGate(request);
                  const [day, clock] = viDateTime(request.sentAt).split(" ");
                  const extra = request.statusId === 3207 && request.proposal ? `Đã đề xuất ${request.proposal.cages} lồng · ${money(request.proposal.pricePerKg)}/kg · nhận ${dayMonth(request.proposal.pickupDate)}` : request.counter ? "Thương lái đã gửi lại điều kiện" : undefined;
                  return <Fragment key={request.id}>
                    <OpenableTableRow data-selected={isOpen || undefined} onOpen={() => toggle(request.id)}>
                      <td className={listStyles.expandCell}><button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? "Thu gọn" : "Mở"} yêu cầu ${request.code ?? request.customer.name}`} onClick={() => toggle(request.id)}><InterfaceIcon name={isOpen ? "chevron-down" : "chevron-right"} /></button></td>
                      <td><div className={s.stack}><span>{day}</span><small>{clock}</small></div></td>
                      <td><div className={s.stack}><strong>{request.customer.name}</strong><small>{[request.customer.code, request.customer.phoneNumber].filter(Boolean).join(" · ") || "Chưa có số điện thoại"}</small></div></td>
                      <td className={s.wrap}><div className={s.stack}>
                        <span><span className={s.product}>{request.productName}</span> · <strong>{terms.cages} lồng</strong>{terms.kg !== null ? ` (~${kgText(terms.kg)})` : ""}{terms.pricePerKg ? ` · ${money(terms.pricePerKg)}/kg` : ""} · nhận {dayMonth(terms.pickupDate)}</span>
                        {(request.note || extra) && <span className={s.clamp}>{[extra, request.note].filter(Boolean).join(" — ")}</span>}
                        {groupOf(request.statusId) === "done" && <span className={s.clamp}>{statusLabel(request)}</span>}</div></td>
                      <td><PlanCell plan={plan} /></td>
                      <td>{owner ? <div className={s.confirm}>
                        <Gated reason={decline.reason}><button type="button" className={`${s.iconButton} ${s.danger}`} aria-label={`Từ chối ${request.code ?? ""}`.trim()} disabled={!decline.allowed} onClick={() => run("decline", request)}><span aria-hidden="true">⊘</span></button></Gated>
                        <Gated reason={propose.reason}><button type="button" className={s.iconButton} aria-label={`Gửi điều chỉnh ${request.code ?? ""}`.trim()} disabled={!propose.allowed} onClick={() => run("propose", request)}><span aria-hidden="true">✎</span></button></Gated>
                        <Gated reason={accept.reason}><button type="button" className={`${s.iconButton} ${s.accept}`} aria-label={`Nhận đơn ${request.code ?? ""}`.trim()} disabled={!accept.allowed} onClick={() => run("accept", request)}><span aria-hidden="true">✓</span></button></Gated></div> : "—"}</td>
                    </OpenableTableRow>
                    {isOpen && <DetailRow colSpan={6} className={listStyles.detailCell}><RequestDetail request={request} plan={plan} owner={owner} planAccess={planAccess.view} kgPerCage={kgPerCage} onAction={(kind) => run(kind, request)} /></DetailRow>}
                  </Fragment>;
                })}</tbody></table>}
          </div>
          {!!rows.length && <ManagementPagination page={current} pageSize={pageSize} total={rows.length} unit="yêu cầu" pageSizes={[10, 30, 50]} disabled={list.loading}
            onPage={(next) => { setPage(next); setExpanded(undefined); }} onPageSize={(size) => { setPageSize(size); setPage(1); setExpanded(undefined); }} />}
          {list.data && list.data.total > list.data.items.length && <p className={s.note}>Đang hiện {list.data.items.length} yêu cầu mới nhất trong {list.data.total}. Dùng bộ lọc thời gian để thu hẹp.</p>}
        </section>
      </div>
      <div className={s.footer}>
        <div>{owner && <Button className="w-auto" variant="ghost" onClick={() => setPlacing(true)}><InterfaceIcon name="add" className="size-4" />Lập yêu cầu thay khách</Button>}</div>
        <Button className="w-auto" onClick={onClose}>Xong</Button>
      </div>
      {confirmation.dialog}
      {action?.kind === "accept" && <AcceptDialog request={action.request} onClose={() => setAction(undefined)} onChanged={refresh} />}
      {action?.kind === "propose" && <ProposeDialog request={action.request} kgPerCage={kgPerCage} onClose={() => setAction(undefined)} onChanged={refresh} />}
      {placing && <PlaceDialog onClose={() => setPlacing(false)} onPlaced={(request) => { setGroup("waiting"); setPage(1); setExpanded(request.id); refresh(); }} />}
    </DetailPaneTarget.Provider>
  </Dialog>;
}
