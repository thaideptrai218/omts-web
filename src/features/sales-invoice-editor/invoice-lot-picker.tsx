"use client";
import { useRef, useState } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { StatusPill } from "@/components/ui/management-page";
import { Popover } from "@/components/ui/management-screen/time-range-filter";
import { QuantityStepper, fmt } from "@/features/purchase-documents/document-parts";
import type { LotForSale } from "@/features/sales-invoices/contracts";
import {
  sellWholeLot, takesWholeLot, countsInKg, groupLotOptions, groupTake, isActive, kgLeftForLine, lineQuantity, shortHarvestDate, shortLotLabel, unitLeftForLine, withQuantity,
  type EditorLine, type LineGroup,
} from "./invoice-editor-logic";
import styles from "./invoice-lines.module.css";

type Props = {
  group: LineGroup; lines: readonly EditorLine[]; lots: readonly LotForSale[]; saved: ReadonlyMap<string, number>;
  onTake(lotId: string): void; onDrop(lineKey: string): void; onChange(key: string, next: (line: EditorLine) => EditorLine): void;
};

const fullDate = (date: string | undefined) => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : "—");
/** What a line takes from its lot, as the chip says it: kg for a line counted in kg, else the quantity in its unit. */
const takenText = (line: EditorLine) => {
  const quantity = lineQuantity(line);
  return !isActive(line) || quantity === null ? "" : countsInKg(line) ? `${fmt(quantity)} kg` : `${fmt(quantity)} ${line.unitName}`;
};

/**
 * The lots of one product on the card, like the batch of KiotViet: a chip per chosen lot (short label, harvest date, what is taken, ✕ to drop it) and "+ Chọn lô",
 * which opens a small table of the weighed lots with kg left to tick, with how much to take from each.
 */
export function InvoiceLotPicker({ group, lines, lots, saved, onTake, onDrop, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLDivElement>(null), opener = useRef<HTMLButtonElement>(null);
  const first = group.lines[0], chosen = group.lines.filter((line) => line.lotId);
  const name = first.productName;
  const close = (returnFocus: boolean) => { setOpen(false); if (returnFocus) opener.current?.focus(); };
  return <div ref={anchor} className={styles.lots}>
    {chosen.map((line) => {
      const lot = lots.find((row) => row.id === line.lotId), label = shortLotLabel(line.lotCode, lot?.zoneCode);
      return <span key={line.key} className={styles.lotGroup}>
        <span className={styles.chip}>
          <button type="button" className={styles.chipMain} title={`Lô ${line.lotCode}`} aria-label={`Lô ${line.lotCode}: sửa lô của ${name}`} onClick={() => setOpen(true)}>
            {[label, shortHarvestDate(lot?.harvestDate), takenText(line)].filter(Boolean).join(" · ")}</button>
          <button type="button" className={styles.chipDrop} aria-label={`Bỏ lô ${line.lotCode} của ${name}`} title="Bỏ lô này" onClick={() => onDrop(line.key)}>✕</button>
        </span>
        {lot?.originState === "Withdrawn" && <StatusPill tone="danger">Nguồn gốc đã thu hồi</StatusPill>}
      </span>;
    })}
    {!chosen.length && <span className={styles.noLot}>Chưa chọn lô</span>}
    <button ref={opener} type="button" className={styles.addLot} aria-expanded={open} aria-label={`Chọn lô cho ${name}`} onClick={() => setOpen((current) => !current)}><InterfaceIcon name="add" />Chọn lô</button>
    {open && <Popover anchor={anchor} label={`Chọn lô cho ${name}`} placement="below" onClose={close}>
      <LotTable group={group} lines={lines} lots={lots} saved={saved} onTake={onTake} onDrop={onDrop} onChange={onChange} onDone={() => close(true)} />
    </Popover>}
  </div>;
}

function LotTable({ group, lines, lots, saved, onTake, onDrop, onChange, onDone }: Props & { onDone(): void }) {
  const first = group.lines[0], options = groupLotOptions(group, lots), kg = countsInKg(first);
  const { taken, needed } = groupTake(group);
  const unit = kg ? "kg" : first.unitName;
  return <div className={styles.picker}>
    <table className={styles.pickerTable}>
      <thead><tr><th /><th>Lô</th><th>Ngày thu</th><th className={styles.num}>Còn (kg)</th><th className={styles.num}>Lấy ({unit})</th><th>Bán hết lô</th></tr></thead>
      <tbody>{options.map((option) => {
        const line = group.lines.find((row) => row.lotId === option.id);
        const probe = line ?? { ...first, key: `probe:${option.id}`, lotId: option.id, lotCode: option.code };
        const leftKg = kgLeftForLine(probe, lines, lots, saved), left = unitLeftForLine(probe, lines, lots, saved);
        const label = `lô ${option.code}`;
        return <tr key={option.id} className={line ? styles.picked : undefined}>
          <td><input type="checkbox" aria-label={`Chọn ${label}`} checked={!!line} disabled={!line && !(leftKg !== null && leftKg > 0)} onChange={(event) => event.target.checked ? onTake(option.id) : line && onDrop(line.key)} /></td>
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
          <td>{line && left !== null && <input type="checkbox" aria-label={`Bán hết ${label}`} title="Lô tự đóng khi bán hết số kg còn" checked={takesWholeLot(line, lines, lots, saved)}
            disabled={takesWholeLot(line, lines, lots, saved)} onChange={(event) => { if (event.target.checked) onChange(line.key, (current) => sellWholeLot(current, lines, lots, saved)); }} />}</td>
        </tr>;
      })}</tbody>
    </table>
    {!options.length && <p className={styles.pickerEmpty}>Chưa có lô đã cân còn hàng cho {first.productName}.</p>}
    <div className={styles.pickerFoot}>
      <span>Đã lấy <strong>{fmt(taken)}</strong>{needed !== null && <> / cần <strong>{fmt(needed)}</strong></>} {unit}</span>
      <button type="button" className={styles.done} onClick={onDone}>Xong</button>
    </div>
  </div>;
}
