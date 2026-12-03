import type { SalesReport } from "@/features/sales-reports/contracts";

const shift = (date: string, days: number) => { const next = new Date(`${date}T00:00:00Z`); next.setUTCDate(next.getUTCDate() + days); return next.toISOString().slice(0, 10); };

/** How far back the overview looks for the latest sales (the report accepts up to 366 days). */
export const lookBackFrom = (today: string) => shift(today, -364);

/** The latest day of a by-day sales report that has an invoice or revenue; undefined when there is none. */
export function latestSalesDay(report: SalesReport | undefined) {
  return report?.groups.filter(group => /^\d{4}-\d{2}-\d{2}$/.test(group.key) && (group.invoiceCount > 0 || group.netRevenue !== 0)).sort((a, b) => b.key.localeCompare(a.key))[0];
}

/** The month the cards show: this month so far, or, while it has no sales yet, the whole month of the latest sales. */
export function shownMonth(today: string, latest: string | undefined) {
  if (!latest || latest.slice(0, 7) === today.slice(0, 7)) return { from: `${today.slice(0, 8)}01`, to: today, label: "tháng này" };
  const from = `${latest.slice(0, 8)}01`;
  const to = shift(`${shift(from, 31).slice(0, 8)}01`, -1);
  return { from, to, label: `tháng ${latest.slice(5, 7)}/${latest.slice(0, 4)}` };
}