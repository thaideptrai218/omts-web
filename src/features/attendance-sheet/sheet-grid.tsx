"use client";
import { EmployeeTypeBadge } from "@/features/employee-api/employee-type-badge";
import type { SheetCard, SheetEmployee } from "./contracts";
import { cardMethods, cardsOn, congText, dayAndMonth, dayNumber,dayOf, hoursText, initials, isLeave, statusLabel, timeOf, timesText, weekdayOf } from "./model";
import styles from "./attendance-sheet.module.css";

export type CardHandlers = Readonly<{
  /** Opens the dialog of a card (or toggles it in selecting mode). */
  onOpen(employee: SheetEmployee, card: SheetCard): void;
  onPlan(planId: string): void;
  selecting: boolean;
  selected: ReadonlySet<string>;
  today: string;
}>;

function Avatar({ employee }: { employee: SheetEmployee }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small avatar from the employee's own photo
  return <span className={styles.avatar} aria-hidden="true">{employee.photoUrl ? <img src={employee.photoUrl} alt="" /> : initials(employee.name)}</span>;
}

function WhoCell({ employee }: { employee: SheetEmployee }) {
  return <th scope="row" className={styles.who}><div className={styles.person}><Avatar employee={employee} />
    <div className={styles.personText}><strong title={employee.name}>{employee.name}</strong>
      <small>{employee.code ?? "—"} <EmployeeTypeBadge type={employee.type} showLabel /></small></div></div></th>;
}

function TotalCell({ employee, compact }: { employee: SheetEmployee; compact?: boolean }) {
  return <td className={styles.total}><strong>{congText(employee.cong)} công</strong>{!compact && <div className={styles.muted}>{hoursText(employee.hours)}</div>}{compact && <small className={styles.muted}> · {hoursText(employee.hours)}</small>}</td>;
}

function Card({ employee, card, handlers }: { employee: SheetEmployee; card: SheetCard; handlers: CardHandlers }) {
  const { selecting, selected, today } = handlers;
  const future = card.date > today, leave = isLeave(card.status), on = selected.has(card.key);
  const disabled = selecting && future;
  const methods = leave ? "" : cardMethods(card);
  const label = `${statusLabel[card.status]}: ${employee.name}${card.planCode ? `, ${card.planCode}` : ""} ngày ${card.date}${methods ? `, ${methods}` : ""}${card.suspicious ? ", nghi vấn" : ""}`;
  return <div className={styles.card} data-status={card.status} data-selected={on || undefined}>
    {card.planId && card.planCode && <button type="button" className={styles.code} onClick={() => handlers.onPlan(card.planId!)}>{card.planCode}</button>}
    <button type="button" className={styles.cardBody} aria-label={label} aria-pressed={selecting ? on : undefined} disabled={disabled} onClick={() => handlers.onOpen(employee, card)}>
      <span>{[card.job || (card.planId ? "" : "Chấm công"), card.raftCode].filter(Boolean).join(" · ")}</span>
      {leave ? <span>{statusLabel[card.status]}{card.substituteName ? ` · thay: ${card.substituteName}` : ""}</span>
        : <span className={styles.times}>{card.status === "Upcoming" && !card.checkInAt ? timesTextPlanned(card) : timesText(card)}</span>}
      {!leave && card.status === "Complete" && <span className={styles.cong}>{congText(card.cong)} công</span>}
      {!leave && card.status !== "Complete" && card.status !== "Upcoming" && <span>{statusLabel[card.status]}</span>}
      {(methods || card.suspicious) && <span className={styles.meta}>{methods && <span className={styles.method}>{methods}</span>}
        {card.suspicious && <b className={styles.suspect} title="Có lần quét QR bị từ chối trong kế hoạch này; bấm để xem bằng chứng">Nghi vấn</b>}</span>}
    </button>
    {selecting && !disabled && <input type="checkbox" className={styles.pick} tabIndex={-1} aria-hidden="true" checked={on} readOnly />}
  </div>;
}

const timesTextPlanned = (card: SheetCard) => `${timeOf(card.plannedStart) || "--:--"} – ${timeOf(card.plannedEnd) || "--:--"}`;

/** Day and week: one column per day, a card per plan of the person. */
export function DayGrid({ mode, days, employees, handlers }: { mode: "day" | "week"; days: readonly string[]; employees: readonly SheetEmployee[]; handlers: CardHandlers }) {
  return <table className={styles.grid} data-mode={mode}>
    <caption className="sr-only">Bảng chấm công theo nhân viên</caption>
    <thead><tr>
      <th scope="col" className={styles.who}>Nhân viên</th>
      {days.map((day) => <th key={day} scope="col" data-today={day === handlers.today || undefined} data-weekend={["Thứ Bảy", "Chủ nhật"].includes(weekdayOf(day)) || undefined}>{weekdayOf(day)} <strong>({dayAndMonth(day)})</strong></th>)}
      <th scope="col" className={styles.total}>Tổng</th>
    </tr></thead>
    <tbody>{employees.map((employee) => <tr key={employee.id}>
      <WhoCell employee={employee} />
      {days.map((day) => <td key={day}><div className={styles.cards}>{cardsOn(employee, day).map((card) => <Card key={card.key} employee={employee} card={card} handlers={handlers} />)}</div></td>)}
      <TotalCell employee={employee} />
    </tr>)}</tbody>
  </table>;
}

/** Month: one small cell a day with only the công of the day, coloured by the status of the day. */
export function MonthGrid({ days, employees, handlers }: { days: readonly string[]; employees: readonly SheetEmployee[]; handlers: CardHandlers }) {
  return <table className={styles.grid} data-mode="month">
    <caption className="sr-only">Bảng chấm công theo tháng</caption>
    <thead><tr>
      <th scope="col" className={styles.who}>Nhân viên</th>
      {days.map((day) => <th key={day} scope="col" title={weekdayOf(day)} data-today={day === handlers.today || undefined} data-weekend={["Thứ Bảy", "Chủ nhật"].includes(weekdayOf(day)) || undefined}>{dayNumber(day)}</th>)}
      <th scope="col" className={styles.total}>Tổng</th>
    </tr></thead>
    <tbody>{employees.map((employee) => <tr key={employee.id}>
      <WhoCell employee={employee} />
      {days.map((day) => {
        const entry = dayOf(employee, day);
        if (!entry?.status) return <td key={day} />;
        const first = entry.cards[0];
        const text = entry.status === "Complete" ? congText(entry.cong) : isLeave(entry.status) ? "N" : entry.status === "Missing" ? "!" : entry.status === "NotChecked" ? "?" : "·";
        const suspicious = entry.cards.some((card) => card.suspicious);
        const title = `${employee.name} · ${day}: ${statusLabel[entry.status]}${entry.cards.length > 1 ? ` (${entry.cards.length} kế hoạch)` : first?.planCode ? ` · ${first.planCode}` : ""}${suspicious ? " · nghi vấn" : ""}`;
        return <td key={day}><button type="button" className={styles.dayCell} data-status={entry.status} data-suspicious={suspicious || undefined} title={title} aria-label={title} onClick={() => handlers.onOpen(employee, first)}>{text}</button></td>;
      })}
      <TotalCell employee={employee} compact />
    </tr>)}</tbody>
  </table>;
}
