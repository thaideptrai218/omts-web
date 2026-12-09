"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CageRow, CageSheet } from "./cage-contracts";
import { CageTile } from "./cage-tile";
import { CageEditor, FailedCageEditor, type CagePatch, type MoveTarget } from "./cage-tile-editor";
import type { QueuedCage } from "./cage-write-queue";
import { buildTiles, type KgReference, type TileState } from "./cage-weighing-math";
import styles from "./cage-grid.module.css";

const PER_ROW = 10;

type Props = {
  sheet: CageSheet; entries: readonly QueuedCage[]; editable: boolean;
  /** The sheets a cage may be moved to; empty when the caller may not move cages. */
  moves: readonly MoveTarget[];
  onUpdate(cage: CageRow, patch: CagePatch): Promise<boolean>;
  onRemove(cage: CageRow): Promise<boolean>;
  onRetry(entry: QueuedCage): void; onDiscard(entry: QueuedCage): void;
  /** The editor closed or the next tile was clicked: the quick-entry field takes the focus back. */
  onFocusEntry?(): void;
  /** The cages the sheet lists ahead: numbers 1..slots not weighed yet are empty tiles to type into. Without it the grid shows one "next" tile. */
  slots?: number;
  /** The lot has no cage left to weigh: the empty tiles take nothing. */
  locked?: boolean;
  /** The kg typed into the empty tile of that number. */
  onAdd?(number: number, kg: number): void;
  /** The kg one cage of a product should hold, to warn about a cage far from it. */
  reference?: KgReference;
};

/**
 * The cages of a sheet as tiles, ten to a row (five on a narrow screen): the weighed ones, the ones still saving or failed, and the next one to weigh. The tiles are built once per change of the sheet or the queue
 * into a list with the trader's cages and the sheet average looked up by number, never by scanning; every tile is a memoised component with plain props, so saving one cage renders one tile. Rows far from
 * the view are not laid out (`content-visibility`). A click on a tile opens its editor right under the row (Enter saves, Esc cancels) and the focus returns to the entry field afterwards.
 */
export function CageGrid({ sheet, entries, editable, moves, onUpdate, onRemove, onRetry, onDiscard, onFocusEntry, slots, locked = false, onAdd, reference }: Props) {
  const tiles = useMemo(() => buildTiles(sheet, entries, editable, slots, reference), [sheet, entries, editable, slots, reference]);
  const cages = useMemo(() => new Map(sheet.cages.map((cage) => [cage.id, cage])), [sheet.cages]);
  const queued = useMemo(() => new Map(entries.map((entry) => [entry.key, entry])), [entries]);
  const [openKey, setOpenKey] = useState<string>();
  const box = useRef<HTMLDivElement>(null);

  const open = useCallback((tileKey: string, state: TileState) => {
    if (state === "next") { onFocusEntry?.(); return; }
    setOpenKey((current) => current === tileKey ? undefined : tileKey);
  }, [onFocusEntry]);
  const close = useCallback(() => { setOpenKey(undefined); onFocusEntry?.(); }, [onFocusEntry]);
  // The kg typed into an empty tile is handed on, then the next empty tile after it (or the first one) takes the focus, so a run of cages is typed without the mouse.
  const adder = useRef(onAdd);
  useEffect(() => { adder.current = onAdd; }, [onAdd]);
  const enter = useCallback((number: number, kg: number) => {
    adder.current?.(number, kg);
    window.setTimeout(() => {
      const fields = [...(box.current?.querySelectorAll<HTMLInputElement>("input[data-empty]") ?? [])];
      (fields.find((field) => Number(field.dataset.empty) > number) ?? fields[0])?.focus();
    }, 40);
  }, []);

  // After a cage is saved the grid shows the next tile: only the grid's own box scrolls, never the page.
  const nextNumber = tiles.find((tile) => tile.state === "next")?.number;
  useEffect(() => {
    const scroller = box.current, next = scroller?.querySelector<HTMLElement>('[data-state="next"]');
    if (!scroller || !next) return;
    if (next.offsetTop < scroller.scrollTop) scroller.scrollTop = next.offsetTop;
    else if (next.offsetTop + next.offsetHeight > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = next.offsetTop + next.offsetHeight - scroller.clientHeight;
  }, [tiles.length, nextNumber]);

  const openTile = openKey ? tiles.find((tile) => tile.key === openKey) : undefined;
  const openCage = openTile?.cageId ? cages.get(openTile.cageId) : undefined, openEntry = openTile?.entryKey ? queued.get(openTile.entryKey) : undefined;
  const openIndex = openTile ? tiles.indexOf(openTile) : -1;
  const rows: ReactNode[] = [];
  for (let start = 0; start < tiles.length; start += PER_ROW) {
    const slice = tiles.slice(start, start + PER_ROW);
    rows.push(<div key={`row-${start}`} className={styles.row}>
      {slice.map((tile) => <CageTile key={tile.key} tileKey={tile.key} number={tile.number} kg={tile.kg} state={tile.state} unusual={tile.unusual} deviation={tile.deviation} expectedKg={tile.expectedKg} differs={tile.differs} traderKg={tile.traderKg}
        open={tile.key === openKey} editable={editable} locked={locked} onOpen={open} onEnter={onAdd ? enter : undefined} />)}
    </div>);
    if (openIndex >= start && openIndex < start + PER_ROW) {
      rows.push(openCage
        ? <CageEditor key={`edit-${openCage.id}`} cage={openCage} products={sheet.products} moves={moves} onCancel={close}
          onSave={async (patch) => { const saved = await onUpdate(openCage, patch); if (saved) close(); return saved; }}
          onRemove={() => { void onRemove(openCage).then((removed) => { if (removed) close(); }); }} />
        : openEntry?.status === "failed" ? <FailedCageEditor key={`retry-${openEntry.key}`} entry={openEntry} onCancel={close} onRetry={() => { onRetry(openEntry); close(); }} onDiscard={() => { onDiscard(openEntry); close(); }} /> : null);
    }
  }
  return <div ref={box} className={styles.grid} role="group" aria-label="Các lồng của phiếu cân">{rows}</div>;
}
