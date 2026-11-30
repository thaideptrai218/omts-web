"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { fmt } from "@/features/purchase-documents/document-parts";
import type { CageSheet } from "./cage-contracts";
import { parseCageKg } from "./cage-weighing-math";

/**
 * The quick-entry row on top of the weighing table: type the kg of the next cage (the highlighted slot) and press Enter. The cage is queued and the field is emptied at once, with the focus kept in it,
 * so the next cage can be typed without waiting for the save. The field is never disabled while a save is in flight; comma or dot both work.
 */
export function CageNextInput({ products, target, onAdd }: { products: CageSheet["products"]; target: number; onAdd(kg: number, productId: string | undefined): void }) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(""), [touched, setTouched] = useState(false), [productId, setProductId] = useState(products[0]?.productId ?? "");
  const parsed = parseCageKg(text), several = products.length > 1;

  function submit() {
    setTouched(true);
    if (parsed.kg === undefined) return;
    onAdd(parsed.kg, several ? productId : undefined);
    setText(""); setTouched(false);
    input.current?.focus();
  }
  const message = touched ? parsed.error ?? (text.trim() ? undefined : "Nhập số kg của lồng.") : parsed.error;
  return <form className="grid gap-1" aria-label="Cân lồng tiếp theo" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="next-cage-kg" className="text-[13px] font-medium">Kg của lồng tiếp theo <span className="font-normal text-text-muted">(lồng số {fmt(target)})</span></label>
      <input ref={input} id="next-cage-kg" type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" autoFocus value={text}
        aria-invalid={message ? true : undefined} aria-describedby={message ? "next-cage-kg-error" : undefined} placeholder="0,0"
        className="omts-control h-[34px] w-32 text-right text-base font-semibold tabular-nums" onChange={(event) => setText(event.target.value)} />
      {several && <SelectBox aria-label="Sản phẩm của lồng" className="omts-control h-[34px] w-44" value={productId} onChange={(event) => setProductId(event.target.value)}>
        {products.map((product) => <option key={product.productId} value={product.productId}>{product.productName}</option>)}
      </SelectBox>}
      <Button type="submit" className="w-auto">Thêm lồng</Button>
    </div>
    {message && <p id="next-cage-kg-error" role="alert" className="text-[13px] text-danger">{message}</p>}
  </form>;
}
