import type { z } from "zod";
import { compressLaneNumbers } from "@/features/farming-management/lane-ranges";
import { formatVietnameseDate } from "@/shared/format/date-only";
import type { seedingRecord } from "@/features/cultivation-api/seeding-contracts";
import { fmtDateTime } from "./raft-format";

export type SeedingRecord = z.infer<typeof seedingRecord>;
export type HistoryKind = "seeding" | "harvest";
export const historyKinds: readonly HistoryKind[] = ["seeding", "harvest"];

/** A date range as the time filter holds it: empty text is an open end. */
export type DateRange = { from: string; to: string };
/** The cycle of the raft a record belongs to: its first day, and its last day when it is closed. */
export type CycleSpan = { id: string; startDate: string; closeDate: string | null };

const dayOf = (value: string) => value.slice(0, 10);

/** Whether the "yyyy-MM-dd" day lies inside the range; an empty end is open. */
export const inRange = (day: string, range: DateRange) => (!range.from || day >= range.from) && (!range.to || day <= range.to);

/**
 * The days a harvest list is asked for: the chosen time range narrowed to the chosen cycle. A raft runs one cycle at a time, so the days of a cycle hold exactly its lots.
 * `empty` is true when the two do not meet (nothing to ask for).
 */
export function harvestWindow(range: DateRange, cycle?: CycleSpan): DateRange & { empty: boolean } {
  const from = [range.from, cycle ? dayOf(cycle.startDate) : ""].reduce((a, b) => a > b ? a : b);
  const closed = cycle?.closeDate ? dayOf(cycle.closeDate) : "";
  const to = range.to && closed ? (range.to < closed ? range.to : closed) : range.to || closed;
  return { from, to, empty: !!from && !!to && from > to };
}

/** "1–3, 5": the lanes of a session; a lane that took less than the whole lane shows its share, "4 (60%)". */
export function laneText(laneNumbers: readonly number[], percents?: Record<string, number> | null) {
  const partial = laneNumbers.some(lane => percents?.[String(lane)] !== undefined && percents[String(lane)] !== 100);
  if (!partial) return compressLaneNumbers(laneNumbers);
  return [...laneNumbers].sort((a, b) => a - b).map(lane => {
    const percent = percents?.[String(lane)];
    return percent === undefined || percent === 100 ? String(lane) : `${lane} (${percent.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%)`;
  }).join(", ");
}

/** The names of the crew: the first two, then "+n". "—" when nobody is recorded. */
export function peopleText(crew?: readonly { name: string }[]) {
  if (!crew?.length) return "—";
  return crew.length <= 2 ? crew.map(person => person.name).join(", ") : `${crew[0].name}, ${crew[1].name} +${crew.length - 2}`;
}

/** The date of a seeding session; the time is added when it was recorded on the same day, so a session entered later for an earlier day keeps its own day. */
export function seedingWhen(record: Pick<SeedingRecord, "seedingDate" | "recordedAt">) {
  const day = formatVietnameseDate(record.seedingDate), recorded = fmtDateTime(record.recordedAt);
  return recorded.startsWith(day) ? recorded : day;
}

/** What the session was seeded from: the nursery batch of the cycle, else the code of the seed lot. */
export const seedSourceText = (record: Pick<SeedingRecord, "seedLot">, nurseryCode?: string | null) => nurseryCode || record.seedLot.code || "—";

/** Newest first by the day of the session, then by the time it was recorded; `direction` flips it. */
export function sortSeeding<T extends { record: Pick<SeedingRecord, "seedingDate" | "recordedAt"> }>(rows: readonly T[], direction: "asc" | "desc" = "desc") {
  const sign = direction === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => sign * (a.record.seedingDate.localeCompare(b.record.seedingDate) || a.record.recordedAt.localeCompare(b.record.recordedAt)));
}
