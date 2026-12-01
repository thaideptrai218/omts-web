import { z } from "zod";

/**
 * What the BFF tells the browser about a refused sale of a lot (HTTP 409, MSG-GEN-09): the reason code (e.g. WEIGHING_NOT_AGREED) and the code of the lot it is about.
 * Nothing else of the backend problem is passed on; the sentence shown is worded by the web from these two values.
 */
const reasonCode = z.string().regex(/^[A-Z][A-Z0-9_]{0,59}$/), lotCode = z.string().regex(/^[A-Za-z0-9\-_/.]{1,40}$/);
const raw = z.object({ reasonCode: reasonCode.optional().catch(undefined), lotCode: lotCode.optional().catch(undefined) });
export type SaleLotProblem = { reasonCode?: string; lotCode?: string };

export function projectSaleLotProblem(status: number, body: unknown): SaleLotProblem | undefined {
  if (status !== 409 || !body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const parsed = raw.safeParse(body);
  if (!parsed.success || (!parsed.data.reasonCode && !parsed.data.lotCode)) return undefined;
  return { ...(parsed.data.reasonCode ? { reasonCode: parsed.data.reasonCode } : {}), ...(parsed.data.lotCode ? { lotCode: parsed.data.lotCode } : {}) };
}
