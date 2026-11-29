"use client";
import Link from "next/link";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { MoneyInput, QuantityStepper, fmt } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { productHref } from "@/features/products/product-helpers";
import { ProductSizeChip } from "@/features/products/product-size";
import styles from "./order-lines.module.css";
import pos from "@/features/sales-pos/pos.module.css";
import { LineVatField } from "@/features/sales-pos/line-vat-field";
import { salesLineVat, type LineRate } from "@/features/sales-pos/sales-vat";
import type { VatCatalogue } from "@/features/input-items/vat-rate";
import { lineAmount, parseQuantity } from "./order-logic";

export type LineUnit = { id: string; name: string; factor: number; salePrice: number | null };
/** One line of the form: a product counted in one of its units, with the quantity typed and the price per that unit; `vatRateId`, `vatName` and `vatPercent` are its output VAT rate. */
export type EditorLine = LineRate & {
  key: string; productId: string; productCode: string; productName: string; units: LineUnit[]; unitId: string;
  quantity: string; unitPrice: number | null; listPrice: number | null; note: string;
  /** What tells the buyer which oyster this is: the group and the description of the product. */
  group?: string;
  /** Average size at maturity in cm (a reference, not a promise). */
  sizeMinCm?: number | null; sizeMaxCm?: number | null;
  /** What was already delivered on the line (in its unit): the line stays, in its unit, and its quantity does not go below it. */
  delivered: number;
};

const unitLabel = (unit: LineUnit) => unit.factor === 1 ? "kg" : `${unit.name} (${unit.factor.toLocaleString("vi-VN")} kg)`;

/**
 * The lines of the order form as the cards of the KiotViet sale screen: product, unit, quantity, price per that unit and amount on the first row; under the name, the note of the line,
 * the kg the quantity stands for and what was already delivered.
 */
export function OrderLinesTable({ lines, catalogue, onChange, onRemove }: { lines: readonly EditorLine[]; catalogue: VatCatalogue; onChange(key: string, patch: Partial<EditorLine>): void; onRemove(key: string): void }) {
  return <>{lines.map((line, index) => {
    const position = index + 1, amount = lineAmount(parseQuantity(line.quantity), line.unitPrice);
    return <div key={line.key} className={pos.card} role="group" aria-label={`Dòng ${position}: ${line.productName}`}>
      <span className={pos.index}>{position}</span>
      <button type="button" className={purchaseStyles.remove} aria-label={`Bỏ dòng ${position}`} title="Bỏ dòng" disabled={line.delivered > 0} onClick={() => onRemove(line.key)}><InterfaceIcon name="trash" /></button>
      <Link className={pos.code} href={productHref(line.productCode)} target="_blank">{line.productCode}</Link>
      <span className={pos.name}><strong>{line.productName}</strong>
        {(line.group || line.sizeMinCm != null) && <span className={styles.chips}>{line.group && <span className={styles.chip}>{line.group}</span>}<ProductSizeChip size={line} /></span>}</span>
      <span className={pos.unit}><select className={styles.unit} aria-label={`Đơn vị tính dòng ${position}`} value={line.unitId} disabled={line.units.length < 2 || line.delivered > 0} onChange={(event) => {
        const next = line.units.find((row) => row.id === event.target.value);
        if (next) onChange(line.key, { unitId: next.id, unitPrice: next.salePrice, listPrice: next.salePrice });
      }}>{line.units.map((row) => <option key={row.id} value={row.id}>{unitLabel(row)}</option>)}</select></span>
      <span className={pos.qty}><QuantityStepper label={`số lượng dòng ${position}`} value={line.quantity} invalid={(parseQuantity(line.quantity) ?? 0) < line.delivered} onChange={(quantity) => onChange(line.key, { quantity })} /></span>
      <span className={pos.price}><MoneyInput label={`Đơn giá dòng ${position}`} value={line.unitPrice} onChange={(unitPrice) => onChange(line.key, { unitPrice })} /></span>
      <span className={pos.amount}>{fmt(amount)}</span>
      <div className={pos.detail}>
        <LineVatField position={position} rate={line} catalogue={catalogue} vatAmount={salesLineVat(amount, line.vatPercent)} onPick={(rate) => onChange(line.key, rate)} />
        <input className={pos.note} aria-label={`Ghi chú dòng ${position}`} placeholder="Ghi chú dòng..." maxLength={500} value={line.note} onChange={(event) => onChange(line.key, { note: event.target.value })} />
        {line.listPrice != null && line.unitPrice !== line.listPrice && <span className={pos.changed}>Niêm yết {fmt(line.listPrice)}</span>}
        {line.delivered > 0 && <span className={pos.left}>Đã giao {fmt(line.delivered)}</span>}
      </div>
    </div>;
  })}</>;
}
