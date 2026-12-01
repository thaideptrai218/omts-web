"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { FilterGroup } from "@/components/ui/management-screen/management-layout";
import { ListStateMessage, ManagementPagination, managementStyles } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import { allTime, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { useActionDialog } from "@/components/ui/use-action-dialog";
import { ErrorNotice, Skeleton, useRemote } from "@/features/operations/ui";
import { viDateTime } from "@/features/purchase-documents/document-parts";
import listStyles from "@/features/suppliers-api/suppliers.module.css";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { requestStatusIds, requestTypes, type RequestRow, type RequestType, type ReviewOutcome } from "./contracts";
import { distanceText, locationSourceText, planTitle, scanReasonLabel, timeOf } from "./model";
import { sheetRepository } from "./repository";
import { useSheetCall } from "./use-sheet-call";
import s from "@/features/purchase-requests/purchase-requests.module.css";
import styles from "./attendance-sheet.module.css";

const statuses = [{ id: requestStatusIds.awaiting, label: "Chờ duyệt" }, { id: requestStatusIds.approved, label: "Đã duyệt" }, { id: requestStatusIds.rejected, label: "Từ chối" }] as const;
const typeLabel: Record<RequestType, string> = { Leave: "Xin nghỉ", MissedCheckIn: "Quên chấm vào", MissedCheckOut: "Quên chấm ra" };
const shortDay = (day: string) => formatVietnameseDate(day).slice(0, 5);

/** What the request asks for, in bold labels: the time to record, the days of leave, the reason and the plans of the day. */
function Content({ row }: { row: RequestRow }) {
  const time = row.requestedTime?.slice(0, 5);
  return <div className={styles.content}>
    {row.type === "Leave"
      ? <span><b>Xin nghỉ</b> {row.from === row.to ? `ngày ${shortDay(row.from)}` : `từ ${shortDay(row.from)} đến ${shortDay(row.to)}`}</span>
      : <span><b>{row.type === "MissedCheckIn" ? "Chấm công vào" : "Chấm công ra"}</b> lúc {time} ngày {shortDay(row.from)}</span>}
    <span><b>Lý do:</b> {row.reason}</span>
    {row.scan && <span className={styles.scanEvidence} data-testid="request-scan-evidence"><b>Lần quét bị từ chối:</b> {[`lúc ${timeOf(row.scan.at)}`, scanReasonLabel(row.scan.reasonCode, row.scan.reason),
      row.scan.distanceMeters != null && `cách điểm điểm danh ${distanceText(row.scan.distanceMeters)}`, row.scan.locationSource && `vị trí: ${locationSourceText(row.scan.locationSource)}`, row.scan.deviceLabel && `thiết bị ${row.scan.deviceLabel}`].filter(Boolean).join(" · ")}</span>}
    {row.plans.map((plan) => <span key={plan.planId}><b>KNL:</b> {planTitle({ planCode: plan.code, job: plan.job, raftCode: plan.raftCode })}</span>)}
    {row.reviewNote && <span className={styles.muted}><b>Phản hồi:</b> {row.reviewNote}</span>}
  </div>;
}

/**
 * "Duyệt yêu cầu": the requests of employees (leave, a missed check-in, a missed check-out) with a filter rail (status, type, employee, time) beside a table, ticked and decided one by one or together.
 * Approving a missed time writes it to the attendance of its day; an approved leave shows as Nghỉ có phép on the sheet. A rejection needs a reason. Each request is decided on its own.
 */
export function RequestsDialog({ onClose, onChanged }: { onClose(): void; onChanged(): void }) {
  const [statusId, setStatusId] = useState<number>(requestStatusIds.awaiting), [types, setTypes] = useState<readonly RequestType[]>([]);
  const [term, setTerm] = useState(""), [search, setSearch] = useState(""), [time, setTime] = useState<TimeRangeValue>(allTime);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [outcomes, setOutcomes] = useState<readonly ReviewOutcome[]>();
  const call = useSheetCall(), confirmation = useActionDialog();
  useEffect(() => { const timer = setTimeout(() => setSearch(term), 300); return () => clearTimeout(timer); }, [term]);

  const list = useRemote(useCallback((signal: AbortSignal) => sheetRepository.requests({ statusId, types, search, sentFrom: time.from || undefined, sentTo: time.to || undefined }, signal), [statusId, types, search, time]));
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const awaiting = statusId === requestStatusIds.awaiting;
  const last = Math.max(1, Math.ceil(rows.length / pageSize)), current = Math.min(page, last);
  const visible = useMemo(() => rows.slice((current - 1) * pageSize, current * pageSize), [rows, current, pageSize]);
  const chosen = rows.filter((row) => ticked.has(row.id));
  const hasFilter = !!term.trim() || types.length > 0 || time.from !== "" || time.to !== "";
  const reset = () => { setTerm(""); setSearch(""); setTypes([]); setTime(allTime); setPage(1); setTicked(new Set()); };
  const narrow = <T,>(set: (value: T) => void) => (value: T) => { set(value); setPage(1); setTicked(new Set()); };

  async function decide(items: readonly RequestRow[], approved: boolean) {
    if (!items.length) return;
    const what = items.length === 1 ? `yêu cầu của ${items[0].employeeName}` : `${items.length} yêu cầu đã chọn`;
    let response: string | null = null;
    if (approved) {
      if (!await confirmation.confirm(`Duyệt ${what}? Giờ vào, giờ ra đã xin bù sẽ được ghi vào chấm công; ngày xin nghỉ được đánh dấu Nghỉ có phép.`)) return;
    } else {
      response = await confirmation.prompt(`Từ chối ${what}? Nhập lý do từ chối; nhân viên sẽ thấy lý do này.`);
      if (!response) return;
    }
    const answer = await call.run(() => sheetRepository.review({ items: items.map((row) => ({ id: row.id, rowVersion: row.rowVersion })), approved, response }));
    if (!answer) return;
    setOutcomes(answer.filter((item) => !item.ok));
    setTicked(new Set(answer.filter((item) => !item.ok).map((item) => item.id)));
    list.refresh(); onChanged();
  }
  const nameOf = (id: string) => rows.find((row) => row.id === id)?.employeeName ?? "Yêu cầu";
  const toggle = (id: string, on: boolean) => setTicked((value) => { const next = new Set(value); if (on) next.add(id); else next.delete(id); return next; });
  const allVisible = visible.length > 0 && visible.every((row) => ticked.has(row.id));

  return <Dialog open size="xl" title="Duyệt yêu cầu" dismissible={!call.pending} onOpenChange={(open) => { if (!open) onClose(); }}>
    <div className={s.body}>
      <aside className={s.rail} aria-label="Bộ lọc yêu cầu">
        <div className="flex items-center justify-between"><strong className="text-sm">Bộ lọc</strong><button type="button" className={managementStyles.linkButton} disabled={!hasFilter} onClick={reset}>Đặt lại</button></div>
        <FilterGroup legend="Trạng thái"><div className={s.radios}>{statuses.map((status) =>
          <label key={status.id}><input type="radio" name="request-status" checked={statusId === status.id} onChange={() => { narrow<number>(setStatusId)(status.id); setOutcomes(undefined); }} />{status.label}</label>)}</div></FilterGroup>
        <FilterGroup legend="Loại"><div className={s.radios}>{requestTypes.map((type) =>
          <label key={type}><input type="checkbox" checked={types.includes(type)} onChange={(event) => narrow<readonly RequestType[]>(setTypes)(event.target.checked ? [...types, type] : types.filter((item) => item !== type))} />{typeLabel[type]}</label>)}</div></FilterGroup>
        <FilterGroup legend="Nhân viên"><div className={s.search}><InterfaceIcon name="search" className="size-4" />
          <input type="search" aria-label="Tìm nhân viên" placeholder="Tên, mã hoặc SĐT" maxLength={100} value={term} onChange={(event) => { setTerm(event.target.value); setPage(1); setTicked(new Set()); }} /></div></FilterGroup>
        <TimeRangeFilter legend="Thời gian" value={time} onChange={narrow<TimeRangeValue>(setTime)} />
      </aside>
      <section className={s.main} aria-label="Danh sách yêu cầu">
        <ErrorNotice error={call.error} />
        {awaiting && chosen.length > 0 && <div role="group" aria-label="Duyệt hàng loạt" className={styles.results}>
          <div className="flex flex-wrap items-center gap-3"><strong>Đã chọn {chosen.length} yêu cầu</strong>
            <Button className="w-auto" disabled={call.pending} onClick={() => void decide(chosen, true)}>Duyệt đã chọn</Button>
            <Button className="w-auto" variant="secondary" disabled={call.pending} onClick={() => void decide(chosen, false)}>Từ chối đã chọn</Button></div></div>}
        {outcomes && outcomes.length > 0 && <div className={styles.results} role="status">
          <strong>{outcomes.length} yêu cầu chưa xử lý được</strong>
          <ul>{outcomes.map((item) => <li key={item.id} className={styles.fail}>{nameOf(item.id)}: {item.message}</li>)}</ul></div>}
        <div className={s.scroller}>
          {list.error ? <ListStateMessage error={list.error} onRetry={list.reload} retryLabel="Tải lại" />
            : list.loading && !list.data ? <Skeleton />
            : !rows.length ? <div className={s.empty}>{hasFilter ? "Không có yêu cầu phù hợp bộ lọc." : awaiting ? "Không có yêu cầu nào đang chờ duyệt." : "Chưa có yêu cầu nào ở trạng thái này."}</div>
            : <table className={`${listStyles.table} ${s.table}`}><thead><tr>
              <th scope="col" className={styles.checkCol}>{awaiting && <input type="checkbox" aria-label="Chọn tất cả yêu cầu trong trang" checked={allVisible} onChange={(event) => setTicked((value) => { const next = new Set(value); for (const row of visible) { if (event.target.checked) next.add(row.id); else next.delete(row.id); } return next; })} />}</th>
              <th scope="col">Thời gian gửi</th><th scope="col">Nhân viên</th><th scope="col">Loại</th><th scope="col">Nội dung</th><th scope="col">{awaiting ? "Xác nhận" : "Trạng thái"}</th></tr></thead>
              <tbody>{visible.map((row) => {
                const [day, clock] = viDateTime(row.sentAt).split(" ");
                return <tr key={row.id}>
                  <td className={styles.checkCol}>{awaiting && <input type="checkbox" aria-label={`Chọn yêu cầu của ${row.employeeName}`} checked={ticked.has(row.id)} disabled={call.pending} onChange={(event) => toggle(row.id, event.target.checked)} />}</td>
                  <td><div className={s.stack}><span>{day}</span><small>{clock}</small></div></td>
                  <td><div className={s.stack}><strong>{row.employeeName}</strong><small>{[row.phoneNumber, row.employeeCode].filter(Boolean).join(" · ") || "—"}</small></div></td>
                  <td>{typeLabel[row.type]}</td>
                  <td className={s.wrap}><Content row={row} /></td>
                  <td>{awaiting ? <div className={s.confirm}>
                    <button type="button" className={`${s.iconButton} ${s.danger}`} aria-label={`Từ chối yêu cầu của ${row.employeeName}`} disabled={call.pending} onClick={() => void decide([row], false)}><span aria-hidden="true">⊘</span></button>
                    <button type="button" className={`${s.iconButton} ${s.accept}`} aria-label={`Duyệt yêu cầu của ${row.employeeName}`} disabled={call.pending} onClick={() => void decide([row], true)}><span aria-hidden="true">✓</span></button></div>
                    : <div className={s.stack}><strong>{row.status}</strong>{row.reviewedAt && <small>{viDateTime(row.reviewedAt)}</small>}</div>}</td>
                </tr>;
              })}</tbody></table>}
        </div>
        {!!rows.length && <ManagementPagination page={current} pageSize={pageSize} total={rows.length} unit="yêu cầu" pageSizes={[10, 30, 50]} disabled={list.loading}
          onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />}
      </section>
    </div>
    {confirmation.dialog}
    <div className={s.footer}><div /><Button className="w-auto" onClick={onClose}>Xong</Button></div>
  </Dialog>;
}
