"use client";
import { useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { fmt } from "@/features/purchase-documents/document-parts";
import type { CageSheet } from "./cage-contracts";
import { isUnusualKg, parseCageKg, sumKg, type KgStats } from "./cage-weighing-math";
import styles from "./cage-grid.module.css";

/**
 * The quick-entry bar on top of the sheet: type the kg of the next cage (the number is the next free one of the sheet) and press Enter. The cage is queued and the field is emptied at once, with the focus kept in it,
 * so the next cage can be typed without waiting for the save. The field is never disabled while a save is in flight; comma or dot both work. Beside it: the last three cages typed, and how many cages the sheet has,
 * their kg and the average. A kg far from the usual weight of the sheet gets one line of hint under the field (never a question, never a block). The text typed lives in this component only, so typing renders nothing else.
 */
export function CageNextInput({ products, target, stats, recent, inputRef, onAdd }: {
  products: CageSheet["products"]; target: number;
  /** The cages of the sheet: how many, their kg and the middle one, for the average and the hint. */
  stats: KgStats;
  /** The last cages typed, newest first. */
  recent: readonly { number: number | null; kg: number }[];
  inputRef: Ref<HTMLInputElement>;
  onAdd(kg: number, productId: string | undefined): void;
}) {
  const [text, setText] = useState(""), [touched, setTouched] = useState(false), [productId, setProductId] = useState(products[0]?.productId ?? "");
  const parsed = parseCageKg(text), several = products.length > 1;
  const average = stats.count ? stats.sum / stats.count : 0, unusual = parsed.kg !== undefined && isUnusualKg(parsed.kg, stats);

  function submit(form: HTMLFormElement | null) {
    setTouched(true);
    if (parsed.kg === undefined) return;
    onAdd(parsed.kg, several ? productId : undefined);
    setText(""); setTouched(false);
    form?.querySelector<HTMLInputElement>("#next-cage-kg")?.focus();
  }
  const message = touched ? parsed.error ?? (text.trim() ? undefined : "Nhập số kg của lồng.") : parsed.error;
  return <div className={styles.entry}>
    <form className="grid gap-1" aria-label="Cân lồng tiếp theo" noValidate onSubmit={(event) => { event.preventDefault(); submit(event.currentTarget); }}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="next-cage-kg" className="text-[13px] font-medium">Kg của lồng tiếp theo <span className="font-normal text-text-muted">(lồng số {fmt(target)})</span></label>
        <input ref={inputRef} id="next-cage-kg" type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" autoFocus value={text}
          aria-invalid={message ? true : undefined} aria-describedby={message ? "next-cage-kg-error" : unusual ? "next-cage-kg-hint" : undefined} placeholder="0,0"
          className="omts-control h-[34px] w-32 text-right text-base font-semibold tabular-nums" onChange={(event) => setText(event.target.value)} />
        {several && <SelectBox aria-label="Sản phẩm của lồng" className="omts-control h-[34px] w-44" value={productId} onChange={(event) => setProductId(event.target.value)}>
          {products.map((product) => <option key={product.productId} value={product.productId}>{product.productName}</option>)}
        </SelectBox>}
        <Button type="submit" className="w-auto">Thêm lồng</Button>
      </div>
      {message && <p id="next-cage-kg-error" role="alert" className="text-[13px] text-danger">{message}</p>}
      {!message && unusual && <p id="next-cage-kg-hint" role="status" className={styles.hint}>Số kg này khác nhiều so với các lồng khác của phiếu (thường khoảng {fmt(Math.round(stats.median * 10) / 10)} kg). Kiểm tra lại dấu phẩy trước khi thêm.</p>}
    </form>
    <div className={styles.entryFigures} aria-label="Số liệu của phiếu cân">
      <span>Đã cân <strong>{fmt(stats.count)}</strong> lồng</span>
      <span>Tổng <strong>{fmt(sumKg([stats.sum]))} kg</strong></span>
      {stats.count > 0 && <span>Trung bình <strong>{fmt(Math.round(average * 10) / 10)} kg</strong>/lồng</span>}
      {recent.length > 0 && <span className={styles.recent} aria-label="Vừa nhập">Vừa nhập: {recent.map((cage, index) => <strong key={index}>{cage.number == null ? "?" : `#${fmt(cage.number)}`} {fmt(cage.kg)}</strong>)}</span>}
    </div>
  </div>;
}
