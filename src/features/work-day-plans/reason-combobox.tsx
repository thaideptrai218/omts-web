"use client";
import { useEffect, useId, useRef, useState } from "react";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import s from "./work-day-plans.module.css";

/** The usual ways a person answers an invitation outside the app. */
export const reasonPresets = ["Gọi điện xác nhận", "Báo trực tiếp"] as const;
export const REASON_MAX = 500;

/**
 * "Lý do xác nhận thay": a text box that also offers the usual reasons in a list (a combobox: pick one, or type your own). One reason is kept for every person confirmed on their behalf.
 * Arrow down opens the list, Enter picks the highlighted item, Escape closes it.
 */
export function ReasonCombobox({ value, onChange, required, invalid, disabled }: { value: string; onChange(next: string): void; required?: boolean; invalid?: boolean; disabled?: boolean }) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null), listId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const pick = (text: string) => { onChange(text); setOpen(false); };
  return <div className={s.reasonBox} ref={root}>
    <label className="block text-xs font-medium text-text-muted">Lý do xác nhận thay{required ? " *" : ""}
      <span className={s.reasonInput}>
        <input type="text" role="combobox" className="omts-control" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-invalid={invalid || undefined} placeholder="Chọn hoặc nhập lý do" maxLength={REASON_MAX}
          disabled={disabled} value={value} autoComplete="off" onChange={(event) => onChange(event.target.value)} onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); if (!open) setOpen(true); else setActive((current) => (current + 1) % reasonPresets.length); }
            else if (event.key === "ArrowUp" && open) { event.preventDefault(); setActive((current) => (current + reasonPresets.length - 1) % reasonPresets.length); }
            else if (event.key === "Enter" && open) { event.preventDefault(); pick(reasonPresets[active]); }
            else if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); }
          }} />
        <button type="button" className={s.reasonToggle} tabIndex={-1} aria-label="Mở danh sách lý do" disabled={disabled} onClick={() => setOpen((current) => !current)}><InterfaceIcon name="chevron-down" className="size-4" /></button>
      </span>
    </label>
    {open && <ul id={listId} role="listbox" aria-label="Lý do thường dùng" className={s.reasonList}>
      {reasonPresets.map((preset, index) => <li key={preset} role="option" aria-selected={value === preset} data-active={index === active || undefined} onMouseDown={(event) => { event.preventDefault(); pick(preset); }}>{preset}</li>)}
    </ul>}
  </div>;
}
