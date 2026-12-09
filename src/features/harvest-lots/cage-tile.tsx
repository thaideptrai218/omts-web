"use client";
import { memo, useRef, useState } from "react";
import { fmt } from "@/features/purchase-documents/document-parts";
import { parseCageKg, type TileState } from "./cage-weighing-math";
import styles from "./cage-grid.module.css";

type Props = {
  tileKey: string; number: number | null; kg: number | undefined; state: TileState; unusual: boolean; deviation?: number; expectedKg?: number; differs: boolean; traderKg: number | undefined;
  /** Its editor is open under the row. */
  open: boolean;
  /** The sheet can be changed by this account: a weighed or failed tile then opens an editor, an empty tile takes the kg typed into it. */
  editable: boolean;
  /** The lot has no cage left to weigh: empty tiles take nothing. */
  locked?: boolean;
  onOpen(tileKey: string, state: TileState): void;
  /** The kg typed into an empty tile. */
  onEnter?(number: number, kg: number): void;
};

const labelOf = (state: TileState, number: number | null, editable: boolean) => {
  const named = number == null ? "lồng" : `lồng số ${number}`;
  if (state === "next") return `Lồng tiếp theo, số ${number}`;
  if (state === "empty") return `Lồng số ${number} chưa cân`;
  if (state === "saving") return `${named} đang lưu`;
  if (state === "failed") return `${named} chưa lưu được, mở để gửi lại`;
  if (state === "trader") return `${named} chỉ thương lái cân`;
  return editable ? `Sửa ${named}` : `Lồng số ${number}`;
};

/** An empty tile of the sheet: type the kg of that cage and press Enter (or leave the field) to save it. */
function EmptyTile({ number, traderKg, onEnter }: { number: number; traderKg: number | undefined; onEnter(number: number, kg: number): void }) {
  const [text, setText] = useState(""), [refused, setRefused] = useState(false), sent = useRef(false);
  const parsed = parseCageKg(text), invalid = Boolean(text.trim()) && parsed.kg === undefined;
  function send() {
    // A value that cannot be saved says why on the tile (MSG-GEN-01), not only in a hover title.
    if (invalid) setRefused(true);
    if (sent.current || parsed.kg === undefined) return;
    sent.current = true;
    onEnter(number, parsed.kg);
  }
  return <label className={styles.tile} data-state="empty" data-invalid={invalid || undefined} title={invalid ? parsed.error : undefined}>
    <span className={styles.num}>{fmt(number)}</span>
    <input type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" data-empty={number} className={styles.tileInput} aria-label={`Kg lồng số ${number}`} aria-invalid={invalid || undefined}
      placeholder="kg" value={text} onChange={(event) => { setText(event.target.value); setRefused(false); }} onBlur={send}
      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); send(); } }} />
    {refused && invalid && <span className={styles.note} role="alert" data-error>{parsed.error}</span>}
    {traderKg !== undefined && <span className={styles.note}>TL {fmt(traderKg)}</span>}
  </label>;
}

/**
 * One cage of the grid: its number and kg. The props are numbers, text and flags only and the handlers are the same functions for every tile, so when one cage is saved only its tile renders again.
 * A cage not weighed yet is a field to type the kg into. A weighed tile is amber when its kg is far from the sheet's average and carries the trader's kg when the two scales differ; a tile waiting in the queue is muted;
 * a failed one is red and opens to send it again.
 */
export const CageTile = memo(function CageTile({ tileKey, number, kg, state, unusual, deviation, expectedKg, differs, traderKg, open, editable, locked = false, onOpen, onEnter }: Props) {
  if (state === "empty" && editable && !locked && onEnter && number != null) return <EmptyTile number={number} traderKg={traderKg} onEnter={onEnter} />;
  const clickable = editable && state !== "saving" && state !== "trader" && state !== "empty", failed = state === "failed";
  const body = <>
    <span className={styles.num}>{number == null ? "?" : fmt(number)}</span>
    <span className={styles.kg}>{state === "next" ? "+" : kg === undefined ? "—" : fmt(kg)}</span>
    {state === "saving" && <span className={styles.note}>đang lưu…</span>}
    {failed && <span className={styles.note}>Lỗi · Gửi lại</span>}
    {state === "trader" && <span className={styles.note}>thương lái</span>}
    {state === "weighed" && differs && traderKg !== undefined && <span className={styles.note}>TL {fmt(traderKg)}</span>}
    {state === "weighed" && unusual && !differs && <span className={styles.note}>{deviation === undefined ? "khác thường" : `${deviation > 0 ? "+" : "−"}${fmt(Math.abs(deviation))}% so với ${fmt(expectedKg ?? 0)}`}</span>}
  </>;
  const data = { "data-tile": tileKey, "data-state": state, "data-locked": state === "empty" || undefined, "data-unusual": unusual || undefined, "data-differs": differs || undefined, "data-open": open || undefined };
  if (!clickable) return <div className={styles.tile} role="img" aria-label={labelOf(state, number, false)} {...data}>{body}</div>;
  return <button type="button" className={styles.tile} aria-label={labelOf(state, number, editable)} aria-expanded={state === "next" ? undefined : open} {...data} onClick={() => onOpen(tileKey, state)}>{body}</button>;
});
