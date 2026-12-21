"use client";
import { useRef, useState } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { Popover } from "@/components/ui/management-screen/time-range-filter";
import { orderSheetStageText, sheetKgOf, sheetShortName, type OrderSheet } from "@/features/harvest-lots/order-sheet-contracts";
import { QuantityStepper, fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import type { LotForSale } from "@/features/sales-invoices/contracts";
import {
  sellWholeLot, takesWholeLot, countsInKg, groupLotOptions, groupTake, isActive, isSheetLine, kgLeftForLine, lineQuantity, sheetsOfProduct, shortHarvestDate, shortLotLabel, unitLeftForLine, withQuantity,
  type EditorLine, type LineGroup,
} from "./invoice-editor-logic";
import styles from "./invoice-lines.module.css";

/** The weighing sheets of the order the invoice is made from: `own` are the sheets the invoice being changed already stands on (they stay available to it). */
export type OrderSheets = { orderCode: string; customerName?: string | null; sheets: readonly OrderSheet[]; own: ReadonlySet<string> };
type Props = {
  group: LineGroup; lines: readonly EditorLine[]; lots: readonly LotForSale[]; saved: ReadonlyMap<string, number>; order?: OrderSheets;
  onTake(lotId: string): void; onTakeSheet(sheetId: string): void; onDrop(lineKey: string): void; onChange(key: string, next: (line: EditorLine) => EditorLine): void;
};

const fullDate = (date: string | undefined) => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : "—");
/** What a line takes from its lot, as the chip says it: kg for a line counted in kg, else the quantity in its unit. */
const takenText = (line: EditorLine) => {
  const quantity = lineQuantity(line);
  return !isActive(line) || quantity === null ? "" : countsInKg(line) ? `${fmt(quantity)} kg` : `${fmt(quantity)} ${line.unitName}`;
};

/**
 * The lots of one product on the card, like the batch of KiotViet: a chip per chosen lot (short label, harvest date, what is taken, ✕ to drop it) and "+ Chọn lô",
 * which opens the weighing sheets of the order (tick to take, the kg are the sheet's) above a small table of the lots with free kg left to tick, with how much to take from each.
 * The chip of a sheet line says the sheet (P1, P2...) and carries a lock: its kg cannot be typed.
 */
export function InvoiceLotPicker({ group, lines, lots, saved, order, onTake, onTakeSheet, onDrop, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null), opener = useRef<HTMLButtonElement>(null);
  const first = group.lines[0], chosen = group.lines.filter((line) => line.lotId);
  const name = first.productName;
  const close = (returnFocus: boolean) => { setOpen(false); if (returnFocus) opener.current?.focus(); };
  return <div ref={anchor} className={styles.lots}>
    {chosen.map((line) => {
      const lot = lots.find((row) => row.id === line.lotId), sheet = order?.sheets.find((row) => row.sheetId === line.sheetId), sheetLine = isSheetLine(line);
      const label = shortLotLabel(line.lotCode, lot?.zoneCode ?? sheet?.zoneCode ?? undefined), date = shortHarvestDate(lot?.harvestDate ?? sheet?.harvestedAt?.slice(0, 10));
      const text = sheetLine ? [label, date, sheetShortName(line.sheetCode ?? ""), takenText(line)] : [label, date, takenText(line)];
      return <span key={line.key} className={styles.lotGroup}>
        <span className={styles.chip}>
          <button type="button" className={styles.chipMain} title={sheetLine ? `Phiếu cân ${line.sheetCode} · lô ${line.lotCode}` : `Lô ${line.lotCode}`}
            aria-label={sheetLine ? `Phiếu cân ${line.sheetCode}: sửa lô của ${name}` : `Lô ${line.lotCode}: sửa lô của ${name}`} onClick={() => setOpen(true)}>
            {sheetLine && <span className={styles.lock} aria-hidden="true"><InterfaceIcon name="lock" /></span>}{text.filter(Boolean).join(" · ")}</button>
          <button type="button" className={styles.chipDrop} aria-label={sheetLine ? `Bỏ phiếu cân ${line.sheetCode} của ${name}` : `Bỏ lô ${line.lotCode} của ${name}`} title={sheetLine ? "Bỏ phiếu cân này" : "Bỏ lô này"} onClick={() => onDrop(line.key)}>✕</button>
        </span>
        {lot?.originState === "Withdrawn" && <StatusPill tone="danger">Nguồn gốc đã thu hồi</StatusPill>}
      </span>;
    })}
    {!chosen.length && <span className={styles.noLot}>Chưa chọn lô</span>}
    <button ref={opener} type="button" className={styles.addLot} aria-expanded={open} aria-label={`Chọn lô cho ${name}`} onClick={() => setOpen((current) => !current)}><InterfaceIcon name="add" />Chọn lô</button>
    {open && <Popover anchor={anchor} label={`Chọn lô cho ${name}`} placement="below" onClose={close}>
      <LotTable group={group} lines={lines} lots={lots} saved={saved} order={order} onTake={onTake} onTakeSheet={onTakeSheet} onDrop={onDrop} onChange={onChange} onDone={() => close(true)} />
    </Popover>}
  </div>;
}

function LotTable({ group, lines, lots, saved, order, onTake, onTakeSheet, onDrop, onChange, onDone }: Props & { onDone(): void }) {
  const first = group.lines[0], options = groupLotOptions(group, lots), kg = countsInKg(first);
  const { taken, needed } = groupTake(group);
  const unit = kg ? "kg" : first.unitName;
  const sheets = order ? sheetsOfProduct(order.sheets, first.productId) : [];
  return <div className={styles.picker}>
    {order && sheets.length > 0 && <section className={styles.section} aria-label={`Phiếu cân của đơn ${order.orderCode}`}>
      <h4 className={styles.sectionTitle}>Phiếu cân của đơn {order.orderCode}{order.customerName ? <span className={styles.muted}> · {order.customerName}</span> : null}</h4>
      <table className={styles.pickerTable}>
        <thead><tr><th /><th>Phiếu cân</th><th>Thời gian cân</th><th className={styles.num}>Kg</th><th>Trạng thái</th></tr></thead>
        <tbody>{sheets.map((sheet) => {
          const line = group.lines.find((row) => row.sheetId === sheet.sheetId), ready = sheet.canInvoice || order.own.has(sheet.sheetId);
          return <tr key={sheet.sheetId} className={line ? styles.picked : !ready ? styles.waiting : undefined}>
            <td><input type="checkbox" className="omts-check" aria-label={`Chọn phiếu cân ${sheet.sheetCode}`} checked={!!line} disabled={!line && !ready}
              onChange={(event) => event.target.checked ? onTakeSheet(sheet.sheetId) : line && onDrop(line.key)} /></td>
            <td><strong>{sheet.sheetCode}</strong><span className={styles.lotSub}>{shortLotLabel(sheet.lotCode, sheet.zoneCode ?? undefined)}{sheet.cageCount ? ` · ${fmt(sheet.cageCount)} lồng` : ""}</span></td>
            <td>{sheet.weighedAt ? viDateTime(sheet.weighedAt) : "—"}</td>
            <td className={styles.num}>{fmt(sheetKgOf(sheet, first.productId))}</td>
            <td><span className={ready ? styles.stageReady : styles.stageWait}>{order.own.has(sheet.sheetId) ? "Trên hóa đơn này" : sheet.invoiceCode ? `Đã lập hóa đơn ${sheet.invoiceCode}` : orderSheetStageText(sheet)}</span></td>
          </tr>;
        })}</tbody>
      </table>
    </section>}
    <section className={styles.section} aria-label="Hàng tồn chưa gắn đơn">
      {order && sheets.length > 0 && <h4 className={styles.sectionTitle}>Hàng tồn chưa gắn đơn</h4>}
      <table className={styles.pickerTable}>
        <thead><tr><th /><th>Lô</th><th>Ngày thu</th><th className={styles.num}>Còn (kg)</th><th className={styles.num}>Lấy ({unit})</th><th>Bán hết lô</th></tr></thead>
        <tbody>{options.map((option) => {
          const line = group.lines.find((row) => row.lotId === option.id && !isSheetLine(row));
          const probe = line ?? { ...first, key: `probe:${option.id}`, lotId: option.id, lotCode: option.code, sheetId: null, sheetCode: null };
          const leftKg = kgLeftForLine(probe, lines, lots, saved), left = unitLeftForLine(probe, lines, lots, saved);
          const label = `lô ${option.code}`;
          return <tr key={option.id} className={line ? styles.picked : undefined}>
            <td><input type="checkbox" className="omts-check" aria-label={`Chọn ${label}`} checked={!!line} disabled={!line && !(leftKg !== null && leftKg > 0)} onChange={(event) => event.target.checked ? onTake(option.id) : line && onDrop(line.key)} /></td>
            <td><span className={styles.lotName}><strong title={option.code}>{shortLotLabel(option.code, option.lot?.zoneCode)}</strong>
              {option.suggested && <span className={styles.plan} title={option.planCode ? `Kế hoạch thu hoạch ${option.planCode}` : "Kế hoạch thu hoạch của đơn"}>KHT</span>}</span>
              <span className={styles.lotSub}>{option.code}{option.lot?.raftCode ? ` · bè ${option.lot.raftCode}` : ""}</span></td>
            <td>{fullDate(option.lot?.harvestDate)}</td>
            <td className={styles.num}>{leftKg === null ? "—" : fmt(leftKg)}</td>
            <td className={styles.num}>{line
              ? <QuantityStepper label={`Lấy từ ${label}`} max={left ?? undefined} value={kg ? line.kg : line.quantity}
                onChange={(value) => onChange(line.key, (current) => withQuantity(current, left !== null && (Number(value.replace(",", ".")) || 0) > left ? String(left) : value))} />
              : <span className={styles.muted}>—</span>}</td>
            {/* Ticked when the line takes all the lot has left; ticking fills that. The lot closes on save only when no kg are left, and an edit that gives kg back reopens it. */}
            <td>{line && left !== null && <input type="checkbox" className="omts-check" aria-label={`Bán hết ${label}`} title="Lô tự đóng khi bán hết số kg còn" checked={takesWholeLot(line, lines, lots, saved)}
              disabled={takesWholeLot(line, lines, lots, saved)} onChange={(event) => { if (event.target.checked) onChange(line.key, (current) => sellWholeLot(current, lines, lots, saved)); }} />}</td>
          </tr>;
        })}</tbody>
      </table>
      {!options.length && <p className={styles.pickerEmpty}>{sheets.length ? `Không còn tồn tự do của ${first.productName}.` : `Chưa có lô đã cân còn hàng cho ${first.productName}.`}</p>}
    </section>
    <div className={styles.pickerFoot}>
      <span>Đã lấy <strong>{fmt(taken)}</strong>{needed !== null && <> / cần <strong>{fmt(needed)}</strong></>} {unit}</span>
      <button type="button" className={styles.done} onClick={onDone}>Xong</button>
    </div>
  </div>;
}
