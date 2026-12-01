"use client";
import { useCallback } from "react";
import type { RemoteView } from "@/features/api-workspace/overview-card";
import { useSelectedZones } from "@/features/api-workspace/selected-zones";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { sheetRepository } from "@/features/attendance-sheet/repository";
import { LOT } from "@/features/harvest-lots/contracts";
import { lotRepository } from "@/features/harvest-lots/repository";
import { waterHistorySchema } from "@/features/operations/contracts";
import { waterRepository } from "@/features/operations/water-measurement-shared";
import { businessToday, useRemote } from "@/features/operations/ui";
import type { WorkDayPlan } from "@/features/work-day-plans/contracts";
import { planRepository } from "@/features/work-day-plans/repository";
import { shiftDay } from "@/features/work-schedule/schedule-model";
import { attendanceFigures, LOOKBACK_DAYS, type AttendanceFigures, type LotFigures, type WaterZone } from "./field-home-model";
import type { FieldAccess } from "./home-blocks";

/** One read of the home: the view the tiles and lists take, plus a refresh that keeps what is shown while it reads again. */
export type FieldRemote<T> = RemoteView<T> & Readonly<{ refresh(): void }>;
type Scope = Readonly<{ zoneIds?: readonly string[]; today: string }>;
type Load<T> = (scope: Scope, signal: AbortSignal) => Promise<WorkspaceResult<T>>;

/** Most zones the water read goes to (one call per zone), so the home never calls the API without a bound. */
const MAX_ZONES = 8;
/** Smallest page the BFF takes for the lot list that is big enough to name the lots to weigh. */
const LOT_PAGE_SIZE = "15";
const dayBefore = (day: string) => shiftDay(day, -1);

const loadPlans: Load<WorkDayPlan[]> = ({ zoneIds, today }, signal) => planRepository.list({ from: shiftDay(today, -LOOKBACK_DAYS), to: today, zoneIds }, signal);

const loadAttendance: Load<AttendanceFigures> = async ({ zoneIds, today }, signal) => {
  const result = await sheetRepository.sheet({ from: today, to: today, zoneIds }, signal);
  return result.status === "success" ? { status: "success", data: attendanceFigures(result.data, today) } : result;
};

const loadLots: Load<LotFigures> = async ({ zoneIds }, signal) => {
  const query = { zoneIds: zoneIds?.join(",") ?? "", page: "1", pageSize: LOT_PAGE_SIZE, sort: "code", desc: "true" };
  const [waiting, open] = await Promise.all([LOT.awaitingWeighing, LOT.open].map((statusId) => lotRepository.list({ ...query, statusId: String(statusId) }, signal)));
  if (waiting.status !== "success") return waiting;
  if (open.status !== "success") return open;
  return { status: "success", data: { waiting: waiting.data.items, waitingTotal: waiting.data.total, openTotal: open.data.total } };
};

/** Measurements of yesterday and today for each zone the header names; a zone that fails fails the whole read, so a missing number is never shown as zero. */
function loadWater(zones: readonly string[]): Load<WaterZone[]> {
  return async ({ today }, signal) => {
    const results = await Promise.all(zones.map(async (zoneId) => ({ zoneId, result: await waterRepository.read("list", { zoneId, from: dayBefore(today), to: today, status: "Active", page: "1", pageSize: "100" }, waterHistorySchema, signal) })));
    const data: WaterZone[] = [];
    for (const { zoneId, result } of results) {
      if (result.status !== "success") return result;
      data.push({ zoneId, rows: result.data.items });
    }
    return { status: "success", data };
  };
}

/** Runs `load` for the zones of the header (every zone the account sees when all are chosen); `undefined` when the account may not read it, loading while the header's zone list is. */
function useScoped<T>(allowed: boolean, load: Load<T>, zoneIds: readonly string[] | undefined, waiting: boolean): FieldRemote<T> | undefined {
  const today = businessToday();
  const key = zoneIds?.join(",") ?? "";
  const remote = useRemote<T | null>(useCallback(async (signal: AbortSignal): Promise<WorkspaceResult<T | null>> => {
    if (!allowed || waiting) return { status: "success", data: null };
    return load({ zoneIds: key ? key.split(",") : undefined, today }, signal);
  }, [allowed, waiting, load, key, today]));
  if (!allowed) return undefined;
  if (waiting) return { loading: true, reload: remote.reload, refresh: remote.refresh };
  return { data: remote.data ?? undefined, loading: remote.loading, error: remote.error, reload: remote.reload, refresh: remote.refresh };
}

export type FieldReads = Readonly<{
  plans?: FieldRemote<WorkDayPlan[]>; attendance?: FieldRemote<AttendanceFigures>; lots?: FieldRemote<LotFigures>; water?: FieldRemote<WaterZone[]>;
  /** The zones the home speaks for, as the header chip says them. */
  zones: readonly Readonly<{ id: string; code: string }>[];
  /** Reads everything again without clearing what is on screen (after an action). */
  refresh(): void;
}>;

/** The sources of the Zone Manager's home, each read once and shared by the figures, the list of work and the cards; a source the account may not open is not read. */
export function useFieldReads(access: FieldAccess): FieldReads {
  const header = useSelectedZones();
  const waiting = header.status === "loading";
  const chosen = header.status === "ready" ? header.selectedIds : [];
  const filter = header.status === "ready" && !header.allSelected ? header.selectedIds : undefined;
  const codes = new Map(header.zones.map((zone) => [zone.id, zone.code ?? zone.name]));
  const waterZones = chosen.slice(0, MAX_ZONES).join(",");
  const water = useCallback<Load<WaterZone[]>>((scope, signal) => loadWater(waterZones ? waterZones.split(",") : [])(scope, signal), [waterZones]);
  const plans = useScoped(access.plans, loadPlans, filter, waiting);
  const attendance = useScoped(access.attendance || access.reviewRequests, loadAttendance, filter, waiting);
  const lots = useScoped(access.lots, loadLots, filter, waiting);
  const waterRead = useScoped(access.water, water, filter, waiting);
  return {
    plans, attendance, lots, water: waterRead,
    zones: chosen.map((id) => ({ id, code: codes.get(id) ?? "" })),
    refresh: () => { plans?.refresh(); attendance?.refresh(); lots?.refresh(); waterRead?.refresh(); },
  };
}
