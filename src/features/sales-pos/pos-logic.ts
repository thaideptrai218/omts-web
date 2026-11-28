/** Pure rules of the sales screens laid out like the KiotViet sale screen ("Bán nhanh"). */

const steps = [10_000, 50_000, 100_000, 500_000, 1_000_000] as const;

/**
 * The amounts offered as one-tap cash buttons, as on the KiotViet sale screen: the exact amount due, then the amount rounded up to the notes a buyer usually hands over
 * (10.000, 50.000, 100.000, 500.000, 1.000.000), without repeats and at most five. Nothing for an amount of 0 or less.
 */
export function cashSuggestions(due: number): number[] {
  if (!(due > 0)) return [];
  const amounts = [due, ...steps.map((step) => Math.ceil(due / step) * step)];
  return [...new Set(amounts)].sort((a, b) => a - b).slice(0, 5);
}
