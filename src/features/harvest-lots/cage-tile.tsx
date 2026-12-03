"use client";
import { memo } from "react";
import { fmt } from "@/features/purchase-documents/document-parts";
import type { TileState } from "./cage-weighing-math";
import styles from "./cage-grid.module.css";

type Props = {
  tileKey: string; number: number | null; kg: number | undefined; state: TileState; unusual: boolean; differs: boolean; traderKg: number | undefined;
  /** Its editor is open under the row. */
  open: boolean;
  /** The sheet can be changed by this account: a weighed or failed tile then opens an editor, the next tile moves the focus to the entry field. */
  editable: boolean;
  onOpen(tileKey: string, state: TileState): void;
};

const labelOf = (state: TileState, number: number | null, editable: boolean) => {
  const named = number == null ? "lồng" : `lồng số ${number}`;
  if (state === "next") return `Lồng tiếp theo, số ${number}`;
  if (state === "saving") return `${named} đang lưu`;
  if (state === "failed") return `${named} chưa lưu được, mở để gửi lại`;
  if (state === "trader") return `${named} chỉ thương lái cân`;
  return editable ? `Sửa ${named}` : `Lồng số ${number}`;
};

/**
 * One cage of the grid: its number and kg. The props are numbers, text and flags only and the click handler is the same function for every tile, so when one cage is saved only its tile renders again.
 * A weighed tile is amber when its kg is far from the sheet's average and carries the trader's kg when the two scales differ; a tile waiting in the queue is muted; a failed one is red and opens to send it again.
 */
export const CageTile = memo(function CageTile({ tileKey, number, kg, state, unusual, differs, traderKg, open, editable, onOpen }: Props) {
  const clickable = editable && state !== "saving" && state !== "trader", failed = state === "failed";
  const body = <>
    <span className={styles.num}>{number == null ? "?" : fmt(number)}</span>
    <span className={styles.kg}>{state === "next" ? "+" : kg === undefined ? "—" : fmt(kg)}</span>
    {state === "saving" && <span className={styles.note}>đang lưu…</span>}
    {failed && <span className={styles.note}>Lỗi · Gửi lại</span>}
    {state === "trader" && <span className={styles.note}>thương lái</span>}
    {state === "weighed" && differs && traderKg !== undefined && <span className={styles.note}>TL {fmt(traderKg)}</span>}
    {state === "weighed" && unusual && !differs && <span className={styles.note}>khác thường</span>}
  </>;
  const data = { "data-tile": tileKey, "data-state": state, "data-unusual": unusual || undefined, "data-differs": differs || undefined, "data-open": open || undefined };
  if (!clickable) return <div className={styles.tile} role="img" aria-label={labelOf(state, number, false)} {...data}>{body}</div>;
  return <button type="button" className={styles.tile} aria-label={labelOf(state, number, editable)} aria-expanded={state === "next" ? undefined : open} {...data} onClick={() => onOpen(tileKey, state)}>{body}</button>;
});
