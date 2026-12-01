"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { allTime, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { ReviewDialogLayout, reviewStyles as card } from "@/components/ui/review-dialog-layout";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { operationAllowed } from "@/features/operations/permissions";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import { ClaimActionDialog, type ClaimAction } from "./claim-actions";
import { ClaimDetail } from "./claim-detail";
import { CLAIM_GROUPS, groupCount, groupLabel, groupOf, inTimeRange, matchesCustomer, offerText, type ClaimGroup } from "./claim-flow";
import { claimPhotoSrc, claimStatus, claimTone } from "./claim-labels";
import { findClaim, loadClaims } from "./claim-repositories";
import type { ClaimRow } from "./claim-contracts";
import { PriceAdjustmentDialog } from "./price-adjustment-dialog";
import x from "./claims-dialog.module.css";

const emptyText: Record<ClaimGroup, string> = {
  waiting: "Không có khiếu nại nào đang chờ HTX phản hồi.", trader: "Không có khiếu nại nào đang chờ khách trả lời.",
  processing: "Không có khiếu nại nào đang chờ xử lý.", done: "Chưa có khiếu nại nào đã xong.",
};

/** A claim in the list: code and time, customer, invoice, one line of the description, the first photo and the status. */
function ClaimCard({ claim }: { claim: ClaimRow }) {
  const offer = offerText(claim), order = claim.invoice.salesOrderCode;
  return <>
    <span className={card.cardTop}><strong>{claim.code}</strong><time dateTime={claim.sentAt}>{viDateTime(claim.sentAt)}</time></span>
    <span className={card.cardLine}>{claim.customer?.name ?? "Khách lẻ"}</span>
    <span className={card.cardMuted}>Hóa đơn {claim.invoice.code}{order ? ` · đơn ${order}` : ""}</span>
    <span className={card.cardDescription}>{claim.description}</span>
    <span className={card.cardBottom}>
      {claim.photoCount > 0 && <span className={x.cardThumb}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private photo read through the BFF with the session cookie, not through the image optimiser */}
        <img src={claimPhotoSrc("quality-claims", claim.id, 0)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />{claim.photoCount > 1 && <small>+{claim.photoCount - 1}</small>}</span>}
      <span className={x.badgeChip} data-tone={claimTone(claim.statusId)}>{claimStatus(claim.statusId)}</span>
      {offer && <span className={card.cardMuted}>{offer}</span>}
    </span>
  </>;
}

/**
 * "Khiếu nại chất lượng": the claims of traders on the Hóa đơn bán screen, as a master-detail dialog. The toolbar holds the status groups with their counts, the customer search and the time filter; the claims are
 * compact cards on the left and the selected one fills the right pane with its steps, goods, result and the buttons its status allows. The Owner answers a claim waiting for the cooperative (reject, offer a
 * return, offer a price cut) and carries out an accepted offer from there. Every write refreshes the list and calls `onChanged`, so the badge and the invoices behind stay in step.
 * `reference` (a claim code from a link) opens the dialog on that claim.
 */
export function ClaimsDialog({ reference, onClose, onChanged }: { reference?: string; onClose(): void; onChanged(): void }) {
  const { identity, permissions } = useApiWorkspace();
  const owner = identity.subjectType === "CooperativeOwner", mayReturn = operationAllowed("sales-returns", identity, permissions.functionPermissions, "Create");
  const [group, setGroup] = useState<ClaimGroup>("waiting"), [term, setTerm] = useState(""), [time, setTime] = useState<TimeRangeValue>(allTime);
  const [selected, setSelected] = useState<string>();
  const [action, setAction] = useState<{ kind: ClaimAction | "adjust"; claim: ClaimRow }>(), [linked, setLinked] = useState<ClaimRow>(), [linkError, setLinkError] = useState<string>();

  const list = useRemote(useCallback((signal: AbortSignal) => loadClaims(group, signal), [group]));
  // A claim named by a link opens on its own group and card.
  useEffect(() => {
    if (!reference) return;
    const controller = new AbortController();
    void findClaim(reference, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.status !== "success") { setLinkError("Chưa tải được khiếu nại trong liên kết."); return; }
      if (!result.data) { setLinkError(`Không tìm thấy khiếu nại ${reference}.`); return; }
      setLinked(result.data); setGroup(groupOf(result.data.statusId)); setSelected(result.data.id);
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
  const byId = useMemo(() => new Map(rows.map((claim) => [claim.id, claim])), [rows]);
  const hasFilter = !!term.trim() || time.from !== "" || time.to !== "";

  const { refresh: reloadList } = list, refresh = useCallback(() => { reloadList(); onChanged(); }, [reloadList, onChanged]);
  const run = (kind: ClaimAction | "adjust", claim: ClaimRow) => setAction({ kind, claim });

  const listState = list.error ? <ListStateMessage error={list.error} onRetry={list.reload} retryLabel="Tải lại" />
    : list.loading && !list.data ? <Skeleton />
    : !rows.length ? <div className={x.emptyList}>{hasFilter ? "Không có khiếu nại phù hợp bộ lọc." : emptyText[group]}</div> : undefined;

  return <ReviewDialogLayout title="Khiếu nại chất lượng" onClose={onClose}
    tabs={CLAIM_GROUPS.map((key) => ({ key, label: groupLabel[key], count: counts ? groupCount(key, counts) : undefined }))} tab={group} onTab={(key) => { setGroup(key as ClaimGroup); setSelected(undefined); }}
    search={{ label: "Tìm khách hàng", placeholder: "Tên, SĐT hoặc mã", value: term, onChange: (value) => { setTerm(value); setSelected(undefined); } }}
    time={time} onTime={(next) => { setTime(next); setSelected(undefined); }}
    listLabel="Danh sách khiếu nại" cards={rows.map((claim) => ({ id: claim.id, content: <ClaimCard claim={claim} /> }))} listState={listState}
    listNote={list.data && list.data.total > list.data.items.length ? `Đang hiện ${list.data.items.length} khiếu nại mới nhất trong ${list.data.total}. Dùng bộ lọc thời gian để thu hẹp.` : undefined}
    notice={<ErrorNotice error={linkError} />} selectedId={selected} onSelect={setSelected}
    renderDetail={(id) => { const claim = byId.get(id); return claim ? <ClaimDetail claim={claim} owner={owner} mayReturn={mayReturn} onChanged={refresh} onAction={(kind) => run(kind, claim)} /> : null; }}>
    {action && action.kind !== "adjust" && <ClaimActionDialog kind={action.kind} claim={action.claim} onClose={() => setAction(undefined)} onChanged={refresh} />}
    {action?.kind === "adjust" && <PriceAdjustmentDialog claimId={action.claim.id} claimCode={action.claim.code} onClose={() => setAction(undefined)} onDone={refresh} />}
  </ReviewDialogLayout>;
}
