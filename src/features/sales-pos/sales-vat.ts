import { salesDefaultVatRate, findVatRate, type VatCatalogue } from "@/features/input-items/vat-rate";

/**
 * Output VAT ("thuế GTGT bán ra") of the sales documents. Prices are without VAT; every line carries the rate it took (a snapshot: the later edits of a rate or of the
 * product do not change it), the VAT of a line is its amount x the percent rounded half up to the dong, and the VAT of a document is the sum of the rounded line VATs.
 */

/** The rate of one line as the screens hold it: the catalogue id, its name ("8%", "KCT") and its percent (null is KCT). All null on a line the API gave no rate for. */
export type LineRate = { vatRateId: string | null; vatName: string | null; vatPercent: number | null };
export const noRate: LineRate = { vatRateId: null, vatName: null, vatPercent: null };

/** `amount x percent / 100`, half up to the dong, in integers so a large amount or a percent such as 8,25 loses nothing. KCT, 0% and "no rate" give 0. */
export function salesLineVat(amount: number, percent: number | null | undefined): number {
  if (!percent || percent <= 0 || !(amount > 0)) return 0;
  const numerator = BigInt(Math.round(amount)) * BigInt(Math.round(percent * 100));
  return Number((BigInt(2) * numerator + BigInt(10000)) / BigInt(20000));
}
export const salesVatTotal = (lines: readonly { amount: number; vatPercent: number | null | undefined }[]) => lines.reduce((sum, line) => sum + salesLineVat(line.amount, line.vatPercent), 0);
/** True when no line is taxed (every rate is KCT or missing): the VAT row then reads "KCT" instead of 0. */
export const allExempt = (lines: readonly { vatPercent: number | null | undefined }[]) => lines.every((line) => line.vatPercent == null);

/** What a rate is called on a document: its own name, "KCT" for a line made before output VAT. */
export const rateLabel = (name: string | null | undefined) => name || "KCT";

/** The rate a rate of the catalogue gives a line. */
export const lineRateOf = (catalogue: VatCatalogue, id: string): LineRate | undefined => {
  const rate = findVatRate(catalogue, id);
  return rate ? { vatRateId: rate.id, vatName: rate.name, vatPercent: rate.percent } : undefined;
};

/** The rate a new line of a product starts with: the product's own sales rate, else the sales default of the catalogue, else none (an API without output VAT). */
export function productLineRate(product: { salesVatRateId?: string | null; salesVatRateName?: string | null; salesVatPercent?: number | null }, catalogue: VatCatalogue): LineRate {
  if (product.salesVatRateId) return { vatRateId: product.salesVatRateId, vatName: product.salesVatRateName ?? null, vatPercent: product.salesVatPercent ?? null };
  const fallback = catalogue.legacy ? undefined : salesDefaultVatRate(catalogue);
  return fallback ? { vatRateId: fallback.id, vatName: fallback.name, vatPercent: fallback.percent } : noRate;
}

/** `vatRateId` of a line for the API: only a rate that is known; leaving it out lets the API keep or fill the rate. */
export const rateWire = (rate: Pick<LineRate, "vatRateId">): { vatRateId?: string } => rate.vatRateId ? { vatRateId: rate.vatRateId } : {};
