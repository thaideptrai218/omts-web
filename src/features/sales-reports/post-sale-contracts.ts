import { z } from "zod";

/** Hình dạng JSON của GET api/reports/post-sale-issues (REPORT-03); khớp PostSaleIssuesDtos.cs của backend. */
const amount = z.number(), nullableAmount = z.number().nullable(), id = z.guid(), date = z.iso.date();
const choice = z.object({ id, name: z.string() });

export const postSaleGroupBy = ["customer", "zone", "lot"] as const;
export type PostSaleGroupBy = typeof postSaleGroupBy[number];

/** Gộp theo lô thu hoạch thì các số tiền để null (một hóa đơn có thể bán nhiều lô, không chia được). */
const group = z.object({
  key: z.string(), label: z.string(),
  claimsSent: nullableAmount, claimsAwaiting: nullableAmount, claimsRejected: nullableAmount, claimsAccepted: nullableAmount,
  returnsCount: amount, returnedKg: amount, discardedKg: amount, returnsValue: nullableAmount,
  priceCutsCount: nullableAmount, priceCutsAmount: nullableAmount, cancelledCount: nullableAmount, cancelledTotal: nullableAmount,
});
export type PostSaleGroup = z.infer<typeof group>;

export const postSaleReport = z.object({
  computedAt: z.string(), from: date, to: date, groupBy: z.string(),
  filters: z.object({ zones: z.array(choice), customers: z.array(choice) }),
  groups: z.array(group), totals: group,
  message: z.string().nullable(), messageCode: z.string().nullable(),
});
export type PostSaleReport = z.infer<typeof postSaleReport>;

export const postSaleItemList = z.object({
  from: date, to: date, groupBy: z.string(), groupKey: z.string(),
  items: z.array(z.object({
    type: z.enum(["claim", "return", "priceCut", "cancellation"]), date, invoiceId: id, invoiceCode: z.string(),
    customer: choice.nullable(), noteOrReason: z.string().nullable(), amount: nullableAmount,
    status: z.enum(["awaitingResponse", "rejected", "accepted"]).nullable(),
  })),
  message: z.string().nullable(), messageCode: z.string().nullable(),
});
export type PostSaleItemList = z.infer<typeof postSaleItemList>;
