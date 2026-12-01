import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";
import { weighedKgValue } from "./contracts";

type SlotSheet = { cageSlots?: number | null; harvestedCages: number; cages: readonly { number: number }[]; traderCages: readonly { number: number }[] };

/**
 * The cages to weigh, Lồng 1..N: what the API says (`cageSlots`), else the cages harvested rounded up (never fewer than the cages already weighed).
 * Undefined when nothing says (an old lot with no cage count): the sheet then has no end and never reads "full".
 */
export function slotCount(sheet: Pick<SlotSheet, "cageSlots" | "harvestedCages" | "cages">): number | undefined {
  if (sheet.cageSlots != null) return sheet.cageSlots;
  return sheet.harvestedCages > 0 ? Math.max(Math.ceil(sheet.harvestedCages), sheet.cages.length) : undefined;
}

/** The numbers the sheet lists: 1..N plus every cage number that exists, ours or the trader's, so a cage weighed outside 1..N (an older lot) is never hidden. Sorted ascending. */
export function slotNumbers(sheet: SlotSheet, queued: readonly number[] = []): number[] {
  const slots = slotCount(sheet) ?? 0;
  return [...new Set([...Array.from({ length: slots }, (_, index) => index + 1), ...sheet.cages.map((cage) => cage.number), ...sheet.traderCages.map((cage) => cage.number), ...queued])].sort((a, b) => a - b);
}

/** The lowest slot in 1..N that is neither weighed nor queued: where the next cage goes. Undefined when every slot is taken. Without a known N the next number after the taken ones. */
export function nextFreeSlot(slots: number | undefined, taken: ReadonlySet<number>): number | undefined {
  const end = slots ?? Math.max(0, ...taken) + 1;
  for (let slot = 1; slot <= end; slot += 1) if (!taken.has(slot)) return slot;
  return undefined;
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

/** A lot waiting for a trader to see the same cages: plain Vietnamese for the refusals of the cage routes; undefined leaves the generic text. */
export function cageErrorText(result: Exclude<WorkspaceResult<unknown>, { status: "success" }>, action: "cage" | "complete"): string | undefined {
  if (result.httpStatus === 403) return "Bạn không có quyền cân lô này.";
  if (result.httpStatus === 404) return "Không tìm thấy lô hoặc lồng này. Hãy tải lại phiếu cân.";
  if (result.code === "MSG06") return "Phiếu cân vừa được người khác thay đổi. Hãy tải lại phiếu rồi hoàn tất.";
  if (result.httpStatus === 409) return "Lô đã đóng hoặc đã đổi trạng thái nên không sửa được phiếu cân. Hãy tải lại phiếu.";
  if (result.httpStatus === 400 && result.problem?.field?.toLowerCase() === "cages") return "Lô đã cân đủ số lồng. Hãy tải lại phiếu cân.";
  if (result.httpStatus === 400 && result.problem?.field?.toLowerCase() === "number") return "Số lồng này đã có người cân hoặc nằm ngoài số lồng của lô. Hãy tải lại phiếu cân.";
  if (result.httpStatus === 400) return action === "cage" ? "Số kg phải lớn hơn 0 và có tối đa 3 số lẻ, sản phẩm phải thuộc lô này." : "Chưa hoàn tất được. Hãy cân ít nhất một lồng cho mỗi sản phẩm của lô.";
  return undefined;
}
