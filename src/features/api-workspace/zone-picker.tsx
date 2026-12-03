"use client";
import { HeaderMenu } from "@/components/layout/header-menu";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { useSelectedZones } from "./selected-zones";
import { zoneLabel } from "./zone-label";
import styles from "./zone-picker.module.css";

/** Header chip that chooses which farming zones the workspace screens follow. */
export function ZonePicker() {
  const { status, zones, selectedIds, allSelected, label, selectAll, selectOnly, toggle, reload } = useSelectedZones();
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
      <label className={styles.option}><input type="checkbox" checked={allSelected} disabled={allSelected} onChange={selectAll} /><span>Tất cả vùng nuôi</span></label>
      {/* The name of a zone shows that zone alone (one click); the tick box beside it adds or removes a zone to compare several. */}
      {zones.map((zone) => {
        const checked = selectedIds.includes(zone.id), name = zoneLabel(zone);
        return <div key={zone.id} className={`${styles.option} ${styles.optionRow}`}>
          <input type="checkbox" aria-label={name} checked={checked} disabled={checked && onlyOneLeft} onChange={() => toggle(zone.id)} />
          <button type="button" className={styles.optionName} aria-pressed={onlyOneLeft && checked} title="Chỉ xem vùng này" onClick={() => selectOnly(zone.id)}>{name}</button>
        </div>;
      })}
    </fieldset>
  </HeaderMenu>;
}
