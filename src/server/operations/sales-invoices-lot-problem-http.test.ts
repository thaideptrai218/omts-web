import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn(), application: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { handleOperationRequest } from "./operation-http";
import { resolved } from "../employees/__tests__/employee-fixture";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const body = { salesOrderId: id(7), lines: [{ productId: id(1), harvestLotId: id(2), kg: 5, salesOrderLineId: id(8), unitId: id(6), quantity: 2, unitPrice: 1200000 }], payment: { cashAmount: 100000, rest: "None" }, deduplicationKey: id(9) };
function configure(area: string) {
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("OMTS_DATA_SOURCE", "api"); vi.stubEnv("OMTS_API_BASE_URL", "http://127.0.0.1:8080"); vi.stubEnv("OMTS_API_TIMEOUT_MS", "1000");
  vi.stubEnv("OMTS_WEB_ORIGIN", "http://localhost:3002"); vi.stubEnv("OMTS_WEB_COOKIE_PROFILE", "http-loopback-dev");
  gateway.resolve.mockResolvedValue(resolved());
  gateway.application.mockResolvedValue({ status: "ready", context: { identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } } });
  return area;
}
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });
const create = () => handleOperationRequest(new Request("http://localhost:3002/api/operations/sales-invoices", {
  method: "POST", headers: { Origin: "http://localhost:3002", "Content-Type": "application/json", "X-OMTS-Request": "web" }, body: JSON.stringify({ action: "create", body }),
}), configure("sales-invoices"));
const problem = (extra: object) => Response.json({ title: "MSG-GEN-09", status: 409, ...extra }, { status: 409, headers: { "Content-Type": "application/problem+json" } });

describe("a refused sale of a lot in the invoice door of the BFF", () => {
  it("hands the reason code and the lot code to the browser and nothing else of the problem", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(problem({ reasonCode: "WEIGHING_NOT_AGREED", lotCode: "LTH000008", detail: "Trader has not agreed", internal: "secret" }));
    const answer = await create();
    expect(answer.status).toBe(409);
    const json = await answer.json();
    expect(json).toMatchObject({ status: "rejected", code: "MSG-GEN-09", problem: { reasonCode: "WEIGHING_NOT_AGREED", lotCode: "LTH000008" } });
    expect(Object.keys(json.problem).sort()).toEqual(["lotCode", "reasonCode"]);
    expect(JSON.stringify(json)).not.toContain("Trader has not agreed");
    expect(JSON.stringify(json)).not.toContain("secret");
  });

  it("hands the lot code of a lot that is not for sale, which has no reason code", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(problem({ lotCode: "LTH000009", detail: "Lot is not for sale" }));
    const json = await (await create()).json();
    expect(json.problem).toEqual({ lotCode: "LTH000009" });
    expect(JSON.stringify(json)).not.toContain("not for sale");
  });

  it("drops a malformed reason code or lot code", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(problem({ reasonCode: "<script>", lotCode: "a b<c>" }));
    const json = await (await create()).json();
    expect(json).not.toHaveProperty("problem");
  });

  it("hands the sheet, order and invoice codes and the free and requested kg, and drops anything malformed", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(problem({ reasonCode: "LOT_FOR_ANOTHER_ORDER", lotCode: "LTH000008", orderCode: "DH000004", sheetCode: "LTH000008-P2", invoiceCode: "<b>", freeKg: 12.5, requestedKg: 40, extra: "x" }));
    const json = await (await create()).json();
    expect(json.problem).toEqual({ reasonCode: "LOT_FOR_ANOTHER_ORDER", lotCode: "LTH000008", orderCode: "DH000004", sheetCode: "LTH000008-P2", freeKg: 12.5, requestedKg: 40 });
  });

  it("hands the field of a 400 on a line taken from a sheet, and no other field", async () => {
    const bad = (field: string) => Response.json({ title: "MSG-GEN-01", status: 400, field, hint: "internal hint" }, { status: 400, headers: { "Content-Type": "application/problem+json" } });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(bad("Line 2 kg")).mockResolvedValueOnce(bad("Discount"));
    const first = await (await create()).json(), second = await (await create()).json();
    expect(first.problem).toEqual({ field: "Line 2 kg" });
    expect(JSON.stringify(first)).not.toContain("internal hint");
    expect(second).not.toHaveProperty("problem");
  });
});
