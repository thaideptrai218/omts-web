"use client";
import { useCallback, useMemo, useState } from "react";
import { ListStateMessage, ManagementPagination, SortableHeader, type SortState } from "@/components/ui/management-screen/management-table";
import { OpenableTableRow } from "@/components/ui/openable-table-row";
import { HarvestLotDialog } from "@/features/cultivation-api/harvest-lot-dialog";
import styles from "@/features/farming-management/farming-management.module.css";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import type { LotPage, LotRow } from "@/features/harvest-lots/contracts";
import { LotStatus } from "@/features/harvest-lots/lot-labels";
import { lotRepository } from "@/features/harvest-lots/repository";
import { PlanRefLink } from "@/features/harvest-plans/plan-ref-link";
import { useStickyRemote } from "@/features/farming-management/use-sticky-remote";
import { Skeleton, useRemote } from "@/features/operations/ui";
import { fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { harvestWindow, laneText, type CycleSpan, type DateRange } from "./raft-history-model";
import { harvestPlans, type PlanMap } from "./raft-history-plans";

const noPlans: PlanMap = new Map();

/**
 * "Thu hoạch" of the raft: its harvest lots, newest first, read page by page from the Lô thu hoạch list (raft, days of the chosen cycle narrowed by the time range). The list does not carry the lanes or the
 * work-day plan of a lot, so the lots of the page are read for their lanes, and the KHT of each for its plan (the KNL of the raft). A lot opens in the lot popup; the KNL code opens the plan.
 * The parent keys this component by cycle and range, so a change of filter starts again on page 1.
 */
export function RaftHistoryHarvest({ raftId, cycle, range, statusId = "", canReadPlans }: { raftId: string; cycle?: CycleSpan; range: DateRange; /** A lot state id, or empty for every state. */ statusId?: string; canReadPlans: boolean }) {
  const window = useMemo(() => harvestWindow(range, cycle), [range, cycle]);
  const [sort, setSort] = useState<SortState>({ key: "harvestedAt", direction: "desc" }), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10);
  const [viewing, setViewing] = useState<LotRow>(), [planId, setPlanId] = useState<string>();
  const lots = useStickyRemote(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<LotPage | undefined>> => {
    if (window.empty) return { status: "success", data: undefined };
    const query = Object.fromEntries(Object.entries({ raftId, statusId, from: window.from, to: window.to, sort: sort.key, desc: String(sort.direction === "desc"), page: String(page), pageSize: String(pageSize) }).filter(([, value]) => value !== ""));
    return lotRepository.list(query, signal);
  }, [raftId, statusId, window, sort, page, pageSize]));
  const items = useMemo(() => lots.data?.items ?? [], [lots.data]);
  const lanes = useRemote(useCallback(async (signal: AbortSignal) => {
    const found = new Map<string, string>();
    await Promise.all(items.map(async lot => {
      const result = await lotRepository.detail(lot.id, lot.zoneId, signal).catch(() => undefined);
      if (result?.status === "success") found.set(lot.id, laneText(result.data.laneNumbers, result.data.lanePercents));
    }));
    return { status: "success" as const, data: found as ReadonlyMap<string, string> };
  }, [items]));
  const plans = useRemote(useCallback(async (signal: AbortSignal) => ({ status: "success" as const, data: canReadPlans && items.length ? await harvestPlans(items, signal).catch(() => noPlans) : noPlans }), [canReadPlans, items]));
  if (lots.loading && !lots.data) return <Skeleton />;
  if (lots.error || (!lots.data && !window.empty)) return <ListStateMessage error={lots.error ?? "Không tải được lịch sử thu hoạch."} onRetry={lots.reload} retryLabel="Tải lại" />;
  const filtered = range.from !== "" || range.to !== "" || !!cycle || !!statusId, total = lots.data?.total ?? 0, totals = lots.data?.totals;
  return <>
    {total > 0 && totals && <p className={styles.hint} aria-live="polite">{`${fmt(total)} lô · ${fmt(totals.cageCount)} lồng · ${fmt(totals.weighedKg)} kg đã cân · đã bán ${fmt(totals.soldKg)} kg`}</p>}
    {total === 0 ? <p className={styles.hint}>{filtered ? "Không có lô thu hoạch trong bộ lọc này." : "Bè chưa có lô thu hoạch."}</p>
      : <><div className="overflow-x-auto" aria-busy={lots.loading}><table className={styles.subTable}><thead><tr>
        <SortableHeader label="Thời gian" sortKey="harvestedAt" sort={sort} onSort={next => { setSort(next); setPage(1); }} />
        <th scope="col">Mã lô</th><th scope="col">Làn</th><th scope="col" className="text-right">Lồng / kg</th><th scope="col">KHT / KNL</th><th scope="col" className="text-right">Đã bán (kg)</th><th scope="col">Trạng thái</th>
      </tr></thead><tbody>{items.map(lot => {
        const plan = plans.data?.get(lot.id);
        return <OpenableTableRow key={lot.id} onOpen={() => setViewing(lot)}>
          <td className="whitespace-nowrap">{viDateTime(lot.harvestedAt)}</td>
          <td className="whitespace-nowrap"><button type="button" className={`${styles.link} font-mono tabular-nums`} aria-label={`Xem lô thu hoạch ${lot.lotCode}`} onClick={() => setViewing(lot)}>{lot.lotCode}</button></td>
          <td>{lanes.data?.get(lot.id) || <span className="text-text-muted">{lanes.loading ? "…" : "—"}</span>}</td>
          <td className="whitespace-nowrap text-right tabular-nums">{fmt(lot.cageCount)} lồng / {lot.weighedKg == null ? <span className="text-text-muted">chờ cân</span> : `${fmt(lot.weighedKg)} kg`}</td>
          <td className="whitespace-nowrap">
            <div>{lot.harvestPlan ? <PlanRefLink className={styles.link} code={lot.harvestPlan.code} /> : <span className="text-text-muted">Không có KHT</span>}</div>
            <div>{plan ? <button type="button" className={styles.link} aria-label={`Mở kế hoạch ${plan.code}`} onClick={() => setPlanId(plan.id)}>{plan.code}</button> : <span className="text-text-muted">{canReadPlans && lot.harvestPlan && plans.loading ? "…" : "—"}</span>}</div>
          </td>
          <td className="whitespace-nowrap text-right tabular-nums">{fmt(lot.figures.soldKg)}</td>
          <td><LotStatus statusId={lot.statusId} status={lot.status} /></td>
        </OpenableTableRow>;
      })}</tbody></table></div>
        <ManagementPagination page={lots.data?.page ?? page} pageSize={pageSize} total={total} unit="lô thu hoạch" disabled={lots.loading} onPage={setPage} onPageSize={size => { setPageSize(size); setPage(1); }} /></>}
    {viewing && <HarvestLotDialog id={viewing.id} zoneId={viewing.zoneId} onClose={() => setViewing(undefined)} onSaved={lots.reload} />}
    {planId && <WorkDayPlanDialog planId={planId} onClose={() => setPlanId(undefined)} onChanged={plans.refresh} />}
  </>;
}
