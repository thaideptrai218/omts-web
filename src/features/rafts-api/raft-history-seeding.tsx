"use client";
import { useCallback, useMemo, useState } from "react";
import { ListStateMessage, ManagementPagination, SortableHeader, type SortState } from "@/components/ui/management-screen/management-table";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { seedingList } from "@/features/cultivation-api/seeding-contracts";
import { seedRepo } from "@/features/cultivation-api/records-shared";
import { SeedingRecordDialog } from "@/features/cultivation-api/seeding-record-dialog";
import styles from "@/features/farming-management/farming-management.module.css";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { fmt } from "@/features/purchase-documents/document-parts";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { inRange, laneText, peopleText, seedingWhen, seedSourceText, sortSeeding, type CycleSpan, type DateRange, type SeedingRecord } from "./raft-history-model";
import { seedingPlans, type PlanMap } from "./raft-history-plans";

type Row = { record: SeedingRecord; cycleId: string; cycleStart: string; nurseryCode: string | null; unit: string };
const noPlans: PlanMap = new Map();

/**
 * "Thả giống" of the raft: the seeding sessions of the chosen cycle, or of every cycle of the raft. Each cycle is read through the seeding door (its list carries the sessions); the time range and the
 * paging run here. A session opens in `SeedingRecordDialog`; its plan code opens the plan. A cycle that cannot be read is named above the table and the others still show.
 */
export function RaftHistorySeeding({ zoneId, raftId, cycles, cycleId, range, canReadPlans }: { zoneId: string; raftId: string; cycles: readonly CycleSpan[]; cycleId: string; range: DateRange; canReadPlans: boolean }) {
  const asked = useMemo(() => cycleId ? cycles.filter(cycle => cycle.id === cycleId) : cycles, [cycles, cycleId]);
  const remote = useRemote(useCallback(async (signal: AbortSignal) => {
    const answers = await Promise.all(asked.map(async cycle => ({ cycle, result: await seedRepo.read("list", { id: cycle.id, zoneId }, seedingList, signal) })));
    const rows: Row[] = [], failed: string[] = [];
    let firstError: Extract<WorkspaceResult<never>, { status: "error" }> | undefined;
    for (const { cycle, result } of answers) {
      if (result.status !== "success") { failed.push(formatVietnameseDate(cycle.startDate)); firstError ??= result; continue; }
      const nursery = result.data.nurseryBatchId ? result.data.nurseryCode ?? "Đợt ươm" : null;
      for (const record of result.data.records) rows.push({ record, cycleId: cycle.id, cycleStart: cycle.startDate, nurseryCode: nursery, unit: nursery ? "mảnh" : record.seedLot.unit });
    }
    if (firstError && failed.length === answers.length) return firstError;
    return { status: "success" as const, data: { rows, failed } };
  }, [asked, zoneId]));
  const [sort, setSort] = useState<SortState>({ key: "date", direction: "desc" }), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10);
  const [viewing, setViewing] = useState<Row>(), [planId, setPlanId] = useState<string>();
  const rows = useMemo(() => sortSeeding<Row>((remote.data?.rows ?? []).filter(row => inRange(row.record.seedingDate, range)), sort.direction), [remote.data, range, sort.direction]);
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize))), shown = useMemo(() => rows.slice((current - 1) * pageSize, current * pageSize), [rows, current, pageSize]);
  const plans = useRemote(useCallback(async (signal: AbortSignal) => ({ status: "success" as const, data: canReadPlans && shown.length ? await seedingPlans(zoneId, raftId, shown.map(row => row.record), signal).catch(() => noPlans) : noPlans }), [canReadPlans, shown, zoneId, raftId]));
  if (remote.loading) return <Skeleton />;
  if (remote.error || !remote.data) return <ListStateMessage error={remote.error ?? "Không tải được lịch sử thả giống."} onRetry={remote.reload} retryLabel="Tải lại" />;
  const filtered = range.from !== "" || range.to !== "" || !!cycleId;
  // "4 lần thả · 12.000 con": the quantity is added up per unit (a nursery cycle counts mảnh, a seed lot its own unit).
  const perUnit = [...rows.reduce((sum, row) => sum.set(row.unit, (sum.get(row.unit) ?? 0) + row.record.quantity), new Map<string, number>())].map(([unit, quantity]) => `${fmt(quantity)}${unit ? ` ${unit}` : ""}`);
  return <>
    {rows.length > 0 && <p className={styles.hint} aria-live="polite">{[`${fmt(rows.length)} lần thả`, ...perUnit].join(" · ")}</p>}
    {!!remote.data.failed.length && <p role="alert" className={styles.hint}>Không tải được các chu kỳ bắt đầu ngày {remote.data.failed.join(", ")}. <button type="button" className={styles.link} onClick={remote.reload}>Tải lại</button></p>}
    {rows.length === 0 ? <p className={styles.hint}>{filtered ? "Không có lần thả giống trong bộ lọc này." : "Bè chưa có lần thả giống."}</p>
      : <><div className="overflow-x-auto"><table className={styles.subTable}><thead><tr>
        <SortableHeader label="Thời gian" sortKey="date" sort={sort} onSort={next => { setSort(next); setPage(1); }} />
        <th scope="col">Chu kỳ</th><th scope="col">Lô giống</th><th scope="col" className="text-right">Số lượng</th><th scope="col">Làn</th><th scope="col">Kế hoạch</th><th scope="col">Người tham gia</th>
      </tr></thead><tbody>{shown.map(row => {
        const plan = plans.data?.get(row.record.id), label = formatVietnameseDate(row.record.seedingDate);
        return <OpenableTableRow key={row.record.id} onOpen={() => setViewing(row)}>
          <td className="whitespace-nowrap"><button type="button" className={styles.link} aria-label={`Xem lần thả giống ngày ${label}`} onClick={() => setViewing(row)}>{seedingWhen(row.record)}</button></td>
          <td className="whitespace-nowrap">Từ {formatVietnameseDate(row.cycleStart)}</td>
          <td className="whitespace-nowrap">{seedSourceText(row.record, row.nurseryCode)}</td>
          <td className="whitespace-nowrap text-right tabular-nums">{fmt(row.record.quantity)}{row.unit ? ` ${row.unit}` : ""}</td>
          <td>{laneText(row.record.laneNumbers, row.record.lanePercents) || "—"}</td>
          <td className="whitespace-nowrap">{plan ? <button type="button" className={styles.link} aria-label={`Mở kế hoạch ${plan.code}`} onClick={() => setPlanId(plan.id)}>{plan.code}</button> : <span className="text-text-muted">{canReadPlans && plans.loading ? "…" : "—"}</span>}</td>
          <td>{peopleText(row.record.crew)}</td>
        </OpenableTableRow>;
      })}</tbody></table></div>
        <ManagementPagination page={current} pageSize={pageSize} total={rows.length} unit="lần thả giống" onPage={setPage} onPageSize={size => { setPageSize(size); setPage(1); }} /></>}
    {viewing && <SeedingRecordDialog recordId={viewing.record.id} zoneId={zoneId} raftId={raftId} cycleId={viewing.cycleId} onClose={() => setViewing(undefined)} onChanged={remote.refresh} />}
    {planId && <WorkDayPlanDialog planId={planId} onClose={() => setPlanId(undefined)} onChanged={() => { plans.refresh(); remote.refresh(); }} />}
  </>;
}
