import { bffFetch } from "@/features/auth/api/bff-fetch";
import { z } from "zod";
import { receivingAccountSchema, saveReceivingAccountSchema } from "./contracts";
import type { WorkspaceResult } from "@/features/api-workspace/workspace-repository";

/** A refused save may say how many unpaid invoices hold a VietQR code of the old account (MSG-DEBT-01). */
export type ReceivingAccountResult<T> = WorkspaceResult<T> | Extract<WorkspaceResult<T>, { status: "error" }> & { oldCodesCount?: number };

async function send<T>(schema: z.ZodType<T>, signal?: AbortSignal, body?: z.infer<typeof saveReceivingAccountSchema>): Promise<ReceivingAccountResult<T>> {
  try {
    const response = await bffFetch("/api/receiving-bank-account", { method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store", redirect: "error", signal: signal ?? AbortSignal.timeout(30000), headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json", "X-OMTS-Request": "web" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const value = await response.json();
    const parsed = response.ok && value.status === "success" ? schema.safeParse(value.data) : undefined;
    const oldCodesCount = Number.isInteger(value.oldCodesCount) && value.oldCodesCount > 0 ? value.oldCodesCount as number : undefined;
    return parsed?.success ? { status: "success", data: parsed.data } : { status: "error", httpStatus: response.ok ? 502 : response.status, code: value.code, ...(oldCodesCount ? { oldCodesCount } : {}), uncertain: !!body && (response.ok || response.status === 401 || response.status >= 500) };
  } catch { return { status: "error", httpStatus: 0, uncertain: !!body }; }
}
export const readReceivingAccount = (signal: AbortSignal) => send(receivingAccountSchema, signal);
export const saveReceivingAccount = (body: z.infer<typeof saveReceivingAccountSchema>) => send(receivingAccountSchema, undefined, body);
