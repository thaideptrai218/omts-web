"use client";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/management-page";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { allTime, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { ReviewDetailFrame, ReviewDialogLayout, reviewStyles as card } from "@/components/ui/review-dialog-layout";
import { useToast } from "@/components/ui/toast-provider";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { ErrorNotice, Skeleton, useMutation, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import { toQueryDate } from "@/components/ui/management-screen/time-range-model";
import type { TraderRequest } from "./contracts";
import { decideTraderRequest, readTraderRequests } from "./repository";
import s from "./trader-requests.module.css";

type Group = "pending" | "rejected";
const groups: readonly { key: Group; label: string }[] = [{ key: "pending", label: "Chờ duyệt" }, { key: "rejected", label: "Đã từ chối" }];
const CUSTOMERS_PATH = "/workspace/customers";

const statusPill = (row: TraderRequest) => row.status === "PENDING_APPROVAL" ? <StatusPill tone="warning">Chờ duyệt</StatusPill>
  : row.status === "REJECTED" ? <StatusPill tone="danger">Đã từ chối</StatusPill> : <StatusPill tone="success">Đã duyệt</StatusPill>;
const matches = (row: TraderRequest, term: string) => !term || `${row.displayName} ${row.phoneNumber ?? ""}`.toLocaleLowerCase("vi").includes(term.toLocaleLowerCase("vi"));
/** The request was sent inside the chosen days (local calendar days); a request without a time shows only while every time is chosen. */
const inTime = (row: TraderRequest, time: TimeRangeValue) => {
  if (!time.from && !time.to) return true;
  if (!row.requestedAt) return false;
  const day = toQueryDate(new Date(row.requestedAt));
  return (!time.from || day >= time.from) && (!time.to || day <= time.to);
};

/** A request in the list: who, when, the phone, the note and the state. */
function RequestCard({ row }: { row: TraderRequest }) {
  return <>
    <span className={card.cardTop}><strong>{row.displayName}</strong>{row.requestedAt && <time dateTime={row.requestedAt}>{viDateTime(row.requestedAt)}</time>}</span>
    <span className={card.cardMuted}>{row.phoneNumber ?? "Chưa có số điện thoại"}</span>
    {row.note && <span className={`${card.cardDescription} ${s.clip}`}>{row.note}</span>}
    <span className={card.cardBottom}>{statusPill(row)}</span>
  </>;
}

/** The selected request: what the trader sent and, while it waits, the two answers. */
function RequestDetail({ row, busy, onApprove, onReject }: { row: TraderRequest; busy: boolean; onApprove(): void; onReject(): void }) {
  const pending = row.status === "PENDING_APPROVAL";
  return <ReviewDetailFrame label={`Yêu cầu của ${row.displayName}`} title={row.displayName} aside={statusPill(row)}
    footerEnd={pending ? <>
      <Button key="reject" type="button" className="w-auto" variant="secondary" disabled={busy} onClick={onReject}>Từ chối</Button>
      <Button key="approve" type="button" className="w-auto" disabled={busy} onClick={onApprove}>Duyệt yêu cầu</Button>
    </> : undefined}>
    <section className={s.card} aria-label="Thông tin đăng ký"><h4>Thông tin đăng ký</h4>
      <dl className={s.facts}>
        <div><dt>Số điện thoại</dt><dd>{row.phoneNumber ?? "Chưa có"}</dd></div>
        <div><dt>Thời điểm gửi</dt><dd>{row.requestedAt ? viDateTime(row.requestedAt) : "Chưa ghi nhận"}</dd></div>
        <div><dt>Ghi chú</dt><dd>{row.note || "Không có"}</dd></div>
        {row.rejectionReason && <div><dt>Lý do từ chối</dt><dd>{row.rejectionReason}</dd></div>}
      </dl>
    </section>
    {pending && <p className={s.note}>Duyệt sẽ mở tài khoản thương lái và liên kết với hồ sơ khách hàng. Lý do từ chối được gửi cho thương lái.</p>}
  </ReviewDetailFrame>;
}

/** The /trader-requests page (a notification link): the Owner answers in the same dialog; closing it goes to the customer list. */
export function TraderRequestsPage() {
  const { identity } = useApiWorkspace(), router = useRouter();
  return identity.subjectType === "CooperativeOwner" ? <TraderRequestsDialog onClose={() => router.push(CUSTOMERS_PATH)} />
    : <p role="alert">Bạn không có quyền xử lý yêu cầu đăng ký thương lái.</p>;
}

/**
 * "Yêu cầu đăng ký thương lái": the requests of traders who asked for an account, answered by the Owner, in the master-detail frame of the other review dialogs.
 * The toolbar holds the two states (Chờ duyệt / Đã từ chối), the name or phone search and the time filter; the cards are on the left and the selected one fills the right pane.
 * "Từ chối" asks for the reason the trader will read, "Duyệt" asks once more; the answer shows as a toast and the list is read again. `onChanged` tells the screen behind (badge, customers).
 */
export function TraderRequestsDialog({ onClose, onChanged }: { onClose(): void; onChanged?(): void }) {
  const [group, setGroup] = useState<Group>("pending"), [term, setTerm] = useState(""), [time, setTime] = useState<TimeRangeValue>(allTime), [selected, setSelected] = useState<string>();
  const list = useRemote(useCallback((signal: AbortSignal) => readTraderRequests(group === "rejected", signal), [group]));
  const mutation = useMutation(), confirmation = useActionDialog(), { notify } = useToast();
  const rows = useMemo(() => (list.data ?? []).filter(row => matches(row, term.trim()) && inTime(row, time)), [list.data, term, time]);
  const byId = useMemo(() => new Map(rows.map(row => [row.accountId, row])), [rows]);
  const busy = mutation.pending || mutation.blocked;

  async function approve(row: TraderRequest) {
    if (mutation.busy() || mutation.blocked) return;
    if (!await confirmation.confirm(`Duyệt yêu cầu của ${row.displayName}? Tài khoản thương lái sẽ được mở và liên kết với hồ sơ khách hàng.`)) return;
    const result = await mutation.run(() => decideTraderRequest({ action: "approve", accountId: row.accountId, confirmed: true }));
    if (!result) return;
    notify({ tone: "success", title: `Đã duyệt yêu cầu của ${result.displayName}.` });
    setSelected(undefined); list.refresh(); onChanged?.();
  }
  async function reject(row: TraderRequest) {
    if (mutation.busy() || mutation.blocked) return;
    const reason = await confirmation.prompt(`Từ chối yêu cầu của ${row.displayName}? Nhập lý do từ chối; thương lái sẽ thấy lý do này.`);
    if (!reason) return;
    const result = await mutation.run(() => decideTraderRequest({ action: "reject", accountId: row.accountId, confirmed: true, reason: reason.slice(0, 1000) }));
    if (!result) return;
    notify({ tone: "success", title: `Đã từ chối yêu cầu của ${result.displayName}.` });
    setSelected(undefined); list.refresh(); onChanged?.();
  }

  const filtered = !!term.trim() || !!time.from || !!time.to;
  const listState = list.error ? <ListStateMessage error={list.error} onRetry={list.reload} retryLabel="Tải lại" />
    : list.loading && !list.data ? <Skeleton />
    : !rows.length ? <div className={card.empty}>{filtered ? "Không có yêu cầu phù hợp bộ lọc." : group === "pending" ? "Không có yêu cầu nào đang chờ duyệt." : "Chưa có yêu cầu nào bị từ chối."}</div> : undefined;

  return <ReviewDialogLayout title="Yêu cầu đăng ký thương lái" onClose={onClose}
    tabs={groups.map(item => ({ key: item.key, label: item.label, ...(item.key === group && list.data ? { count: list.data.length } : {}) }))} tab={group}
    onTab={key => { setGroup(key as Group); setSelected(undefined); }}
    search={{ label: "Tìm thương lái", placeholder: "Tên hoặc số điện thoại", value: term, onChange: value => { setTerm(value); setSelected(undefined); } }}
    time={time} onTime={next => { setTime(next); setSelected(undefined); }}
    listLabel="Danh sách yêu cầu đăng ký thương lái" cards={rows.map(row => ({ id: row.accountId, content: <RequestCard row={row} /> }))} listState={listState}
    notice={<>{mutation.uncertain && <p role="alert" className="text-sm text-danger">Chưa xác định được kết quả. Hãy tải lại danh sách để đối chiếu; thao tác không tự gửi lại.</p>}<ErrorNotice error={mutation.error} /></>}
    selectedId={selected} onSelect={setSelected}
    renderDetail={id => { const row = byId.get(id); return row ? <RequestDetail row={row} busy={busy} onApprove={() => void approve(row)} onReject={() => void reject(row)} /> : null; }}
    footerStart={<Button className="w-auto" variant="ghost" disabled={list.loading || mutation.pending} onClick={() => { mutation.reviewed(); list.reload(); }}>Tải lại danh sách</Button>}>
    {confirmation.dialog}
  </ReviewDialogLayout>;
}
