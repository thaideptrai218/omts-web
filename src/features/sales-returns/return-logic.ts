import type { InvoiceDetail } from "@/features/sales-invoice-list/invoice-list-contracts";
import type { Outcome, PreviewLine, ReturnPreview } from "./return-contracts";

/** One lot line of a product on the return: what the invoice sold from that lot and the choice made for it. */
export type ReturnLotLine = { id: string; lotCode: string; lotStatusId: number; lotStatus: string | null; kg: number; amount: number };
/** A product of the invoice as one card: the quantity the invoice sold in its unit ("44 lồng"), the price per that unit, and the lots it came from. */
export type ReturnGroup = { key: string; productName: string; unitName: string; quantity: number; unitPrice: number; amount: number; lines: ReturnLotLine[] };

const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * The lines of the preview grouped by product and unit, like the cards of the invoice. The invoice (when the account may read it) tells the unit and the quantity of each line; without it the
 * lines are counted in kg. A return takes the whole invoice back, so the quantity is the quantity of the invoice and is never edited.
 */
export function groupReturnLines(lines: readonly PreviewLine[], invoice: Pick<InvoiceDetail, "lines"> | null): ReturnGroup[] {
  const groups = new Map<string, ReturnGroup>();
  for (const line of lines) {
    const source = invoice?.lines.find((row) => row.id === line.invoiceLineId);
    const unit = source?.unit && source.unit.factor !== 1 && source.quantity != null ? source.unit : null;
    const key = source ? `${source.productId}:${unit?.id ?? "kg"}` : `name:${line.productName}`;
    const quantity = unit ? source!.quantity as number : line.kg;
    const group = groups.get(key) ?? { key, productName: line.productName, unitName: unit?.name ?? "kg", quantity: 0, unitPrice: source?.unitPrice ?? line.unitPrice, amount: 0, lines: [] };
    group.quantity = round(group.quantity + quantity);
    group.amount = round(group.amount + line.amount);
    group.lines.push({ id: line.invoiceLineId, lotCode: line.lotCode, lotStatusId: line.lotStatusId, lotStatus: line.lotStatus ?? null, kg: line.kg, amount: line.amount });
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** The first lot line (in card order) the Owner has not decided yet; a return is saved only when every lot line is put back for sale or thrown away. */
export const firstUndecided = (groups: readonly ReturnGroup[], choices: Readonly<Record<string, Outcome>>) => groups.flatMap((group) => group.lines).find((line) => !choices[line.id]);

/** The claim a return carries out: the one named in the address when it is Accepted with a return offer, else the only such claim of the invoice. */
export function claimToCarryOut(preview: Pick<ReturnPreview, "qualityClaims">, wanted: string | undefined) {
  const eligible = preview.qualityClaims.filter((claim) => claim.statusId === 3703 && claim.offer === "ReturnAllGoods");
  if (wanted) return eligible.find((claim) => claim.code.toLowerCase() === wanted.toLowerCase());
  return eligible.length === 1 ? eligible[0] : undefined;
}
