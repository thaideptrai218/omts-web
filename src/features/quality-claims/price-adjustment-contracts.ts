import { z } from "zod";
import { refundBody } from "@/features/sales-returns/return-contracts";

/**
 * The price adjustment (GG...) that carries out an accepted price cut offer of a claim: a credit note on the whole invoice. Shapes of api/sales-price-adjustments as the BFF hands them over
 * (through the quality-claims door of /api/operations). Its money is shared like a return: `debtPart` off what the customer owes, `refundPart` paid back with a voucher.
 */
const id = z.guid(), money = z.number(), text = z.string();
export const MAX_ADJUSTMENT_REASON = 1000;

export const adjustmentPreview = z.object({
  claimId: id, claimCode: text, invoiceId: id, invoiceCode: text, invoiceTotal: money, offerAmount: money.nullish(), amount: money, customerDebt: money,
  debtPart: money, refundPart: money, debtAfter: money, owedBackAfter: money.default(0), claimRowVersion: z.string().min(1),
});
export const adjustmentView = z.object({
  id, code: text, claimId: id, claimCode: text, invoiceId: id, invoiceCode: text, salesOrder: z.object({ id, code: text }).nullish(),
  customer: z.object({ id, code: text.nullish(), name: text }), zoneCode: text.nullish(), adjustmentDate: z.iso.date(), reason: text, amount: money, debtPart: money, refundPart: money,
  voucherId: id.nullish(), voucherCode: text.nullish(), invoiceTotal: money, cancelled: z.boolean(), cancelledAt: text.nullish(), cancelReason: text.nullish(), canCancel: z.boolean(), rowVersion: z.string().min(1),
});
export const adjustmentSaved = z.object({ adjustment: adjustmentView, debtAfter: money.nullish(), owedBack: money.default(0), message: text.nullish(), messageCode: text.nullish() });

const reason = z.string().trim().min(1).max(MAX_ADJUSTMENT_REASON), rowVersion = z.string().min(1).max(200);
/** `amount` is left out: the API takes the amount of the offer the trader accepted and refuses any other. */
export const createAdjustmentBody = z.strictObject({ claimId: id, reason, rowVersion, refund: refundBody.optional() });
export const cancelAdjustmentBody = z.strictObject({ reason, rowVersion });

export type AdjustmentPreview = z.infer<typeof adjustmentPreview>;
export type AdjustmentView = z.infer<typeof adjustmentView>;
export type AdjustmentSaved = z.infer<typeof adjustmentSaved>;
