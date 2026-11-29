"use client";
import Link from "next/link";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { MoneyInput, QuantityStepper, fmt } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { LineVatField } from "@/features/sales-pos/line-vat-field";
import styles from "@/features/sales-pos/pos.module.css";
import type { VatCatalogue } from "@/features/input-items/vat-rate";
import { UnitCell } from "@/features/purchase-documents/unit-cell";
import { productHref } from "@/features/products/product-helpers";
import { ProductSizeChip } from "@/features/products/product-size";
import type { LotForSale } from "@/features/sales-invoices/contracts";
import { InvoiceLotSelect } from "./invoice-lot-select";
import { countsInKg, fillFromLot, isActive, kgLeftForLine, lineMoney, lineVatMoney, lotOptions, quantityForKg, withQuantity, type EditorLine } from "./invoice-editor-logic";

type Props = {
  lines: readonly EditorLine[]; catalogue: VatCatalogue; lots: readonly LotForSale[]; saved: ReadonlyMap<string, number>; notWholeLots: ReadonlySet<string>; kgPerCage?: number;
  onChange(key: string, next: (line: EditorLine) => EditorLine): void; onRemove(key: string): void; onPickUnit(key: string, unitId: string): void; onWholeLot(lotId: string, checked: boolean): void;
};

/** The unit cell of the receipt editor takes an item with its units: the product of the line and the units it is sold in. */
const unitCellLine = (line: EditorLine) => ({
  item: { id: line.productId, code: line.productCode, name: line.productName, unit: line.unitName, group: "Other" as const, units: line.units.map((unit) => ({ id: unit.id, name: unit.name, factor: unit.factor, code: "", isBase: unit.factor === 1 })) },
  itemUnitId: line.unitId, unitName: line.unitName, unitFactor: line.factor,
});

/**
 * The lines of the invoice as the cards of the KiotViet sale screen. The first row holds the product, the quantity of this delivery in the unit of the line, the price per unit (the order's
 * price to start from, free to bargain) and the amount; the row under the name holds the harvest lot with what is left on it (like the batch of KiotViet), the "sold the whole lot" mark,
 * the weighed kg (always needed for the stock book) and, for an invoice of an order, what was ordered and already delivered.
 */
export function InvoiceEditorLines({ lines, catalogue, lots, saved, notWholeLots, onChange, onRemove, onPickUnit, onWholeLot }: Props) {
  /**
   * What is left for the line, in its unit: the kg of its product on the lot, plus what the saved invoice gives back, less what the other lines take from the same lot (the weighed kg are the truth).
   * Rounded down, so the kg it stands for never exceed the lot. Null without a lot the API lists for sale.
   */
  const lotLeft = (line: EditorLine) => {
    const kg = kgLeftForLine(line, lines, lots, saved);
    return kg === null ? null : quantityForKg(kg, line.factor);
  };
  /** The quantity typed, never above what is left on the lot. */
  const capped = (value: string, left: number | null) => left !== null && (Number(value.replace(",", ".")) || 0) > left ? String(left) : value;
  return <>{lines.map((line, index) => {
    const position = index + 1, kg = countsInKg(line), outside = line.orderLineId === null && line.lineId === null, left = lotLeft(line);
    const whole = !!line.lotId && !notWholeLots.has(line.lotId);
    const unitShort = kg ? "kg" : line.unitName;
    return <div key={line.key} className={styles.card} role="group" aria-label={`Dòng ${position}: ${line.productName}`}>
      <span className={styles.index}>{position}</span>
      <button type="button" className={purchaseStyles.remove} aria-label={`Bỏ dòng ${position}`} title="Bỏ dòng" onClick={() => onRemove(line.key)}><InterfaceIcon name="trash" /></button>
      {line.productCode ? <Link className={styles.code} href={productHref(line.productCode)} target="_blank">{line.productCode}</Link> : <span className={styles.code}>—</span>}
      <span className={styles.name}><strong>{line.productName}<ProductSizeChip size={line} /></strong>{outside && <span className={styles.extra}>Thêm ngoài đơn đặt hàng</span>}</span>
      <span className={styles.unit}><UnitCell line={unitCellLine(line)} index={index} locked={!outside} onPick={(unitId) => onPickUnit(line.key, unitId)} /></span>
      <span className={styles.qty}><QuantityStepper label={`số lượng dòng ${position}`} max={left ?? undefined} value={kg ? line.kg : line.quantity} onChange={(value) => onChange(line.key, (current) => withQuantity(current, capped(value, left)))} /></span>
      <span className={styles.price}><MoneyInput label={`Đơn giá dòng ${position}`} value={line.unitPrice} onChange={(unitPrice) => onChange(line.key, (current) => ({ ...current, unitPrice: unitPrice || null }))} /></span>
      <span className={styles.amount}>{isActive(line) ? fmt(lineMoney(line)) : "—"}</span>
      <div className={styles.detail}>
        <span className={styles.lot}><InvoiceLotSelect position={position} options={lotOptions(line, lots)} value={line.lotId} onPick={(lotId, lotCode) => onChange(line.key, (current) => fillFromLot({ ...current, lotId, lotCode }, lots.find((lot) => lot.id === lotId)))} /></span>
        {left !== null && <span className={left > 0 ? styles.left : `${styles.left} ${styles.leftNone}`} title="Còn trên lô theo số kg cân, quy ra đơn vị của dòng">Còn {fmt(left)} {unitShort}</span>}
        {left !== null && <label><input type="checkbox" aria-label={`Bán hết lô dòng ${position}`} checked={whole} onChange={(event) => {
          onWholeLot(line.lotId, event.target.checked);
          if (event.target.checked) onChange(line.key, (current) => withQuantity(current, String(left)));
        }} />Bán hết lô</label>}
        {!kg && <label>Kg cân <input aria-label={`Kg cân dòng ${position}`} inputMode="decimal" className={styles.kg} value={line.kg} onChange={(event) => onChange(line.key, (current) => ({ ...current, kg: event.target.value.replace(/[^\d.,]/g, "") }))} /></label>}
        <LineVatField position={position} rate={line} catalogue={catalogue} vatAmount={lineVatMoney(line)} onPick={(rate) => onChange(line.key, (current) => ({ ...current, ...rate }))} />
        {line.ordered !== null && <span>Đặt {fmt(line.ordered)} · đã giao {fmt(line.delivered ?? 0)}</span>}
        {line.referencePrice !== null && line.unitPrice !== line.referencePrice && <span className={styles.changed}>Giá đã định {fmt(line.referencePrice)}</span>}
      </div>
    </div>;
  })}</>;
}
