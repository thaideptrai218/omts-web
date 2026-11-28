"use client";
import { useMemo, useState, type ReactNode } from "react";
import { z } from "zod";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { CycleStartAction } from "@/features/cycles-api/cycle-start-action";
import { cycleStateOf } from "@/features/cycles-api/cycle-model";
import { Skeleton, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { PlanChooserDialog } from "@/features/work-day-plans/plan-chooser-dialog";
import { planRepository } from "@/features/work-day-plans/repository";
import { zoneCycle } from "./contracts";
import { seedingList } from "./records-contracts";
import { SeedingForm } from "./records-seeding-form";
import { cycleRepo, seedRepo, useAllowed } from "./records-shared";

/**
 * "Ghi nhận thả giống", the one way to record a new seeding session, from the raft's Thả giống panel, the journey of a raft, or a plan. A seeding is recorded only from a work-day plan, so it first picks
 * the plan (the open plans of the raft; with `plan` given, as from the plan's own "Ghi nhận" tab, it is already chosen) and then opens the usual form on it. Corrections of a saved session stay on the
 * Thả giống screen.
 */
export function SeedingRecordEntry({ zoneId, raftId, plan: given, onClose, onSaved }: { zoneId: string; raftId?: string; plan?: WorkDayPlan; onClose(): void; onSaved(): void }) {
  const [plan, setPlan] = useState(given);
  return plan ? <SeedingFromPlan plan={plan} onClose={onClose} onSaved={onSaved} />
    : <PlanChooserDialog kind="Seeding" zoneIds={[zoneId]} raftId={raftId} onPick={setPlan} onClose={onClose} />;
}

/**
 * The seeding form of a chosen plan: the raft of the plan is checked with the rules of the plan form (a seed lot to hang and a lane to seed), its open cycle and the figures of its seeding are read,
 * then the usual form opens with the plan chosen. A raft that cannot be seeded says why in plain words; a raft without an open cycle offers to start one.
 */
function SeedingFromPlan({ plan, onClose, onSaved }: { plan: WorkDayPlan; onClose(): void; onSaved(): void }) {
  const zoneId = plan.zone.id, raftId = plan.raft?.id ?? "";
  const allowed = useAllowed("seeding", zoneId);
  // Who may record may not hold the right to plan: then the check is unknown and the form's own rules and the API decide.
  const options = useRemote(useMemo(() => (signal: AbortSignal) => planRepository.seedingOptions(zoneId, plan.workDate, signal), [zoneId, plan.workDate]));
  const rows = useRemote(useMemo(() => (signal: AbortSignal) => cycleRepo.read("list", { zoneId }, z.array(zoneCycle), signal), [zoneId]));
  const row = rows.data?.find((item) => item.raftId === raftId);
  const open = row?.cycle && cycleStateOf(row) === "open" ? row.cycle : undefined;
  const list = useRemote(useMemo(() => (signal: AbortSignal) => open ? seedRepo.read("list", { id: open.id, zoneId }, seedingList, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [open, zoneId]));
  const shell = (body: ReactNode) => <Dialog open title="Ghi nhận thả giống" onOpenChange={(next) => { if (!next) onClose(); }}>{body}</Dialog>;
  if (options.loading || rows.loading || (open && list.loading)) return shell(<Skeleton />);
  if (rows.error || list.error) return shell(<ListStateMessage error={rows.error ?? list.error ?? ""} onRetry={rows.error ? rows.reload : list.reload} retryLabel="Tải lại" />);
  const checked = options.data?.rafts.find((item) => item.id === raftId);
  if (checked && !checked.canSeed) return shell(<ListStateMessage error={checked.reason ?? "Bè này chưa thả giống được."} />);
  if (options.data && !options.data.hasSeedLots && !open) return shell(<ListStateMessage error="Vùng chưa có lô giống. Cần một đợt ươm đã xong còn giống trong vùng trước khi thả giống." />);
  if (!open || !list.data) return shell(<div className="grid gap-3 p-1 text-sm">
    <p>Bè chưa có chu kỳ nuôi đang mở nên chưa thể ghi nhận thả giống. Hãy bắt đầu chu kỳ nuôi từ một đợt ươm đã xong, rồi ghi nhận.</p>
    {row && <div><CycleStartAction row={row} zoneId={zoneId} zoneLabel={`${plan.zone.code} · ${plan.zone.name}`} canCreate variant="button" onStarted={() => rows.reload()} /></div>}
  </div>);
  return <SeedingForm zoneId={zoneId} raftId={raftId} cycleId={open.id} cycleStartDate={open.startDate} data={list.data} record={null} fromPlan={plan} allowed={allowed} onClose={onClose} onSaved={onSaved} />;
}
