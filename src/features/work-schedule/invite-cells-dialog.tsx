"use client";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { managementStyles } from "@/components/ui/management-screen/management-table";
import { useToast } from "@/components/ui/toast-provider";
import { ErrorNotice, Select, useRemote } from "@/features/operations/ui";
import { deadlineChoices, type DeadlineMinutes } from "@/features/work-day-plans/contracts";
import { WorkDayPlanDialog } from "@/features/work-day-plans/plan-dialog";
import { planError, planRepository } from "@/features/work-day-plans/repository";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { dayOptionText } from "./day-options-popover";
import type { ScheduleCell } from "./schedule-model";
import styles from "@/features/work-day-plans/work-day-plans.module.css";

/** Selected cells grouped by day, in date order: the people of each day are invited into one plan of that day. */
export function groupCellsByDay(cells: readonly ScheduleCell[]) {
  const days = new Map<string, ScheduleCell["person"][]>();
  for (const cell of cells) days.set(cell.day, [...(days.get(cell.day) ?? []), cell.person]);
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, people]) => ({ day, people }));
}

function DayGroup({ day, people, zoneIds, canCreate, choice, error, done, onChoice, onCreate }: {
  day: string; people: ScheduleCell["person"][]; zoneIds: readonly string[]; canCreate: boolean; choice: string; error?: string; done: boolean;
  onChoice(planId: string): void; onCreate(): void;
}) {
  const options = useRemote(useCallback((signal: AbortSignal) => planRepository.dayOptions(day, zoneIds, signal), [day, zoneIds]));
  return <section className={styles.dayGroup} aria-label={`Ngày ${formatVietnameseDate(day)}`}>
    <header><strong>{formatVietnameseDate(day)}</strong><span className={styles.muted}>{people.map((person) => person.name).join(", ")}</span></header>
    {done ? <p className={styles.muted} role="status">Đã mời.</p> : <>
      <Select label="Kế hoạch" value={choice} disabled={options.loading} onChange={(event) => onChoice(event.target.value)}>
        <option value="">{options.loading ? "Đang tải kế hoạch…" : "Chọn kế hoạch của ngày này"}</option>
        {options.data?.map((plan) => <option key={plan.id} value={plan.id} disabled={plan.staffing.full}>{dayOptionText(plan)}{plan.staffing.full ? " (đã đủ người)" : ""}</option>)}
      </Select>
      <ErrorNotice error={error ?? options.error} />
      {canCreate && <button type="button" className="w-fit text-left text-sm text-primary underline" onClick={onCreate}>+ Tạo kế hoạch</button>}
    </>}
  </section>;
}

/** "Mời vào kế hoạch": every selected cell (person x day) is invited in one go, a plan chosen (or made) for each day. */
export function InviteCellsDialog({ cells, zoneIds, canCreate, onClose, onDone }: { cells: readonly ScheduleCell[]; zoneIds: readonly string[]; canCreate: boolean; onClose(): void; onDone(): void }) {
  const { notify } = useToast();
  const groups = useMemo(() => groupCellsByDay(cells), [cells]);
  const [choices, setChoices] = useState<Record<string, string>>({}), [errors, setErrors] = useState<Record<string, string>>({}), [done, setDone] = useState<ReadonlySet<string>>(new Set());
  // A plan made from a group is listed by remounting the group: its plans are read again.
  const [versions, setVersions] = useState<Record<string, number>>({}), [creating, setCreating] = useState<string>(), [deadline, setDeadline] = useState<DeadlineMinutes>(30), [pending, setPending] = useState(false);
  const ready = groups.filter((group) => !done.has(group.day));

  async function invite() {
    setPending(true); setErrors({});
    const finished = new Set(done), failed: Record<string, string> = {};
    let invited = 0;
    for (const group of ready) {
      const planId = choices[group.day];
      if (!planId) { failed[group.day] = "Chọn kế hoạch cho ngày này."; continue; }
      const result = await planRepository.invite(planId, group.people.map((person) => person.id), deadline).catch(() => undefined);
      if (result?.status === "success") { finished.add(group.day); invited += group.people.length; } else failed[group.day] = result ? planError(result) : "Chưa kết nối được dịch vụ. Hãy thử lại.";
    }
    setPending(false); setDone(finished); setErrors(failed);
    if (invited) notify({ tone: "success", title: `Đã mời ${invited} lượt nhân viên vào kế hoạch.` });
    if (!Object.keys(failed).length) onDone();
  }

  return <Dialog open size="lg" dismissible={!pending} title="Mời vào kế hoạch" onOpenChange={(open) => { if (!open) onClose(); }}>
    <div className={managementStyles.theme}>
      <p className="mb-2 text-sm text-text-muted">{cells.length} ô đã chọn. Mỗi ngày chọn một kế hoạch (hoặc tạo kế hoạch mới) để mời những người của ngày đó vào.</p>
      {groups.map((group) => <DayGroup key={`${group.day}:${versions[group.day] ?? 0}`} day={group.day} people={group.people} zoneIds={zoneIds} canCreate={canCreate} choice={choices[group.day] ?? ""} error={errors[group.day]}
        done={done.has(group.day)} onChoice={(planId) => setChoices((current) => ({ ...current, [group.day]: planId }))} onCreate={() => setCreating(group.day)} />)}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div className={styles.deadline}><Select label="Hạn trả lời" value={String(deadline)} onChange={(event) => setDeadline(Number(event.target.value) as DeadlineMinutes)}>{deadlineChoices.map((minutes) => <option key={minutes} value={minutes}>{minutes} phút</option>)}</Select></div>
        <div className="flex gap-3"><Button className="w-auto" variant="secondary" disabled={pending} onClick={onClose}>Đóng</Button>
          <Button className="w-auto" isPending={pending} disabled={!ready.length} onClick={() => void invite()}>Mời</Button></div>
      </div>
    </div>
    {creating && <WorkDayPlanDialog defaults={{ date: creating }} onClose={() => setCreating(undefined)}
      onChanged={(plan, created) => { if (!created) return; setChoices((current) => ({ ...current, [creating]: plan.id })); setVersions((current) => ({ ...current, [creating]: (current[creating] ?? 0) + 1 })); }} />}
  </Dialog>;
}
