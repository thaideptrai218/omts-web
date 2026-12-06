import { z } from "zod";

/** Sanity limits of the plan estimates of a cycle: they only refuse nonsense, they are not business rules. */
export const MAX_EXPECTED_SEED_PIECES = 10_000_000;
export const MAX_TARGET_YIELD_KG = 1_000_000;

export const expectedSeedQuantityValue = z.number().int().min(1).max(MAX_EXPECTED_SEED_PIECES);
export const targetYieldKgValue = z.number().positive().max(MAX_TARGET_YIELD_KG);

const limit = (value: number) => value.toLocaleString("vi-VN");

/** The pieces of seed expected (optional): a whole number from 1 to the limit. */
export function validateExpectedSeed(text: string): string | undefined {
  if (!text.trim()) return undefined;
  return expectedSeedQuantityValue.safeParse(Number(text.trim().replace(",", "."))).success ? undefined
    : `Số mảnh giống dự kiến phải là số nguyên từ 1 đến ${limit(MAX_EXPECTED_SEED_PIECES)}; để trống nếu chưa biết.`;
}

/** Planned total yield (kg): above 0 and within the limit; blank only where the cycle has none yet (an old cycle with no oyster kind). */
export function validateTargetYield(text: string, required: boolean): string | undefined {
  const missing = "Nhập sản lượng dự kiến lớn hơn 0.";
  if (!text.trim()) return required ? missing : undefined;
  const value = Number(text.trim().replace(",", "."));
  if (value > MAX_TARGET_YIELD_KG) return `Sản lượng dự kiến tối đa ${limit(MAX_TARGET_YIELD_KG)} kg.`;
  return targetYieldKgValue.safeParse(value).success ? undefined : missing;
}
