"use client";
import { useState } from "react";
import { AttendanceCorrectionDialog } from "@/features/operations/workforce-correction-dialog";
import { formatVietnameseDate } from "@/shared/format/date-only";
import { salarySetupHref, type AttendanceTarget } from "./payroll-finalize-problems";
import { jobRatesHref } from "./payroll-model";
import s from "./payroll-screen.module.css";

/** What a payroll warning and a refusal to create a sheet have in common: who, which kind of gap, the days and the job it is about, and the API's sentence. */
export type PayWarning = { kind: string; employeeId?: string | null; employeeName?: string | null; dates?: readonly string[] | null; jobName?: string | null; message?: string | null };

const fallbackText: Record<string, string> = {
  IncompleteAttendance: "Thiếu giờ vào hoặc giờ ra", NoRate: "Chưa có đơn giá giờ", NoShiftRate: "Chưa có đơn giá công", NoSalarySetup: "Chưa thiết lập lương", BelowThreshold: "Giờ làm chưa đủ mức tính công",
};
const textOf = (item: PayWarning) => item.message || [item.employeeName, fallbackText[item.kind] ?? "Làm thiếu tiền lương", item.jobName ? `(${item.jobName})` : ""].filter(Boolean).join(": ").replace(": (", " (");

/**
 * One line per warning with the way to fix it: a missing check-in/out opens the correction of that employee and day, a missing salary setup links to the employee, a missing rate to the job
 * rates. `onFix` is given the day to correct; `fixed` = "employeeId|day" already corrected from here.
 */
export function PayrollWarningList({ items, fixed, onFix, label }: { items: readonly PayWarning[]; fixed: ReadonlySet<string>; onFix(target: AttendanceTarget): void; label: string }) {
  return <ul className={s.warnList} aria-label={label}>
    {items.map((item, index) => <li key={`${item.kind}-${item.employeeId ?? ""}-${item.jobName ?? ""}-${index}`}>
      <span>{textOf(item)}</span>
      {item.kind === "NoSalarySetup" && <a className={s.link} href={salarySetupHref(item.employeeId, item.employeeName ?? "")}>Thiết lập lương</a>}
      {(item.kind === "NoRate" || item.kind === "NoShiftRate") && <a className={s.link} href={jobRatesHref(item.jobName)}>Đặt đơn giá</a>}
      {item.kind === "IncompleteAttendance" && item.employeeId && item.dates?.map((day) => <button key={day} type="button" className={s.link}
        onClick={() => onFix({ employeeId: item.employeeId!, employeeName: item.employeeName ?? "", day })}>
        {fixed.has(`${item.employeeId}|${day}`) ? `Đã sửa ${formatVietnameseDate(day)}, sửa lại` : `Sửa chấm công ${formatVietnameseDate(day)}`}</button>)}
    </li>)}
  </ul>;
}

/** The list with its own correction dialog: for the places that have no dialog of their own (the strip of the sheet, the refusal of a new sheet). */
export function PayrollWarningFixer({ items, label }: { items: readonly PayWarning[]; label: string }) {
  const [fixing, setFixing] = useState<AttendanceTarget>(), [fixed, setFixed] = useState<ReadonlySet<string>>(new Set());
  return <>
    <PayrollWarningList items={items} fixed={fixed} onFix={setFixing} label={label} />
    {fixed.size > 0 && <p role="status" className={s.muted}>Đã sửa chấm công. Chọn Tải lại dữ liệu để cập nhật bảng lương.</p>}
    {fixing && <AttendanceCorrectionDialog employeeId={fixing.employeeId} day={fixing.day} onClose={() => setFixing(undefined)}
      onSaved={() => { setFixed((current) => new Set(current).add(`${fixing.employeeId}|${fixing.day}`)); setFixing(undefined); }} />}
  </>;
}

/** The orange strip under the code of a provisional sheet, above its tabs; nothing when no payslip is short of pay. */
export function PayrollWarningStrip({ warnings }: { warnings: readonly PayWarning[] | null | undefined }) {
  if (!warnings?.length) return null;
  return <div className={s.warnStrip} role="status" data-testid="payroll-warning-strip">
    <strong>⚠ {warnings.length} vấn đề làm thiếu tiền lương — sửa trước khi chốt</strong>
    <PayrollWarningFixer items={warnings} label="Vấn đề làm thiếu tiền lương" />
  </div>;
}
