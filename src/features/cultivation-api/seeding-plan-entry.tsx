"use client";
import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { z } from "zod";
import { Dialog } from "@/components/ui/dialog";
import { ListStateMessage } from "@/components/ui/management-screen/management-table";
import { cycleStateOf } from "@/features/cycles-api/cycle-model";
import { Skeleton, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { PlanChooserDialog } from "@/features/work-day-plans/plan-chooser-dialog";
import { zoneCycle } from "./contracts";
import { seedingList } from "./records-contracts";
import { SeedingForm } from "./records-seeding-form";
import { cycleRepo, seedRepo, useAllowed } from "./records-shared";

type FormProps = ComponentProps<typeof SeedingForm>;

/**
 * "Ghi nhận thả giống" of a raft with its cycle at hand: a seeding is recorded only from a work-day plan, so the plans of the raft are offered first and the usual form opens on the chosen one.
 * Without a plan to choose the dialog says "Cần kế hoạch ngày làm" and links to the calendar.
 */
export function NewSeedingEntry({ onClose, ...form }: Omit<FormProps, "record" | "fromPlan">) {
  const [plan, setPlan] = useState<WorkDayPlan>();
  return plan ? <SeedingForm {...form} record={null} fromPlan={plan} onClose={onClose} />
    : <PlanChooserDialog kind="Seeding" zoneIds={[form.zoneId]} raftId={form.raftId} onPick={setPlan} onClose={onClose} />;
}

/**
 * The seeding form of a plan that is open in its own dialog (tab "Ghi nhận"): the cycle of the plan's raft and the figures of its seeding are read first, then the usual form opens with the plan
 * chosen. A raft without an open cycle cannot be seeded, and says so.
 */
export function SeedingFromPlan({ plan, onClose, onSaved }: { plan: WorkDayPlan; onClose(): void; onSaved(): void }) {
  const zoneId = plan.zone.id, raftId = plan.raft?.id ?? "";
  const allowed = useAllowed("seeding", zoneId);
  const rows = useRemote(useMemo(() => (signal: AbortSignal) => cycleRepo.read("list", { zoneId }, z.array(zoneCycle), signal), [zoneId]));
  const row = rows.data?.find((item) => item.raftId === raftId);
  const open = row?.cycle && cycleStateOf(row) === "open" ? row.cycle : undefined;
  const list = useRemote(useMemo(() => (signal: AbortSignal) => open ? seedRepo.read("list", { id: open.id, zoneId }, seedingList, signal) : Promise.resolve({ status: "success" as const, data: undefined }), [open, zoneId]));
  const shell = (body: ReactNode) => <Dialog open title="Ghi nhận thả giống" onOpenChange={(next) => { if (!next) onClose(); }}>{body}</Dialog>;
  if (rows.loading || (open && list.loading)) return shell(<Skeleton />);
  if (rows.error || list.error) return shell(<ListStateMessage error={rows.error ?? list.error ?? ""} onRetry={rows.error ? rows.reload : list.reload} retryLabel="Tải lại" />);
  if (!open || !list.data) return shell(<ListStateMessage error="Bè chưa có chu kỳ nuôi đang mở nên chưa thể ghi nhận thả giống. Hãy bắt đầu chu kỳ nuôi ở màn Thả giống trước." />);
  return <SeedingForm zoneId={zoneId} raftId={raftId} cycleId={open.id} cycleStartDate={open.startDate} data={list.data} record={null} fromPlan={plan} allowed={allowed} onClose={onClose} onSaved={onSaved} />;
}
