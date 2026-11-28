import "server-only";
import { z } from "zod";
import { parseServerBackendConfig } from "@/server/config/backend-config";
import { originClientHeaders } from "./origin-client-headers";
import { parseQrToken } from "./origin-qr-token";

export type TraceLookupResult =
  | Readonly<{ status: "ok"; qrToken: string }>
  | Readonly<{ status: "not-found" }>
  | Readonly<{ status: "rate-limited" }>
  | Readonly<{ status: "unavailable" }>;

const lookupSchema = z.object({ qrToken: z.string().max(64) });

/** Gọi GET api/public/trace-lookup/{mã hóa đơn} từ máy chủ; mã đã được kiểm tra trước khi tới đây. */
export async function lookupInvoiceCode(
  code: string,
  environment: Readonly<Record<string, unknown>> = process.env,
  fetcher: typeof fetch = fetch,
  requestHeaders?: Headers,
): Promise<TraceLookupResult> {
  const config = parseServerBackendConfig(environment);
  if (config.status !== "valid" || config.config.source !== "api") return { status: "unavailable" };
  const { origin, timeoutMs } = config.config;
  try {
    const response = await fetcher(new URL(`/api/public/trace-lookup/${encodeURIComponent(code)}`, origin), {
      // Chuyển IP khách để giới hạn lượt tra tính theo từng người.
      method: "GET", headers: { Accept: "application/json", ...originClientHeaders(requestHeaders, environment) }, credentials: "omit",
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      return { status: response.status === 404 ? "not-found" : response.status === 429 ? "rate-limited" : "unavailable" };
    }
    const parsed = lookupSchema.safeParse(await response.json());
    const token = parsed.success ? parseQrToken(parsed.data.qrToken) : null;
    return token ? { status: "ok", qrToken: token } : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}
