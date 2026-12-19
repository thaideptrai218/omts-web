"use client";
import type { MouseEvent } from "react";
import { EmployeeTypeBadge } from "@/features/employee-api/employee-type-badge";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { planKindLabel } from "@/features/work-day-plans/plan-model";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { cellAccessibleName, orderPeople, personDayPlans, weekdayLabels, type NameOrder, type ScheduleCell, type SchedulePerson } from "./schedule-model";
import styles from "./work-schedule.module.css";

export const cellKey = (cell: ScheduleCell) => `${cell.person.id}:${cell.day}`;

/**
 * "Theo nhân viên": a row for each person, a column for each day. A cell shows the plans the person is invited to or confirmed on (a click opens the plan); an empty cell of a day
 * that is not past is a button: it opens the plans of the day to invite the person into, or, while "Chọn nhiều ô" is on (or with Ctrl/Shift), it selects the cell.
 */
export function PersonBoard({ days, people, plans, today, canInvite, selecting, selected, nameOrder, onNameOrder, onCell, onOpenPlan }: {
  days: readonly string[]; people: readonly SchedulePerson[]; plans: readonly WorkDayPlan[]; today: string; canInvite: boolean; selecting: boolean; selected: ReadonlySet<string>;
  nameOrder: NameOrder; onNameOrder(next: NameOrder): void;
  onCell(cell: ScheduleCell, element: HTMLElement, toggle: boolean): void; onOpenPlan(plan: WorkDayPlan): void;
}) {
  const ascending = nameOrder === "asc";
  return <div className={styles.scroller} tabIndex={0} role="region" aria-label="Lịch làm việc theo nhân viên">
    <table className={styles.grid}>
      <caption className="sr-only">Kế hoạch của từng nhân viên từ {formatVietnameseDate(days[0])} đến {formatVietnameseDate(days[6])}</caption>
      <thead><tr><th scope="col" aria-sort={ascending ? "ascending" : "descending"}>
        <button type="button" className={styles.sort} aria-label={`Nhân viên, tên đang xếp ${ascending ? "A đến Z" : "Z đến A"}. Bấm để xếp ${ascending ? "Z đến A" : "A đến Z"}`}
          onClick={() => onNameOrder(ascending ? "desc" : "asc")}>Nhân viên<span aria-hidden="true">{ascending ? "↑" : "↓"}</span></button>
      </th>{days.map((day, index) => <th scope="col" key={day} aria-current={day === today ? "date" : undefined}>
        {weekdayLabels[index]}<span className={styles.date}>{formatVietnameseDate(day)}</span></th>)}</tr></thead>
      <tbody>
        {orderPeople(people, nameOrder).map((person) => <tr key={person.id}>
          <th scope="row">{person.name}<EmployeeTypeBadge type={person.kind} className="ml-1.5" />{person.code && <small className={styles.date}>{person.code}</small>}</th>
          {days.map((day, index) => {
            const here = personDayPlans(person.id, day, plans), cell = { person, day }, past = day < today, chosen = selected.has(cellKey(cell));
            return <td key={day} data-past={past || undefined} data-selected={chosen || undefined}>
              {here.length ? <div className={styles.cellPlans}>{here.map((plan) => {
                const invited = plan.members?.find((member) => member.employeeId === person.id)?.state === "Invited";
                return <button key={plan.id} type="button" className={styles.chip} data-status={plan.status} data-invited={invited || undefined} aria-label={`${person.name}, ${weekdayLabels[index]} ${formatVietnameseDate(day)}: ${plan.code}, ${planKindLabel(plan)}${invited ? ", đã mời" : ""}`}
                  onClick={() => onOpenPlan(plan)}>{plan.code} · {planKindLabel(plan)}{invited && <small> · đã mời</small>}</button>;
              })}</div>
                : <button type="button" className={styles.cell} disabled={!canInvite || past} aria-pressed={selecting || chosen ? chosen : undefined}
                  aria-label={cellAccessibleName(person.name, weekdayLabels[index], formatVietnameseDate(day), [])}
                  onClick={(event: MouseEvent<HTMLButtonElement>) => onCell(cell, event.currentTarget, selecting || event.ctrlKey || event.metaKey || event.shiftKey)}>
                  <span className={styles.empty}>{chosen ? "✓" : "—"}</span>
                </button>}
            </td>;
          })}
        </tr>)}
        {!people.length && <tr><td colSpan={8}>Chưa có nhân viên hoặc kế hoạch trong vùng này.</td></tr>}
      </tbody>
    </table>
  </div>;
}
