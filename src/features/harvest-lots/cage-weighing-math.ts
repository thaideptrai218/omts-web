import { sheetRefusalText } from "@/features/cultivation-api/farming-error-text";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { MAX_SHEET_CAGES, weighedKgValue } from "./contracts";

/** The cage numbers a sheet has taken: the cages weighed and the cages typed that are not saved yet. */
type Numbered = { number: number };

/**
 * The number the next cage of a sheet gets: the lowest one from 1 that is neither weighed nor waiting in the queue (a number freed by a removal is used again).
 * Undefined when the sheet is full (1.000 cages).
 */
export function nextFreeNumber(taken: ReadonlySet<number>): number | undefined {
  for (let number = 1; number <= MAX_SHEET_CAGES; number += 1) if (!taken.has(number)) return number;
  return undefined;
}

/** The numbers the table lists, ascending: every cage of the sheet (ours or the trader's), the cages waiting in the queue and the number the next cage goes to. */
export function sheetNumbers(sheet: { cages: readonly Numbered[]; traderCages: readonly Numbered[] }, queued: readonly number[] = [], next?: number): number[] {
  return [...new Set([...sheet.cages.map((cage) => cage.number), ...sheet.traderCages.map((cage) => cage.number), ...queued, ...(next === undefined ? [] : [next])])].sort((a, b) => a - b);
}

/** Sum of kg rounded to the 3 decimals the API keeps, so 0.1 + 0.2 shows 0,3. */
export const sumKg = (values: readonly number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) * 1000) / 1000;

/** The kg of one cage typed as text ("12,5" or "12.5"): more than 0, at most 3 decimals. Empty text is "not typed yet" (no message). */
export function parseCageKg(text: string): { kg?: number; error?: string } {
  const typed = text.trim().replace(",", ".");
  if (!typed) return {};
  if (!/^\d+(\.\d+)?$/.test(typed)) return { error: "Nhập số kg, ví dụ 12,5." };
  const kg = Number(typed);
  if (!weighedKgValue.safeParse(kg).success) return { error: kg <= 0 ? "Số kg phải lớn hơn 0." : "Tối đa 3 số lẻ." };
  return { kg };
}

/** The cages of a sheet in numbers: how many, their kg, and the middle kg (a few slips never move it, unlike the average). */
export type KgStats = { count: number; sum: number; median: number };
/** From this many cages on a sheet the usual weight says something about a typing slip. */
const UNUSUAL_FROM = 5;
/** A cage this many times heavier than the usual weight, or this many times lighter, is unusual (512 typed for 51,2 is ten times). */
const UNUSUAL_FACTOR = 2;
/**
 * A kg far from the usual weight of the sheet (the median of its cages): probably a slip of the finger, maybe a half-filled cage. Never a block, only a hint.
 * With fewer than 5 cages there is nothing worth comparing with. The median, not the average, so one slip (512) does not make the normal cages look light.
 */
export function isUnusualKg(kg: number, stats: KgStats): boolean {
  if (stats.count < UNUSUAL_FROM || stats.median <= 0) return false;
  return kg >= stats.median * UNUSUAL_FACTOR || kg <= stats.median / UNUSUAL_FACTOR;
}
export function statsOf(kgs: readonly number[]): KgStats {
  const sorted = [...kgs].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return { count: sorted.length, sum: sorted.reduce((sum, value) => sum + value, 0), median: !sorted.length ? 0 : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2 };
}

/** A cage whose kg is more than this share above or below the kg of one cage of its product is flagged: a warning, never a block. */
const DEVIATION_LIMIT = 0.5;
/** The kg one cage of a product should hold; undefined when nothing is known. */
export type KgReference = (productId?: string | null) => number | undefined;
type ReferenceLot = { cageCount: number; kgPerCage: number; estimatedKg: number; productLines: readonly { productId: string; cageCount: number; kg: number }[] };
/**
 * The kg of one cage unit of a product on the lot (its line's kg over its cages); when the line has none, or the cage names no product of the lot, the average kg per cage of the lot.
 */
export function kgReferenceOf(lot: ReferenceLot): KgReference {
  const average = lot.cageCount > 0 && lot.estimatedKg > 0 ? lot.estimatedKg / lot.cageCount : lot.kgPerCage > 0 ? lot.kgPerCage : undefined;
  const perLine = new Map(lot.productLines.flatMap((line) => line.cageCount > 0 && line.kg > 0 ? [[line.productId, line.kg / line.cageCount] as const] : []));
  const only = lot.productLines.length === 1 ? lot.productLines[0].productId : undefined;
  return (productId) => perLine.get(productId ?? only ?? "") ?? average;
}
/** The difference in percent from the kg one cage should hold, when it is more than 50 % either way (rounded to whole percents); undefined when the cage is in range or nothing is known to compare with. */
export function deviationOf(kg: number, expected: number | undefined): number | undefined {
  if (expected === undefined || expected <= 0) return undefined;
  const ratio = kg / expected - 1;
  return Math.abs(ratio) > DEVIATION_LIMIT ? Math.round(ratio * 100) : undefined;
}

/** The look of one tile of the grid. */
export type TileState = "weighed" | "next" | "empty" | "saving" | "failed" | "trader";
export type Tile = {
  key: string; number: number | null; kg?: number; state: TileState;
  /** The kg is far from the usual weight of the sheet or from the kg one cage should hold. */
  unusual: boolean;
  /** The kg is more than 50 % away from the kg one cage should hold: the difference in percent, with that kg. */
  deviation?: number; expectedKg?: number;
  /** The trader weighed the same number and got another kg: `differs`, with his kg. */
  differs: boolean; traderKg?: number;
  /** Weighed tile: the id of the cage. Queued tile: the key of the queue entry. */
  cageId?: string; entryKey?: string; productId?: string;
};
type QueuedLike = { key: string; number?: number; kg: number; productId?: string; status: "waiting" | "saving" | "failed" };

/**
 * The tiles of a sheet in number order, built in one pass with the two lookups made once: the weighed cages, the cages waiting in the queue or failed, the trader's cages that have no cage of ours yet,
 * and the "next" tile where the following cage goes. A cage typed whose number the API refused (number dropped) comes last.
 * With `slots` the sheet lists its cages ahead instead: every number 1..slots not weighed yet is an "empty" tile to type the kg into (with the trader's kg when he weighed that number), and there is no "next" tile.
 */
export function buildTiles(sheet: { cages: readonly { id: string; number: number; kg: number; productId?: string | null }[]; traderCages: readonly { number: number; kg: number }[] }, queued: readonly QueuedLike[], editable: boolean, slots?: number, reference?: KgReference): Tile[] {
  const trader = new Map(sheet.traderCages.map((cage) => [cage.number, cage.kg]));
  const stats = statsOf(sheet.cages.map((cage) => cage.kg));
  const taken = new Set([...sheet.cages.map((cage) => cage.number), ...queued.flatMap((entry) => entry.number === undefined ? [] : [entry.number])]);
  const listed = slots !== undefined, next = editable && !listed ? nextFreeNumber(taken) : undefined;
  const tiles: Tile[] = [];
  const checked = (kg: number, productId?: string | null) => {
    const expected = reference?.(productId), deviation = deviationOf(kg, expected);
    return deviation === undefined ? {} : { deviation, expectedKg: expected };
  };
  for (const cage of sheet.cages) {
    const theirs = trader.get(cage.number);
    const differs = theirs !== undefined && Math.abs(theirs - cage.kg) > 0.0005;
    tiles.push({ key: `c:${cage.id}`, number: cage.number, kg: cage.kg, state: "weighed", unusual: isUnusualKg(cage.kg, stats) || deviationOf(cage.kg, reference?.(cage.productId)) !== undefined, ...checked(cage.kg, cage.productId), differs, ...(differs ? { traderKg: theirs } : {}), cageId: cage.id, ...(cage.productId ? { productId: cage.productId } : {}) });
  }
  for (const entry of queued) {
    tiles.push({ key: `q:${entry.key}`, number: entry.number ?? null, kg: entry.kg, state: entry.status === "failed" ? "failed" : "saving", unusual: isUnusualKg(entry.kg, stats) || deviationOf(entry.kg, reference?.(entry.productId)) !== undefined, ...checked(entry.kg, entry.productId), differs: false, entryKey: entry.key, ...(entry.productId ? { productId: entry.productId } : {}) });
  }
  if (next !== undefined) tiles.push({ key: "next", number: next, state: "next", unusual: false, differs: false });
  for (let number = 1; number <= (slots ?? 0); number += 1) if (!taken.has(number)) tiles.push({ key: `e:${number}`, number, state: "empty", unusual: false, differs: false, ...(trader.has(number) ? { traderKg: trader.get(number) } : {}) });
  for (const [number, kg] of trader) if (!taken.has(number) && number !== next && !(listed && number <= slots!)) tiles.push({ key: `t:${number}`, number, kg, state: "trader", unusual: false, differs: false });
  // A cage typed with no number goes after every numbered tile; ties keep the order they were typed in.
  return tiles.map((tile, index) => ({ tile, index })).sort((a, b) => (a.tile.number ?? Infinity) - (b.tile.number ?? Infinity) || a.index - b.index).map(({ tile }) => tile);
}

/** The last cages typed on a sheet, newest first: the weighed ones by time, then those still in the queue (the newest of all). */
export function recentCages(cages: readonly { number: number; kg: number; weighedAt?: string | null }[], queued: readonly { number?: number; kg: number }[], limit = 3): { number: number | null; kg: number }[] {
  const weighed = [...cages].sort((a, b) => (a.weighedAt ?? "").localeCompare(b.weighedAt ?? "") || a.number - b.number).map((cage) => ({ number: cage.number as number | null, kg: cage.kg }));
  return [...weighed, ...queued.map((entry) => ({ number: entry.number ?? null, kg: entry.kg }))].slice(-limit).reverse();
}

type Failed = Exclude<WorkspaceResult<unknown>, { status: "success" }>;
/** Plain Vietnamese for the refusals of the cage routes; undefined leaves the generic text. A reason code the API sends (a sheet that is invoiced, a move only the Owner may do) is worded first. */
export function cageErrorText(result: Failed, action: "cage" | "complete"): string | undefined {
  const reason = sheetRefusalText(result);
  if (reason) return reason;
  if (result.httpStatus === 403) return "Bạn không có quyền cân lô này.";
  if (result.httpStatus === 404) return "Không tìm thấy phiếu cân hoặc lồng này. Hãy tải lại phiếu cân.";
  if (result.code === "MSG06") return "Phiếu cân vừa được người khác thay đổi. Hãy tải lại phiếu rồi hoàn tất.";
  if (result.httpStatus === 409) return "Lô đã đóng hoặc đã đổi trạng thái nên không sửa được phiếu cân. Hãy tải lại phiếu.";
  const field = result.problem?.field?.toLowerCase();
  if (result.httpStatus === 400 && field === "cages") return action === "cage" ? "Phiếu cân đã đủ 1.000 lồng." : "Phiếu cân chưa có lồng nào để hoàn tất.";
  if (result.httpStatus === 400 && field === "number") return "Số lồng này đã có người cân trên phiếu. Hãy tải lại phiếu cân.";
  if (result.httpStatus === 400) return action === "cage" ? "Số kg phải lớn hơn 0 và có tối đa 3 số lẻ, sản phẩm phải thuộc lô này." : "Chưa hoàn tất được. Hãy cân ít nhất một lồng cho mỗi sản phẩm của lô.";
  return undefined;
}
