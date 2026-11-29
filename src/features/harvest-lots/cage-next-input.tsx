"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { fmt } from "@/features/purchase-documents/document-parts";
import type { CageSheet } from "./cage-contracts";
import { parseCageKg } from "./cage-weighing-math";

/**
 * The quick-entry row on top of the weighing table: type the kg of the next cage and press Enter, which adds it and keeps the focus here so the next cage can be typed at once; comma or dot both work.
 * `onAdd` answers true when the cage was saved (the field is then emptied); a failed add keeps the text so it can be sent again.
 */
export function CageNextInput({ sheet, pending, onAdd }: { sheet: CageSheet; pending: boolean; onAdd(kg: number, productId: string | undefined, text: string): Promise<boolean> }) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(""), [touched, setTouched] = useState(false), [productId, setProductId] = useState(sheet.products[0]?.productId ?? "");
  // The sheet never holds more cages than the lot brought up; to weigh more, the cages of the lot are corrected first.
  const full = sheet.harvestedCages > 0 && sheet.cages.length >= Math.ceil(sheet.harvestedCages);
  const parsed = parseCageKg(text), several = sheet.products.length > 1, nextNumber = Math.max(0, ...sheet.cages.map((cage) => cage.number)) + 1;
  // After the answer of the API the input is enabled again: put the cursor back for the next cage.
  useEffect(() => { if (!pending) input.current?.focus(); }, [pending]);

  async function submit() {
    setTouched(true);
    if (parsed.kg === undefined || pending || full) return;
    if (await onAdd(parsed.kg, several ? productId : undefined, text)) { setText(""); setTouched(false); }
  }
  const message = touched ? parsed.error ?? (text.trim() ? undefined : "Nhập số kg của lồng.") : parsed.error;
  return <form className="grid gap-1" aria-label="Cân lồng tiếp theo" noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="next-cage-kg" className="text-[13px] font-medium">Kg của lồng tiếp theo <span className="font-normal text-text-muted">(lồng số {fmt(nextNumber)})</span></label>
      <input ref={input} id="next-cage-kg" type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" autoFocus value={text} disabled={pending || full}
        aria-invalid={message ? true : undefined} aria-describedby={message ? "next-cage-kg-error" : undefined} placeholder="0,0"
        className="omts-control h-[34px] w-32 text-right text-base font-semibold tabular-nums" onChange={(event) => setText(event.target.value)} />
      {several && <SelectBox aria-label="Sản phẩm của lồng" disabled={full} className="omts-control h-[34px] w-44" value={productId} onChange={(event) => setProductId(event.target.value)}>
        {sheet.products.map((product) => <option key={product.productId} value={product.productId}>{product.productName}</option>)}
      </SelectBox>}
      <Button type="submit" className="w-auto" isPending={pending} disabled={full}>Thêm lồng</Button>
    </div>
    {full && <p role="status" className="text-[13px] text-success">Đã cân đủ {fmt(sheet.cages.length)}/{fmt(sheet.harvestedCages)} lồng. Muốn cân thêm, hãy sửa số lồng đã thu của lô trước. Vẫn sửa hoặc xóa được từng lồng ở bảng dưới.</p>}
    {message && <p id="next-cage-kg-error" role="alert" className="text-[13px] text-danger">{message}</p>}
  </form>;
}
