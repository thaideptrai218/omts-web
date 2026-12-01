import { bffClient, type Failure } from "@/features/input-items/repository";
import { planError } from "@/features/work-day-plans/repository";
import * as c from "./contracts";

const { read, json } = bffClient("/api/attendance-sheet");
const ids = (values?: readonly string[]) => values?.length ? values.join(",") : undefined;

export type CardRef = { employeeId: string; date: string; planId?: string | null };
export type MarkBody = CardRef & { mark: "Present" | "ExcusedLeave" | "UnexcusedLeave"; checkIn?: string | null; checkOut?: string | null; reason?: string | null; substituteEmployeeId?: string | null };
export type RequestQuery = { statusId?: number; types?: readonly c.RequestType[]; search?: string; sentFrom?: string; sentTo?: string };

/** Calls of the BFF door of the attendance sheet. Times are "HH:mm" of the business day; the backend works out hours and công. */
export const sheetRepository = {
  /** `suspiciousOnly` keeps the people with at least one suspicious card in the period (all their days stay). */
  sheet: (query: { from: string; to: string; zoneIds?: readonly string[]; search?: string; suspiciousOnly?: boolean }, signal?: AbortSignal) =>
    read("sheet", { from: query.from, to: query.to, zoneIds: ids(query.zoneIds), search: query.search?.trim() || undefined, suspiciousOnly: query.suspiciousOnly ? "true" : undefined }, c.attendanceSheet, signal),
  planPeople: (planId: string, signal?: AbortSignal) => read("plan-people", { planId }, c.sheetPeople, signal),
  history: (employeeId: string, day: string, signal?: AbortSignal) => read("history", { employeeId, day }, c.historyList, signal),
  mark: (body: MarkBody) => json("mark", { body }, c.saved),
  markMany: (body: { items: CardRef[]; checkIn?: string | null; checkOut?: string | null; reason?: string | null }) => json("mark-bulk", { body }, c.saved),
  clear: (body: CardRef) => json("clear", { body }, c.saved),
  move: (body: { employeeId: string; date: string; toPlanId: string; at?: string | null }) => json("move", { body }, c.saved),
  requests: (query: RequestQuery, signal?: AbortSignal) =>
    read("requests", { statusId: query.statusId ? String(query.statusId) : undefined, types: ids(query.types), search: query.search?.trim() || undefined, sentFrom: query.sentFrom, sentTo: query.sentTo }, c.requestList, signal),
  locationSettings: (signal?: AbortSignal) => read("location-settings", {}, c.locationSettings, signal),
  saveLocationSettings: (body: { radiusMeters: number; gpsAllowanceMeters: number; sessionMinutes: number; requireLocation: boolean; rowVersion: string }) => json("location-settings", { body }, c.locationSettingsSaved),
  review: (body: { items: { id: string; rowVersion: string }[]; approved: boolean; response?: string | null }) => json("review", { body }, c.reviewOutcomes),
};

const fieldNames: Record<string, string> = {
  Reason: "Lý do", "Check-in": "Giờ vào", "Check-out": "Giờ ra", Status: "Trạng thái", Substitute: "Người làm thay", "Work day plan": "Kế hoạch ngày làm", "Plan member": "Nhân viên của kế hoạch",
  Radius: "Bán kính", "GPS allowance": "Cộng sai số GPS", "Session minutes": "Số phút của phiên", "Require location": "Bắt buộc vị trí", Date: "Ngày", Time: "Giờ", Items: "Danh sách", Employee: "Nhân viên", Note: "Lý do từ chối", Approved: "Quyết định", From: "Từ ngày", To: "Đến ngày",
};

/** The text of a failed call of the sheet: the API's Vietnamese refusal, the labour messages, or the fields it named in the words of the screen. */
export function sheetError(result: Failure): string {
  const { problem } = result;
  if (result.httpStatus === 429) return "Thao tác quá nhanh. Hãy đợi một phút rồi thử lại.";
  if (result.httpStatus === 400 && problem?.field === "Reason") return "Nhập lý do: giờ khác giờ của kế hoạch, hoặc nhân viên này có lần quét bị từ chối trong kế hoạch.";
  if (result.httpStatus === 400 && problem?.field === "Check-out") return "Giờ ra không hợp lệ: phải sau giờ vào và không ở tương lai.";
  if (result.httpStatus === 400 && problem?.field === "Check-in") return "Giờ vào không hợp lệ: nhập giờ vào hoặc giờ ra, không ở tương lai.";
  const names = [...(problem?.fields ?? []), ...(problem?.field ? [problem.field] : [])].map((name) => fieldNames[name] ?? name);
  if (result.httpStatus === 400 && names.length) return `Vui lòng kiểm tra lại: ${[...new Set(names)].join(", ")}.`;
  return planError(result);
}
