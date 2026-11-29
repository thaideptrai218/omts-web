"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { MoneyInput, QuantityStepper, fmt } from "@/features/purchase-documents/document-parts";
import purchaseStyles from "@/features/purchase-documents/purchases.module.css";
import { LineVatCell, showsLineVat } from "@/features/sales-pos/line-vat-field";
import type { VatCatalogue } from "@/features/input-items/vat-rate";
import { UnitCell } from "@/features/purchase-documents/unit-cell";
import { productHref } from "@/features/products/product-helpers";
import { ProductSizeChip } from "@/features/products/product-size";
import type { LotForSale } from "@/features/sales-invoices/contracts";
import { InvoiceLotSelect } from "./invoice-lot-select";
import { countsInKg, fillFromLot, groupDelivery, groupLines, isActive, kgLeftForLine, lineMoney, lotOptions, quantityForKg, stillNeeded, withQuantity, type EditorLine, type LineGroup } from "./invoice-editor-logic";
import styles from "./invoice-lines.module.css";

type Props = {
  lines: readonly EditorLine[]; catalogue: VatCatalogue; lots: readonly LotForSale[]; saved: ReadonlyMap<string, number>; notWholeLots: ReadonlySet<string>; kgPerCage?: number;
  onChange(key: string, next: (line: EditorLine) => EditorLine): void; onRemove(key: string): void; onPickUnit(key: string, unitId: string): void; onWholeLot(lotId: string, checked: boolean): void;
  /** Another lot for the product of the group (a new lot row with nothing typed). */
  onAddLot(key: string): void;
};

/** The unit cell of the receipt editor takes an item with its units: the product of the line and the units it is sold in. */
const unitCellLine = (line: EditorLine) => ({
  item: { id: line.productId, code: line.productCode, name: line.productName, unit: line.unitName, group: "Other" as const, units: line.units.map((unit) => ({ id: unit.id, name: unit.name, factor: unit.factor, code: "", isBase: unit.factor === 1 })) },
  itemUnitId: line.unitId, unitName: line.unitName, unitFactor: line.factor,
});

/**
 * The lines of the invoice in the table of the receipt editor: one row per product (Mã · Tên · ĐVT · Giao / Đặt "90/100" · Đơn giá · Thành tiền) and, under it, one row per weighed lot the
 * goods are taken from: the lot (the lots of the harvest plan of the order first), what is left on it, the weighed kg and the quantity of this delivery. The price is the product's, shared by its lots.
 */
export function InvoiceEditorLines({ lines, catalogue, lots, saved, notWholeLots, onChange, onRemove, onPickUnit, onWholeLot, onAddLot }: Props) {
  const position = (line: EditorLine) => lines.indexOf(line) + 1;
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
  const eachLine = (group: LineGroup, next: (line: EditorLine) => EditorLine) => group.lines.forEach((line) => onChange(line.key, next));

  const vat = showsLineVat(catalogue, lines);
  return <table className={purchaseStyles.lines}><thead><tr>
    <th className={purchaseStyles.narrow} /><th className={purchaseStyles.narrow}>STT</th><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th>
    <th className={purchaseStyles.num} title="Giao / Đặt">Giao / Đặt</th><th className={purchaseStyles.num}>Đơn giá</th>{vat && <th className={purchaseStyles.num}>VAT (%)</th>}<th className={purchaseStyles.num}>Thành tiền</th>
  </tr></thead>{groupLines(lines).map((group, order) => {
    const first = group.lines[0], firstPosition = position(first), kg = countsInKg(first), outside = first.orderLineId === null && first.lineId === null;
    const { ordered, delivered, short } = groupDelivery(group);
    const over = ordered !== null && delivered > ordered;
    // With one lot the quantity is typed on the product row, beside delivered/ordered; with several, each lot row has its own.
    const single = group.lines.length === 1;
    // An earlier delivery of the order counts in delivered, so the typed number alone is not "delivered/ordered" then: show the total apart.
    const deliveredBefore = (first.delivered ?? 0) > 0;
    const stepperOf = (line: EditorLine, suffix?: ReactNode) => {
      const left = lotLeft(line);
      return <QuantityStepper label={`số lượng dòng ${position(line)}`} max={left ?? undefined} suffix={suffix} value={kg ? line.kg : line.quantity} onChange={(value) => onChange(line.key, (current) => withQuantity(current, capped(value, left)))} />;
    };
    const unitShort = kg ? "kg" : first.unitName;
    const amount = group.lines.filter(isActive).reduce((sum, line) => sum + lineMoney(line), 0);
    const takenLots = (line: EditorLine) => new Set(group.lines.filter((other) => other.key !== line.key && other.lotId).map((other) => other.lotId));
    const canAdd = group.lines.every((line) => line.lotId) && lotOptions({ ...first, lotId: "", lotCode: "" }, lots, new Set(group.lines.map((line) => line.lotId))).length > 0;
    return <tbody key={group.key}>
      <tr className={styles.head}>
        <td className={purchaseStyles.narrow}><button type="button" className={purchaseStyles.remove} aria-label={`Bỏ dòng ${firstPosition}`} title="Bỏ hàng này" onClick={() => group.lines.forEach((line) => onRemove(line.key))}><InterfaceIcon name="trash" /></button></td>
        <td className={purchaseStyles.narrow}>{order + 1}</td>
        <td>{first.productCode ? <Link className={purchaseStyles.code} href={productHref(first.productCode)} target="_blank">{first.productCode}</Link> : "—"}</td>
        <td>{first.productName}<ProductSizeChip size={first} />{outside && <span className={purchaseStyles.sub}>Thêm ngoài đơn đặt hàng</span>}</td>
        <td><UnitCell line={unitCellLine(first)} index={firstPosition - 1} locked={!outside} onPick={(unitId) => group.lines.forEach((line) => onPickUnit(line.key, unitId))} /></td>
        <td className={purchaseStyles.num}><div className={`${styles.qtyCell}${short ? ` ${styles.short}` : over ? ` ${styles.over}` : ""}`} title={short ? "Giao chưa đủ số lượng đặt" : over ? "Giao nhiều hơn số lượng đặt" : undefined}>
          {single && !deliveredBefore ? stepperOf(first, <>{ordered === null ? "" : `/${fmt(ordered)}`}<span className={styles.unitName}>{unitShort}</span></>)
            : <span className={styles.delivery}>{ordered === null ? fmt(delivered) : `${fmt(delivered)}/${fmt(ordered)}`}<span className={styles.unitName}>{unitShort}</span></span>}
        </div></td>
        <td><MoneyInput label={`Đơn giá dòng ${firstPosition}`} className={purchaseStyles.cellInput} value={first.unitPrice} onChange={(unitPrice) => eachLine(group, (current) => ({ ...current, unitPrice: unitPrice || null }))} />
          {first.referencePrice !== null && first.unitPrice !== first.referencePrice && <span className={purchaseStyles.cap}>giá đã định {fmt(first.referencePrice)}</span>}</td>
        {vat && <td><LineVatCell position={firstPosition} rate={first} catalogue={catalogue} onPick={(rate) => eachLine(group, (current) => ({ ...current, ...rate }))} /></td>}
        <td className={purchaseStyles.amount}>{amount > 0 ? fmt(amount) : "—"}</td>
      </tr>
      {group.lines.map((line, index) => {
        const pos = position(line), left = lotLeft(line), whole = !!line.lotId && !notWholeLots.has(line.lotId);
        const need = stillNeeded(group, line);
        return <tr key={line.key} className={`${styles.lotRow}${index === group.lines.length - 1 && !canAdd ? ` ${styles.last}` : ""}`}>
          <td className={purchaseStyles.narrow}>{group.lines.length > 1 && <button type="button" className={purchaseStyles.remove} aria-label={`Bỏ lô dòng ${pos}`} title="Bỏ lô này" onClick={() => onRemove(line.key)}><InterfaceIcon name="trash" /></button>}</td>
          <td className={purchaseStyles.narrow} />
          <td colSpan={3} className={styles.lotCell}>
            <InvoiceLotSelect position={pos} options={lotOptions(line, lots, takenLots(line))} value={line.lotId}
              onPick={(lotId, lotCode) => onChange(line.key, (current) => fillFromLot({ ...current, lotId, lotCode }, lots.find((lot) => lot.id === lotId), need))} />
            <div className={styles.meta}>
              {left !== null && <span className={left > 0 ? styles.left : `${styles.left} ${styles.leftNone}`} title="Còn trên lô theo số kg cân, quy ra đơn vị của dòng">Còn {fmt(left)} {unitShort}</span>}
              {!kg && <label className={styles.kgField}>Kg cân<input aria-label={`Kg cân dòng ${pos}`} inputMode="decimal" className={`${purchaseStyles.cellInput} ${styles.kgInput}`} value={line.kg}
                onChange={(event) => onChange(line.key, (current) => ({ ...current, kg: event.target.value.replace(/[^\d.,]/g, "") }))} />kg</label>}
              {left !== null && <label><input type="checkbox" aria-label={`Bán hết lô dòng ${pos}`} checked={whole} onChange={(event) => {
                onWholeLot(line.lotId, event.target.checked);
                if (event.target.checked) onChange(line.key, (current) => withQuantity(current, String(left)));
              }} />Bán hết lô</label>}
            </div>
          </td>
          <td className={purchaseStyles.num}>{(!single || deliveredBefore) && <div className={styles.qtyCell}>{stepperOf(line)}</div>}</td>
          <td />{vat && <td />}
          <td className={styles.subAmount}>{isActive(line) ? fmt(lineMoney(line)) : "—"}</td>
        </tr>;
      })}
      {canAdd && <tr className={`${styles.lotRow} ${styles.last}`}><td colSpan={2} /><td colSpan={vat ? 7 : 6}>
        <button type="button" className={styles.addLot} onClick={() => onAddLot(first.key)}><InterfaceIcon name="add" />Thêm lô</button></td></tr>}
    </tbody>;
  })}</table>;
}
