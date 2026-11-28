"use client";
import { useSearchParams } from "next/navigation";
import { compressLaneNumbers } from "@/features/farming-management/lane-ranges";
import { Fragment, useMemo, useState } from "react";
import type { z } from "zod";
import Link from "next/link";
import { farmingReferenceHref } from "@/features/farming-management/farming-reference-href";
import { Button } from "@/components/ui/button";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import { DataTable, ErrorNotice, Paging, Skeleton, useRemote } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import flowStyles from "./cultivation-flow.module.css";
import * as c from "./records-contracts";
import { CompleteSeeding } from "./records-complete-seeding-dialog";
import { openCrewOf, useIsCooperativeOwner } from "./record-crew-attendance";
import { SeedingForm } from "./records-seeding-form";
import { NewSeedingEntry } from "./seeding-plan-entry";
import type { SortState } from "@/components/ui/management-screen/management-table";
import { seedingCompletionPrompt } from "./seeding-completion-prompt";
import { defaultSeedingSort, seedingRunningTotals, sortSeedingRecords } from "./seeding-records-sort";
import { SeedingRecordDetails } from "./seeding-record-details";
import { SeedingSummaryStrip } from "./seeding-summary-strip";
import { seedRepo, useAllowed } from "./records-shared";
import { DetailRow } from "@/components/ui/management-screen/detail-pane";

const n = (value: number) => value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
// Sort key of each heading (same order as the headings below): date, pieces/lot, lane, recorder, running total.
const nurserySortKeys = ["date", "pieces", "lane", "recorder", "total"], legacySortKeys = ["date", "lot", "lane", "pieces", "recorder"];

/** Seeding records of the raft's current cycle, per day, and the "mark seeding complete" action. */
export function SeedingPanel({ zoneId, raftId, cycleId, cycleStartDate }: { zoneId: string; raftId: string; cycleId: string; cycleStartDate?: string }) {
  const query = useSearchParams();
  const [expanded, setExpanded] = useState<string | undefined>(() => query.get("recordId") ?? undefined);
  const allowed = useAllowed("seeding", zoneId);
  const remote = useRemote(useMemo(() => (signal: AbortSignal) => seedRepo.read("list", { id: cycleId, zoneId }, c.seedingList, signal), [cycleId, zoneId]));
  const [selected, setSelected] = useState<z.infer<typeof c.seedingRecord> | null>();
  const [completing, setCompleting] = useState(false);
  const data = remote.data;
  const [page, setPage] = useState<number>(), [sort, setSort] = useState<SortState>(defaultSeedingSort);
  const totals = useMemo(() => seedingRunningTotals(data?.records ?? []), [data?.records]);
  const records = useMemo(() => sortSeedingRecords(data?.records ?? [], sort, totals), [data?.records, sort, totals]);
  const linkedPage = Math.max(1, Math.ceil((Math.max(0, records.findIndex(v => v.id === query.get("recordId"))) + 1) / 10));
  const currentPage = Math.min(page ?? linkedPage, Math.max(1, Math.ceil(records.length / 10)));
  const visible = records.slice((currentPage - 1) * 10, currentPage * 10);
  const fromNursery = !!data?.nurseryBatchId, completed = !!data?.seedingCompletedOn;
  // Nothing left to seed (nursed batch used up, or every seedable lane at 100%): ask for the completion and make its button the primary one.
  const isOwner = useIsCooperativeOwner(), crewOpen = openCrewOf(...(data?.records ?? []).map(record => record.crew));
  const canComplete = !!data?.canMarkComplete && allowed("Create"), completionPrompt = data && canComplete ? seedingCompletionPrompt(data) : null;
  // Beside "Ghi nhận thả giống": enabled once a record exists (completion does not need every lane at 100%); before that it stays disabled with a reason. Hidden when completed.
  const hasRecords = !!data?.records.length, showComplete = !!data && !completed && allowed("Create") && (canComplete || !hasRecords);
  const reload = () => { setSelected(undefined); remote.reload(); };
  // A new seeding goes through the work-day plan of the raft first; a correction opens the form on its record.
  const form = (record: z.infer<typeof c.seedingRecord> | null) => data && (record ? <SeedingForm zoneId={zoneId} raftId={raftId} cycleId={cycleId} cycleStartDate={cycleStartDate} data={data} record={record} allowed={allowed} onClose={() => setSelected(undefined)} onSaved={reload} />
    : <NewSeedingEntry zoneId={zoneId} raftId={raftId} cycleId={cycleId} cycleStartDate={cycleStartDate} data={data} allowed={allowed} onClose={() => setSelected(undefined)} onSaved={reload} />);
  const toggle = (id: string) => setExpanded(current => current === id ? undefined : id);
  return (
    <section className={flowStyles.recordsPanel}>
      <ErrorNotice error={remote.error} />
      <div className={flowStyles.panelHeading}>
        <div>
          <h3>Các lần thả giống</h3>
          <p>{data ? `${data.records.length} lần ghi nhận · ${data.seededCount}/${data.laneCount} làn đã thả giống` : "Theo dõi giống trong chu kỳ đang chọn"}</p>
        </div>
        {/* [Ghi nhận thả giống] [Hoàn tất thả giống] [Tải lại]: completing sits beside recording; when the prompt applies it becomes the primary action. */}
        <div className={flowStyles.actions}>
          {data?.canRecord && !completed && allowed("Create") && <Button type="button" variant={completionPrompt ? "secondary" : "primary"} disabled={remote.loading} onClick={() => setSelected(null)}>Ghi nhận thả giống</Button>}
          {showComplete && <Button type="button" variant={completionPrompt ? "primary" : "secondary"} className={completionPrompt ? "ring-2 ring-primary/40 ring-offset-2" : ""}
            disabled={remote.loading || !hasRecords || !!crewOpen && !isOwner} title={hasRecords ? crewOpen && !isOwner ? `Còn ${crewOpen.length} nhân viên chưa điểm danh ra về` : undefined : "Cần ít nhất một lần thả giống"} onClick={() => setCompleting(true)}>Hoàn tất thả giống</Button>}
          <Button type="button" variant="secondary" disabled={remote.loading} onClick={remote.reload}>Tải lại</Button>
        </div>
      </div>
      {remote.loading ? <Skeleton /> : data && <>
        <SeedingSummaryStrip data={data} />
        {completionPrompt && <p role="status" className="mb-3 rounded-control border border-success/30 bg-success/5 p-3 text-sm font-medium">{completionPrompt}</p>}
        <DataTable responsive headings={fromNursery ? ["Ngày thả", "Số mảnh (ước tính)", "Làn", "Người ghi nhận", "Tổng đã thả"] : ["Ngày thả", "Lô giống / nhà cung cấp", "Làn", "Số lượng", "Người ghi nhận"]} empty={!data.records.length}
          sort={{ state: sort, keys: fromNursery ? nurserySortKeys : legacySortKeys, onSort: next => { setSort(next); setPage(1); } }}>
          {visible.map(v => <Fragment key={v.id}>
            <OpenableTableRow data-selected={expanded === v.id || undefined} onOpen={() => toggle(v.id)}>
              <td data-label="Ngày thả">
                <button type="button" className={flowStyles.recordLink} aria-label={`Chi tiết thả giống ngày ${formatVietnameseDate(v.seedingDate)}`} aria-expanded={expanded === v.id} onClick={() => toggle(v.id)}>{formatVietnameseDate(v.seedingDate)}</button>
              </td>
              {fromNursery ? <>
                <td data-label="Số mảnh (ước tính)" className="whitespace-nowrap text-right tabular-nums">{n(v.quantity)}</td>
                <td data-label="Làn">{compressLaneNumbers(v.laneNumbers)}</td>
                <td data-label="Người ghi nhận">{v.recordedByName ?? "—"}</td>
                <td data-label="Tổng đã thả" className="whitespace-nowrap text-right tabular-nums">{n(totals.get(v.id) ?? v.quantity)}</td>
              </> : <>
                <td data-label="Lô giống / nhà cung cấp">
                  <Link href={farmingReferenceHref("seeding", { zoneId, raftId, cycleId, recordId: v.id })}>{v.seedLot.code}</Link>
                  <span className="block text-xs text-text-muted">{v.seedLot.supplierName}</span>
                </td>
                <td data-label="Làn">{compressLaneNumbers(v.laneNumbers)}</td>
                <td data-label="Số lượng" className="whitespace-nowrap text-right tabular-nums">{n(v.quantity)} {v.seedLot.unit}</td>
                <td data-label="Người ghi nhận">{v.recordedByName ?? "—"}</td>
              </>}
            </OpenableTableRow>
            {expanded === v.id && <DetailRow colSpan={5} className={flowStyles.recordDetailCell}>
              {selected?.id === v.id && !completed ? form(v)
                : <SeedingRecordDetails record={v} zoneId={zoneId} nurseryCode={data.nurseryBatchId ? data.nurseryCode ?? null : undefined} completed={completed} canAct={allowed("Edit") || allowed("Delete")} canEdit={allowed("Edit")} onEdit={() => setSelected(v)} onClose={() => setExpanded(undefined)} />}
            </DetailRow>}
          </Fragment>)}
        </DataTable>
        <div className={flowStyles.tablePaging}><Paging page={currentPage} total={data.records.length} pageSize={10} onChange={setPage} /></div>
        {fromNursery && !!data.records.length && <p className="mt-2 text-sm font-medium">Tổng cộng đã thả: {n(data.nurserySeeded ?? data.records.reduce((sum, v) => sum + v.quantity, 0))} mảnh (ước tính)</p>}
        {!fromNursery && <details className={flowStyles.lotSummary}>
          <summary>Tổng giống theo lô · {data.lots.length} lô</summary>
          <DataTable headings={["Lô giống", "Số lượng đã thả"]} empty={!data.lots.length}>
            {data.lots.map(v => <tr key={v.seedLotId}><td>{v.code}</td><td className="text-right tabular-nums">{n(v.quantity)} {v.unit}</td></tr>)}
          </DataTable>
        </details>}
        {selected === null && !completed && form(null)}
        {completing && !completed && <CompleteSeeding cycleId={cycleId} zoneId={zoneId} hasRecords={data.records.length > 0} openCrew={crewOpen} onClose={() => setCompleting(false)} onSaved={() => { setCompleting(false); remote.reload(); }} />}
      </>}
    </section>
  );
}
