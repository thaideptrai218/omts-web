import { z } from "zod";

/**
 * What the BFF tells the browser about a refused sale of a lot or of a weighing sheet (HTTP 409, MSG-GEN-09): the reason code (e.g. WEIGHING_NOT_AGREED), the codes of the lot, the sheet,
 * the order and the invoice it is about, and the kg figures of LOT_FOR_ANOTHER_ORDER. A 400 on a line that takes kg from a sheet names the line field (`Line 2 kg`, `Line 2 weighing sheet`).
 * Nothing else of the backend problem is passed on; the sentence shown is worded by the web from these values.
 */
const reasonCode = z.string().regex(/^[A-Z][A-Z0-9_]{0,59}$/), code = z.string().regex(/^[A-Za-z0-9\-_/.]{1,60}$/);
const kg = z.number().finite().nonnegative().max(1_000_000_000), sheetField = z.string().regex(/^Line \d{1,3} (?:kg|weighing sheet)$/);
const raw = z.object({
  reasonCode: reasonCode.optional().catch(undefined), lotCode: code.optional().catch(undefined), sheetCode: code.optional().catch(undefined),
  orderCode: code.optional().catch(undefined), invoiceCode: code.optional().catch(undefined), freeKg: kg.optional().catch(undefined), requestedKg: kg.optional().catch(undefined),
  field: sheetField.optional().catch(undefined),
});
export type SaleLotProblem = { reasonCode?: string; lotCode?: string; sheetCode?: string; orderCode?: string; invoiceCode?: string; freeKg?: number; requestedKg?: number; field?: string };

export function projectSaleLotProblem(status: number, body: unknown): SaleLotProblem | undefined {
  if ((status !== 409 && status !== 400) || !body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const parsed = raw.safeParse(body);
  if (!parsed.success) return undefined;
  // A 400 is passed on only for the field of a line that takes kg from a sheet; the other fields are shown from the hint of the form's own validation.
  const entries = Object.entries(parsed.data).filter(([key, value]) => value !== undefined && (status === 409 ? key !== "field" : key === "field"));
  return entries.length ? (Object.fromEntries(entries) as SaleLotProblem) : undefined;
}
