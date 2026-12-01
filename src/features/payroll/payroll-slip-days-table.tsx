"use client";
import { useState } from "react";
import { Money } from "@/features/operations/ui";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { SlipDay, SlipDayJob } from "./contracts";
import { PayrollDataTable, type DataColumn } from "./payroll-data-table";
import { formatClock, formatHours, formatShifts, jobRatesHref } from "./payroll-model";
import { dayFilters, dayStatusInfo, daysSummary, filterDays, isPaidDay, needsAttendanceFix, type DayFilter } from "./payroll-slip-days-model";
import type { AttendanceTarget } from "./payroll-finalize-problems";
import s from "./payroll-screen.module.css";

/** A row of the table: one job of a day, or the day alone when it has no job; only the first row of a day carries the day's own cells. */
type Row = { id: string; day: SlipDay; job?: SlipDayJob; first: boolean };
const rowsOf = (days: readonly SlipDay[]): Row[] => days.flatMap((day) => {
  const jobs = day.jobs ?? [];
  return jobs.length ? jobs.map((job, index): Row => ({ id: `${day.date}-${index}`, day, job, first: index === 0 })) : [{ id: day.date, day, first: true }];
});

/**
 * "Chấm công chi tiết" of a payslip: every day of the pay period (a day without a plan is "Không có lịch"), with the rafts, the check-in/out, hours, shifts, the rate and the amount of each job
 * and the status of the day in the colours of the attendance sheet. A day short of a check-in/out gets "Sửa chấm công" (`onFix`), a job without a rate "Đặt đơn giá". The total under the table
 * is of the whole period, whatever the filter shows. `fixed` = "employeeId|day" already corrected from here.
 */
export function PayrollSlipDaysTable({ employeeId, days, fixed, onFix }: { employeeId: string; days: readonly SlipDay[]; fixed: ReadonlySet<string>; onFix(target: AttendanceTarget): void }) {
  const [filter, setFilter] = useState<DayFilter>("work");
  const shown = filterDays(days, filter), summary = daysSummary(days);
  const columns: DataColumn<Row>[] = [
    { key: "date", label: "Ngày", render: (row) => row.first ? formatVietnameseDate(row.day.date) : "" },
    { key: "raft", label: "Bè", render: (row) => row.job?.raftCodes || (row.first && row.day.raftCodes) || "—" },
    { key: "job", label: "Loại việc", render: (row) => row.job?.jobName ?? "—" },
    { key: "time", label: "Vào - ra", render: (row) => !row.first ? "" : row.day.checkInAt ? `${formatClock(row.day.checkInAt)} - ${formatClock(row.day.checkOutAt) || "…"}` : "—" },
    { key: "hours", label: "Giờ công", right: true, render: (row) => row.job ? formatHours(row.job.hours) : row.day.hours ? formatHours(row.day.hours) : "—" },
    { key: "shifts", label: "Số công", right: true, render: (row) => row.job ? (row.job.kind === "Hourly" ? "—" : formatShifts(row.job.shifts)) : row.day.status === "BelowThreshold" ? formatShifts(row.day.shifts ?? 0) : "—" },
    { key: "rate", label: "Đơn giá", right: true, render: (row) => !row.job ? "—" : row.job.unrated ? <a className={s.link} href={jobRatesHref(row.job.jobName)}>Đặt đơn giá</a> : <><Money value={row.job.rate} />{row.job.kind === "Hourly" ? "/giờ" : "/công"}</> },
    { key: "amount", label: "Thành tiền", right: true, render: (row) => {
      const value = row.job ? row.job.amount : row.first ? row.day.amount ?? 0 : undefined;
      return value === undefined ? "" : isPaidDay(row.day) ? <Money value={value} /> : <span className={s.mutedAmount} data-testid="unpaid-amount"><Money value={value} /></span>;
    } },
    { key: "status", label: "Trạng thái", render: (row) => {
      if (!row.first) return "";
      const info = dayStatusInfo(row.day), key = `${employeeId}|${row.day.date}`;
      return <span className={s.dayStatusCell}>
        <span className={s.dayStatus} title={info.hint || undefined}><i className={s.dayDot} data-tone={info.tone} aria-hidden="true" />{info.label}</span>
        {needsAttendanceFix(row.day) && <button type="button" className={s.link} onClick={() => onFix({ employeeId, employeeName: "", day: row.day.date })}>
          {fixed.has(key) ? "Đã sửa, sửa lại" : "Sửa chấm công"}<span className="sr-only"> {formatVietnameseDate(row.day.date)}</span></button>}
      </span>;
    } },
  ];
  return <>
    <div className={s.dayFilter} role="group" aria-label="Lọc ngày">
      {dayFilters.map((item) => <button key={item.key} type="button" className={s.dayFilterButton} aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>{item.label}</button>)}
    </div>
    <PayrollDataTable caption="Chấm công chi tiết" columns={columns} rows={rowsOf(shown)} emptyText="Không có ngày nào phù hợp." />
    <p className={s.daysTotal} data-testid="slip-days-total"><span>Tổng: {summary.text}</span><strong><Money value={summary.amount} /></strong></p>
  </>;
}
