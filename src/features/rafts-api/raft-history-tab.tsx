"use client";
import { useCallback, useMemo, useState } from "react";
import { FilterGroup, FilterPills } from "@/components/ui/management-screen/management-layout";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import { allTime, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { SelectBox } from "@/components/ui/select-box";
import { cycleHistory } from "@/features/cycles-api/contracts";
import { readCycles } from "@/features/cycles-api/repository";
import { useStickyRemote } from "@/features/farming-management/use-sticky-remote";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import { lotStatusIds } from "@/features/harvest-lots/contracts";
import { lotStatusLabel } from "@/features/harvest-lots/lot-labels";
import { Skeleton } from "@/features/operations/ui";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { RaftHistoryHarvest } from "./raft-history-harvest";
import type { CycleSpan, HistoryKind } from "./raft-history-model";
import { RaftHistorySeeding } from "./raft-history-seeding";
import type { RaftDetail } from "./raft-model";

const railSelect = "h-[30px] w-full rounded-md border border-border-strong bg-surface px-2 text-[13px]";
/** The lot states a raft's harvest can be narrowed to, in the order of a lot's life. */
const lotStatusOptions = lotStatusIds.map(id => [String(id), lotStatusLabel[id]] as const);

/**
 * "Thả giống" or "Thu hoạch" of the raft (one tab each): every seeding session or harvest lot of the raft across its cycles, read-only (a session or a lot is recorded from its plan and corrected in the popup it opens).
 * The filters sit in one row above the table: the cycle (the running one until the user picks another), the time range and, for harvest, the lot state. Each tab keeps its own filters.
 */
export function RaftHistoryTab({ raft, zoneId, kind }: { raft: RaftDetail; zoneId: string; kind: HistoryKind }) {
  const history = useStickyRemote(useCallback((signal: AbortSignal) => readCycles({ action: "history", raftId: raft.id }, cycleHistory, signal), [raft.id]));
  const [picked, setCycleId] = useState<string>(), [time, setTime] = useState<TimeRangeValue>(allTime), [lotStatus, setLotStatus] = useState("");
  const planRights = usePlanRights(), harvestPlanAccess = usePlanAccess();
  const cycles = useMemo<CycleSpan[]>(() => (history.data ?? []).map(({ id, startDate, closeDate }) => ({ id, startDate, closeDate })).sort((a, b) => b.startDate.localeCompare(a.startDate)), [history.data]);
  // Until the user picks one, the running cycle is shown (or every cycle when none is running).
  const cycleId = picked ?? cycles.find(item => !item.closeDate)?.id ?? "";
  const range = useMemo(() => ({ from: time.from, to: time.to }), [time.from, time.to]);
  const cycle = cycles.find(item => item.id === cycleId);
  if (history.loading && !history.data) return <Skeleton />;
  if (!history.data) return <ListStateMessage error={history.error ?? "Không tải được chu kỳ của bè."} onRetry={history.reload} retryLabel="Tải lại" />;
  const seeding = kind === "seeding", filterKey = `${cycleId}|${time.from}|${time.to}|${lotStatus}`;
  return <>
    <div className="mb-3 flex flex-wrap items-end gap-x-4 gap-y-2" role="group" aria-label={seeding ? "Bộ lọc thả giống" : "Bộ lọc thu hoạch"}>
      <div className="w-full min-w-0 sm:w-56"><FilterGroup legend="Chu kỳ">
        <SelectBox aria-label="Lọc theo chu kỳ" className={railSelect} value={cycleId} onChange={event => setCycleId(event.target.value)}>
          <option value="">Tất cả chu kỳ</option>
          {cycles.map(item => <option key={item.id} value={item.id}>{item.closeDate ? `Từ ${formatVietnameseDate(item.startDate)} đến ${formatVietnameseDate(item.closeDate)}` : `Đang nuôi (từ ${formatVietnameseDate(item.startDate)})`}</option>)}
        </SelectBox></FilterGroup></div>
      <div className="w-full min-w-0 sm:w-56"><TimeRangeFilter legend={seeding ? "Ngày thả giống" : "Ngày thu hoạch"} value={time} onChange={setTime} /></div>
      {!seeding && <div className="min-w-0"><FilterPills legend="Trạng thái lô" name={`raft-lot-status-${raft.id}`} value={lotStatus} options={lotStatusOptions} onChange={setLotStatus} /></div>}
    </div>
    <div className="min-w-0">
      {seeding
        ? <RaftHistorySeeding key={filterKey} zoneId={zoneId} raftId={raft.id} cycles={cycles} cycleId={cycleId} range={range} canReadPlans={planRights.can("View", zoneId)} />
        : <RaftHistoryHarvest key={filterKey} raftId={raft.id} cycle={cycle} range={range} statusId={lotStatus} canReadPlans={harvestPlanAccess.view && planRights.can("View", zoneId)} />}
    </div>
  </>;
}
