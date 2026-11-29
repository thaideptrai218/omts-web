"use client";
import { useCallback, useMemo, useState } from "react";
import { FilterGroup } from "@/components/ui/management-screen/management-layout";
import { ListStateMessage, Subtabs } from "@/components/ui/management-screen/management-table";
import { TimeRangeFilter } from "@/components/ui/management-screen/time-range-filter";
import { allTime, type TimeRangeValue } from "@/components/ui/management-screen/time-range-model";
import { SelectBox } from "@/components/ui/select-box";
import { cycleHistory } from "@/features/cycles-api/contracts";
import { readCycles } from "@/features/cycles-api/repository";
import { useStickyRemote } from "@/features/farming-management/use-sticky-remote";
import { usePlanAccess } from "@/features/harvest-plans/plan-access";
import { Skeleton } from "@/features/operations/ui";
import { usePlanRights } from "@/features/work-day-plans/use-plan-rights";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { RaftHistoryHarvest } from "./raft-history-harvest";
import type { CycleSpan, HistoryKind } from "./raft-history-model";
import { RaftHistorySeeding } from "./raft-history-seeding";
import type { RaftDetail } from "./raft-model";

const labels: Record<HistoryKind, string> = { seeding: "Thả giống", harvest: "Thu hoạch" };
const railSelect = "h-[30px] w-full rounded-md border border-border-strong bg-surface px-2 text-[13px]";

/**
 * "Thả giống & Thu hoạch": every seeding session and harvest lot of the raft across its cycles, read-only (a session or a lot is recorded from its plan, and corrected in the popup it opens).
 * The cycle and the time range filter both subtabs; `kinds` are the subtabs the account may read.
 */
export function RaftHistoryTab({ raft, zoneId, kinds, initialKind }: { raft: RaftDetail; zoneId: string; kinds: readonly HistoryKind[]; /** The subtab a link asked for (`?tab=seeding` or `?tab=harvest`). */ initialKind?: HistoryKind }) {
  const history = useStickyRemote(useCallback((signal: AbortSignal) => readCycles({ action: "history", raftId: raft.id }, cycleHistory, signal), [raft.id]));
  const [kind, setKind] = useState<HistoryKind>(initialKind && kinds.includes(initialKind) ? initialKind : kinds[0]), [cycleId, setCycleId] = useState(""), [time, setTime] = useState<TimeRangeValue>(allTime);
  const planRights = usePlanRights(), harvestPlanAccess = usePlanAccess();
  const cycles = useMemo<CycleSpan[]>(() => (history.data ?? []).map(({ id, startDate, closeDate }) => ({ id, startDate, closeDate })).sort((a, b) => b.startDate.localeCompare(a.startDate)), [history.data]);
  const range = useMemo(() => ({ from: time.from, to: time.to }), [time.from, time.to]);
  const cycle = cycles.find(item => item.id === cycleId);
  if (history.loading && !history.data) return <Skeleton />;
  if (!history.data) return <ListStateMessage error={history.error ?? "Không tải được chu kỳ của bè."} onRetry={history.reload} retryLabel="Tải lại" />;
  const active = kinds.includes(kind) ? kind : kinds[0], prefix = `raft-history-${raft.id}`;
  return <>
    <div className="mb-3 flex flex-wrap items-start gap-x-6 gap-y-3">
      <div className="w-full min-w-0 sm:w-60"><FilterGroup legend="Chu kỳ">
        <SelectBox aria-label="Lọc theo chu kỳ" className={railSelect} value={cycleId} onChange={event => setCycleId(event.target.value)}>
          <option value="">Tất cả chu kỳ</option>
          {cycles.map(item => <option key={item.id} value={item.id}>{`Từ ${formatVietnameseDate(item.startDate)}${item.closeDate ? ` đến ${formatVietnameseDate(item.closeDate)}` : " · đang nuôi"}`}</option>)}
        </SelectBox></FilterGroup></div>
      <div className="w-full min-w-0 sm:w-60"><TimeRangeFilter legend={active === "seeding" ? "Ngày thả giống" : "Ngày thu hoạch"} value={time} onChange={setTime} /></div>
    </div>
    <Subtabs<HistoryKind> label="Thả giống và thu hoạch" tabs={kinds.map(key => ({ key, label: labels[key] }))} value={active} idPrefix={prefix} onChange={setKind} />
    <div role="tabpanel" id={`${prefix}-panel-${active}`} aria-labelledby={`${prefix}-tab-${active}`} tabIndex={0} className="mt-3 min-w-0">
      {active === "seeding"
        ? <RaftHistorySeeding key={`${cycleId}|${time.from}|${time.to}`} zoneId={zoneId} raftId={raft.id} cycles={cycles} cycleId={cycleId} range={range} canReadPlans={planRights.can("View", zoneId)} />
        : <RaftHistoryHarvest key={`${cycleId}|${time.from}|${time.to}`} raftId={raft.id} cycle={cycle} range={range} canReadPlans={harvestPlanAccess.view && planRights.can("View", zoneId)} />}
    </div>
  </>;
}
