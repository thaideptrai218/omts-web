"use client";
import { useState } from "react";
import screen from "./management-screen.module.css";

type Props = Readonly<{ prefix: string; label: string; value: string; fallback?: string; placeholder?: string; disabled?: boolean; allowClear?: boolean; onChange(value: string): void }>;

/**
 * A clock time typed as HH:mm (the colon is put in by itself), shown in the boxed "Từ / Đến" style of the range filters. A wrong value is dropped when the field is left and the old time comes back;
 * with `allowClear`, an emptied field clears the time. `fallback` is the time shown while there is none (a report's default hour); `placeholder` is only a hint.
 */
export function ClockInput({ prefix, label, value, fallback = "", placeholder, disabled, allowClear = false, onChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const text = draft.trim();
    const match = /^(\d{1,2}):?(\d{2})$/.exec(text);
    if (match && Number(match[1]) < 24 && Number(match[2]) < 60) onChange(`${match[1].padStart(2, "0")}:${match[2]}`);
    else if (allowClear && text === "") onChange("");
    setDraft(null);
  };
  const mask = (raw: string) => { const digits = raw.replace(/\D/g, "").slice(0, 4); return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits; };
  return (
    <label className={screen.rangeField}><span>{prefix}</span>
      <input aria-label={label} inputMode="numeric" maxLength={5} disabled={disabled} placeholder={placeholder ?? fallback} value={draft ?? (value || fallback)}
        onChange={(event) => setDraft(mask(event.target.value))} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } }} />
    </label>
  );
}
