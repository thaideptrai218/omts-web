"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { InterfaceIcon } from "../interface-icon";
import dateStyles from "./date-picker-field.module.css";
import screenStyles from "./management-screen.module.css";
import styles from "./time-picker-field.module.css";
import { businessHour, clockHours, clockMinutes, maskClock, parseClock, withHour, withMinute } from "./time-picker-model";
import { Popover } from "./time-range-filter";

type Props = Readonly<{
  label: string; value: string; onChange(value: string): void;
  /** Short word in a box before the time ("Từ", "Đến"), as in the range filters. */
  prefix?: string; /** Shown while there is no value (a report's default hour). */ fallback?: string; placeholder?: string; disabled?: boolean; allowClear?: boolean; className?: string; /** For a narrow filter rail: a smaller prefix and a time-wide input. */ compact?: boolean;
}>;

const lists = (from: HTMLElement) => from.closest("[data-lists]")?.querySelectorAll<HTMLElement>("[role=listbox]");
const stopOf = (list?: HTMLElement) => list?.querySelector<HTMLElement>("[tabindex='0']") ?? undefined;

/**
 * A clock time as "HH:mm": typed (the colon is put in by itself) or picked from a popover with the hours 00-23 and the minutes every five, one click each. It is the clock twin of `DatePickerField`: the same field,
 * the same popover (opened on the body, or inside the modal dialog that holds the field), the same footer. A wrong typed value is dropped when the field is left and the old time comes back; with `allowClear` an
 * emptied field clears the time. Keys: arrow down opens it; in the lists up and down move, left and right change list, Enter picks, Escape closes.
 */
export function TimePickerField({ label, value, onChange, prefix, fallback = "", placeholder, disabled, allowClear = false, className, compact }: Props) {
  const anchor = useRef<HTMLSpanElement>(null), input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<string | null>(null);
  const shown = parseClock(value) ?? parseClock(fallback) ?? "";
  const close = (returnFocus: boolean) => { setOpen(false); if (returnFocus) input.current?.focus(); };
  const commit = () => {
    if (draft === null) return;
    const typed = parseClock(draft);
    if (typed) onChange(typed); else if (allowClear && !draft.trim()) onChange("");
    setDraft(null);
  };
  const type = (raw: string) => {
    const masked = maskClock(raw);
    if (masked.length === 5 && parseClock(masked)) { onChange(masked); setDraft(null); } else setDraft(masked);
  };
  return <span className={dateStyles.field}>
    <span ref={anchor} className={`${dateStyles.control} ${compact ? styles.compact : ""} ${className ?? ""}`} data-compact={compact || undefined} data-disabled={disabled || undefined}>
      {prefix && <span className={styles.prefix}>{prefix}</span>}
      <input ref={input} className={`${dateStyles.input} ${styles.clockInput}`} type="text" inputMode="numeric" maxLength={5} disabled={disabled} aria-label={label} placeholder={placeholder ?? (fallback || "HH:mm")} value={draft ?? (value || fallback)}
        onChange={(event) => type(event.target.value)} onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") { event.preventDefault(); commit(); }
          else if (event.key === "ArrowDown" && !disabled) { event.preventDefault(); setOpen(true); }
        }} />
      <button type="button" aria-label={`${label}: ${shown || "chưa chọn"}`} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => { setDraft(null); setOpen((current) => !current); }}><InterfaceIcon name="clock" /></button>
    </span>
    {open && !disabled && <Popover anchor={anchor} label={label} onClose={close} placement="below">
      <div className={styles.panel}>
        <div className={styles.lists} data-lists>
          <ClockList heading="Giờ" options={clockHours} selected={shown.slice(0, 2)} onPick={(hour, button) => { onChange(withHour(shown, hour)); stopOf(lists(button)?.[1])?.focus(); }} />
          <ClockList heading="Phút" options={clockMinutes} selected={shown.slice(3)} onPick={(minute) => { onChange(withMinute(shown, minute, businessHour())); close(true); }} />
        </div>
        <footer className={dateStyles.footer}>
          {allowClear && <button type="button" className={screenStyles.linkButton} disabled={!value} onClick={() => { onChange(""); close(true); }}>Xóa</button>}
          <button type="button" className={dateStyles.close} onClick={() => close(true)}>Đóng</button>
        </footer>
      </div>
    </Popover>}
  </span>;
}

/** One list of the popover. The picked or first option takes Tab; the arrows move inside the list and between the two lists. */
function ClockList({ heading, options, selected, onPick }: { heading: string; options: readonly string[]; selected: string; onPick(option: string, button: HTMLElement): void }) {
  const list = useRef<HTMLDivElement>(null);
  const stop = options.includes(selected) ? selected : options[0];
  // The list opens scrolled to the picked option, and the hour list takes the focus so the keys work at once.
  useEffect(() => {
    const element = list.current, current = element?.querySelector<HTMLElement>("[aria-selected='true']");
    if (element && current) element.scrollTop = current.offsetTop - element.clientHeight / 2 + current.offsetHeight / 2;
    if (heading === "Giờ") stopOf(element ?? undefined)?.focus();
    // Only on opening: later picks must not move the list under the pointer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")], at = buttons.indexOf(event.target as HTMLButtonElement);
    if (at < 0) return;
    const side = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? 0 : -1;
    const target = event.key === "ArrowDown" ? buttons[Math.min(at + 1, buttons.length - 1)] : event.key === "ArrowUp" ? buttons[Math.max(at - 1, 0)]
      : event.key === "Home" ? buttons[0] : event.key === "End" ? buttons[buttons.length - 1] : side >= 0 ? stopOf(lists(event.currentTarget)?.[side]) : undefined;
    if (!target) return;
    event.preventDefault(); event.stopPropagation();
    target.focus();
  };
  return <div className={styles.column}>
    <span className={styles.heading}>{heading}</span>
    <div ref={list} role="listbox" aria-label={heading} className={styles.list} onKeyDown={move}>
      {options.map((option) => <button key={option} type="button" role="option" aria-selected={option === selected} tabIndex={option === stop ? 0 : -1} className={styles.option}
        onClick={(event) => onPick(option, event.currentTarget)}>{option}</button>)}
    </div>
  </div>;
}
