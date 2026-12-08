import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const loginWithZalo = vi.fn();
vi.mock("./session-gateway.instance", () => ({
  getSessionGateway: () => ({ mode: "api", loginWithZalo, clientMeta: () => ({}) }),
}));
import { handleZaloCallback, handleZaloStart, readZaloLoginConfig } from "./zalo-login-http";

const env = { NODE_ENV: "production", OMTS_WEB_ORIGIN: "https://web.example.test", OMTS_WEB_COOKIE_PROFILE: "https", ZALO_APP_ID: "1234567890" };

function started() {
  const response = handleZaloStart(env);
  const cookie = response.headers.get("set-cookie") ?? "";
  const value = /__Secure-omts_zl=([^;]+)/.exec(cookie)![1];
  const [state, verifier] = value.split(".");
  return { response, cookie, value, state, verifier };
}

const callback = (query: string, cookie?: string) => handleZaloCallback(
  new Request(`https://web.example.test/api/auth/zalo/callback?${query}`, { headers: cookie ? { cookie } : {} }), env);

describe("Zalo web login", () => {
  beforeEach(() => loginWithZalo.mockReset());

  it("is off without an App ID or a web origin", () => {
    expect(readZaloLoginConfig({ ...env, ZALO_APP_ID: "" })).toBeUndefined();
    expect(readZaloLoginConfig({ ...env, OMTS_WEB_ORIGIN: "" })).toBeUndefined();
    expect(handleZaloStart({ ...env, ZALO_APP_ID: "" }).headers.get("location")).toBe("/login?zalo=unavailable");
  });

  it("sends the browser to Zalo with the S256 challenge of the verifier kept in a short HttpOnly cookie", () => {
    const { response, cookie, state, verifier } = started();
    expect(response.status).toBe(303);
    const target = new URL(response.headers.get("location")!);
    expect(`${target.origin}${target.pathname}`).toBe("https://oauth.zaloapp.com/v4/permission");
    expect(target.searchParams.get("app_id")).toBe("1234567890");
    expect(target.searchParams.get("redirect_uri")).toBe("https://web.example.test/api/auth/zalo/callback");
    expect(target.searchParams.get("state")).toBe(state);
    expect(target.searchParams.get("code_challenge")).toBe(createHash("sha256").update(verifier).digest("base64url"));
    expect(verifier).toHaveLength(43);
    expect(cookie).toContain("Path=/api/auth/zalo; HttpOnly; Secure; SameSite=Lax; Max-Age=600");
  });

  it("refuses a callback whose state is not the one this browser started, without calling the API", async () => {
    const { value } = started();
    const response = await callback("code=c&state=other", `__Secure-omts_zl=${value}`);
    expect(response.headers.get("location")).toBe("/login?zalo=expired");
    expect(response.headers.get("set-cookie")).toContain("__Secure-omts_zl=;");
    expect((await callback("code=c&state=x")).headers.get("location")).toBe("/login?zalo=expired");
    expect(loginWithZalo).not.toHaveBeenCalled();
  });

  it("treats a callback without a code as cancelled", async () => {
    const { value, state } = started();
    expect((await callback(`state=${state}&error=access_denied`, `__Secure-omts_zl=${value}`)).headers.get("location"))
      .toBe("/login?zalo=cancelled");
  });

  it("signs in with the code and verifier and keeps the session cookies the API gave", async () => {
    const { value, state, verifier } = started();
    loginWithZalo.mockResolvedValue({ status: "created", destination: "/dashboard", cookies: ["__Host-omts_at=a; Path=/"] });
    const response = await callback(`code=the-code&state=${state}`, `__Secure-omts_zl=${value}`);
    expect(loginWithZalo.mock.calls[0][1]).toEqual({ code: "the-code", codeVerifier: verifier });
    expect(response.headers.get("location")).toBe("/dashboard");
    const cookies = response.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith("__Host-omts_at=a"))).toBe(true);
    expect(cookies.some((c) => c.startsWith("__Secure-omts_zl=;"))).toBe(true);
    expect(cookies.some((c) => c.startsWith("__Secure-omts_dv="))).toBe(true);
  });

  it.each([
    [{ status: "rejected", httpStatus: 404 }, "not-linked"],
    [{ status: "rejected", httpStatus: 403 }, "refused"],
    [{ status: "rejected", httpStatus: 401 }, "invalid"],
    [{ status: "unavailable" }, "unavailable"],
  ])("sends a refusal back to the login page (%#)", async (result, reason) => {
    const { value, state } = started();
    loginWithZalo.mockResolvedValue(result);
    expect((await callback(`code=c&state=${state}`, `__Secure-omts_zl=${value}`)).headers.get("location")).toBe(`/login?zalo=${reason}`);
  });
});
