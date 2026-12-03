import { z } from "zod";
import { harvestLotAnswer } from "@/features/cultivation-api/records-contracts";

/**
 * A weighing sheet (phiếu cân) of one harvest lot, as GET /api/harvest-lots/{id}/sheets/{sheetId}/cages answers it (and every cage write): the cages weighed at the port, numbered from 1 on the sheet,
 * the sum per product line, the order the sheet is for, and, when the sheet has a trader, the trader's own cages beside them with the agreement. The trader fields are read defensively.
 */
const id = z.guid(), text = z.string(), kg = z.number();
export const cageRow = z.object({ id, number: z.number().int(), productId: id.nullish(), kg, weighedAt: text.nullish() });
export const traderCage = z.object({ id, number: z.number().int(), kg, weighedAt: text.nullish() });
export const cageProduct = z.object({
  lineNumber: z.number().int().nullish(), productId: id, productCode: text, productName: text,
  harvestedCages: kg.default(0), weighedCages: z.number().default(0), cagesKg: kg.default(0), weighedKg: kg.nullish(),
});
export const sheetStages = ["Weighing", "AwaitingTrader", "AwaitingCooperative", "Agreed"] as const;
export const cageSheet = z.object({
  sheetId: id, sheetNumber: z.number().int().default(1), sheetCode: text,
  salesOrderId: id.nullish(), orderCode: text.nullish(), customerCode: text.nullish(), customerName: text.nullish(),
  /** The kg the order asks for (null for a sheet without an order) and who completed the sheet last. */
  orderKg: kg.nullish(), weighedByName: text.nullish(),
  /** An invoice stands on the sheet: nothing on it changes. */
  invoiced: z.boolean().default(false), completed: z.boolean().default(false),
  /** The caller may set, change or remove the order of the sheet, and delete it when it is empty (the Owner, lot not closed, sheet not invoiced). */
  canChangeOrder: z.boolean().default(false),
  /** The caller may move a cage of this sheet to another sheet of the lot. */
  canMoveCages: z.boolean().default(false),
  lotId: id, lotCode: text, statusId: z.number().int().nullish(), status: text.nullish(), rowVersion: text, harvestedCages: kg.default(0), estimatedKg: kg.default(0),
  cages: z.array(cageRow).default([]), products: z.array(cageProduct).default([]), cagesKg: kg.default(0), weighedKg: kg.nullish(), weighedAt: text.nullish(),
  needsCompleting: z.boolean().default(false), canEdit: z.boolean().default(false),
  orderCodes: z.array(text).default([]), traderName: text.nullish(), traderCages: z.array(traderCage).default([]), traderCagesKg: kg.nullish(),
  agreement: z.object({ agreedAt: text.nullish(), agreedKg: kg.nullish() }).nullish(), needsAgreement: z.boolean().default(false), canAgree: z.boolean().default(false),
  stage: z.enum(sheetStages).nullish().catch(undefined),
  /** The order of the sheet has a purchase request the Owner has not accepted: nobody weighs into the sheet until then. */
  awaitingRequestCode: text.nullish(),
  /** The two weighings (decision of 03/12/2026): the numbers that differ, the Owner's closing that locks both sides, and the Owner's buttons. An older API leaves them out. */
  mismatchedCages: z.array(z.number().int()).default([]), closure: z.object({ closedAt: text, onBehalfReason: text.nullish() }).nullish(),
  canClose: z.boolean().default(false), canCloseOnBehalf: z.boolean().default(false), canReopen: z.boolean().default(false),
});
export type CageSheet = z.infer<typeof cageSheet>;
export type CageRow = z.infer<typeof cageRow>;

/** One line of the sheet list of a lot. */
export const sheetSummary = z.object({
  sheetId: id, number: z.number().int(), code: text, salesOrderId: id.nullish(), orderCode: text.nullish(), customerCode: text.nullish(), customerName: text.nullish(), orderKg: kg.nullish(),
  cageCount: z.number().int().default(0), cagesKg: kg.default(0), traderCageCount: z.number().int().default(0), weighedKg: kg.nullish(), weighedAt: text.nullish(),
  needsCompleting: z.boolean().default(false), completed: z.boolean().default(false), agreed: z.boolean().default(false), needsAgreement: z.boolean().default(false), invoiced: z.boolean().default(false), closed: z.boolean().default(false),
  stage: z.enum(sheetStages).nullish().catch(undefined), rowVersion: text,
});
/** The sheets of a lot with the counts of the whole lot (GET .../sheets, and the answer of deleting a sheet). */
export const lotWeighingSummary = z.object({
  lotId: id, lotCode: text, statusId: z.number().int().nullish(), status: text.nullish(),
  harvestedCages: kg.default(0), weighedCages: kg.default(0), cagesDifference: kg.default(0), cagesKg: kg.default(0), weighedKg: kg.nullish(),
  canCreateOrderSheet: z.boolean().default(false), canWeigh: z.boolean().default(false),
  sheets: z.array(sheetSummary).default([]),
});
export type SheetSummary = z.infer<typeof sheetSummary>;
export type LotWeighingSummary = z.infer<typeof lotWeighingSummary>;

/** "Hoàn tất" of a sheet: the lot as it is now and the sheet with its new version. */
export const sheetWeighed = harvestLotAnswer.extend({ sheet: cageSheet.nullish() });
