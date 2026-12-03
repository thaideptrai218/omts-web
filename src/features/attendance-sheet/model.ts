import { shiftDay, weekDays, weekStart, weekdayLabels } from "@/features/work-schedule/schedule-model";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { SheetCard, SheetEmployee, SheetStatus } from "./contracts";

export type Period = "day" | "week" | "month";
export const periods: readonly { key: Period; label: string }[] = [{ key: "day", label: "Ngày" }, { key: "week", label: "Tuần" }, { key: "month", label: "Tháng" }];

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
const monthEnd = (day: string) => {
  const date = new Date(`${monthStart(day)}T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.toISOString().slice(0, 10);
};

/** The days the sheet shows for a period around `anchor`: one day, the week from Monday, or the calendar month. */
export function daysOf(period: Period, anchor: string): string[] {
  if (period === "day") return [anchor];
  if (period === "week") return weekDays(weekStart(anchor));
  const last = Number(monthEnd(anchor).slice(8));
  return Array.from({ length: last }, (_, index) => `${anchor.slice(0, 7)}-${String(index + 1).padStart(2, "0")}`);
}

export const rangeOf = (period: Period, anchor: string) => { const days = daysOf(period, anchor); return { from: days[0], to: days[days.length - 1], days }; };

/** The anchor one step before (-1) or after (+1): a day, seven days, or a month (the first of it). */
export function stepAnchor(period: Period, anchor: string, direction: -1 | 1): string {
  if (period === "day") return shiftDay(anchor, direction);
  if (period === "week") return shiftDay(anchor, 7 * direction);
  const date = new Date(`${monthStart(anchor)}T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + direction, 1);
  return date.toISOString().slice(0, 10);
}

export function rangeLabel(period: Period, anchor: string): string {
  const { from, to } = rangeOf(period, anchor);
  if (period === "day") return formatVietnameseDate(from);
  if (period === "week") return `${formatVietnameseDate(from)} – ${formatVietnameseDate(to)}`;
  return `Tháng ${Number(from.slice(5, 7))}/${from.slice(0, 4)}`;
}

/** "Thứ Hai" for a date. */
export const weekdayOf = (day: string) => weekdayLabels[(new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7];
export const dayNumber = (day: string) => String(Number(day.slice(8)));
/** "30/11" for a date. */
export const dayAndMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export const statusLabel: Record<SheetStatus, string> = {
  Complete: "Đủ vào-ra", Missing: "Chấm công thiếu", NotChecked: "Chưa chấm công", ExcusedLeave: "Nghỉ có phép", UnexcusedLeave: "Nghỉ không phép", Upcoming: "Sắp tới",
};
/** The legend: leave has one grey pill for both kinds. */
export const legend: readonly { status: SheetStatus; label: string }[] = [
  { status: "Complete", label: "Đủ vào-ra" }, { status: "Missing", label: "Chấm công thiếu" }, { status: "NotChecked", label: "Chưa chấm công" },
  { status: "ExcusedLeave", label: "Nghỉ có phép / không phép" }, { status: "Upcoming", label: "Sắp tới" },
];

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
export const congText = (value: number) => number.format(value);
export const hoursText = (hours: number) => `${number.format(hours)} giờ`;

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** The time of day (UTC+7) of an instant as "HH:mm". */
export const timeOf = (iso?: string | null) => iso ? clock.format(new Date(iso)) : "";
export const timesText = (card: Pick<SheetCard, "checkInAt" | "checkOutAt">) => `${timeOf(card.checkInAt) || "--:--"} – ${timeOf(card.checkOutAt) || "--:--"}`;

/** A card says "Nghỉ" in either way; the person shows no times then. */
export const isLeave = (status: SheetStatus) => status === "ExcusedLeave" || status === "UnexcusedLeave";

/** The cards a person has on a day. */
export const cardsOn = (employee: SheetEmployee, day: string): readonly SheetCard[] => employee.days.find((entry) => entry.date === day)?.cards ?? [];
export const dayOf = (employee: SheetEmployee, day: string) => employee.days.find((entry) => entry.date === day);

/** Employees whose name, code or phone has the text, ignoring case and Vietnamese accents; the backend filters too, this keeps the typing responsive. */
export const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

/** The initials of a name for the avatar. */
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((word) => word[0]?.toUpperCase() ?? "").join("");

/** The plan a card belongs to, as the card names it: "KNL000012 · Thu hoạch · B03". */
export const planTitle = (card: Pick<SheetCard, "planCode" | "job" | "raftCode">) => [card.planCode, card.job, card.raftCode].filter(Boolean).join(" · ");

/** The cards of a day of other plans the person is on (to move the rest of the day to). */
export const movableTo = (employee: SheetEmployee, card: SheetCard) => cardsOn(employee, card.date).filter((other) => other.planId && other.planId !== card.planId && !isLeave(other.status));

/** The reason is required when a time was typed that is neither the plan's nor the one already recorded. */
export function needsReason(card: Pick<SheetCard, "plannedStart" | "plannedEnd" | "checkInAt" | "checkOutAt">, checkIn: string, checkOut: string) {
  const differs = (value: string, planned?: string | null, recorded?: string | null) => !!value && value !== timeOf(planned) && value !== timeOf(recorded);
  return differs(checkIn, card.plannedStart, card.checkInAt) || differs(checkOut, card.plannedEnd, card.checkOutAt);
}

/** The kinds of status a filter can ask for; "leave" covers both kinds of nghỉ. The sheet's own "Sắp tới" is not a filter. */
export const filterStatuses = ["Complete", "Missing", "NotChecked", "Leave"] as const;
export type FilterStatus = (typeof filterStatuses)[number];
export const filterStatusLabel: Record<FilterStatus, string> = { Complete: "Đủ vào-ra", Missing: "Chấm công thiếu", NotChecked: "Chưa chấm công", Leave: "Nghỉ" };
/** Nội bộ = `Staff`, Thời vụ = `SeasonalWorker`. */
export type KindFilter = "all" | SheetEmployee["type"];
export const kindFilters: readonly { key: KindFilter; label: string }[] = [{ key: "all", label: "Tất cả" }, { key: "Staff", label: "Nội bộ" }, { key: "SeasonalWorker", label: "Thời vụ" }];
/** `suspiciousOnly` keeps the people with a "Nghi vấn" card in the period (a scan refused, then the time recorded some other way). */
export type SheetFilter = Readonly<{ kind: KindFilter; statuses: readonly FilterStatus[]; suspiciousOnly?: boolean }>;
export const noFilter: SheetFilter = { kind: "all", statuses: [], suspiciousOnly: false };

/** What the filter button shows: the chosen kind counts one, each ticked status one, "Chỉ có nghi vấn" one. */
export const filterCount = (filter: SheetFilter) => (filter.kind === "all" ? 0 : 1) + filter.statuses.length + (filter.suspiciousOnly ? 1 : 0);

const statusGroup = (status: SheetStatus): FilterStatus | undefined => isLeave(status) ? "Leave" : status === "Upcoming" ? undefined : status;

/** People of the kind chosen who have at least one card of a ticked status in the period (no status ticked = every person of the kind). Their cards stay whole. */
export function applySheetFilter(employees: readonly SheetEmployee[], filter: SheetFilter): readonly SheetEmployee[] {
  if (!filterCount(filter)) return employees;
  return employees.filter((employee) => (filter.kind === "all" || employee.type === filter.kind)
    && (!filter.suspiciousOnly || employee.days.some((day) => day.cards.some((card) => card.suspicious)))
    && (!filter.statuses.length || employee.days.some((day) => day.cards.some((card) => { const group = statusGroup(card.status); return !!group && filter.statuses.includes(group); }))));
}

const methodText: Record<string, string> = { QR: "QR", Manual: "Ghi tay", Request: "Yêu cầu", Correction: "Điều chỉnh", CrewStart: "Cả tổ" };
/** How a time was recorded, in the words of the sheet; a method the web does not know is shown as the backend named it. */
export const methodLabel = (method?: string | null) => method ? methodText[method] ?? method : "";
/** The ways the times of a card were recorded, once each ("QR", or "QR · Ghi tay" when the in and the out differ); empty while nothing is recorded. */
export const cardMethods = (card: Pick<SheetCard, "checkInMethod" | "checkOutMethod">) => [...new Set([card.checkInMethod, card.checkOutMethod].filter(Boolean).map(methodLabel))].join(" · ");
/** A card has something to show in the evidence tab: a scan behind a time or a refused scan. */
export const hasEvidence = (card: Pick<SheetCard, "checkInEvidence" | "checkOutEvidence" | "refusedScans">) => !!(card.checkInEvidence || card.checkOutEvidence || card.refusedScans?.length);
/** Where the session got its position; the browser one is less reliable than Zalo's. */
export const locationSourceText = (source?: string | null) => source === "Zalo" ? "Zalo" : source === "Browser" ? "Trình duyệt (kém tin cậy hơn Zalo)" : "Không dùng vị trí";
export const distanceText = (meters?: number | null) => meters == null ? "—" : `${number.format(meters)} m`;

const scanReasonText: Record<string, string> = {
  TOO_FAR: "Quá xa nơi điểm danh", LOCATION_REQUIRED: "Không lấy được vị trí", DEVICE_USED: "Máy này đã quét cho người khác trong phiên", SESSION_CLOSED: "Phiên đã đóng hoặc đã hết hạn", CODE_EXPIRED: "Mã QR đã hết hạn",
};
/** Why a scan was refused, in the words of the screen; the sentence the API sent wins, a code the web does not know is shown as it came. */
export const scanReasonLabel = (code?: string | null, sentence?: string | null) => sentence || (code ? scanReasonText[code] ?? code : "");
/** "Vào" or "Ra" for the action of a scan. */
export const scanActionLabel = (action: string) => action === "CheckIn" ? "Vào" : action === "CheckOut" ? "Ra" : action;

/**
 * The reason of a time typed after a refused scan is required (the API answers 400 without it): a typed in or out that differs from the recorded one, for an action the person had a scan refused for.
 * Checked here so the form asks before it sends.
 */
export function needsRefusalReason(card: Pick<SheetCard, "checkInAt" | "checkOutAt" | "refusedScans">, checkIn: string, checkOut: string) {
  const refused = (action: string) => !!card.refusedScans?.some((scan) => scan.action === action);
  return refused("CheckIn") && !!checkIn && checkIn !== timeOf(card.checkInAt) || refused("CheckOut") && !!checkOut && checkOut !== timeOf(card.checkOutAt);
}
