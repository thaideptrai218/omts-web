"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { fmt } from "@/features/purchase-documents/document-parts";
import type { CageRow, CageSheet } from "./cage-contracts";
import type { QueuedCage } from "./cage-write-queue";
import { parseCageKg } from "./cage-weighing-math";
import styles from "./cage-grid.module.css";

/** What a correction changes of a cage: its kg, its product, and/or the sheet it goes to. */
export type CagePatch = { kg?: number; productId?: string; moveToSheetId?: string };
/** A sheet a cage can be moved to. */
export type MoveTarget = { id: string; label: string };

/** The editor of a weighed cage, in the grid under its row: kg, product when the lot has several, the sheet to move it to when the caller may, and the removal. */
export function CageEditor({ cage, products, moves, onSave, onRemove, onCancel }: {
  cage: CageRow; products: CageSheet["products"]; /** Empty when the caller may not move cages or the lot has one sheet. */ moves: readonly MoveTarget[];
  /** Resolves true when the change was saved (the grid then closes the editor). */ onSave(patch: CagePatch): Promise<boolean>; onRemove(): void; onCancel(): void;
}) {
  const [text, setText] = useState(String(cage.kg).replace(".", ",")), [productId, setProductId] = useState(cage.productId ?? products[0]?.productId ?? ""), [target, setTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const parsed = parseCageKg(text), several = products.length > 1;
  async function save() {
    if (parsed.kg === undefined || saving) return;
    const patch: CagePatch = { ...(parsed.kg !== cage.kg ? { kg: parsed.kg } : {}), ...(several && productId !== (cage.productId ?? products[0]?.productId) ? { productId } : {}), ...(target ? { moveToSheetId: target } : {}) };
    if (!Object.keys(patch).length) { onCancel(); return; }
    setSaving(true);
    await onSave(patch);
    setSaving(false);
  }
  return <div className={styles.editor} role="group" aria-label={`Sửa lồng số ${cage.number}`} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onCancel(); } }}>
    <label>Lồng {fmt(cage.number)}
      <input type="text" inputMode="decimal" autoFocus aria-label={`Kg lồng số ${cage.number}`} aria-invalid={parsed.error ? true : undefined} value={text} autoComplete="off"
        className="omts-control h-[30px] w-28 text-right tabular-nums" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void save(); } }} /> kg</label>
    {several && <SelectBox aria-label={`Sản phẩm lồng số ${cage.number}`} className="omts-control h-[30px] w-40" value={productId} onChange={(event) => setProductId(event.target.value)}>
      {products.map((product) => <option key={product.productId} value={product.productId}>{product.productName}</option>)}
    </SelectBox>}
    {moves.length > 0 && <label>Phiếu cân
      <SelectBox aria-label={`Phiếu cân của lồng số ${cage.number}`} className="omts-control h-[30px] w-56" value={target} onChange={(event) => setTarget(event.target.value)}>
        <option value="">Giữ ở phiếu này</option>{moves.map((move) => <option key={move.id} value={move.id}>{move.label}</option>)}
      </SelectBox></label>}
    <Button type="button" className="w-auto" isPending={saving} disabled={parsed.kg === undefined || saving} onClick={() => void save()}>Lưu</Button>
    <Button type="button" variant="secondary" className="w-auto" disabled={saving} onClick={onCancel}>Bỏ qua</Button>
    <Button type="button" variant="ghost" className={`w-auto ${styles.spacer}`} disabled={saving} onClick={onRemove}>Xóa</Button>
    {parsed.error && <span role="alert" className={styles.editorError}>{parsed.error}</span>}
  </div>;
}

/** A cage typed that did not save: why, and the ways out. A failure that may have been saved can only be sent again. */
export function FailedCageEditor({ entry, onRetry, onDiscard, onCancel }: { entry: QueuedCage; onRetry(): void; onDiscard(): void; onCancel(): void }) {
  return <div className={styles.editor} role="group" aria-label={`Lồng ${fmt(entry.kg)} kg chưa lưu được`} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onCancel(); } }}>
    <span role="alert" className="text-[13px] text-danger">{fmt(entry.kg)} kg chưa lưu được{entry.error ? ` · ${entry.error}` : ""}</span>
    <Button type="button" className="w-auto" autoFocus aria-label={`Gửi lại lồng ${fmt(entry.kg)} kg`} onClick={onRetry}>Gửi lại</Button>
    {entry.uncertain
      ? <span className="text-xs text-text-muted">Chưa biết đã lưu hay chưa: chỉ gửi lại được.</span>
      : <Button type="button" variant="ghost" className="w-auto" aria-label={`Bỏ lồng ${fmt(entry.kg)} kg chưa lưu`} onClick={onDiscard}>Bỏ lồng này</Button>}
    <Button type="button" variant="secondary" className={`w-auto ${styles.spacer}`} onClick={onCancel}>Đóng</Button>
  </div>;
}
