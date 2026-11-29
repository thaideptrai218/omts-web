import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { resolved, environment } from "../employees/__tests__/employee-fixture";
import type { SessionIdentity } from "../auth/server-session-resolver";
import { handleReceivingAccount } from "./receiving-account-http";

const cashAccountId = "122bb318-a72e-49aa-a8d7-a6169f889007";
const account = { cashAccountId, bankBin: "970436", bankName: "Vietcombank", accountNumber: "DEMO00000001", accountHolderName: "HTX HAU VAN DON", acceptedAt: "2026-11-29T17:59:28.37+00:00" };
const body = { cashAccountId, confirmAccount: false, rowVersion: "AAAAAAAACLg=" };
const get = (query = "") => new Request(`https://web.example.test/api/receiving-bank-account${query}`);
const post = (value: unknown) => new Request("https://web.example.test/api/receiving-bank-account", { method: "POST", headers: { Origin: "https://web.example.test", "X-OMTS-Request": "web", "Content-Type": "application/json" }, body: JSON.stringify(value) });
const problem = (status: number, code: string, extra: object = {}) => new Response(JSON.stringify({ title: code, status, code, ...extra }), { status, headers: { "Content-Type": "application/problem+json" } });

function setup(subject = "CooperativeOwner") {
  for (const [key, value] of Object.entries(environment)) vi.stubEnv(key, value);
  const base = resolved().session.identity;
  gateway.resolve.mockResolvedValue(resolved({ identity: { ...base, subjectType: subject } as SessionIdentity }));
}
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("receiving bank account BFF", () => {
  it("reads the chosen cash account with its id", async () => {
    setup();
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ account, rowVersion: "v" }));
    const response = await handleReceivingAccount(get());
    expect((await response.json()).data.account.cashAccountId).toBe(cashAccountId);
    expect(String(fetcher.mock.calls[0][0])).toContain("/api/cooperative/receiving-bank-account");
  });

  it("sends only the cash account, the confirmation and the row version, as a PUT", async () => {
    setup();
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ receivingBankAccount: { account, rowVersion: "v2" }, message: "ok", messageCode: "MSG-GEN-05" }));
    const response = await handleReceivingAccount(post({ ...body, confirmAccount: true }));
    expect(response.status).toBe(200);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: "PUT", body: JSON.stringify({ cashAccountId, confirmAccount: true, rowVersion: body.rowVersion }) });
  });

  it("refuses the earlier body with a bank, number and holder, and a malformed id, before the API", async () => {
    setup();
    const fetcher = vi.spyOn(globalThis, "fetch");
    expect((await handleReceivingAccount(post({ bankBin: "970436", accountNumber: "1", accountHolderName: "A", confirmAccount: false, rowVersion: "v" }))).status).toBe(400);
    expect((await handleReceivingAccount(post({ ...body, cashAccountId: "nope" }))).status).toBe(400);
    expect((await handleReceivingAccount(post({ ...body, extra: 1 }))).status).toBe(400);
    expect((await handleReceivingAccount(get("?banks=1"))).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("passes the question of MSG-DEBT-01 on with the count of old VietQR codes, and the refusal MSG-DEBT-02", async () => {
    setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(problem(409, "MSG-DEBT-01", { confirmFlag: "confirmAccount", oldCodesCount: 3 })).mockResolvedValueOnce(problem(409, "MSG-DEBT-02"));
    const asked = await handleReceivingAccount(post(body));
    expect(asked.status).toBe(409);
    expect(await asked.json()).toEqual({ status: "rejected", code: "MSG-DEBT-01", oldCodesCount: 3 });
    const refused = await handleReceivingAccount(post(body));
    expect(await refused.json()).toEqual({ status: "rejected", code: "MSG-DEBT-02" });
  });

  it("is for the Cooperative Owner only", async () => {
    setup("Staff");
    const fetcher = vi.spyOn(globalThis, "fetch");
    expect((await handleReceivingAccount(get())).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
