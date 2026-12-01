"use client";
import { DiscountInput } from "@/components/ui/management-screen/discount-input";
import { vnd } from "./claim-labels";
import x from "./claims-dialog.module.css";

const QUICK_PERCENTS = [5, 10, 15, 20] as const;
const percentText = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value);
/** The VND (whole đồng, half up) that `percent` of `total` comes to. */
export const cutOfPercent = (total: number, percent: number) => Math.round((total * percent) / 100);

/** "Tổng hóa đơn 400.000 ₫ · Giảm 40.000 ₫ (10%) · Còn lại 360.000 ₫": what the price cut leaves of the invoice. A cut above the total is flagged, never shown as a negative rest. */
export function PriceCutSummary({ total, amount }: { total: number; amount: number }) {
  const over = amount > total, percent = total > 0 ? (amount / total) * 100 : 0;
  return <p className={x.cutSummary} aria-live="polite">Tổng hóa đơn <strong>{vnd(total)}</strong> · Giảm <strong>{vnd(amount)}</strong> ({percentText(percent)}%) · Còn lại <strong>{vnd(Math.max(0, total - amount))}</strong>
    {over && <> · <span data-over="true">vượt tổng hóa đơn</span></>}</p>;
}

/**
 * The amount of a price cut typed like the discount of an invoice: VND or percent of the invoice total, with quick chips (5 · 10 · 15 · 20 % and the whole invoice) and the summary under it.
 * `value` and what `onChange` gives is always whole VND; the percent is only how it is entered.
 */
export function PriceCutInput({ total, value, onChange, disabled }: { total: number; value: number; onChange(value: number): void; disabled?: boolean }) {
  return <div className="grid gap-2">
    <span className="text-[13px] font-medium">Số tiền giảm *</span>
    <DiscountInput label="Số tiền giảm" base={total} value={value} invalid={value > total} hideHint onChange={(next) => { if (!disabled) onChange(next); }} />
    <div className={x.chips} role="group" aria-label="Giảm nhanh">
      {QUICK_PERCENTS.map((percent) => <button key={percent} type="button" className={x.chip} disabled={disabled} aria-pressed={value > 0 && value === cutOfPercent(total, percent)} onClick={() => onChange(cutOfPercent(total, percent))}>{percent}%</button>)}
      <button type="button" className={x.chip} disabled={disabled} aria-pressed={total > 0 && value === total} onClick={() => onChange(total)}>Toàn bộ</button>
    </div>
    <PriceCutSummary total={total} amount={value} />
  </div>;
}
