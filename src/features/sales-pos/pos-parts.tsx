"use client";
import { InterfaceIcon } from "@/components/ui/interface-icon";
import { fmt } from "@/features/purchase-documents/document-parts";
import { cashSuggestions } from "./pos-logic";
import styles from "./pos.module.css";

/** How the customer pays, as the radio row of the KiotViet sale screen (Tiền mặt · Chuyển khoản · …). */
export function PayMethods<T extends string>({ name, label, options, value, disabled, onChange }: {
  name: string; label: string; options: readonly (readonly [T, string])[]; value: T; disabled?: boolean; onChange(value: T): void;
}) {
  return <div className={styles.methods} role="radiogroup" aria-label={label}>{options.map(([key, text]) =>
    <label key={key}><input type="radio" name={name} checked={value === key} disabled={disabled} onChange={() => onChange(key)} />{text}</label>)}</div>;
}

/** One-tap cash amounts under the payment methods: the exact amount due, then the usual notes above it. */
export function CashChips({ due, value, disabled, onPick }: { due: number; value: number; disabled?: boolean; onPick(amount: number): void }) {
  const amounts = cashSuggestions(due);
  if (!amounts.length) return null;
  return <div className={styles.chips} aria-label="Gợi ý tiền khách đưa">{amounts.map((amount) =>
    <button key={amount} type="button" aria-pressed={value === amount} disabled={disabled} onClick={() => onPick(amount)}>{fmt(amount)}</button>)}</div>;
}

/** The note of the order or invoice, a one-line box at the bottom of the lines panel like the KiotViet sale screen. */
export function OrderNote({ value, onChange, placeholder = "Ghi chú đơn hàng" }: { value: string; onChange(value: string): void; placeholder?: string }) {
  return <label className={styles.orderNote}><InterfaceIcon name="pencil" /><textarea aria-label="Ghi chú" placeholder={placeholder} maxLength={1000} value={value} onChange={(event) => onChange(event.target.value)} /></label>;
}
