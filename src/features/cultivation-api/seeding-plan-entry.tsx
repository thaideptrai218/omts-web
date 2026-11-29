"use client";
import { useMemo, type ReactNode } from "react";
import { z } from "zod";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { cycleProgress } from "@/features/cycles-api/contracts";
import { cycleStateOf } from "@/features/cycles-api/cycle-model";
import { readCycles } from "@/features/cycles-api/repository";
import { Skeleton, businessToday, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { planRepository } from "@/features/work-day-plans/repository";
import { zoneCycle } from "./contracts";
import { seedingList } from "./records-contracts";
import { SeedingForm } from "./records-seeding-form";
import { cycleRepo, seedRepo, useAllowed } from "./records-shared";

type SeedingData = z.infer<typeof seedingList>;

/**
 * "Ghi nhận thả giống", the one way to record a new seeding session: from the plan's own "Ghi nhận" tab (a raft only plans seeding). Corrections of a saved session stay on the Thả giống screen.
 *
 * The raft of the plan is checked with the rules of the plan form (a batch to hang and a lane to seed), then the usual form opens locked to the plan: the source batch (read from the options with what is
 * free of it for this plan), the day, the person in charge and the crew are the plan's. A raft with an open cycle is read with its seeding figures; a raft without one is read by its lanes, and the
 * save opens the cycle of the batch's oyster kind. A raft that cannot be seeded says why in plain words.
 */
export function SeedingRecordEntry({ plan, onClose, onSaved }: { plan: WorkDayPlan; onClose(): void; onSaved(): void }) {
  const zoneId = plan.zone.id, raftId = plan.raft?.id ?? "";
  const allowed = useAllowed("seeding", zoneId);
  // Who may record may not hold the right to plan: then the check is unknown and the form's own rules and the API decide.
  const options = useRemote(useMemo(() => (signal: AbortSignal) => planRepository.seedingOptions(zoneId, plan.workDate, signal, plan.id), [zoneId, plan.workDate, plan.id]));
  const rows = useRemote(useMemo(() => (signal: AbortSignal) => cycleRepo.read("list", { zoneId }, z.array(zoneCycle), signal), [zoneId]));
  const row = rows.data?.find((item) => item.raftId === raftId);
  const open = row?.cycle && cycleStateOf(row) === "open" ? row.cycle : undefined;
  const list = useRemote(useMemo(() => (signal: AbortSignal) => open ? seedRepo.read("list", { id: open.id, zoneId }, seedingList, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [open, zoneId]));
  // No open cycle yet: the lanes of the raft as they are today (the cycle is opened by the save itself).
  const lanes = useRemote(useMemo(() => (signal: AbortSignal) => !rows.loading && !open && raftId ? readCycles({ action: "progress", raftId, date: businessToday() }, cycleProgress, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [rows.loading, open, raftId]));
  const shell = (body: ReactNode) => <Dialog open title="Ghi nhận thả giống" onOpenChange={(next) => { if (!next) onClose(); }}>{body}</Dialog>;
  if (options.loading || rows.loading || (open && list.loading) || (!open && lanes.loading)) return shell(<Skeleton />);
  if (rows.error || list.error || lanes.error) return shell(<ListStateMessage error={rows.error ?? list.error ?? lanes.error ?? ""} onRetry={rows.error ? rows.reload : list.error ? list.reload : lanes.reload} retryLabel="Tải lại" />);
  const checked = options.data?.rafts.find((item) => item.id === raftId);
  if (checked && !checked.canSeed) return shell(<ListStateMessage error={checked.reason ?? "Bè này chưa thả giống được."} />);
  if (options.data && !options.data.hasSeedLots && !open) return shell(<ListStateMessage error="Vùng chưa có lô giống. Cần một đợt ươm đã xong còn giống trong vùng trước khi thả giống." />);
  const batch = options.data?.batches.find((item) => item.id === plan.sourceNurseryBatch?.id);
  const source = { batchCode: plan.sourceNurseryBatch?.code ?? "", kindName: batch?.kindName ?? plan.product?.name, available: batch?.available };
  const data: SeedingData | undefined = list.data ?? (lanes.data ? freshRaftData(lanes.data) : undefined);
  if (!data) return shell(<ListStateMessage error="Không đọc được các làn của bè. Hãy tải lại." onRetry={lanes.reload} retryLabel="Tải lại" />);
  return <SeedingForm zoneId={zoneId} raftId={raftId} cycleId={open?.id} cycleStartDate={open?.startDate} data={data} record={null} fromPlan={plan} source={source} allowed={allowed} onClose={onClose} onSaved={onSaved} />;
}

/**
 * The seeding figures of a raft that has no cycle yet: every lane free to seed and nothing recorded. The form needs only the lanes and what can be recorded; the cycle itself does not exist
 * until the save opens it, so it carries no id or row version.
 */
function freshRaftData(progress: z.infer<typeof cycleProgress>): SeedingData {
  return {
    cycleId: "", raftId: progress.raftId, raftCode: progress.raftCode, seedingCompletedOn: null, laneCount: progress.lanes.length, seededCount: 0,
    notSeededLanes: progress.notSeededLanes, canRecord: true, canMarkComplete: false, records: [], lots: [], cycleRowVersion: "",
    lanes: progress.lanes.map((lane) => ({ ...lane, canSeed: true })),
  } as SeedingData;
}
