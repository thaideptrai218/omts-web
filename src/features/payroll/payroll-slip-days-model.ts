import type { SlipDay } from "./contracts";
import { formatHours, formatShifts } from "./payroll-model";

/** Colour family of a day status; the same family and colours as the legend of the attendance sheet (green Đủ vào-ra, yellow Chấm công thiếu, red Chưa chấm công, orange other to do, grey leave, faint no schedule). */
export type DayTone = "complete" | "missing" | "unchecked" | "todo" | "leave" | "none";
export type DayStatusInfo = { label: string; tone: DayTone; hint: string };

const known: Record<string, DayStatusInfo> = {
  Paid: { label: "Đủ vào-ra", tone: "complete", hint: "Có đủ giờ vào và giờ ra, ngày này được tính lương." },
  FixedSalary: { label: "Lương cố định", tone: "complete", hint: "Lương cố định theo tháng: chấm công của ngày này không tính thêm tiền." },
  Incomplete: { label: "Chấm công thiếu", tone: "missing", hint: "Thiếu giờ vào hoặc giờ ra nên chưa tính được lương. Sửa chấm công để tính." },
  NotCheckedIn: { label: "Chưa chấm công", tone: "unchecked", hint: "Có phân công làm việc nhưng chưa có chấm công nên chưa tính lương." },
  BelowThreshold: { label: "Dưới mức tính công", tone: "todo", hint: "Giờ làm chưa đạt mức tối thiểu để tính một công nên ngày này được 0 công." },
  Unrated: { label: "Chưa có đơn giá", tone: "todo", hint: "Loại việc này chưa có đơn giá nên chưa tính được tiền. Đặt đơn giá rồi tải lại bảng lương." },
  NoSetup: { label: "Chưa thiết lập lương", tone: "todo", hint: "Nhân viên chưa có thiết lập lương nên chưa tính được tiền." },
  LeaveExcused: { label: "Nghỉ có phép", tone: "leave", hint: "Nghỉ có phép, không tính lương." },
  LeaveUnexcused: { label: "Nghỉ không phép", tone: "leave", hint: "Nghỉ không phép, không tính lương." },
  NoSchedule: { label: "Không có lịch", tone: "none", hint: "Không có kế hoạch làm việc hay chấm công trong ngày này." },
};

/** Label, colour and explanation of a day status; a status this web does not know yet shows the API's own name as a to-do. */
export const dayStatusInfo = (day: Pick<SlipDay, "status" | "statusName">): DayStatusInfo =>
  known[day.status] ?? { label: day.statusName || day.status, tone: "todo", hint: "" };

const isLeave = (day: SlipDay) => day.status === "LeaveExcused" || day.status === "LeaveUnexcused";
/** A day that has something in it: planned, checked in, paid or a leave day (not a day without a schedule). */
export const hasWork = (day: SlipDay) => day.status !== "NoSchedule";
/** A day that adds money to the payslip. */
export const isPaidDay = (day: SlipDay) => (day.amount ?? 0) > 0;

export type DayFilter = "all" | "work" | "paid";
export const dayFilters: readonly { key: DayFilter; label: string }[] = [{ key: "all", label: "Tất cả" }, { key: "work", label: "Có việc" }, { key: "paid", label: "Có tính lương" }];
export const filterDays = (days: readonly SlipDay[], filter: DayFilter) => filter === "all" ? days : days.filter(filter === "work" ? hasWork : isPaidDay);

/** Days that need a fix of the attendance (the "Sửa chấm công" button). */
export const needsAttendanceFix = (day: SlipDay) => day.status === "Incomplete" || day.status === "NotCheckedIn";

/** The total line under the table: "8 công tính lương · 1 ngày 0 công · 1 ngày nghỉ" with the amount of the days. */
export function daysSummary(days: readonly SlipDay[]): { text: string; amount: number } {
  let shifts = 0, minutes = 0, zero = 0, leave = 0, amount = 0;
  for (const day of days) {
    amount += day.amount ?? 0;
    if (isLeave(day)) leave += 1;
    else if (day.status === "BelowThreshold") zero += 1;
    if (!isPaidDay(day)) continue;
    for (const job of day.jobs ?? []) { if (job.kind === "Hourly") minutes += job.minutes; else shifts += job.shifts; }
  }
  const parts = [
    shifts > 0 ? `${formatShifts(shifts)} tính lương` : "", minutes > 0 ? `${formatHours(minutes / 60)} tính lương` : "",
    zero > 0 ? `${zero} ngày 0 công` : "", leave > 0 ? `${leave} ngày nghỉ` : "",
  ].filter(Boolean);
  return { text: parts.length ? parts.join(" · ") : "Chưa có ngày tính lương", amount };
}
