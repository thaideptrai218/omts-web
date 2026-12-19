"use client";
import type { LaneOverviewItem } from "./lane-overview";
import { LaneColumn } from "./lane-column";
import styles from "./lane-overview.module.css";

/**
 * The tall lane columns of the raft "Làn" tab as a picker: the same `LaneColumn` (percent on top, number badge and state under it, fill height = % of oysters left) in the same horizontally scrolling strip,
 * in its select mode without the visible tick box (the native checkbox stays for keyboard and screen readers). A picked column has the brand border, a ✓ and a tint; a lane with `disabled` is hatched and its reason (`description`) is the tooltip. `onToggle` gets the lane and whether Shift was held.
 */
export function LanePickStrip({ lanes, picked, onToggle, label, pickedLabel, disabled = false }: {
  lanes: readonly LaneOverviewItem[]; picked: readonly number[]; onToggle(laneNumber: number, shift: boolean): void; label: string; pickedLabel: string; disabled?: boolean;
}) {
  if (!lanes.length) return <p className="text-sm text-text-muted">Chưa có thông tin làn của bè.</p>;
  const hasBlocked = lanes.some(lane => lane.disabled);
  return <section className={styles.overview} aria-label={label} data-lane-overview style={{ marginTop: 0 }}>
    <div className={styles.viewport} data-lane-scroller>
      <div className={styles.columns} role="group" aria-label={label} data-lane-columns>{lanes.map(lane => <LaneColumn key={lane.laneNumber} lane={lane} found={false} expanded={false} selecting hideCheck
        active={picked.includes(lane.laneNumber)} disabled={disabled || !!lane.disabled} onClick={() => undefined} onToggle={shift => onToggle(lane.laneNumber, shift)} />)}</div>
    </div>
    <p className={styles.legend}>
      <span>Kéo ngang hoặc dùng phím ← → để xem làn</span><span>Chiều cao cột = % hàu còn lại</span><span><i className={styles.pickedKey} aria-hidden="true" />{pickedLabel}</span>
      {hasBlocked && <span><i className={styles.blockedKey} aria-hidden="true" />Không chọn được (rê chuột để xem lý do)</span>}
    </p>
  </section>;
}
