"use client";
import Link from "next/link";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { MoneyInput, QuantityStepper, fmt } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { LineVatCell, showsLineVat } from "@/features/sales-pos/line-vat-field";
import pos from "@/features/sales-pos/pos.module.css";
import type { VatCatalogue } from "@/features/input-items/vat-rate";
import { UnitCell } from "@/features/purchase-documents/unit-cell";
import { productHref } from "@/features/products/product-helpers";
import { ProductSizeChip } from "@/features/products/product-size";
import type { LotForSale } from "@/features/sales-invoices/contracts";
import { InvoiceLotPicker } from "./invoice-lot-picker";
import { countsInKg, groupDelivery, groupLines, groupTake, isActive, lineMoney, shortLotLabel, unitLeftForLine, withQuantity, type EditorLine, type LineGroup } from "./invoice-editor-logic";
import styles from "./invoice-lines.module.css";

type Props = {
  lines: readonly EditorLine[]; catalogue: VatCatalogue; lots: readonly LotForSale[]; saved: ReadonlyMap<string, number>; notWholeLots: ReadonlySet<string>; kgPerCage?: number;
  onChange(key: string, next: (line: EditorLine) => EditorLine): void; onRemove(key: string): void; onPickUnit(key: string, unitId: string): void; onWholeLot(lotId: string, checked: boolean): void;
  /** Ticks a lot for the product of a group (the group key): the goods of that product are taken from it too. */
  onTakeLot(groupKey: string, lotId: string): void;
  /** Unticks the lot of a line. */
  onDropLot(lineKey: string): void;
};

/** The unit cell of the receipt editor takes an item with its units: the product of the line and the units it is sold in. */
const unitCellLine = (line: EditorLine) => ({
  item: { id: line.productId, code: line.productCode, name: line.productName, unit: line.unitName, group: "Other" as const, units: line.units.map((unit) => ({ id: unit.id, name: unit.name, factor: unit.factor, code: "", isBase: unit.factor === 1 })) },
  itemUnitId: line.unitId, unitName: line.unitName, unitFactor: line.factor,
});

/**
 * The lines of the invoice as the cards of the KiotViet sale screen: one card per product (Mã · Tên · ĐVT · quantity "80/80 kg" · Đơn giá · VAT (%) · Thành tiền) and, under it, the lots
 * the goods are taken from as chips with "+ Chọn lô", the weighed kg and the delivery of the order. The price and the VAT rate are the product's, shared by its lots.
 * With one lot the quantity is typed on the card; with several it is the total, typed per lot in the lot popover.
 */
export function InvoiceEditorLines(props: Props) {
  const vat = showsLineVat(props.catalogue, props.lines);
  return <>{groupLines(props.lines).map((group, order) => <ProductCard key={group.key} {...props} group={group} order={order} vat={vat} />)}</>;
}

function ProductCard({ group, order, vat, lines, catalogue, lots, saved, notWholeLots, onChange, onRemove, onPickUnit, onWholeLot, onTakeLot, onDropLot }: Props & { group: LineGroup; order: number; vat: boolean }) {
  const position = (line: EditorLine) => lines.indexOf(line) + 1;
  const first = group.lines[0], firstPosition = position(first), kg = countsInKg(first), outside = first.orderLineId === null && first.lineId === null;
  const { ordered, delivered, short } = groupDelivery(group), { taken } = groupTake(group);
  const over = ordered !== null && delivered > ordered, single = group.lines.length === 1;
  // An earlier delivery of the order counts in delivered, so the typed number alone is not "delivered/ordered" then: the total is told apart in the facts.
  const deliveredBefore = (first.delivered ?? 0) > 0, unitShort = kg ? "kg" : first.unitName;
  const state = short ? styles.short : over ? styles.over : "";
  const stateTitle = short ? "Giao chưa đủ số lượng đặt" : over ? "Giao nhiều hơn số lượng đặt" : undefined;
  const eachLine = (next: (line: EditorLine) => EditorLine) => group.lines.forEach((line) => onChange(line.key, next));
  /** The quantity typed, never above what is left on the lot. */
  const capped = (value: string, left: number | null) => left !== null && (Number(value.replace(",", ".")) || 0) > left ? String(left) : value;
  const left = unitLeftForLine(first, lines, lots, saved);
  const amount = group.lines.filter(isActive).reduce((sum, line) => sum + lineMoney(line), 0);
  const suffix = <>{ordered === null || deliveredBefore ? "" : `/${fmt(ordered)}`}<span className={styles.unitName}>{unitShort}</span></>;
  return <div className={pos.card} data-vat={vat || undefined} role="group" aria-label={`Dòng ${order + 1}: ${first.productName}`}>
    <span className={pos.index}>{order + 1}</span>
    <button type="button" className={`${purchaseStyles.remove} ${pos.remove}`} aria-label={`Bỏ dòng ${firstPosition}`} title="Bỏ hàng này" onClick={() => group.lines.forEach((line) => onRemove(line.key))}><InterfaceIcon name="trash" /></button>
    <span className={pos.name}>
      <span className={pos.title}>{first.productCode ? <Link className={pos.code} href={productHref(first.productCode)} target="_blank">{first.productCode}</Link> : null}<strong>{first.productName}<ProductSizeChip size={first} /></strong></span>
      {outside && <span className={pos.extra}>Thêm ngoài đơn đặt hàng</span>}</span>
    <span className={pos.unit}><UnitCell line={unitCellLine(first)} index={firstPosition - 1} locked={!outside} onPick={(unitId) => group.lines.forEach((line) => onPickUnit(line.key, unitId))} /></span>
    <span className={pos.qty}><span className={`${styles.qtyCell} ${state}`} title={stateTitle}>{single
      ? <QuantityStepper label={`số lượng dòng ${firstPosition}`} max={left ?? undefined} suffix={suffix} value={kg ? first.kg : first.quantity} onChange={(value) => onChange(first.key, (current) => withQuantity(current, capped(value, left)))} />
      : <QuantityStepper readOnly label={`tổng số lượng dòng ${firstPosition}`} suffix={suffix} value={taken ? String(taken) : ""} onChange={() => undefined} />}</span></span>
    <span className={pos.price}><MoneyInput label={`Đơn giá dòng ${firstPosition}`} value={first.unitPrice} onChange={(unitPrice) => eachLine((current) => ({ ...current, unitPrice: unitPrice || null }))} />
      {first.referencePrice !== null && first.unitPrice !== first.referencePrice && <span className={pos.changed}>giá đã định {fmt(first.referencePrice)}</span>}</span>
    {vat && <span className={pos.vat}><LineVatCell position={firstPosition} rate={first} catalogue={catalogue} onPick={(rate) => eachLine((current) => ({ ...current, ...rate }))} /></span>}
    <span className={pos.amount}>{amount > 0 ? fmt(amount) : "—"}</span>
    <div className={pos.detail}>
      <InvoiceLotPicker group={group} lines={lines} lots={lots} saved={saved} notWholeLots={notWholeLots} onTake={(lotId) => onTakeLot(group.key, lotId)} onDrop={onDropLot} onChange={onChange} onWholeLot={onWholeLot} />
      <div className={pos.facts}>
        {!kg && group.lines.map((line) => <label key={line.key} className={styles.kgField}>Kg cân{!single && line.lotCode ? ` ${shortLotLabel(line.lotCode, lots.find((lot) => lot.id === line.lotId)?.zoneCode)}` : ""}
          <input aria-label={`Kg cân dòng ${position(line)}`} inputMode="decimal" className={purchaseStyles.cellInput} value={line.kg}
            onChange={(event) => onChange(line.key, (current) => ({ ...current, kg: event.target.value.replace(/[^\d.,]/g, "") }))} />kg</label>)}
        {deliveredBefore && ordered !== null && <span className={state} title={stateTitle}>Giao {fmt(delivered)}/{fmt(ordered)} {unitShort}</span>}
      </div>
    </div>
  </div>;
}
