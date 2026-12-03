"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { fmt, viDateTime } from "@/features/purchase-documents/document-parts";
import styles from "@/features/purchase-documents/purchases.module.css";
import type { CageRow, CageSheet } from "./cage-contracts";
import type { QueuedCage } from "./cage-write-queue";
import { parseCageKg, sheetNumbers } from "./cage-weighing-math";

type Props = {
  sheet: CageSheet; entries: readonly QueuedCage[]; /** The number the next cage goes to; highlighted. */ target?: number; editable: boolean;
  /** Only the cages the trader weighed differently (or has not weighed yet while he has started). */ onlyDiffering?: boolean;
  onUpdate(cage: CageRow, kg: number, productId: string | undefined): Promise<boolean>;
  onRemove(cage: CageRow): void; onRetry(entry: QueuedCage): void; onDiscard(entry: QueuedCage): void;
};

/** One cage being corrected: its kg (and product when the lot has several) in place, Enter saves and Esc gives up. */
function EditRow({ cage, sheet, onSave, onCancel }: { cage: CageRow; sheet: CageSheet; onSave(kg: number, productId: string | undefined): void; onCancel(): void }) {
  const [text, setText] = useState(String(cage.kg).replace(".", ",")), [productId, setProductId] = useState(cage.productId ?? sheet.products[0]?.productId ?? "");
  const parsed = parseCageKg(text), several = sheet.products.length > 1;
  const save = () => { if (parsed.kg !== undefined) onSave(parsed.kg, several ? productId : undefined); };
  return <div className="flex flex-wrap items-center gap-2" onKeyDown={(event) => { if (event.key === "Escape") onCancel(); }}>
    <input type="text" inputMode="decimal" autoFocus aria-label={`Kg lồng số ${cage.number}`} aria-invalid={parsed.error ? true : undefined} value={text}
      className="omts-control h-[30px] w-28 text-right tabular-nums" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); save(); } }} />
    {several && <SelectBox aria-label={`Sản phẩm lồng số ${cage.number}`} className="omts-control h-[30px] w-40" value={productId} onChange={(event) => setProductId(event.target.value)}>
      {sheet.products.map((product) => <option key={product.productId} value={product.productId}>{product.productName}</option>)}
    </SelectBox>}
    <Button type="button" className="w-auto" disabled={parsed.kg === undefined} onClick={save}>Lưu</Button>
    <Button type="button" variant="secondary" className="w-auto" onClick={onCancel}>Bỏ qua</Button>
    {parsed.error && <span role="alert" className="w-full text-xs text-danger">{parsed.error}</span>}
  </div>;
}

/**
 * The cages of the sheet by number in the inner table of the other tabs: Lồng · Kg · Giờ cân, and when the sheet has a trader his cage of the SAME NUMBER
 * (never the same position) with the difference between the two scales. A weighed cage shows its kg and time and is corrected in place; the number the next cage goes to is highlighted; a cage typed but not saved yet
 * shows "đang lưu…", and a failed one keeps its kg with the error and a way to send it again. `onlyDiffering` keeps the rows where the two scales disagree.
 */
export function CageSheetTable({ sheet, entries, target, editable, onlyDiffering = false, onUpdate, onRemove, onRetry, onDiscard }: Props) {
  const [editing, setEditing] = useState<string>();
  const trader = Boolean(sheet.traderName), several = sheet.products.length > 1, traderStarted = sheet.traderCages.length > 0;
  const productName = (id: string | null | undefined) => sheet.products.find((product) => product.productId === id)?.productName ?? "—";
  const cageAt = new Map(sheet.cages.map((cage) => [cage.number, cage])), traderAt = new Map(sheet.traderCages.map((cage) => [cage.number, cage]));
  const differs = (number: number) => { const cage = cageAt.get(number), other = traderAt.get(number); return other ? !cage || Math.abs(other.kg - cage.kg) > 0.0005 : Boolean(cage) && traderStarted; };
  const all = sheetNumbers(sheet, entries.flatMap((entry) => entry.number == null ? [] : [entry.number]), target);
  const numbers = onlyDiffering ? all.filter(differs) : all, loose = onlyDiffering ? [] : entries.filter((entry) => entry.number == null);
  if (!numbers.length && !loose.length) return <p role="status" className={styles.empty}>{onlyDiffering ? "Không có lồng nào lệch với thương lái." : "Chưa cân lồng nào"}</p>;

  const row = (number: number | undefined, entry: QueuedCage | undefined) => {
    const cage = number == null ? undefined : cageAt.get(number);
    const other = number == null || !trader ? undefined : traderAt.get(number);
    const difference = cage && other ? Math.round((other.kg - cage.kg) * 1000) / 1000 : undefined;
    const open = cage && editing === cage.id, next = number != null && number === target && !cage && !entry;
    return <tr key={entry?.key ?? `cage-${number}`} data-target={next || undefined} aria-current={next ? "true" : undefined} className={next ? "bg-surface-subtle" : undefined}>
      <td className="tabular-nums">{number == null ? "?" : fmt(number)}</td>
      {several && <td>{cage ? productName(cage.productId) : entry ? productName(entry.productId ?? sheet.products[0]?.productId) : "—"}</td>}
      {open
        ? <td colSpan={2}><EditRow cage={cage} sheet={sheet} onCancel={() => setEditing(undefined)} onSave={(kg, productId) => { void onUpdate(cage, kg, productId).then((saved) => { if (saved) setEditing(undefined); }); }} /></td>
        : cage
          ? <><td className={`${styles.num} font-semibold ${editable ? "cursor-pointer" : ""}`} onClick={editable ? () => setEditing(cage.id) : undefined}>{fmt(cage.kg)}</td>
            <td className="text-text-muted">{cage.weighedAt ? viDateTime(cage.weighedAt) : "—"}</td></>
          : entry
            ? <><td className={`${styles.num} font-semibold text-text-muted`}>{fmt(entry.kg)}</td>
              <td>{entry.status === "failed"
                ? <span className="inline-flex flex-wrap items-center gap-2"><span role="alert" className="text-xs text-danger">Lỗi{entry.error ? ` · ${entry.error}` : ""}</span>
                  <Button type="button" variant="secondary" className="w-auto" aria-label={`Gửi lại ${number == null ? "lồng" : `lồng số ${number}`} (${fmt(entry.kg)} kg)`} onClick={() => onRetry(entry)}>Lỗi · Gửi lại</Button>
                  {entry.uncertain
                    ? <span className="text-xs text-text-muted">Chưa biết đã lưu hay chưa: chỉ gửi lại được.</span>
                    : <Button type="button" variant="ghost" className="w-auto" aria-label={`Bỏ lồng ${fmt(entry.kg)} kg chưa lưu`} onClick={() => onDiscard(entry)}>Bỏ</Button>}</span>
                : <span className="text-text-muted">đang lưu…</span>}</td></>
            : <><td className={`${styles.num} text-text-muted`}>{next ? "Lồng tiếp theo" : "—"}</td><td className="text-text-muted">—</td></>}
      {trader && <>
        <td className={styles.num}>{other ? fmt(other.kg) : cage && traderStarted ? <span className="text-warning">thương lái chưa cân</span> : "—"}</td>
        <td className={`${styles.num} ${difference ? "font-semibold text-danger" : "text-text-muted"}`}>
          {difference === undefined ? "—" : difference === 0 ? "Khớp" : `lệch ${difference > 0 ? "+" : "−"}${fmt(Math.abs(difference))} kg`}
        </td>
      </>}
      {editable && <td className={styles.num}>{cage && !open && <span className="inline-flex gap-1">
        <Button type="button" variant="ghost" className="w-auto" aria-label={`Sửa lồng số ${cage.number}`} onClick={() => setEditing(cage.id)}>Sửa</Button>
        <Button type="button" variant="ghost" className="w-auto" aria-label={`Xóa lồng số ${cage.number}`} onClick={() => onRemove(cage)}>Xóa</Button>
      </span>}</td>}
    </tr>;
  };
  return <div className={styles.innerScroll}>
    <table className={styles.inner}>
      <caption className="sr-only">Các lồng của phiếu cân</caption>
      <thead><tr>
        <th scope="col">Lồng</th>
        {several && <th scope="col">Sản phẩm</th>}
        <th scope="col" className={styles.num}>Kg</th>
        <th scope="col">Giờ cân</th>
        {trader && <><th scope="col" className={styles.num}>Thương lái cân</th><th scope="col" className={styles.num}>Chênh</th></>}
        {editable && <th scope="col" className={styles.num}><span className="sr-only">Thao tác</span></th>}
      </tr></thead>
      <tbody>
        {numbers.flatMap((number) => {
          const queuedHere = entries.filter((entry) => entry.number === number);
          const weighed = cageAt.has(number);
          // A number holds its weighed cage, or the cage typed for it that is not saved yet; both can show when another phone took the number meanwhile.
          return weighed || !queuedHere.length ? [row(number, undefined), ...queuedHere.map((entry) => row(number, entry))] : queuedHere.map((entry) => row(number, entry));
        })}
        {loose.map((entry) => row(undefined, entry))}
      </tbody>
    </table>
  </div>;
}
