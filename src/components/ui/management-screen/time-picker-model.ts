const pad = (value: number) => String(value).padStart(2, "0");

export const clockHours = Array.from({ length: 24 }, (_, index) => pad(index));
/** The quick minutes: every five. A typed minute in between (07:07) is kept as typed and simply has no mark in the list. */
export const clockMinutes = Array.from({ length: 12 }, (_, index) => pad(index * 5));

/** Digits only, the colon put in by itself: "0730" and "730" become "07:30" and "07:3". */
export function maskClock(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/** "7:30", "730" and "07:30" as "07:30"; undefined for anything that is not a time of day. */
export function parseClock(text: string) {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(text.trim());
  return match && Number(match[1]) < 24 && Number(match[2]) < 60 ? `${match[1].padStart(2, "0")}:${match[2]}` : undefined;
}

/** The time after picking an hour: the minutes stay; with no time yet they start at 00. */
export const withHour = (current: string, hour: string) => `${hour}:${parseClock(current)?.slice(3) ?? "00"}`;
/** The time after picking minutes: the hour stays; with no time yet it is `fallbackHour`. */
export const withMinute = (current: string, minute: string, fallbackHour: string) => `${parseClock(current)?.slice(0, 2) ?? fallbackHour}:${minute}`;
/** The hour of the business clock (Asia/Ho_Chi_Minh), the hour a first minute click starts from. */
export function businessHour(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", hourCycle: "h23" }).format(now).padStart(2, "0");
}
