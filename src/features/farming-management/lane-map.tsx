"use client";
import type { MouseEvent } from "react";
import { compressLaneNumbers } from "./lane-ranges";
import { laneProgressDisplay, laneStateLabels, type LaneDisplayState, type LaneProgressFacts } from "./lane-progress-display";
import styles from "./lane-map.module.css";

type Kind = "this" | "finished" | Exclude<LaneDisplayState, "Available">;
/** Order of the legend: what the record did first, then the state the lane was already in. */
const order: readonly Kind[] = ["this", "finished", "Growing", "NotSeeded", "BeingHarvested", "Harvested", "Damaged", "OutOfService"];
const stateText: Record<Kind, string> = {
  this: "Lần này", finished: "Thu hết", Growing: "Đã thả trước", NotSeeded: "Trống", BeingHarvested: "Đã thu",
  Harvested: "Thu hết", Damaged: "Hỏng", OutOfService: laneStateLabels.OutOfService,
};

/** What one lane is on the map: touched by this record (finished or not), or the state it is in. */
export function laneMapKind(lane: LaneProgressFacts, highlighted: ReadonlySet<number>, finished: ReadonlySet<number>): Kind {
  if (finished.has(lane.laneNumber)) return "finished";
  if (highlighted.has(lane.laneNumber)) return "this";
  const state = laneProgressDisplay(lane).state;
  return state === "Available" ? "NotSeeded" : state;
}

/**
 * Select mode of the map: each lane is a button (a checkbox that is on while the lane is in `highlighted`). A lane named in `blocked` cannot be picked: it is greyed and its reason is the tooltip.
 * `onToggle` gets the lane and whether Shift was held (a range from the last lane clicked).
 */
export type LaneMapSelect = { onToggle(lane: number, shift: boolean): void; blocked?: ReadonlyMap<number, string> };

/**
 * The lanes of a raft as one wrapped block of chips, for the dialog of a record: the lanes this record touched are filled with the brand colour, `finished` ones (a harvest that took the lane to its end)
 * are blue with the same ring, and the other lanes keep the colours of the lane columns of the raft "Làn" tab (`--omts-lane-*`). The legend lists only the kinds that are on the map. `thisLabel` names
 * the highlighted lanes ("Lần này", "Thu lần này"). With `select` the same map is the lane picker of the record forms.
 */
export function LaneMap({ lanes, highlighted, finished = [], thisLabel = stateText.this, label = "Sơ đồ làn", select }: {
  lanes: readonly LaneProgressFacts[]; highlighted: readonly number[]; finished?: readonly number[]; thisLabel?: string; label?: string; select?: LaneMapSelect;
}) {
  const marked = new Set(highlighted), ended = new Set(finished);
  const sorted = [...lanes].sort((a, b) => a.laneNumber - b.laneNumber);
  if (!sorted.length) return <p className={styles.note}>Chưa có thông tin làn của bè.</p>;
  const kinds = sorted.map(lane => laneMapKind(lane, marked, ended));
  const present = order.filter(kind => kinds.includes(kind));
  const text = (kind: Kind) => kind === "this" ? thisLabel : stateText[kind];
  // A record may name a lane the raft no longer lists; it still counts in the summary.
  const touched = [...new Set([...highlighted, ...finished])];
  return <section className={styles.map} aria-label={label}>
    <div className={styles.head}><strong>{label} · {sorted.length} làn</strong>{!select && touched.length > 0 && <span>{thisLabel}: làn {compressLaneNumbers(touched)}</span>}</div>
    <ul className={styles.cells}>{sorted.map((lane, index) => {
      const kind = kinds[index], name = `Làn ${lane.laneNumber}: ${text(kind)}`, mark = kind === "finished" && <span aria-hidden="true">✓</span>;
      if (!select) return <li key={lane.laneNumber} className={styles.cell} data-lane={lane.laneNumber} data-kind={kind} aria-label={name} title={name}>{lane.laneNumber}{mark}</li>;
      const reason = select.blocked?.get(lane.laneNumber);
      return <li key={lane.laneNumber} className={styles.item}><button type="button" role="checkbox" className={`${styles.cell} ${styles.pick}`} data-lane={lane.laneNumber} data-kind={kind} data-blocked={reason ? "" : undefined}
        aria-checked={kind === "this" || kind === "finished"} aria-disabled={reason ? true : undefined} aria-label={name} title={reason ? `Làn ${lane.laneNumber}: ${reason}` : name}
        onClick={(event: MouseEvent<HTMLButtonElement>) => { if (!reason) select.onToggle(lane.laneNumber, event.shiftKey); }}>{lane.laneNumber}{mark}</button></li>;
    })}</ul>
    <ul className={styles.legend} aria-label="Chú thích màu làn">{present.map(kind => <li key={kind} data-kind={kind}><i aria-hidden="true" />{text(kind)}</li>)}</ul>
  </section>;
}
