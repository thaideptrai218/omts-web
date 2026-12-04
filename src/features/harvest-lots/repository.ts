import { z } from "zod";
import { harvestDetail, harvestLotAnswer } from "@/features/cultivation-api/records-contracts";
import { createOperationsRepository } from "@/features/operations/repository";
import { cageSheet, lotWeighingSummary, sheetWeighed } from "./cage-contracts";
import { lotMovements, lotPage, type LotListQuery } from "./contracts";

const repository = createOperationsRepository("harvest");
const removed = z.object({ done: z.literal(true) });

/** The calls of the Lô thu hoạch screen, all through the harvest door of the BFF (`/api/operations/harvest`). */
export const lotRepository = {
  list: (query: LotListQuery, signal?: AbortSignal) => repository.read("lots", query, lotPage, signal),
  /** The file takes the same filters as the list, without paging. */
  exportList: (query: LotListQuery) => repository.download(query),
  movements: (id: string, zoneId: string, signal?: AbortSignal) => repository.read("movements", { id, zoneId }, lotMovements, signal),
  detail: (id: string, zoneId: string, signal?: AbortSignal) => repository.read("detail", { id, zoneId }, harvestDetail, signal),
  /** The sheets of the lot with the counts of the whole lot. */
  sheets: (id: string, zoneId: string, signal?: AbortSignal) => repository.read("sheets", { id, zoneId }, lotWeighingSummary, signal),
  /** One weighing sheet: the cages weighed at the port, the sums, and the trader's cages beside them. */
  sheetCages: (id: string, zoneId: string, sheetId: string, signal?: AbortSignal) => repository.read("sheet-cages", { id, zoneId, sheetId }, cageSheet, signal),
  /** A sheet for an order (the Owner), or, without `salesOrderId`, the lot's sheet for cages of no order. */
  createSheet: (id: string, zoneId: string, body: { salesOrderId?: string }) => repository.write("sheet-create", body, cageSheet, id, zoneId),
  /** Another order for the sheet, or `null` to take the order off. */
  setSheetOrder: (id: string, zoneId: string, body: { sheetId: string; salesOrderId: string | null; rowVersion: string }) => repository.write("sheet-order", body, cageSheet, id, zoneId),
  deleteSheet: (id: string, zoneId: string, sheetId: string) => repository.write("sheet-delete", { sheetId }, lotWeighingSummary, id, zoneId),
  /** `clientOperationId` makes an add safe to send again after a lost answer. Each cage write answers the whole sheet. */
  addCage: (id: string, zoneId: string, body: { sheetId: string; kg: number; productId?: string; clientOperationId: string; number?: number }) => repository.write("sheet-cage-add", body, cageSheet, id, zoneId),
  /** Correct a cage and/or move it to another sheet of the lot; the answer is the sheet the cage was on. */
  updateCage: (id: string, zoneId: string, body: { sheetId: string; cageId: string; kg?: number; productId?: string; moveToSheetId?: string }) => repository.write("sheet-cage-update", body, cageSheet, id, zoneId),
  removeCage: (id: string, zoneId: string, sheetId: string, cageId: string) => repository.write("sheet-cage-remove", { sheetId, cageId }, cageSheet, id, zoneId),
  /** "Hoàn tất": the kg of the sheet become the sum of its cages, and the kg of the lot the sum of its completed sheets. */
  weigh: (id: string, zoneId: string, body: { sheetId: string; rowVersion: string; weighedAt?: string }) => repository.write("sheet-weigh", body, sheetWeighed, id, zoneId),
  closeSheet: (id: string, zoneId: string, body: { sheetId: string; rowVersion: string; onBehalf?: boolean; reason?: string }) => repository.write("sheet-close", body, cageSheet, id, zoneId),
  reopenSheet: (id: string, zoneId: string, body: { sheetId: string; rowVersion: string; reason: string }) => repository.write("sheet-unclose", body, cageSheet, id, zoneId),
  reopen: (id: string, zoneId: string, body: unknown) => repository.write("reopen", body, harvestLotAnswer, id, zoneId),
  close: (id: string, zoneId: string, body: unknown) => repository.write("close", body, harvestLotAnswer, id, zoneId),
  remove: (id: string, zoneId: string, reason: string, rowVersion: string) => repository.write("remove", { reason, rowVersion }, removed, id, zoneId),
};
