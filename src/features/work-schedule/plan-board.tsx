"use client";
import { StatusPill } from "@/components/ui/management-page";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { groupByDay, peopleRatio, planKindLabel, planPlace, planTimeText, statusLabel, statusTone } from "@/features/work-day-plans/plan-model";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { weekdayLabels } from "./schedule-model";
import styles from "./work-schedule.module.css";

/** One plan of the week as a card: code, kind, raft or zone, time, people `present/needed`, and the status by colour and by its label. */
export function PlanCard({ plan, onOpen }: { plan: WorkDayPlan; onOpen(plan: WorkDayPlan): void }) {
  const label = `${plan.code}, ${planKindLabel(plan)}, ${planPlace(plan)}, ${planTimeText(plan)}, ${peopleRatio(plan.staffing)} người, ${statusLabel[plan.status]}`;
  return <button type="button" className={styles.card} data-status={plan.status} aria-label={label} onClick={() => onOpen(plan)}>
    <span className={styles.cardHead}><strong>{plan.code}</strong><span className={styles.ratio} data-full={plan.staffing.full || undefined}>{peopleRatio(plan.staffing)}</span></span>
    <span>{planKindLabel(plan)} · {planPlace(plan)}</span>
    <span className={styles.muted}>{planTimeText(plan)}</span>
    <StatusPill tone={statusTone[plan.status]}>{statusLabel[plan.status]}</StatusPill>
  </button>;
}

/** "Theo kế hoạch": the days of the week as columns of plan cards; "+" on a day makes a new Ươm or Thả plan (a Thu hoạch plan comes only from a KHT). */
export function PlanBoard({ days, plans, today, canCreate, onOpen, onAdd }: {
  days: readonly string[]; plans: readonly WorkDayPlan[]; today: string; canCreate: boolean; onOpen(plan: WorkDayPlan): void; onAdd(day: string): void;
}) {
  const byDay = groupByDay(plans);
  return <div className={styles.scroller} tabIndex={0} role="region" aria-label="Kế hoạch ngày làm theo tuần">
    <div className={styles.columns}>
      {days.map((day, index) => {
        const list = byDay.get(day) ?? [];
        return <section key={day} className={styles.column} aria-label={`${weekdayLabels[index]} ${formatVietnameseDate(day)}`} data-today={day === today || undefined} data-past={day < today || undefined}>
          <header className={styles.columnHead}>
            <span><strong>{weekdayLabels[index]}</strong><small className={styles.date}>{formatVietnameseDate(day)}</small></span>
            {canCreate && day >= today && <button type="button" className={styles.addButton} aria-label={`Thêm kế hoạch ngày ${formatVietnameseDate(day)}`} title="Thêm kế hoạch Ươm hoặc Thả giống" onClick={() => onAdd(day)}><InterfaceIcon name="add" className="size-4" /></button>}
          </header>
          <div className={styles.cards}>
            {list.map((plan) => <PlanCard key={plan.id} plan={plan} onOpen={onOpen} />)}
            {!list.length && <p className={styles.empty}>Chưa có kế hoạch</p>}
          </div>
        </section>;
      })}
    </div>
  </div>;
}
