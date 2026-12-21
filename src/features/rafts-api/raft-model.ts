import { z } from "zod";
import { geometryOf, laneOverrides, raftGeometryFields, raftGeometryRequest, raftLaneFields, retainedLaneNumbers } from "./raft-geometry";
import { composeRaftSize } from "./raft-size";
import { cyclePhaseLabel, raftCurrentCycleSchema, raftLaneSummarySchema } from "./raft-current-state";
import { apiIdSchema } from "@/features/auth/api/auth-contract.schemas";
import { createWorkspaceRepository, type WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { loadOptions } from "@/features/operations/lookups";
import { foldVietnamese } from "@/shared/presentation/fold-text";

export const IN_USE = 101, DISCONTINUED = 102;
export const raftStatusLabel = (statusId: number) => statusId === IN_USE ? "Đang sử dụng" : "Ngừng sử dụng";
export const laneStatusLabel = (statusId: number) => statusId === 2001 ? "Đang sử dụng" : statusId === 2002 ? "Ngừng hoạt động" : "Không xác định";
const text = z.string(), nullableText = text.nullable();
const raftRowSchema = z.object({ ...raftGeometryFields, id: apiIdSchema, code: text, statusId: z.number().int(), status: text, laneCount: z.number().int().optional(), latitude: z.number().nullable().optional(), longitude: z.number().nullable().optional(),
  /** Lanes by state: lets the list say "6/10 làn đang nuôi" without a read per raft. Absent until the backend sends it. */
  laneSummary: raftLaneSummarySchema.nullish(),
  /** The Open cycle of the raft (null when none): tells "Chưa có chu kỳ" from "Chờ thả giống" in the list. */
  currentCycle: z.object({ id: apiIdSchema, startDate: z.string() }).nullish() });
const raftDetailSchema = raftRowSchema.extend({ location: nullableText, size: nullableText, conditionNotes: nullableText, rowVersion: text.min(1),
  /** The open cycle (null: none); absent until the backend sends it. */
  currentCycle: raftCurrentCycleSchema.nullish(),
  lanes: z.array(z.object({ id: apiIdSchema, laneNumber: z.number().int(), statusId: z.number().int(), status: text, ...raftLaneFields })) });
export type RaftRow = z.infer<typeof raftRowSchema>;
export type RaftDetail = z.infer<typeof raftDetailSchema>;

const invalid = { status: "error", httpStatus: 502, uncertain: false } as const;
/** The raft list is per zone and arrives whole, so search, filter, sort and paging run over the full set on the client. */
export async function readZoneRafts(zoneId: string, signal: AbortSignal): Promise<WorkspaceResult<RaftRow[]>> {
  const result = await loadOptions("rafts", signal, { zoneId });
  if (result.status !== "success") return result;
  const parsed = z.array(raftRowSchema).safeParse(result.data);
  return parsed.success ? { status: "success", data: parsed.data } : invalid;
}
/** A raft row that remembers its zone, so one list can hold the rafts of several zones. */
export type ZonedRaftRow = RaftRow & { zoneId: string; zoneLabel: string };
/**
 * Rafts of several zones in one list: the backend answers per zone, so each zone is read and the rows are joined.
 * A zone the account may not read is left out; the list fails only when no zone could be read.
 */
export async function readRaftsOfZones(zones: readonly { id: string; code: string; name: string }[], signal: AbortSignal): Promise<WorkspaceResult<ZonedRaftRow[]>> {
  const results = await Promise.all(zones.map(async zone => ({ zone, result: await readZoneRafts(zone.id, signal) })));
  const rows = results.flatMap(({ zone, result }) => result.status === "success" ? result.data.map(row => ({ ...row, zoneId: zone.id, zoneLabel: `${zone.code} · ${zone.name}` })) : []);
  const failed = results.find(({ result }) => result.status !== "success");
  if (failed && failed.result.status !== "success" && results.every(({ result }) => result.status !== "success")) return failed.result;
  return { status: "success", data: rows };
}
export async function readRaftDetail(id: string, signal?: AbortSignal): Promise<WorkspaceResult<RaftDetail>> {
  const result = await createWorkspaceRepository("rafts").detail(id, signal);
  if (result.status !== "success") return result;
  const parsed = raftDetailSchema.safeParse(result.data);
  return parsed.success ? { status: "success", data: parsed.data } : invalid;
}
export const parseRaftDetail = (value: unknown): RaftDetail | undefined => {
  const parsed = raftDetailSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

export type RaftSortKey = "code" | "lanes" | "status";
export type RaftFilters = { search: string; statusId: string; /** Chu kỳ nuôi hiện tại của bè: nhãn của cyclePhaseLabel, rỗng là tất cả. */ phase?: string };
export const emptyRaftFilters: RaftFilters = { search: "", statusId: "", phase: "" };
/** Các lựa chọn của bộ lọc "Chu kỳ nuôi", cùng nhãn với cột Chu kỳ nuôi của danh sách. */
export const raftPhaseOptions: readonly (readonly [string, string])[] = [["", "Tất cả"], ["Đang nuôi", "Đang nuôi"], ["Chờ thả giống", "Chờ thả giống"], ["Đã thu xong", "Đã thu xong"], ["Chưa có chu kỳ", "Không nuôi (chưa có chu kỳ)"]];
/** What the rail shows on a first visit and after "Đặt lại": the rafts in use. */
export const defaultRaftFilters: RaftFilters = { ...emptyRaftFilters, statusId: "101" };
export function filterRafts<T extends RaftRow>(rows: readonly T[], filters: RaftFilters): T[] {
  const term = foldVietnamese(filters.search.trim());
  return rows.filter(row => (!filters.statusId || String(row.statusId) === filters.statusId) && (!term || foldVietnamese(row.code).includes(term))
    && (!filters.phase || cyclePhaseLabel(!!row.currentCycle, row.laneSummary).label === filters.phase));
}
export function sortRafts<T extends RaftRow>(rows: readonly T[], key: RaftSortKey, direction: "asc" | "desc"): T[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const order = key === "lanes" ? (a.laneCount ?? 0) - (b.laneCount ?? 0) : key === "status" ? a.statusId - b.statusId : 0;
    return sign * (order || a.code.localeCompare(b.code, "vi", { numeric: true }));
  });
}

export type RaftDraft = Record<"code" | "location" | "size" | "latitude" | "longitude" | "conditionNotes" | "laneCount" | "lengthM" | "widthM" | "laneLines", string>;
export type RaftField = keyof RaftDraft;
export const emptyRaftDraft: RaftDraft = { code: "", location: "", size: "", latitude: "", longitude: "", conditionNotes: "", laneCount: "1", lengthM: "", widthM: "", laneLines: "{}" };
const asText = (value: string | number | null | undefined) => value === null || value === undefined ? "" : String(value);
export const raftDraftOf = (raft: RaftDetail): RaftDraft => ({ code: raft.code, location: asText(raft.location), size: asText(raft.size), latitude: asText(raft.latitude), longitude: asText(raft.longitude),
  lengthM: asText(geometryOf(raft).length), widthM: asText(geometryOf(raft).width), laneLines: JSON.stringify(Object.fromEntries(raft.lanes.filter(lane => lane.lineLengthOverridden || lane.lineLengthM != null && lane.lineLengthM !== geometryOf(raft).length).map(lane => [lane.laneNumber, asText(lane.lineLengthM)]))),
  conditionNotes: asText(raft.conditionNotes), laneCount: asText(raft.laneCount ?? raft.lanes.filter(lane => lane.statusId !== 2002).length) });
const toNumber = (value: string) => Number(value.trim().replace(",", "."));

/**
 * Backend permits no location, or a complete coordinate pair; lane count remains a positive integer.
 * `requireLocation` (raft creation only) also demands the written location; editing never requires it, so old rafts without one stay saveable.
 */
export function validateRaftDraft(draft: RaftDraft, lanes?: RaftDetail["lanes"], options: { requireLocation?: boolean } = {}): Partial<Record<RaftField, string>> {
  const errors: Partial<Record<RaftField, string>> = {};
  if (!draft.code.trim()) errors.code = "Nhập mã bè.";
  if (options.requireLocation && !draft.location.trim()) errors.location = "Nhập vị trí của bè.";
  const shape = geometryOf({ size: draft.size, lengthM: draft.lengthM ? toNumber(draft.lengthM) : undefined, widthM: draft.widthM ? toNumber(draft.widthM) : undefined });
  const kept = retainedLaneNumbers(Number(draft.laneCount), lanes);
  const lines = Object.entries(laneOverrides(draft.laneLines)).filter(([n]) => kept.has(n)).map(([n, length]) => ({ laneNumber: Number(n), lineLengthM: length ? Number(length) : null }));
  if (!shape.length || !shape.width || !raftGeometryRequest.safeParse({ lengthM: shape.length, widthM: shape.width, laneLengths: lines }).success)
    errors.size = "Nhập độ dài từ 1 đến 500 m, chiều rộng từ 1 đến 200 m; dây từng làn không vượt độ dài bè (tối đa 2 số lẻ).";
  for (const [key, min, max, label] of [["latitude", -90, 90, "vĩ độ"], ["longitude", -180, 180, "kinh độ"]] as const) {
    const value = toNumber(draft[key]);
    if (!draft.latitude.trim() && !draft.longitude.trim()) continue;
    if (!draft[key].trim()) errors[key] = `Chọn đầy đủ vị trí trên bản đồ (${label}).`;
    else if (!Number.isFinite(value) || value < min || value > max) errors[key] = `Nhập số từ ${min} đến ${max}.`;
  }
  const count = Number(draft.laneCount);
  if (!Number.isInteger(count) || count < 1 || count > 200) errors.laneCount = "Số làn phải là số nguyên từ 1 đến 200 làn.";
  return errors;
}
export function raftBody(draft: RaftDraft, rowVersion?: string, lanes?: RaftDetail["lanes"]): Record<string, unknown> {
  const body: Record<string, unknown> = { code: draft.code.trim(), latitude: draft.latitude.trim() ? toNumber(draft.latitude) : null, longitude: draft.longitude.trim() ? toNumber(draft.longitude) : null, size: draft.size.trim(),
    location: draft.location.trim() || null, conditionNotes: draft.conditionNotes.trim() || null, laneCount: Number(draft.laneCount) };
  const shape = geometryOf({ size: draft.size, lengthM: draft.lengthM ? toNumber(draft.lengthM) : undefined, widthM: draft.widthM ? toNumber(draft.widthM) : undefined });
  if (shape.length && shape.width) Object.assign(body, { lengthM: shape.length, widthM: shape.width, size: composeRaftSize(String(shape.length), String(shape.width)) });
  const overrides = laneOverrides(draft.laneLines);
  const kept = retainedLaneNumbers(Number(draft.laneCount), lanes);
  if (Object.keys(overrides).length) body.laneLengths = Object.entries(overrides).filter(([n]) => kept.has(n)).map(([n, length]) => ({ laneNumber: Number(n), lineLengthM: length ? Number(length) : null }));
  if (rowVersion) body.rowVersion = rowVersion;
  return body;
}
