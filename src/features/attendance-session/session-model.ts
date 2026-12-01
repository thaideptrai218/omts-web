import type { AttendanceAction, AttendanceCode, AttendanceSession, PlanMember, SessionLive, WorkDayPlan } from "@/features/work-day-plans/contracts";

/** How often the open session is read while its code is on the screen (the API asks for every 3 to 5 seconds). */
export const sessionPollMs = 5000;
/** A session lasts at most 4 hours from the moment it opened, however often it is extended. */
export const maxSessionMs = 4 * 60 * 60 * 1000;

export const actionLabel: Record<AttendanceAction, string> = { CheckIn: "Điểm danh vào", CheckOut: "Điểm danh ra" };
/** "vào" or "ra" inside a sentence. */
export const actionWord = (action: AttendanceAction) => action === "CheckIn" ? "vào" : "ra";

/** The API says who may take attendance (`allowed.canTakeAttendance`: the person in charge or the Owner); the screen adds the day of the plan and its status, the only case a session opens in (the API checks again). */
export function canRunSession(plan: Pick<WorkDayPlan, "status" | "workDate" | "allowed">, today: string) {
  if (plan.status !== "Locked" && plan.status !== "InProgress") return false;
  return plan.workDate === today && plan.allowed.canTakeAttendance === true;
}

/** "mm:ss", or "h:mm:ss" from one hour on. */
export function clockText(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000)), hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60), rest = seconds % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  return hours ? `${hours}:${two(minutes)}:${two(rest)}` : `${two(minutes)}:${two(rest)}`;
}

/** The part of the life of the code that is left, 0 to 1: the ring around the QR empties as the code ages. */
export function ringFraction(code: Pick<AttendanceCode, "expiresAt" | "lifetimeSeconds">, now: number) {
  const total = Math.max(1, code.lifetimeSeconds) * 1000;
  return Math.min(1, Math.max(0, (Date.parse(code.expiresAt) - now) / total));
}

/** "Gia hạn" is offered when the API says so (`canExtend`: the session is open and another extension stays within 4 hours of its opening); an API without the flag is judged by the 4 hours alone. */
export const canExtend = (session: Pick<AttendanceSession, "openedAt" | "expiresAt" | "canExtend">) => session.canExtend ?? Date.parse(session.expiresAt) - Date.parse(session.openedAt) < maxSessionMs;

/** When to read the session again: after the poll interval, or just after the code runs out when that comes first (the next read carries a fresh code). */
export function nextPollDelay(code: Pick<AttendanceCode, "expiresAt"> | null | undefined, now: number) {
  if (!code) return sessionPollMs;
  return Math.min(sessionPollMs, Math.max(1000, Date.parse(code.expiresAt) - now + 300));
}

const present = new Set<PlanMember["state"]>(["Accepted", "ConfirmedOnBehalf"]);
/** The confirmed people of the plan who have not scanned in this session and have no time recorded for the action (by hand, or by an earlier session): the list "Chưa quét". */
export function waitingMembers(members: readonly PlanMember[] | null | undefined, live: Pick<SessionLive, "scanned">, action: AttendanceAction) {
  const scanned = new Set(live.scanned.map((person) => person.employeeId));
  return (members ?? []).filter((member) => present.has(member.state) && !scanned.has(member.employeeId) && !(action === "CheckIn" ? member.checkInAt : member.checkOutAt));
}

export const distanceText = (meters?: number | null) => meters == null ? "" : `${meters.toLocaleString("vi-VN")} m`;

const timeFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
/** The time of day (UTC+7) of an instant as "HH:mm:ss". */
export const timeText = (iso: string) => timeFormat.format(new Date(iso));

/** Where the position of the session came from, for the badge of the screen (the web opens with the browser's position, the Mini App with Zalo's). */
export function sourceBadge(session: Pick<AttendanceSession, "locationSource" | "accuracyMeters">) {
  if (session.locationSource === "Browser") return `Vị trí trình duyệt${session.accuracyMeters != null ? ` · sai số ${session.accuracyMeters} m` : ""}`;
  if (session.locationSource === "Zalo") return "Vị trí Zalo";
  return "Không dùng vị trí";
}
