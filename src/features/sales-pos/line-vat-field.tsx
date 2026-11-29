"use client";
import { SelectBox } from "@/components/ui/select-box";
import { vatChoices, type VatCatalogue } from "@/features/input-items/vat-rate";
import { SideRow, fmt } from "@/features/purchase-documents/document-parts";
import { KctVatRow } from "@/features/purchase-documents/kct-vat-row";
import { allExempt, lineRateOf, type LineRate } from "./sales-vat";
import styles from "./line-vat-field.module.css";

/**
 * "Thuế GTGT" of one line of a sales editor: the rate of the line (the product's rate to start with) and the VAT it makes. Nothing shows for an API without the rate catalogue
 * or for a line the API gave no rate for, so such a document reads as before.
 */
export function LineVatField({ position, rate, catalogue, vatAmount, disabled, onPick }: { position: number; rate: LineRate; catalogue: VatCatalogue; vatAmount: number; disabled?: boolean; onPick(next: LineRate): void }) {
  if (catalogue.legacy || !rate.vatRateId && !catalogue.rates.length) return null;
  const choices = vatChoices(catalogue, { id: rate.vatRateId, name: rate.vatName });
  return <span className={styles.vat}><span>Thuế GTGT</span>
    <SelectBox aria-label={`Thuế GTGT dòng ${position}`} className={`omts-control ${styles.select}`} searchable={false} disabled={disabled || !choices.length} value={rate.vatRateId ?? ""}
      onChange={(event) => { const next = lineRateOf(catalogue, event.target.value); if (next) onPick(next); }}>
      {!rate.vatRateId && <option value="" disabled>—</option>}
      {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
    </SelectBox>
    {vatAmount > 0 && <span className={styles.amount}>{fmt(vatAmount)}</span>}
  </span>;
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
