import { z } from "zod";

/** Sanity limits of the plan estimates of a cycle: they only refuse nonsense, they are not business rules. */
export const MAX_EXPECTED_SEED_PIECES = 10_000_000;
export const MAX_TARGET_YIELD_KG = 1_000_000;

/** Old cycles carry a planned seed quantity; the start form no longer asks for it, so the request schema only tolerates it. */
export const expectedSeedQuantityValue = z.number().int().min(1).max(MAX_EXPECTED_SEED_PIECES);
export const targetYieldKgValue = z.number().positive().max(MAX_TARGET_YIELD_KG);

const limit = (value: number) => value.toLocaleString("vi-VN");

/** Planned total yield (kg): above 0 and within the limit; blank only where the cycle has none yet (an old cycle with no oyster kind). */
export function validateTargetYield(text: string, required: boolean): string | undefined {
  const missing = "Nhập sản lượng dự kiến lớn hơn 0.";
  if (!text.trim()) return required ? missing : undefined;
  const value = Number(text.trim().replace(",", "."));
  if (value > MAX_TARGET_YIELD_KG) return `Sản lượng dự kiến tối đa ${limit(MAX_TARGET_YIELD_KG)} kg.`;
  return targetYieldKgValue.safeParse(value).success ? undefined : missing;
}
