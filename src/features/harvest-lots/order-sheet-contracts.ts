import { z } from "zod";
import { sheetStages } from "./cage-contracts";

/**
 * A weighing sheet (phiếu cân) of one sales order as the invoice screens, the order and the harvest plan read it: which lot it is on, what it weighed per product, how far the trader's agreement is,
 * the invoice that stands on it and whether an invoice can be made from it now. The same shape comes in `orderSheets` of the lots for sale, `sheets` of an order and `sheets` of an order of a plan overview.
 */
const id = z.guid(), text = z.string(), kg = z.number();
export const orderSheet = z.object({
  sheetId: id, sheetCode: text, lotId: id, lotCode: text, zoneId: id.nullish(), zoneCode: text.nullish(),
  harvestedAt: text.nullish(), weighedAt: text.nullish(), cageCount: z.number().default(0),
  /** The kg of the last completed weighing of the sheet; null until it is completed. */
  weighedKg: kg.nullish(),
  /** The kg per product (more than 0 only); empty for a lot recorded before products existed. */
  products: z.array(z.object({ productId: id, productCode: text.nullish(), productName: text.nullish(), kg })).default([]),
  /** Null when the sheet has no trader (nobody has to agree). */
  stage: z.enum(sheetStages).nullish().catch(undefined),
  invoiceCode: text.nullish(),
  /** The order is open, the lot is open and the sheet is completed, unchanged, agreed (when it has a trader) and not invoiced. */
  canInvoice: z.boolean().default(false),
});
export type OrderSheet = z.infer<typeof orderSheet>;

/** What a sheet says of its stage, in the words of the people at the port: the invoice first, then the trader's agreement, else whether the weighing is finished. */
export function orderSheetStageText(sheet: Pick<OrderSheet, "invoiceCode" | "stage" | "weighedKg" | "canInvoice">): string {
  if (sheet.invoiceCode) return "Đã lập hóa đơn";
  const completed = sheet.weighedKg != null;
  switch (sheet.stage) {
    case "AwaitingTrader": return "Chờ thương lái đồng ý";
    case "AwaitingCooperative": return "Chờ hợp tác xã trả lời thương lái";
    case "Agreed": return "Thương lái đã đồng ý";
    case "Weighing": return completed ? "Cần hoàn tất lại" : "Đang cân";
    default: return !completed ? "Đang cân" : sheet.canInvoice ? "Đã cân xong" : "Chưa lập hóa đơn được";
  }
}

/** The kg a sheet holds of one product: its line, or the whole weighed kg for a sheet of a lot recorded before products (which any product may take); 0 when it holds none. */
export function sheetKgOf(sheet: Pick<OrderSheet, "products" | "weighedKg">, productId: string): number {
  if (!sheet.products.length) return sheet.weighedKg ?? 0;
  return sheet.products.find((own) => own.productId === productId)?.kg ?? 0;
}

/** "P2" out of "TH-B1-03-20261117-P2". */
export const sheetShortName = (code: string): string => /-(P\d+)$/.exec(code)?.[1] ?? code;
