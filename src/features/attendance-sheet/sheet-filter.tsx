"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { Popover } from "@/components/ui/management-screen/time-range-filter";
import { filterCount, filterStatuses, filterStatusLabel, kindFilters, noFilter, type FilterStatus, type SheetFilter } from "./model";
import styles from "./attendance-sheet.module.css";

/**
 * The filter button that sits inside the search box, on its right: it opens a popover with the kind of employee (Tất cả / Nội bộ / Thời vụ) and the statuses to look for. Nothing changes on the
 * sheet until "Áp dụng"; "Đặt lại" clears every choice and applies at once. The button shows a dot and the number of choices while a filter is on.
 */
export function SheetFilterButton({ value, onChange }: { value: SheetFilter; onChange(next: SheetFilter): void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<SheetFilter>(value), [open, setOpen] = useState(false);
  const count = filterCount(value);
  const close = (returnFocus: boolean) => { if (returnFocus) button.current?.focus(); setOpen(false); };
  const toggle = (status: FilterStatus) => setDraft((current) => ({ ...current, statuses: current.statuses.includes(status) ? current.statuses.filter((item) => item !== status) : [...current.statuses, status] }));
  return <>
    <button ref={button} type="button" className={styles.filterButton} data-active={count > 0 || undefined} aria-haspopup="dialog" aria-expanded={open} aria-label={count ? `Bộ lọc, đang lọc ${count} mục` : "Bộ lọc"} title="Bộ lọc"
      onClick={() => { if (open) { close(false); return; } setDraft(value); setOpen(true); }}>
      <InterfaceIcon name="filter" className="size-4" />{count > 0 && <><i className={styles.filterDot} aria-hidden="true" /><span className={styles.filterCount} aria-hidden="true">{count}</span></>}
    </button>
    {open && <Popover anchor={button} label="Bộ lọc bảng chấm công" placement="below-end" onClose={close}>
      <div className={styles.filterPanel}>
        <fieldset><legend>Loại nhân viên</legend>
          <div className={styles.filterPills}>{kindFilters.map((option) => <button key={option.key} type="button" className={styles.filterPill} aria-pressed={draft.kind === option.key} onClick={() => setDraft((current) => ({ ...current, kind: option.key }))}>{option.label}</button>)}</div>
        </fieldset>
        <fieldset><legend>Trạng thái</legend>
          {filterStatuses.map((status) => <label key={status}><input type="checkbox" className="omts-check" checked={draft.statuses.includes(status)} onChange={() => toggle(status)} />{filterStatusLabel[status]}</label>)}
        </fieldset>
        <fieldset><legend>Điểm danh QR</legend>
          <label><input type="checkbox" className="omts-check" checked={!!draft.suspiciousOnly} onChange={(event) => setDraft((current) => ({ ...current, suspiciousOnly: event.target.checked }))} />Chỉ có nghi vấn</label>
        </fieldset>
        <div className={styles.filterFooter}>
          <Button className="w-auto" variant="ghost" onClick={() => { setDraft(noFilter); onChange(noFilter); close(true); }}>Đặt lại</Button>
          <Button className="w-auto" onClick={() => { onChange(draft); close(true); }}>Áp dụng</Button>
        </div>
      </div>
    </Popover>}
  </>;
}
