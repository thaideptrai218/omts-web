"use client";
import Link from "next/link";
import { LockNowButton } from "@/features/work-day-plans/lock-now-button";
import { CrewAttendanceButton, useCrewAttendanceActions } from "./record-crew-attendance-actions";
import type { OpenAttendanceEmployee } from "./record-crew-attendance";

/** The attendance sheet on one person, so nobody has to open it and search for them. */
export const attendanceSheetHref = (employee: Pick<OpenAttendanceEmployee, "code" | "name">, day?: string) => `/work/attendance-sheet?search=${encodeURIComponent(employee.code || employee.name)}${day ? `&date=${day.slice(0, 10)}` : ""}`;

/**
 * Why a record cannot be completed yet, shown before any click: each employee still at work, with "Ghi vào làm / Ghi ra về" right here
 * (today's assignment and the Attendance grant of its zone) and a link to their row of the attendance sheet for anything else.
 */
export function CrewOpenNotice({ employees, day, isOwner, onRecorded }: { employees: readonly OpenAttendanceEmployee[]; /** The day of the record: the sheet opens on that week. */ day?: string; isOwner: boolean; onRecorded(): void }) {
  const actions = useCrewAttendanceActions(onRecorded);
  return <div role="status" className="mb-3 space-y-1 text-sm">
    <p className="m-0 text-warning">Còn {employees.length} nhân viên chưa chấm công vào.{isOwner ? " Bạn vẫn có thể hoàn tất kèm lý do." : " Hãy chấm công cho họ trước khi hoàn tất."}</p>
    <ul className="m-0 list-none space-y-1 p-0">{employees.map(item => <li key={item.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{item.name} <small className="text-text-muted">({item.checkedIn ? "đang làm" : "chưa vào làm"})</small></span>
      <CrewAttendanceButton employeeId={item.id} name={item.name} checkedIn={item.checkedIn} actions={actions} />
      <Link className="text-primary underline" href={attendanceSheetHref(item, day)}>Mở bảng chấm công</Link>
    </li>)}</ul>
    {actions.error && <p role="alert" className="m-0 text-danger">{actions.error}</p>}
    {actions.lock && <LockNowButton {...actions.lock} onLocked={actions.clear} />}
  </div>;
}
