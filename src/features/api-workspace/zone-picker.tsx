"use client";
import { HeaderMenu } from "@/components/layout/header-menu";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useSelectedZones } from "./selected-zones";
import { zoneLabel } from "./zone-label";
import styles from "./zone-picker.module.css";

/** Header chip that chooses which farming zones the workspace screens follow. */
export function ZonePicker() {
  // The chip shows and edits the saved choice; a page opened by a link may show other zones meanwhile (see `viewLinked`).
  const { status, zones, saved: { selectedIds, allSelected }, label, selectAll, toggle, reload } = useSelectedZones();
  if (status === "idle") return null;
  if (status === "loading") return <span className={styles.chip} role="status" aria-label="Đang tải vùng nuôi"><InterfaceIcon name="zone" /><span className={styles.label}>Đang tải…</span></span>;
  if (status === "error") return <button type="button" className={`${styles.chip} ${styles.retry}`} aria-label="Không tải được danh sách vùng nuôi. Thử lại" onClick={reload}><InterfaceIcon name="zone" /><span className={styles.label}>Không tải được vùng nuôi · Thử lại</span></button>;
  if (!zones.length) return null;
  if (zones.length === 1) return <span className={styles.chip} title={zones[0].name}><InterfaceIcon name="zone" /><span className={styles.label}>{zones[0].name}</span></span>;
  const onlyOneLeft = !allSelected && selectedIds.length === 1;
  return <HeaderMenu
    label={`Khu nuôi: ${label}`}
    triggerClassName={`${styles.chip} ${styles.button}`}
    panelClassName={styles.panel}
    trigger={<><InterfaceIcon name="zone" /><span className={styles.label} title={label}>{label}</span><InterfaceIcon name="chevron-down" className={styles.caret} /></>}
  >
    <fieldset className={styles.options}>
      <legend>Khu nuôi hiển thị</legend>
      <label className={styles.option}><input type="checkbox" checked={allSelected} onChange={selectAll} /><span>Tất cả vùng nuôi</span></label>
      {/* Anywhere on a row ticks or unticks that zone, so any combination can be built; one zone must stay chosen. */}
      {zones.map((zone) => {
        const checked = selectedIds.includes(zone.id), last = checked && onlyOneLeft;
        return <label key={zone.id} className={styles.option} title={last ? "Cần chọn ít nhất một vùng: chọn thêm vùng khác trước rồi mới bỏ được vùng này" : undefined}>
          <input type="checkbox" checked={checked} disabled={last} onChange={() => toggle(zone.id)} />
          <span>{zoneLabel(zone)}</span>
        </label>;
      })}
    </fieldset>
  </HeaderMenu>;
}
