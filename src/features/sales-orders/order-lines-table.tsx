"use client";
import Link from "next/link";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { MoneyInput, QuantityStepper, fmt } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { UnitCell } from "@/features/purchase-documents/unit-cell";
import { productHref } from "@/features/products/product-helpers";
import { ProductSizeChip } from "@/features/products/product-size";
import styles from "./order-lines.module.css";
import pos from "@/features/sales-pos/pos.module.css";
import { LineVatCell, showsLineVat } from "@/features/sales-pos/line-vat-field";
import type { LineRate } from "@/features/sales-pos/sales-vat";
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

/** The unit cell of the receipt editor takes an item with its units: the product of the line and the units it is sold in. */
const unitCellLine = (line: EditorLine) => {
  const unit = line.units.find((row) => row.id === line.unitId);
  return {
    item: { id: line.productId, code: line.productCode, name: line.productName, unit: unit?.name ?? "", group: "Other" as const, units: line.units.map((row) => ({ id: row.id, name: row.name, factor: row.factor, code: "", isBase: row.factor === 1 })) },
    itemUnitId: line.unitId, unitName: unit?.name ?? "", unitFactor: unit?.factor ?? 1, floor: line.delivered,
  };
};

/**
 * The lines of the order form as the cards of the KiotViet sale screen: product (with the group and size of the oyster), unit, quantity, price per that unit, VAT (%) and amount on the first row;
 * under it the note of the line and what was already delivered. A line that already gave goods away keeps its unit and cannot be removed, and its quantity does not go below what was delivered.
 */
export function OrderLinesTable({ lines, catalogue, onChange, onRemove }: { lines: readonly EditorLine[]; catalogue: VatCatalogue; onChange(key: string, patch: Partial<EditorLine>): void; onRemove(key: string): void }) {
  const vat = showsLineVat(catalogue, lines);
  return <>{lines.map((line, index) => {
    const position = index + 1, amount = lineAmount(parseQuantity(line.quantity), line.unitPrice);
    return <div key={line.key} className={pos.card} data-vat={vat || undefined} role="group" aria-label={`Dòng ${position}: ${line.productName}`}>
      <span className={pos.index}>{position}</span>
      {line.delivered > 0 ? <span className={pos.remove} /> : <button type="button" className={`${purchaseStyles.remove} ${pos.remove}`} aria-label={`Bỏ dòng ${position}`} title="Bỏ dòng" onClick={() => onRemove(line.key)}><InterfaceIcon name="trash" /></button>}
      <span className={pos.name}>
        <span className={pos.title}><Link className={pos.code} href={productHref(line.productCode)} target="_blank">{line.productCode}</Link><strong>{line.productName}</strong></span>
        {(line.group || line.sizeMinCm != null) && <span className={styles.chips}>{line.group && <span className={styles.chip}>{line.group}</span>}<ProductSizeChip size={line} /></span>}</span>
      <span className={pos.unit}><UnitCell line={unitCellLine(line)} index={index} onPick={(unitId) => {
        const next = line.units.find((row) => row.id === unitId);
        if (next) onChange(line.key, { unitId: next.id, unitPrice: next.salePrice, listPrice: next.salePrice });
      }} /></span>
      <span className={pos.qty}><QuantityStepper label={`số lượng dòng ${position}`} value={line.quantity} invalid={(parseQuantity(line.quantity) ?? 0) < line.delivered} onChange={(quantity) => onChange(line.key, { quantity })} /></span>
      <span className={pos.price}><MoneyInput label={`Đơn giá dòng ${position}`} value={line.unitPrice} onChange={(unitPrice) => onChange(line.key, { unitPrice })} />
        {line.listPrice != null && line.unitPrice !== line.listPrice && <span className={pos.changed}>niêm yết {fmt(line.listPrice)}</span>}</span>
      {vat && <span className={pos.vat}><LineVatCell position={position} rate={line} catalogue={catalogue} onPick={(rate) => onChange(line.key, rate)} /></span>}
      <span className={pos.amount}>{fmt(amount)}</span>
      <div className={pos.detail}>
        <input className={pos.note} aria-label={`Ghi chú dòng ${position}`} placeholder="Ghi chú dòng..." maxLength={500} value={line.note} onChange={(event) => onChange(line.key, { note: event.target.value })} />
        {line.delivered > 0 && <span className={pos.facts}><span className={pos.left}>Đã giao {fmt(line.delivered)}</span></span>}
      </div>
    </div>;
  })}</>;
}
