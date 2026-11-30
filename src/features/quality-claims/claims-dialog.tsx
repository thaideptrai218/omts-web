"use client";
import Link from "next/link";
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
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { invoiceHref } from "@/features/customers/customer-links";
import { operationAllowed } from "@/features/operations/permissions";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import s from "@/features/purchase-requests/purchase-requests.module.css";
import { orderHref } from "@/features/sales-orders/order-labels";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { ClaimActionDialog, type ClaimAction } from "./claim-actions";
import { ClaimDetail } from "./claim-detail";
import { CLAIM_GROUPS, groupCount, groupLabel, groupOf, inTimeRange, matchesCustomer, offerText, type ClaimGroup } from "./claim-flow";
import { claimStatus, claimTone } from "./claim-labels";
import { ClaimPhotos } from "./claim-photos";
import { findClaim, loadClaims } from "./claim-repositories";
import { CLAIM_STATUS, type ClaimRow } from "./claim-contracts";
import { PriceAdjustmentDialog } from "./price-adjustment-dialog";
import x from "./claims-dialog.module.css";

const emptyText: Record<ClaimGroup, string> = {
  waiting: "Không có khiếu nại nào đang chờ HTX phản hồi.", trader: "Không có khiếu nại nào đang chờ khách trả lời.",
  processing: "Không có khiếu nại nào đang chờ xử lý.", done: "Chưa có khiếu nại nào đã xong.",
};

/**
 * "Khiếu nại chất lượng": the claims of traders on the Hóa đơn bán screen. A filter rail (status group, customer, time) beside a table; the detail of a claim opens under its row. The Owner answers a claim
 * waiting for the cooperative with the icons of the last column (reject, offer a return, offer a price cut) and carries out an accepted offer from the detail. Every write refreshes the list and calls
 * `onChanged`, so the badge and the invoices behind stay in step. `reference` (a claim code from a link) opens the dialog on that claim.
 */
export function ClaimsDialog({ reference, onClose, onChanged }: { reference?: string; onClose(): void; onChanged(): void }) {
  const { identity, permissions } = useApiWorkspace();
  const owner = identity.subjectType === "CooperativeOwner", mayReturn = operationAllowed("sales-returns", identity, permissions.functionPermissions, "Create");
  const [group, setGroup] = useState<ClaimGroup>("waiting"), [term, setTerm] = useState(""), [time, setTime] = useState<TimeRangeValue>(allTime);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [expanded, setExpanded] = useState<string>();
  const [action, setAction] = useState<{ kind: ClaimAction | "adjust"; claim: ClaimRow }>(), [linked, setLinked] = useState<ClaimRow>(), [linkError, setLinkError] = useState<string>();

  const list = useRemote(useCallback((signal: AbortSignal) => loadClaims(group, signal), [group]));
  // A claim named by a link opens on its own group and row.
  useEffect(() => {
    if (!reference) return;
    const controller = new AbortController();
    void findClaim(reference, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status !== "success") { setLinkError("Chưa tải được khiếu nại trong liên kết."); return; }
      if (!result.data) { setLinkError(`Không tìm thấy khiếu nại ${reference}.`); return; }
      setLinked(result.data); setGroup(groupOf(result.data.statusId)); setExpanded(result.data.id);
    });
    return () => controller.abort();
  }, [reference]);

  const counts = list.data?.counts;
  const rows = useMemo(() => {
    const read = list.data?.items ?? [];
    const truncated = !!list.data && list.data.total > read.length;
    const withLinked = truncated && linked && groupOf(linked.statusId) === group && !read.some((item) => item.id === linked.id) ? [linked, ...read] : read;
    return withLinked.filter((item) => matchesCustomer(item, term) && inTimeRange(item, time.from, time.to));
  }, [list.data, linked, group, term, time]);
  const last = Math.max(1, Math.ceil(rows.length / pageSize)), current = Math.min(page, last);
  const visible = useMemo(() => rows.slice((current - 1) * pageSize, current * pageSize), [rows, current, pageSize]);
  const hasFilter = !!term.trim() || time.from !== "" || time.to !== "";

  const { refresh: reloadList } = list, refresh = useCallback(() => { reloadList(); onChanged(); }, [reloadList, onChanged]);
  const toggle = (id: string) => setExpanded((value) => value === id ? undefined : id);
  const reset = () => { setTerm(""); setTime(allTime); setPage(1); setExpanded(undefined); };
  const run = (kind: ClaimAction | "adjust", claim: ClaimRow) => setAction({ kind, claim });

  return <Dialog open size="xl" title="Khiếu nại chất lượng" onOpenChange={(next) => { if (!next) onClose(); }}>
    {/* The rows open inside this dialog, not in the detail pane of the screen behind it. */}
    <DetailPaneTarget.Provider value={null}>
      <div className={s.body}>
        <aside className={s.rail} aria-label="Bộ lọc khiếu nại">
          <div className="flex items-center justify-between"><strong className="text-sm">Bộ lọc</strong><button type="button" className={managementStyles.linkButton} disabled={!hasFilter} onClick={reset}>Đặt lại</button></div>
          <FilterGroup legend="Trạng thái"><div className={s.radios}>{CLAIM_GROUPS.map((key) =>
            <label key={key}><input type="radio" name="claim-group" checked={group === key} onChange={() => { setGroup(key); setPage(1); setExpanded(undefined); }} />{groupLabel[key]}{counts ? ` (${groupCount(key, counts)})` : ""}</label>)}</div></FilterGroup>
          <FilterGroup legend="Khách hàng"><div className={s.search}><InterfaceIcon name="search" className="size-4" /><input type="search" aria-label="Tìm khách hàng" placeholder="Tên, SĐT hoặc mã" maxLength={100} value={term} onChange={(event) => { setTerm(event.target.value); setPage(1); setExpanded(undefined); }} /></div></FilterGroup>
          <TimeRangeFilter legend="Thời gian" value={time} onChange={(next) => { setTime(next); setPage(1); setExpanded(undefined); }} />
        </aside>
        <section className={s.main} aria-label="Danh sách khiếu nại">
          <ErrorNotice error={linkError} />
          <div className={s.scroller}>
            {list.error ? <ListStateMessage error={list.error} onRetry={list.reload} retryLabel="Tải lại" />
              : list.loading && !list.data ? <Skeleton />
              : !rows.length ? <div className={s.empty}>{hasFilter ? "Không có khiếu nại phù hợp bộ lọc." : emptyText[group]}</div>
              : <table className={`${listStyles.table} ${s.table}`}><thead><tr>
                <th scope="col" className={listStyles.expandCell}><span className="sr-only">Mở dòng</span></th><th scope="col">Thời gian</th><th scope="col">Khách hàng</th><th scope="col">Đơn / Hóa đơn</th><th scope="col">Nội dung</th><th scope="col">Xác nhận</th></tr></thead>
                <tbody>{visible.map((claim) => {
                  const isOpen = expanded === claim.id, waiting = claim.statusId === CLAIM_STATUS.awaiting, [day, clock] = viDateTime(claim.sentAt).split(" "), offer = offerText(claim);
                  const order = claim.invoice.salesOrderCode;
                  return <Fragment key={claim.id}>
                    <OpenableTableRow data-selected={isOpen || undefined} onOpen={() => toggle(claim.id)}>
                      <td className={listStyles.expandCell}><button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? "Thu gọn" : "Mở"} khiếu nại ${claim.code}`} onClick={() => toggle(claim.id)}><InterfaceIcon name={isOpen ? "chevron-down" : "chevron-right"} /></button></td>
                      <td><div className={s.stack}><span>{day}</span><small>{clock}</small></div></td>
                      <td><div className={s.stack}><strong>{claim.customer?.name ?? "Khách lẻ"}</strong><small>{claim.customer?.phoneNumber ?? "Chưa có số điện thoại"}</small></div></td>
                      <td><div className={s.stack}>
                        <span>{order ? <Link className={purchaseStyles.link} href={orderHref(order)} onClick={(event) => event.stopPropagation()}>{order}</Link> : "Không có đơn"}</span>
                        <Link className={purchaseStyles.link} href={invoiceHref(claim.invoice.code)} onClick={(event) => event.stopPropagation()}>{claim.invoice.code}</Link></div></td>
                      <td className={s.wrap}><div className={s.stack}>
                        <span className={s.clamp}>{claim.description}</span>
                        <ClaimPhotos claimId={claim.id} claimCode={claim.code} count={claim.photoCount} limit={3} />
                        <span><span className={x.badgeChip} data-tone={claimTone(claim.statusId)}>{claimStatus(claim.statusId)}</span>{offer && <small> {offer}</small>}</span></div></td>
                      <td>{owner && waiting ? <div className={s.confirm}>
                        <button type="button" className={`${s.iconButton} ${s.danger}`} aria-label={`Từ chối ${claim.code}`} title="Từ chối (kèm lý do)" onClick={() => run("reject", claim)}><span aria-hidden="true">⊘</span></button>
                        <button type="button" className={s.iconButton} aria-label={`Đề nghị trả hàng ${claim.code}`} title="Đề nghị trả hàng" onClick={() => run("offer-return", claim)}><span aria-hidden="true">↩</span></button>
                        <button type="button" className={s.iconButton} aria-label={`Đề nghị giảm giá ${claim.code}`} title="Đề nghị giảm giá" onClick={() => run("offer-cut", claim)}><span aria-hidden="true">%</span></button></div> : "—"}</td>
                    </OpenableTableRow>
                    {isOpen && <DetailRow colSpan={6} className={listStyles.detailCell}><ClaimDetail claim={claim} owner={owner} mayReturn={mayReturn} onChanged={refresh} onAction={(kind) => run(kind, claim)} /></DetailRow>}
                  </Fragment>;
                })}</tbody></table>}
          </div>
          {!!rows.length && <ManagementPagination page={current} pageSize={pageSize} total={rows.length} unit="khiếu nại" pageSizes={[10, 30, 50]} disabled={list.loading}
            onPage={(next) => { setPage(next); setExpanded(undefined); }} onPageSize={(size) => { setPageSize(size); setPage(1); setExpanded(undefined); }} />}
          {list.data && list.data.total > list.data.items.length && <p className={s.note}>Đang hiện {list.data.items.length} khiếu nại mới nhất trong {list.data.total}. Dùng bộ lọc thời gian để thu hẹp.</p>}
        </section>
      </div>
      <div className={s.footer}><div /><Button className="w-auto" onClick={onClose}>Xong</Button></div>
      {action && action.kind !== "adjust" && <ClaimActionDialog kind={action.kind} claim={action.claim} onClose={() => setAction(undefined)} onChanged={refresh} />}
      {action?.kind === "adjust" && <PriceAdjustmentDialog claimId={action.claim.id} claimCode={action.claim.code} onClose={() => setAction(undefined)} onDone={refresh} />}
    </DetailPaneTarget.Provider>
  </Dialog>;
}
