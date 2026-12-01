import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const gateway = vi.hoisted(() => ({ mode: "api", resolve: vi.fn(), application: vi.fn() }));
vi.mock("../auth/session-gateway.instance", () => ({ getSessionGateway: () => gateway }));
import { handleOperationRequest } from "./operation-http";
import { resolved } from "../employees/__tests__/employee-fixture";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lot = { laneNumbers: [3, 4], finishedLaneNumbers: [3], cageCount: 60, estimatedKg: 1200, keepPhotoKeys: ["a"], reason: "Đếm lại" };
function configure() {
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("OMTS_DATA_SOURCE", "api"); vi.stubEnv("OMTS_API_BASE_URL", "http://127.0.0.1:8080"); vi.stubEnv("OMTS_API_TIMEOUT_MS", "1000");
  vi.stubEnv("OMTS_WEB_ORIGIN", "http://localhost:3002"); vi.stubEnv("OMTS_WEB_COOKIE_PROFILE", "http-loopback-dev");
  gateway.resolve.mockResolvedValue(resolved());
  gateway.application.mockResolvedValue({ status: "ready", context: { identity: { subjectType: "CooperativeOwner" }, permissions: { functionPermissions: [] } } });
}
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.clearAllMocks(); });
const refusal = (extra: object) => Response.json({ title: "MSG-GEN-09", status: 409, ...extra }, { status: 409, headers: { "Content-Type": "application/problem+json" } });
const post = (body: unknown) => handleOperationRequest(new Request("http://localhost:3002/api/operations/lot-tracing", {
  method: "POST", headers: { Origin: "http://localhost:3002", "Content-Type": "application/json", "X-OMTS-Request": "web" }, body: JSON.stringify(body),
}), "lot-tracing");
const read = (query: string) => handleOperationRequest(new Request(`http://localhost:3002/api/operations/lot-tracing?${query}`), "lot-tracing");

describe("the problem of a refused lot correction in the lot-tracing door", () => {
  it("passes CAGES_LOCKED of the preview of a lot correction, and nothing else of the body", async () => {
    configure();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(refusal({ reasonCode: "CAGES_LOCKED", lotCode: "LTH000007", detail: "Cage count is locked", internal: "secret" }));
    const answer = await post({ action: "lot-preview", id: id(7), body: lot });
    expect(answer.status).toBe(409);
    const json = await answer.json();
    expect(json.problem).toMatchObject({ reasonCode: "CAGES_LOCKED", lotCode: "LTH000007" });
    expect(JSON.stringify(json)).not.toContain("secret");
  });

  it("keeps every other call of the door as it was: no problem object, the message code decides the wording", async () => {
    configure();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(refusal({ reasonCode: "SOMETHING", lotCode: "LTH000007", hint: "Chỉ để thử" }));
    const json = await (await read("action=trace&id=" + id(1))).json();
    expect(json).toMatchObject({ status: "rejected", code: "MSG-GEN-09" });
    expect(json).not.toHaveProperty("problem");
  });
});
