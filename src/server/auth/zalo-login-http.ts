import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { parseServerWebSessionConfig } from "../config/web-session-config";
import { createSessionCookieHelpers } from "./session-cookies";
import { getSessionGateway } from "./session-gateway.instance";

// "Đăng nhập bằng Zalo" (Zalo Social API v4 with PKCE). The start route sends the browser to Zalo with a fresh state and
// code challenge, kept in a short HttpOnly cookie that only these two routes receive; the callback checks the state and
// hands the code and its verifier to the API, which holds the App secret and calls Zalo from Vietnam. The page then gets
// the same session cookies as a password login. Failures go back to /login?zalo=<reason>.
export const ZALO_PERMISSION_URL = "https://oauth.zaloapp.com/v4/permission";
const CALLBACK_PATH = "/api/auth/zalo/callback";
const FLOW_PATH = "/api/auth/zalo";
const FLOW_MAX_AGE_SECONDS = 600;
const FLOW_VALUE = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

export type ZaloLoginFailure = "unavailable" | "cancelled" | "expired" | "invalid" | "not-linked" | "refused";

const noStore = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

function redirect(location: string, cookies: readonly string[] = []): Response {
  const headers = new Headers({ ...noStore, Location: location });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

const failed = (reason: ZaloLoginFailure, cookies: readonly string[] = []) => redirect(`/login?zalo=${reason}`, cookies);

function flowCookie(environment: Readonly<Record<string, unknown>>) {
  const parsed = parseServerWebSessionConfig(environment);
  if (parsed.status !== "valid") return undefined;
  const secure = parsed.config.cookies.secure;
  const name = secure ? "__Secure-omts_zl" : "omts_zl_dev";
  const attributes = `Path=${FLOW_PATH}; HttpOnly${secure ? "; Secure" : ""}; SameSite=Lax`;
  return Object.freeze({
    issue: (value: string) => `${name}=${value}; ${attributes}; Max-Age=${FLOW_MAX_AGE_SECONDS}`,
    clear: () => `${name}=; ${attributes}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
    read(header: string | null): Readonly<{ state: string; verifier: string }> | undefined {
      const values = (header ?? "").split(";").map((part) => part.trim()).filter((part) => part.startsWith(`${name}=`));
      const match = values.length === 1 ? FLOW_VALUE.exec(values[0].slice(name.length + 1)) : null;
      return match ? { state: match[1], verifier: match[2] } : undefined;
    },
  });
}

/** The Zalo App and the address Zalo sends the browser back to, or undefined when either is not configured. */
export function readZaloLoginConfig(environment: Readonly<Record<string, unknown>>) {
  const appId = typeof environment.ZALO_APP_ID === "string" ? environment.ZALO_APP_ID.trim() : "";
  const origin = typeof environment.OMTS_WEB_ORIGIN === "string" ? environment.OMTS_WEB_ORIGIN : "";
  if (!/^\d{1,32}$/.test(appId) || !origin) return undefined;
  try { return Object.freeze({ appId, redirectUri: new URL(CALLBACK_PATH, origin).href }); } catch { return undefined; }
}

const base64Url = (bytes: Buffer) => bytes.toString("base64url");

export function handleZaloStart(environment: Readonly<Record<string, unknown>> = process.env): Response {
  const config = readZaloLoginConfig(environment);
  const cookie = flowCookie(environment);
  if (getSessionGateway().mode === "mock" || !config || !cookie) return failed("unavailable");
  const state = base64Url(randomBytes(16));
  const verifier = base64Url(randomBytes(32));
  const target = new URL(ZALO_PERMISSION_URL);
  target.searchParams.set("app_id", config.appId);
  target.searchParams.set("redirect_uri", config.redirectUri);
  target.searchParams.set("code_challenge", base64Url(createHash("sha256").update(verifier).digest()));
  target.searchParams.set("state", state);
  return redirect(target.href, [cookie.issue(`${state}.${verifier}`)]);
}

function sameState(expected: string, received: string | null): boolean {
  if (!received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function handleZaloCallback(request: Request, environment: Readonly<Record<string, unknown>> = process.env): Promise<Response> {
  const gateway = getSessionGateway();
  const cookie = flowCookie(environment);
  const sessionCookies = createSessionCookieHelpers(environment);
  if (gateway.mode === "mock" || !cookie || sessionCookies.status !== "available") return failed("unavailable");
  // The flow is single-use: its cookie goes whatever happens next.
  const cleared = [cookie.clear()];
  try {
    const url = new URL(request.url);
    const header = request.headers.get("cookie");
    const flow = cookie.read(header);
    const code = url.searchParams.get("code");
    if (!flow || !sameState(flow.state, url.searchParams.get("state"))) return failed("expired", cleared);
    // The person closed or refused the Zalo permission page.
    if (!code) return failed("cancelled", cleared);
    const deviceId = sessionCookies.cookies.readDevice(header) ?? base64Url(randomBytes(16));
    const result = await gateway.loginWithZalo(header, { code, codeVerifier: flow.verifier }, gateway.clientMeta(request.headers),
      request.signal, deviceId);
    if (result.status === "created" || result.status === "active") {
      const device = result.status === "created" ? sessionCookies.cookies.issueDevice(deviceId) : undefined;
      return redirect(result.destination ?? "/dashboard", [...cleared, ...(result.cookies ?? []), ...(device ? [device] : [])]);
    }
    if (result.status === "rejected") {
      // The API answers 404 only for a Zalo user no account is linked to (ZALO_NOT_LINKED, not in the web catalogue).
      if (result.httpStatus === 404) return failed("not-linked", cleared);
      if (result.httpStatus === 403) return failed("refused", cleared);
      return failed(result.httpStatus === 503 ? "unavailable" : "invalid", cleared);
    }
    return failed(result.status === "invalid-input" ? "invalid" : "unavailable", cleared);
  } catch { return failed("unavailable", cleared); }
}
