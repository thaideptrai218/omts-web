"use client";
import { SelectBox } from "@/components/ui/select-box";
import { vatChoices, type VatCatalogue } from "@/features/input-items/vat-rate";
import { SideRow, fmt } from "@/features/purchase-documents/document-parts";
import { KctVatRow } from "@/features/purchase-documents/kct-vat-row";
import { allExempt, lineRateOf, type LineRate } from "./sales-vat";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";

/** Whether a sales editor shows the "VAT (%)" column: not for an API without the rate catalogue (so such a document reads as before), and only when there is a rate to show or pick. */
export const showsLineVat = (catalogue: VatCatalogue, lines: readonly { vatRateId: string | null }[]) => !catalogue.legacy && (catalogue.rates.length > 0 || lines.some((line) => !!line.vatRateId));

/** The "VAT (%)" cell of a sales line, the same select as the purchase receipt column; the VAT amount is in the totals. */
export function LineVatCell({ position, rate, catalogue, disabled, onPick }: { position: number; rate: LineRate; catalogue: VatCatalogue; disabled?: boolean; onPick(next: LineRate): void }) {
  const choices = vatChoices(catalogue, { id: rate.vatRateId, name: rate.vatName });
  return <SelectBox aria-label={`Thuế GTGT dòng ${position}`} className={purchaseStyles.cellSelect} searchable={false} disabled={disabled || !choices.length} value={rate.vatRateId ?? ""}
    onChange={(event) => { const next = lineRateOf(catalogue, event.target.value); if (next) onPick(next); }}>
    {!rate.vatRateId && <option value="" disabled>—</option>}
    {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
  </SelectBox>;
}

/**
 * The "Thuế GTGT" row of the totals of a sales document: the VAT amount, or "KCT" when no line is taxed (an old document, or a sale of untaxed goods).
 * `side` is a row of the editor aside, `sum` a row of the totals block of a detail, `list` a row of a definition list.
 */
export function SalesVatRow({ layout, vatTotal, lines, valueClassName, label = "Thuế GTGT" }: { layout: "side" | "sum" | "list"; vatTotal: number; lines: readonly { vatPercent: number | null | undefined }[]; valueClassName?: string; label?: string }) {
  if (allExempt(lines) && !vatTotal) return <KctVatRow layout={layout} label={label} valueClassName={valueClassName} />;
  if (layout === "side") return <SideRow label={label}>{fmt(vatTotal)}</SideRow>;
  if (layout === "list") return <div><dt>{label}</dt><dd className={valueClassName}>{fmt(vatTotal)}</dd></div>;
  return <div><span>{label}</span><span>{fmt(vatTotal)}</span></div>;
}
